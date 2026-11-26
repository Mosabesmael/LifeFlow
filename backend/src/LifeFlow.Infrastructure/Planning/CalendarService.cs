using System.Data;
using LifeFlow.Application;
using LifeFlow.Application.Planning;
using LifeFlow.Domain;
using LifeFlow.Domain.Planning;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Status = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Planning;

public sealed partial class CalendarService(LifeFlowDbContext db, ICurrentUser actor, TimeProvider clock,
    RepeatService repeats, ReminderPlanner reminders, IEnumerable<ICalendarPrayerSource> prayerSources) : ICalendar
{
    private IQueryable<CalendarEvent> Events => db.Set<CalendarEvent>().Where(e => e.UserId == actor.Id && e.DeletedAt == null);

    public async Task<CalendarView> Read(DateOnly from, DateOnly to, Guid? spaceId, bool prayers, CancellationToken ct)
    {
        if (from.Year is < 1900 or > 2200 || to < from || to.DayNumber - from.DayNumber > 93)
            throw new RuleViolation("Choose a calendar range of 94 days or less.");
        var zone = await Zone(ct);
        var firstUtc = Recurrence.At(from, TimeOnly.MinValue, zone);
        var afterUtc = Recurrence.At(to.AddDays(1), TimeOnly.MinValue, zone);

        var calendarEvents = await Events.AsNoTracking().Where(e => e.StartDate <= to && e.EndDate >= from &&
                (spaceId == null || e.SpaceId == spaceId))
            .OrderBy(e => e.StartDate).ThenBy(e => e.StartAt).Take(1000).ToListAsync(ct);
        var tasks = await db.Tasks.AsNoTracking().Where(t => t.UserId == actor.Id && t.DeletedAt == null && t.ArchivedAt == null &&
                (spaceId == null || t.SpaceId == spaceId) && (t.ScheduledDate >= from && t.ScheduledDate <= to ||
                t.ScheduledDate == null && t.StartAt >= firstUtc && t.StartAt < afterUtc ||
                t.ScheduledDate == null && t.StartAt == null && t.DueDate >= from && t.DueDate <= to))
            .OrderBy(t => t.ScheduledDate).ThenBy(t => t.StartAt).Take(1000).ToListAsync(ct);

        var overlaps = FindOverlaps(calendarEvents);
        var entries = calendarEvents.Select(e => View(e) with { Overlap = overlaps.Contains(e.Id) })
            .Concat(tasks.Select(t =>
            {
                var date = t.ScheduledDate ?? (t.StartAt.HasValue ? DateIn(t.StartAt.Value, zone) : t.DueDate!.Value);
                return new CalendarEntry(t.Id, ScheduledKind.Task, t.Title, t.SpaceId, date, date,
                    t.StartAt, t.EndAt, t.Version, Completed: t.Status == Status.Completed);
            }))
            .OrderBy(e => e.Date).ThenBy(e => e.StartsAt).ThenBy(e => e.Id).ToList();

        var prayerSource = prayers ? prayerSources.FirstOrDefault() : null;
        var prayerList = prayerSource is null ? [] : await prayerSource.Read(actor.Id, from, to, ct);
        return new(entries, prayerList);
    }

    public async Task<EventWrite> Event(Guid id, CancellationToken ct)
    {
        var e = await RequireEvent(id, ct);
        return new(e.Title, e.StartDate, e.EndDate, e.StartAt, e.EndAt, e.Notes, e.SpaceId, e.TimeBlock, e.Version);
    }

    public async Task<CalendarEntry> SaveEvent(Guid? id, EventWrite input, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var previous = id is { } eventId ? await RequireEvent(eventId, ct) : null;
        if (previous is not null) CheckVersion(previous.Version, input.Version);
        if (input.SpaceId.HasValue && input.SpaceId != previous?.SpaceId &&
            !await db.Spaces.AnyAsync(s => s.UserId == actor.Id && s.Id == input.SpaceId && s.ArchivedAt == null, ct))
            throw new MissingRecord("Space");

        var zone = await Zone(ct);
        var draft = input.Draft;
        if (input.StartTime.HasValue)
            draft = draft with { StartAt = Recurrence.At(input.StartDate, input.StartTime.Value, zone) };
        if (input.EndTime.HasValue)
            draft = draft with { EndAt = Recurrence.At(input.EndDate ?? input.StartDate, input.EndTime.Value, zone) };

        var now = clock.GetUtcNow();
        var result = previous ?? CalendarEvent.Create(actor.Id, draft, now);
        if (previous is null) db.Add(result);
        else previous.Update(draft, now);
        await reminders.EventChanged(result, ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return View(result);
    }

    public async Task DeleteEvent(Guid id, long version, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var item = await RequireEvent(id, ct);
        CheckVersion(item.Version, version);
        item.Delete(clock.GetUtcNow());
        await reminders.EventChanged(item, ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public async Task Move(ScheduledKind kind, Guid id, DateOnly date, long version, CancellationToken ct)
    {
        CheckDate(date);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var zone = await Zone(ct);
        var now = clock.GetUtcNow();
        if (kind == ScheduledKind.Event)
        {
            var item = await RequireEvent(id, ct);
            CheckVersion(item.Version, version);
            var shift = date.DayNumber - item.StartDate.DayNumber;
            item.Update(item.Draft with { StartDate = date, EndDate = item.EndDate.AddDays(shift),
                StartAt = Recurrence.Shift(item.StartAt, shift, zone), EndAt = Recurrence.Shift(item.EndAt, shift, zone) }, now);
            await reminders.EventChanged(item, ct);
        }
        else
        {
            var item = await RequireTask(id, ct);
            CheckVersion(item.Version, version);
            var draft = RepeatService.TaskTemplate(item);
            var oldDate = draft.ScheduledDate ?? (draft.StartAt.HasValue ? DateIn(draft.StartAt.Value, zone) : draft.DueDate ?? date);
            var shift = date.DayNumber - oldDate.DayNumber;
            item.Update(draft with { ScheduledDate = date, DueDate = draft.DueDate?.AddDays(shift),
                StartAt = Recurrence.Shift(draft.StartAt, shift, zone), EndAt = Recurrence.Shift(draft.EndAt, shift, zone) }, now);
            await reminders.TaskChanged(item, ct);
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public Task<RepeatView?> Repeat(ScheduledKind kind, Guid itemId, CancellationToken ct) =>
        repeats.Read(actor.Id, kind, itemId, ct);

    public Task<RepeatView> SaveRepeat(ScheduledKind kind, Guid itemId, RepeatWrite input, CancellationToken ct) =>
        repeats.Save(actor.Id, kind, itemId, input, ct);

    public Task CancelRepeat(ScheduledKind kind, Guid itemId, CancellationToken ct) =>
        repeats.Stop(actor.Id, kind, itemId, ct);

    private async Task<CalendarEvent> RequireEvent(Guid id, CancellationToken ct) =>
        await Events.SingleOrDefaultAsync(e => e.Id == id, ct) ?? throw new MissingRecord("Event");

    private async Task<TaskItem> RequireTask(Guid id, CancellationToken ct) =>
        await db.Tasks.SingleOrDefaultAsync(t => t.UserId == actor.Id && t.Id == id && t.DeletedAt == null, ct)
            ?? throw new MissingRecord("Task");

    private async Task<TimeZoneInfo> Zone(CancellationToken ct) => TimeZoneInfo.FindSystemTimeZoneById(
        await db.Settings.Where(s => s.UserId == actor.Id).Select(s => s.TimeZone).SingleAsync(ct));

    internal static DateOnly DateIn(DateTimeOffset value, TimeZoneInfo zone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(value, zone).DateTime);

    private static CalendarEntry View(CalendarEvent e) => new(e.Id, ScheduledKind.Event, e.Title, e.SpaceId,
        e.StartDate, e.EndDate, e.StartAt, e.EndAt, e.Version, e.TimeBlock);

    private static void CheckVersion(long current, long? expected)
    {
        if (expected is not > 0) throw new RuleViolation("The current version is required.");
        if (current != expected) throw new VersionConflict();
    }

    private static HashSet<Guid> FindOverlaps(IReadOnlyList<CalendarEvent> events)
    {
        var result = new HashSet<Guid>();
        CalendarEvent? latest = null;
        foreach (var item in events.Where(e => e.StartAt.HasValue && e.EndAt.HasValue).OrderBy(e => e.StartAt))
        {
            if (latest is not null && latest.EndAt > item.StartAt)
            {
                result.Add(latest.Id);
                result.Add(item.Id);
            }
            if (latest is null || latest.EndAt < item.EndAt) latest = item;
        }
        return result;
    }

    private static void CheckDate(DateOnly date)
    {
        if (date.Year is < 1900 or > 2200) throw new RuleViolation("Choose a date between 1900 and 2200.");
    }
}
