using LifeFlow.Application.Planning;
using LifeFlow.Domain;
using LifeFlow.Domain.Planning;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Status = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Planning;

public sealed class ReminderPlanner(LifeFlowDbContext db, TimeProvider clock) : IReminderPlanner
{
    public async Task Replace(Guid userId, ReminderKind kind, Guid sourceId, Guid? spaceId, string title,
        IReadOnlyList<DateTimeOffset> dueTimes, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var desired = dueTimes.Select(t => t.ToUniversalTime()).Where(t => t > now).Distinct().ToHashSet();
        var rows = await ForSource(userId, kind, sourceId).Where(r => r.State != ReminderState.Cancelled &&
            (r.State == ReminderState.Scheduled || r.DueAt > now)).ToListAsync(ct);
        rows.AddRange(db.Set<ReminderRow>().Local.Where(r => r.UserId == userId && r.Kind == kind &&
            r.SourceId == sourceId && r.State != ReminderState.Cancelled && !rows.Contains(r)));

        foreach (var row in rows.Where(row => row.State != ReminderState.Cancelled))
        {
            if (desired.Remove(row.DueAt))
            {
                if (row.Automatic && row.State == ReminderState.Scheduled)
                {
                    row.Title = title;
                    row.SpaceId = spaceId;
                }
            }
            else if (row.Automatic && row.State == ReminderState.Scheduled && row.DueAt > now)
                row.State = ReminderState.Cancelled;
        }

        foreach (var due in desired)
        {
            db.Add(new ReminderRow { UserId = userId, Kind = kind, SourceId = sourceId,
                SpaceId = spaceId, Title = title, DueAt = due, AvailableAt = due, Automatic = true });
        }
    }

    public async Task TaskChanged(TaskItem task, CancellationToken ct)
    {
        if (task.DeletedAt.HasValue || task.ArchivedAt.HasValue || task.Status is Status.Completed or Status.Cancelled)
        {
            await CancelSource(task.UserId, ReminderKind.Task, task.Id, ct);
            return;
        }
        if (task.DueDate is null && task.EndAt is null && task.StartAt is null)
        {
            await UpdateSource(task.UserId, ReminderKind.Task, task.Id, task.SpaceId, task.Title, null, [], ct);
            return;
        }
        var due = await TargetTime(task.UserId, task.EndAt ?? task.StartAt, task.DueDate, ct);
        DateTimeOffset[] offsets = due is null ? []
            : task.EndAt.HasValue || task.StartAt.HasValue ? [due.Value.AddDays(-1), due.Value.AddHours(-1)] : [due.Value];
        await UpdateSource(task.UserId, ReminderKind.Task, task.Id, task.SpaceId, task.Title, due, offsets, ct);
    }

    public async Task EventChanged(CalendarEvent item, CancellationToken ct)
    {
        if (item.DeletedAt.HasValue)
        {
            await CancelSource(item.UserId, ReminderKind.Event, item.Id, ct);
            return;
        }
        var due = await TargetTime(item.UserId, item.StartAt, item.StartDate, ct);
        var offsets = item.StartAt.HasValue ? new[] { item.StartAt.Value.AddHours(-1) } : Array.Empty<DateTimeOffset>();
        await UpdateSource(item.UserId, ReminderKind.Event, item.Id, item.SpaceId, item.Title, due, offsets, ct);
    }

    public async Task<DateTimeOffset?> TargetTime(Guid userId, DateTimeOffset? instant, DateOnly? date, CancellationToken ct)
    {
        if (instant.HasValue || !date.HasValue) return instant;
        var zoneName = await db.Settings.Where(s => s.UserId == userId).Select(s => s.TimeZone).SingleAsync(ct);
        var time = (await db.Set<ReminderSettingsRow>().FindAsync([userId], ct))?.DateOnlyTime ?? new TimeOnly(9, 0);
        return Recurrence.At(date.Value, time, TimeZoneInfo.FindSystemTimeZoneById(zoneName));
    }

    private async Task UpdateSource(Guid user, ReminderKind kind, Guid source, Guid? space, string title,
        DateTimeOffset? baseTime, IReadOnlyList<DateTimeOffset> automatic, CancellationToken ct)
    {
        var rows = await ForSource(user, kind, source).Where(r => r.State == ReminderState.Scheduled && !r.Automatic).ToListAsync(ct);
        var now = clock.GetUtcNow();
        var occupied = new HashSet<DateTimeOffset>();
        occupied.UnionWith(automatic);

        foreach (var row in rows.OrderBy(r => r.Id))
        {
            row.Title = title;
            row.SpaceId = space;
            if (row.OffsetMinutes is not { } offset)
            {
                occupied.Add(row.DueAt);
                continue;
            }
            var target = baseTime?.AddMinutes(-offset);
            if (target is null || target <= now || (target != row.DueAt && !occupied.Add(target.Value)))
            {
                row.State = ReminderState.Cancelled;
                continue;
            }
            if (target != row.DueAt) row.AvailableAt = row.DueAt = target.Value;
        }
        await Replace(user, kind, source, space, title, automatic, ct);
    }

    private async Task CancelSource(Guid user, ReminderKind kind, Guid source, CancellationToken ct)
    {
        var rows = await ForSource(user, kind, source).Where(r => r.State == ReminderState.Scheduled).ToListAsync(ct);
        foreach (var row in rows) row.State = ReminderState.Cancelled;
    }

    private IQueryable<ReminderRow> ForSource(Guid user, ReminderKind kind, Guid source) => db.Set<ReminderRow>()
        .Where(r => r.UserId == user && r.Kind == kind && r.SourceId == source);
}
