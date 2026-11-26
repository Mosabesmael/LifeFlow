using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using LifeFlow.Application;
using LifeFlow.Application.Planning;
using LifeFlow.Domain;
using LifeFlow.Domain.Planning;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Status = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Planning;

public sealed class NotificationsService(LifeFlowDbContext db, ICurrentUser actor, TimeProvider clock,
    ReminderPlanner planner, PushOptions push) : INotifications
{
    private IQueryable<ReminderRow> Owned => db.Set<ReminderRow>().Where(r => r.UserId == actor.Id);
    private IQueryable<NotificationRow> Feed => db.Set<NotificationRow>().Where(r => r.UserId == actor.Id);

    public async Task<IReadOnlyList<ReminderView>> Reminders(ReminderKind? kind, Guid? sourceId, CancellationToken ct)
    {
        var rows = await Owned.AsNoTracking().Where(r => (!kind.HasValue || r.Kind == kind) &&
            (!sourceId.HasValue || r.SourceId == sourceId) && r.State == ReminderState.Scheduled)
            .OrderBy(r => r.AvailableAt).ThenBy(r => r.Id).Take(100).ToListAsync(ct);
        return rows.Select(View).ToArray();
    }

    public async Task<ReminderView> SaveReminder(Guid? id, ReminderWrite input, CancellationToken ct)
    {
        if (!Enum.IsDefined(input.Kind) || input.OffsetMinutes is < 0 or > 43200 ||
            (input.DueAt.HasValue == input.OffsetMinutes.HasValue))
            throw new RuleViolation("Choose an absolute reminder time or an offset up to 30 days.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var old = id.HasValue ? await Require(id.Value, ct) : null;
        if (old is not null && (old.Kind != input.Kind || old.SourceId != input.SourceId ||
            old.Automatic || old.State != ReminderState.Scheduled))
            throw new RuleViolation("Only pending custom reminders can be edited.");

        var title = input.Title?.Trim();
        var spaceId = input.SpaceId;
        DateTimeOffset? baseTime = null;
        if (input.SourceId is { } source && input.Kind == ReminderKind.Task)
        {
            var task = await db.Tasks.AsNoTracking().FirstOrDefaultAsync(t => t.UserId == actor.Id && t.Id == source &&
                t.DeletedAt == null && t.ArchivedAt == null && t.Status != Status.Completed && t.Status != Status.Cancelled, ct)
                ?? throw new MissingRecord("Task");
            title = task.Title;
            spaceId = task.SpaceId;
            if (input.OffsetMinutes.HasValue)
                baseTime = await planner.TargetTime(actor.Id, task.EndAt ?? task.StartAt, task.DueDate, ct);
        }
        else if (input.SourceId is { } eventId && input.Kind == ReminderKind.Event)
        {
            var item = await db.Set<CalendarEvent>().AsNoTracking().FirstOrDefaultAsync(e => e.UserId == actor.Id &&
                e.Id == eventId && e.DeletedAt == null, ct) ?? throw new MissingRecord("Event");
            title = item.Title;
            spaceId = item.SpaceId;
            if (input.OffsetMinutes.HasValue)
                baseTime = await planner.TargetTime(actor.Id, item.StartAt, item.StartDate, ct);
        }
        else if (input.SourceId.HasValue || input.Kind is not ReminderKind.System || input.OffsetMinutes.HasValue)
            throw new RuleViolation("Select an owned task or event, or create a standalone reminder.");
        else if (spaceId.HasValue && !await db.Spaces.AnyAsync(s => s.Id == spaceId && s.UserId == actor.Id, ct))
            throw new MissingRecord("Space");

        var due = input.DueAt?.ToUniversalTime() ?? baseTime?.AddMinutes(-input.OffsetMinutes!.Value);
        if (string.IsNullOrWhiteSpace(title) || title.Length > 200 || due is null || due <= clock.GetUtcNow())
            throw new RuleViolation("Enter a title and a reminder time in the future.");
        if (input.SourceId.HasValue && await Owned.AnyAsync(r => r.Id != id && r.Kind == input.Kind &&
            r.SourceId == input.SourceId && r.DueAt == due && r.State != ReminderState.Cancelled, ct))
            throw new RuleViolation("There is already a reminder at that time.");

        var row = old ?? new ReminderRow { UserId = actor.Id, Kind = input.Kind, SourceId = input.SourceId };
        row.Title = title;
        row.SpaceId = spaceId;
        row.DueAt = row.AvailableAt = due.Value;
        row.OffsetMinutes = input.OffsetMinutes;
        row.Essential = input.Essential;
        if (old is null) db.Add(row);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return View(row);
    }

    public async Task Cancel(Guid id, CancellationToken ct)
    {
        var row = await Require(id, ct);
        if (row.State == ReminderState.Scheduled)
            await Owned.Where(r => r.Id == id && r.State == ReminderState.Scheduled)
                .ExecuteUpdateAsync(update => update.SetProperty(r => r.State, ReminderState.Cancelled), ct);
    }

    public async Task<IReadOnlyList<NotificationView>> Inbox(bool unreadOnly, int before, CancellationToken ct)
    {
        if (before is < 0 or > 10000) throw new RuleViolation("Choose a valid notification offset.");
        return await Feed.AsNoTracking().Where(r => !unreadOnly || r.ReadAt == null)
            .OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id).Skip(before).Take(100)
            .Select(r => new NotificationView(r.Id, r.Title, r.Kind, r.CreatedAt, r.ReadAt)).ToListAsync(ct);
    }

    public async Task Read(Guid? id, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var updated = await Feed.Where(r => r.ReadAt == null && (!id.HasValue || r.Id == id))
            .ExecuteUpdateAsync(update => update.SetProperty(r => r.ReadAt, now), ct);
        if (id.HasValue && updated == 0 && !await Feed.AnyAsync(r => r.Id == id, ct))
            throw new MissingRecord("Notification");
    }

    public async Task<ReminderView> Snooze(Guid id, int minutes, CancellationToken ct)
    {
        if (minutes is < 1 or > 1440) throw new RuleViolation("Snooze can be between one minute and one day.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var original = await Require(id, ct);
        if (original.State != ReminderState.DeliveredInApp) throw new RuleViolation("Snooze a delivered notification.");
        var notification = await Feed.SingleAsync(n => n.Id == id, ct);
        if (notification.ReadAt.HasValue) throw new RuleViolation("This notification has already been handled.");
        var now = clock.GetUtcNow();
        var due = now.AddMinutes(minutes);
        var row = new ReminderRow { UserId = actor.Id, Kind = original.Kind, SourceId = original.SourceId,
            SpaceId = original.SpaceId, Title = original.Title, DueAt = due, AvailableAt = due, Essential = original.Essential };
        notification.ReadAt = now;
        db.Add(row);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return View(row);
    }

    public async Task<ReminderSettingsView> Settings(CancellationToken ct)
    {
        var settings = await db.Set<ReminderSettingsRow>().FindAsync([actor.Id], ct);
        return settings is null ? new(new TimeOnly(9, 0), false, false, false) : View(settings);
    }

    public async Task<ReminderSettingsView> SaveSettings(ReminderSettingsView input, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var settings = await db.Set<ReminderSettingsRow>().FindAsync([actor.Id], ct);
        var isNew = settings is null;
        settings ??= new ReminderSettingsRow { UserId = actor.Id };
        settings.DateOnlyTime = input.DateOnlyTime;
        settings.Briefing = input.Briefing;
        settings.Motivation = input.Motivation;
        settings.WeeklyPlanning = input.WeeklyPlanning;
        var preference = await db.Settings.AsNoTracking().SingleAsync(s => s.UserId == actor.Id, ct);
        var zone = TimeZoneInfo.FindSystemTimeZoneById(preference.TimeZone);
        var date = CalendarService.DateIn(clock.GetUtcNow(), zone);
        var arabic = preference.Language == "ar";
        var days = Enumerable.Range(0, 15).Select(date.AddDays).ToArray();
        var daily = days.Take(8).Select(day => Recurrence.At(day, input.DateOnlyTime, zone)).ToArray();
        var weekly = days.Where(day => (int)day.DayOfWeek == preference.FirstDayOfWeek)
            .Select(day => Recurrence.At(day, input.DateOnlyTime, zone)).ToArray();
        if (isNew) db.Add(settings);
        await planner.Replace(actor.Id, ReminderKind.Briefing, actor.Id, null,
            arabic ? "خطّط ليومك" : "Plan your day", input.Briefing ? daily : [], ct);
        await planner.Replace(actor.Id, ReminderKind.Motivation, actor.Id, null,
            arabic ? "رسالة اليوم" : "Today's motivation", input.Motivation ? daily : [], ct);
        await planner.Replace(actor.Id, ReminderKind.WeeklyPlanning, actor.Id, null,
            arabic ? "راجع خطة الأسبوع" : "Plan your week", input.WeeklyPlanning ? weekly : [], ct);
        await db.SaveChangesAsync(ct);

        var now = clock.GetUtcNow();
        var zoneName = await db.Settings.Where(s => s.UserId == actor.Id).Select(s => s.TimeZone).SingleAsync(ct);
        var today = CalendarService.DateIn(now, TimeZoneInfo.FindSystemTimeZoneById(zoneName));
        var tasks = await db.Tasks.Where(t => t.UserId == actor.Id && t.DeletedAt == null && t.ArchivedAt == null &&
            t.EndAt == null && t.StartAt == null && t.DueDate >= today && t.Status != Status.Completed && t.Status != Status.Cancelled)
            .ToListAsync(ct);
        foreach (var task in tasks) await planner.TaskChanged(task, ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return View(settings);
    }

    public async Task<VacationWrite?> Vacation(CancellationToken ct)
    {
        var row = await db.Set<VacationRow>().FindAsync([actor.Id], ct);
        if (row is null) return null;
        return new(row.StartsOn, row.EndsOn, JsonSerializer.Deserialize<ReminderKind[]>(row.Categories)!,
            JsonSerializer.Deserialize<Guid[]>(row.SpaceIds)!, row.KeepEssential);
    }

    public async Task<VacationWrite> SaveVacation(VacationWrite input, CancellationToken ct)
    {
        if (input.StartsOn.Year is < 1900 or > 2200 || input.EndsOn < input.StartsOn ||
            input.EndsOn.DayNumber - input.StartsOn.DayNumber > 366 || input.Categories is not { Count: > 0 and <= 9 } ||
            input.Categories.Any(c => !Enum.IsDefined(c)) || input.SpaceIds is null || input.SpaceIds.Count > 80)
            throw new RuleViolation("Choose valid vacation dates and notification categories.");
        var spaces = input.SpaceIds.Distinct().ToArray();
        if (await db.Spaces.CountAsync(s => s.UserId == actor.Id && spaces.Contains(s.Id), ct) != spaces.Length)
            throw new MissingRecord("Space");
        var row = await db.Set<VacationRow>().FindAsync([actor.Id], ct);
        if (row is null)
        {
            row = new VacationRow { UserId = actor.Id };
            db.Add(row);
        }
        row.StartsOn = input.StartsOn;
        row.EndsOn = input.EndsOn;
        row.Categories = JsonSerializer.Serialize(input.Categories.Distinct());
        row.SpaceIds = JsonSerializer.Serialize(spaces);
        row.KeepEssential = input.KeepEssential;
        await db.SaveChangesAsync(ct);
        return input;
    }

    public async Task ClearVacation(CancellationToken ct) =>
        await db.Set<VacationRow>().Where(r => r.UserId == actor.Id).ExecuteDeleteAsync(ct);

    public async Task RegisterPush(PushWrite input, CancellationToken ct)
    {
        PushTransport.Validate(input);
        if (input.Channel == PushChannel.Expo && !push.ExpoEnabled || input.Channel == PushChannel.Web && !push.WebEnabled)
            throw new RuleViolation("Push delivery is not configured for this channel.");
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(input.Endpoint)));
        var now = clock.GetUtcNow();
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Set<PushDevice>().Where(d => d.Channel == input.Channel && d.DisabledAt == null &&
            (d.EndpointHash == hash || (d.UserId == actor.Id && d.SessionId == actor.SessionId)))
            .ExecuteUpdateAsync(update => update.SetProperty(d => d.DisabledAt, now), ct);
        db.Add(new PushDevice { UserId = actor.Id, SessionId = actor.SessionId, Channel = input.Channel,
            Endpoint = input.Endpoint, EndpointHash = hash, PublicKey = input.PublicKey, Auth = input.Auth });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public async Task UnregisterPush(PushChannel channel, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        await db.Set<PushDevice>().Where(d => d.UserId == actor.Id && d.SessionId == actor.SessionId && d.Channel == channel &&
            d.DisabledAt == null).ExecuteUpdateAsync(update => update.SetProperty(d => d.DisabledAt, now), ct);
    }

    public PushView PushInfo() => new(push.WebEnabled ? push.WebPublicKey : null, push.ExpoProjectId, push.ExpoEnabled);

    private async Task<ReminderRow> Require(Guid id, CancellationToken ct) =>
        await Owned.SingleOrDefaultAsync(r => r.Id == id, ct) ?? throw new MissingRecord("Reminder");

    private static ReminderView View(ReminderRow r) => new(r.Id, r.Kind, r.SourceId, r.SpaceId, r.Title,
        r.DueAt, r.State, r.Automatic, r.Essential, r.OffsetMinutes);

    private static ReminderSettingsView View(ReminderSettingsRow r) => new(r.DateOnlyTime, r.Briefing, r.Motivation, r.WeeklyPlanning);
}
