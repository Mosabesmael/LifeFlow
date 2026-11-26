using System.Data;
using System.Text.Json;
using LifeFlow.Application.Planning;
using LifeFlow.Domain.Planning;
using LifeFlow.Infrastructure.Identity;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Planning;

public sealed class NotificationWorker(LifeFlowDbContext db, TimeProvider clock, ReminderPlanner planner, PushTransport push)
{
    public async Task ProcessDue(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var due = await db.Set<ReminderRow>().Where(r => r.State == ReminderState.Scheduled && r.AvailableAt <= now)
            .OrderBy(r => r.AvailableAt).ThenBy(r => r.Id).Take(100).ToListAsync(ct);

        foreach (var group in due.GroupBy(r => r.UserId))
        {
            var settings = await db.Settings.AsNoTracking().SingleAsync(s => s.UserId == group.Key, ct);
            var zone = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZone);
            var vacation = await db.Set<VacationRow>().AsNoTracking().SingleOrDefaultAsync(v => v.UserId == group.Key, ct);
            var localNow = TimeZoneInfo.ConvertTime(now, zone);
            var date = DateOnly.FromDateTime(localNow.DateTime);
            var time = TimeOnly.FromDateTime(localNow.DateTime);
            var devices = await ActiveDevices(group.Key, now).Select(d => d.Id).ToListAsync(ct);

            foreach (var reminder in group)
            {
                if (!settings.NotificationsEnabled || (reminder.Kind == ReminderKind.Islamic && !settings.IslamicRemindersEnabled) ||
                    reminder.DueAt < now.AddDays(-1) || Suppressed(reminder, vacation, zone, date))
                {
                    reminder.State = ReminderState.Cancelled;
                    continue;
                }
                if (settings.QuietStartsAt is { } start && settings.QuietEndsAt is { } end && ReminderPolicy.IsQuiet(time, start, end))
                {
                    var resume = start > end && time >= start ? date.AddDays(1) : date;
                    reminder.AvailableAt = Recurrence.At(resume, end, zone);
                    if (reminder.AvailableAt <= now) reminder.AvailableAt = now.AddMinutes(15);
                    continue;
                }
                reminder.State = ReminderState.DeliveredInApp;
                db.Add(new NotificationRow { Id = reminder.Id, UserId = reminder.UserId, Title = reminder.Title,
                    CreatedAt = now, Kind = reminder.Kind });
                foreach (var device in devices)
                    db.Add(new PushDispatch { NotificationId = reminder.Id, DeviceId = device, NextAttemptAt = now });
            }
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        db.ChangeTracker.Clear();
    }

    public async Task Dispatch(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        // A crash during an HTTP send leaves delivery uncertain. Avoid automatically duplicating that send.
        await db.Set<PushDispatch>().Where(d => d.State == DeliveryState.Attempted && d.NextAttemptAt < now.AddMinutes(-5))
            .ExecuteUpdateAsync(update => update.SetProperty(d => d.State, DeliveryState.Failed), ct);
        var ids = await db.Set<PushDispatch>().AsNoTracking().Where(d => d.State == DeliveryState.Scheduled
            && d.NextAttemptAt <= now).OrderBy(d => d.NextAttemptAt).Take(30).Select(d => d.Id).ToListAsync(ct);
        foreach (var id in ids)
        {
            var claimedAt = clock.GetUtcNow();
            var claimed = await db.Set<PushDispatch>().Where(d => d.Id == id && d.State == DeliveryState.Scheduled)
                .ExecuteUpdateAsync(update => update.SetProperty(d => d.State, DeliveryState.Attempted)
                    .SetProperty(d => d.Attempts, d => d.Attempts + 1).SetProperty(d => d.NextAttemptAt, claimedAt), ct);
            if (claimed == 0) continue;

            var dispatch = await db.Set<PushDispatch>().FindAsync([id], ct) ?? throw new InvalidOperationException();
            var device = await db.Set<PushDevice>().FindAsync([dispatch.DeviceId], ct) ?? throw new InvalidOperationException();
            var notification = await db.Set<NotificationRow>().FindAsync([dispatch.NotificationId], ct) ?? throw new InvalidOperationException();
            var reminder = await db.Set<ReminderRow>().FindAsync([dispatch.NotificationId], ct) ?? throw new InvalidOperationException();
            var attempt = new PushAttempt { DispatchId = id, At = claimedAt, Result = DeliveryState.Attempted };
            db.Add(attempt);
            await db.SaveChangesAsync(ct);

            var settings = await db.Settings.AsNoTracking().SingleAsync(s => s.UserId == device.UserId, ct);
            var active = device.UserId == notification.UserId && settings.NotificationsEnabled &&
                (notification.Kind != ReminderKind.Islamic || settings.IslamicRemindersEnabled) &&
                notification.CreatedAt > claimedAt.AddHours(-1) &&
                await ActiveDevices(device.UserId, claimedAt).AnyAsync(d => d.Id == device.Id, ct) &&
                await IsSourceActive(reminder, ct);

            if (!active)
            {
                dispatch.State = attempt.Result = DeliveryState.Cancelled;
                attempt.Reason = "inactive";
            }
            else
            {
                var result = await push.Send(device, notification.Id, settings.Language == "ar", ct);
                dispatch.State = attempt.Result = result.Accepted ? DeliveryState.ProviderAccepted : DeliveryState.Failed;
                attempt.Reason = result.Reason;
                dispatch.ProviderReceipt = result.Receipt;
                if (result.Invalid) device.DisabledAt = clock.GetUtcNow();
                if (result.Retry && dispatch.Attempts < 4)
                {
                    dispatch.State = DeliveryState.Scheduled;
                    dispatch.NextAttemptAt = clock.GetUtcNow().AddMinutes(Math.Pow(2, dispatch.Attempts));
                }
            }
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task CheckReceipts(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var rows = await db.Set<PushDispatch>().Where(d => d.ProviderReceipt != null && d.ReceiptCheckedAt == null &&
            d.NextAttemptAt < now.AddMinutes(-15)).OrderBy(d => d.NextAttemptAt).Take(40).ToListAsync(ct);
        foreach (var dispatch in rows)
        {
            var status = await push.CheckExpoReceipt(dispatch.ProviderReceipt!, ct);
            if (status is null && dispatch.NextAttemptAt > now.AddHours(-24)) continue;
            dispatch.ReceiptCheckedAt = now;
            if (status is not (null or "ok"))
            {
                dispatch.State = DeliveryState.Failed;
                db.Add(new PushAttempt { DispatchId = dispatch.Id, Result = DeliveryState.Failed,
                    At = now, Reason = status == "DeviceNotRegistered" ? "unregistered" : "receiptRejected" });
                if (status == "DeviceNotRegistered")
                {
                    var device = await db.Set<PushDevice>().FindAsync([dispatch.DeviceId], ct);
                    if (device is not null) device.DisabledAt = now;
                }
            }
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task PlanRegularNotifications(CancellationToken ct)
    {
        var rows = db.Set<ReminderSettingsRow>().AsNoTracking().Where(r => r.Briefing || r.Motivation || r.WeeklyPlanning);
        var users = from settings in db.Settings.AsNoTracking()
                    join row in rows on settings.UserId equals row.UserId
                    select new { Settings = settings, Reminders = row };
        var now = clock.GetUtcNow();
        var plans = await users.ToListAsync(ct);
        foreach (var entry in plans)
        {
            var user = entry.Settings;
            var row = entry.Reminders;
            var zone = TimeZoneInfo.FindSystemTimeZoneById(user.TimeZone);
            var date = CalendarService.DateIn(now, zone);
            var arabic = user.Language == "ar";
            var daily = Enumerable.Range(0, 8).Select(i => Recurrence.At(date.AddDays(i), row.DateOnlyTime, zone)).ToArray();
            var weekly = Enumerable.Range(0, 15).Select(date.AddDays).Where(d => (int)d.DayOfWeek == user.FirstDayOfWeek)
                .Select(d => Recurrence.At(d, row.DateOnlyTime, zone)).ToArray();
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            await planner.Replace(user.UserId, ReminderKind.Briefing, user.UserId, null,
                arabic ? "خطّط ليومك" : "Plan your day", row.Briefing ? daily : [], ct);
            await planner.Replace(user.UserId, ReminderKind.Motivation, user.UserId, null,
                arabic ? "رسالة اليوم" : "Today's motivation", row.Motivation ? daily : [], ct);
            await planner.Replace(user.UserId, ReminderKind.WeeklyPlanning, user.UserId, null,
                arabic ? "راجع خطة الأسبوع" : "Plan your week", row.WeeklyPlanning ? weekly : [], ct);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            db.ChangeTracker.Clear();
        }
    }

    private IQueryable<PushDevice> ActiveDevices(Guid userId, DateTimeOffset now) =>
        db.Set<PushDevice>().Where(d => d.UserId == userId && d.DisabledAt == null &&
            db.Sessions.Any(s => s.Id == d.SessionId && s.UserId == userId && s.RevokedAt == null && s.ExpiresAt > now));

    private async Task<bool> IsSourceActive(ReminderRow row, CancellationToken ct)
    {
        if (row.SourceId is not { } id) return true;
        return row.Kind switch
        {
            ReminderKind.Task => await db.Tasks.AnyAsync(t => t.Id == id && t.UserId == row.UserId
                && t.DeletedAt == null && t.ArchivedAt == null && t.Status != LifeFlow.Domain.TaskStatus.Completed
                && t.Status != LifeFlow.Domain.TaskStatus.Cancelled, ct),
            ReminderKind.Event => await db.Set<CalendarEvent>().AnyAsync(e => e.Id == id && e.UserId == row.UserId
                && e.DeletedAt == null, ct),
            _ => true
        };
    }

    private static bool Suppressed(ReminderRow reminder, VacationRow? vacation, TimeZoneInfo zone, DateOnly currentDate)
    {
        if (vacation is null || (reminder.Essential && vacation.KeepEssential)) return false;
        var originalDate = CalendarService.DateIn(reminder.DueAt, zone);
        if (!(originalDate >= vacation.StartsOn && originalDate <= vacation.EndsOn ||
              currentDate >= vacation.StartsOn && currentDate <= vacation.EndsOn)) return false;
        var categories = JsonSerializer.Deserialize<ReminderKind[]>(vacation.Categories)!;
        var spaces = JsonSerializer.Deserialize<Guid[]>(vacation.SpaceIds)!;
        return categories.Contains(reminder.Kind) && (spaces.Length == 0 || reminder.SpaceId is { } id && spaces.Contains(id));
    }
}
