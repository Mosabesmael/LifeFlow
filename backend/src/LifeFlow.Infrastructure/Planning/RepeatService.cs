using System.Data;
using System.Text.Json;
using LifeFlow.Application;
using LifeFlow.Application.Planning;
using LifeFlow.Domain;
using LifeFlow.Domain.Planning;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Status = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Planning;

public sealed class RepeatService(LifeFlowDbContext db, TimeProvider clock, ReminderPlanner reminders)
{
    private const int HorizonDays = 42;

    public async Task<RepeatView?> Read(Guid userId, ScheduledKind kind, Guid itemId, CancellationToken ct)
    {
        var link = await Find(userId, kind, itemId, ct);
        if (link is null) return null;
        var series = await Series(userId, link.SeriesId, ct);
        return View(series, link.Date);
    }

    public async Task<RepeatView> Save(Guid userId, ScheduledKind kind, Guid itemId, RepeatWrite input, CancellationToken ct)
    {
        if (!Enum.IsDefined(input.Frequency) || input.Interval is < 1 or > 60 || input.EndsOn?.Year > 2200)
            throw new RuleViolation("Choose a valid repeat frequency and interval.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var zoneId = await db.Settings.Where(s => s.UserId == userId).Select(s => s.TimeZone).SingleAsync(ct);
        var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
        string template;
        DateOnly starts;
        if (kind == ScheduledKind.Task)
        {
            var task = await db.Tasks.SingleOrDefaultAsync(t => t.UserId == userId && t.Id == itemId && t.DeletedAt == null && t.ArchivedAt == null, ct)
                ?? throw new MissingRecord("Task");
            var draft = TaskTemplate(task) with { Status = Status.Todo, ActualDuration = null };
            starts = draft.ScheduledDate ?? (draft.StartAt.HasValue ? CalendarService.DateIn(draft.StartAt.Value, zone) : draft.DueDate)
                ?? throw new RuleViolation("Set a date before repeating this task.");
            if (draft.ScheduledDate is null && draft.StartAt is null) draft = draft with { ScheduledDate = starts };
            template = JsonSerializer.Serialize(draft);
        }
        else
        {
            var item = await db.Set<CalendarEvent>().SingleOrDefaultAsync(e => e.UserId == userId && e.Id == itemId && e.DeletedAt == null, ct)
                ?? throw new MissingRecord("Event");
            starts = item.StartDate;
            template = JsonSerializer.Serialize(item.Draft);
        }

        if (starts.Year is < 1900 or > 2200 || input.EndsOn < starts)
            throw new RuleViolation("The repeat end date cannot precede the first occurrence.");

        var link = await Find(userId, kind, itemId, ct);
        if (link is not null)
        {
            var previous = await Series(userId, link.SeriesId, ct);
            await EndAfter(previous, link.Date, ct);
        }
        var current = new RepeatSeries
        {
            UserId = userId, Kind = kind, StartsOn = starts, EndsOn = input.EndsOn, Interval = input.Interval,
            Frequency = input.Frequency, TimeZone = zoneId, Template = template,
            NextDate = Recurrence.DueDate(starts, input.Frequency, input.Interval, 1)
        };
        db.Add(current);
        if (link is null) db.Add(new RepeatOccurrence { UserId = userId, Kind = kind, ItemId = itemId, SeriesId = current.Id, Date = starts });
        else
        {
            link.SeriesId = current.Id;
            link.Date = starts;
        }

        var today = CalendarService.DateIn(clock.GetUtcNow(), zone);
        var horizon = (starts > today ? starts : today).AddDays(HorizonDays);
        await Generate(current, today, horizon, ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return View(current, starts);
    }

    public async Task Stop(Guid userId, ScheduledKind kind, Guid itemId, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var link = await Find(userId, kind, itemId, ct) ?? throw new MissingRecord("Recurrence");
        var series = await Series(userId, link.SeriesId, ct);
        await EndAfter(series, link.Date, ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public async Task FillHorizon(CancellationToken ct)
    {
        var todayUtc = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        var ceiling = todayUtc.AddDays(HorizonDays + 1);
        var seriesIds = await db.Set<RepeatSeries>().AsNoTracking().Where(s => s.NextDate <= ceiling)
            .OrderBy(s => s.NextDate).ThenBy(s => s.Id).Take(240)
            .Select(s => new { s.Id, s.UserId }).ToListAsync(ct);
        foreach (var candidate in seriesIds)
        {
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var series = await Series(candidate.UserId, candidate.Id, ct);
            var zone = TimeZoneInfo.FindSystemTimeZoneById(series.TimeZone);
            var today = CalendarService.DateIn(clock.GetUtcNow(), zone);
            await Generate(series, today, today.AddDays(HorizonDays), ct);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            db.ChangeTracker.Clear();
        }
    }

    private async Task Generate(RepeatSeries series, DateOnly today, DateOnly horizon, CancellationToken ct)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(series.TimeZone);
        var now = clock.GetUtcNow();
        var task = series.Kind == ScheduledKind.Task ? JsonSerializer.Deserialize<TaskDetails>(series.Template) : null;
        var draft = series.Kind == ScheduledKind.Event ? JsonSerializer.Deserialize<EventDraft>(series.Template) : null;

        while (series.NextDate is { } date && date <= horizon)
        {
            ct.ThrowIfCancellationRequested();
            if (series.EndsOn < date || date.Year > 2200)
            {
                series.NextDate = null;
                break;
            }
            if (date >= today)
            {
                var shift = date.DayNumber - series.StartsOn.DayNumber;
                var id = task is null
                    ? await GenerateEvent(draft!, series.UserId, zone, shift, now, ct)
                    : await GenerateTask(task, series.UserId, zone, shift, now, ct);
                db.Add(new RepeatOccurrence { UserId = series.UserId, Kind = series.Kind, ItemId = id, SeriesId = series.Id, Date = date });
            }
            series.NextIndex++;
            series.NextDate = Recurrence.DueDate(series.StartsOn, series.Frequency, series.Interval, series.NextIndex);
        }

        if (series.NextDate > series.EndsOn || series.NextDate?.Year > 2200) series.NextDate = null;
    }

    private async Task<Guid> GenerateEvent(EventDraft draft, Guid userId, TimeZoneInfo zone, int shift, DateTimeOffset now, CancellationToken ct)
    {
        var start = Recurrence.Shift(draft.StartAt, shift, zone);
        var end = Recurrence.Shift(draft.EndAt, shift, zone);
        if (start.HasValue && end.HasValue && end <= start) end = start + (draft.EndAt - draft.StartAt);
        var item = CalendarEvent.Create(userId, draft with
        {
            StartDate = draft.StartDate.AddDays(shift), EndDate = draft.EndDate?.AddDays(shift),
            StartAt = start, EndAt = end
        }, now);
        db.Add(item);
        await reminders.EventChanged(item, ct);
        return item.Id;
    }

    private async Task<Guid> GenerateTask(TaskDetails template, Guid userId, TimeZoneInfo zone, int shift, DateTimeOffset now, CancellationToken ct)
    {
        var start = Recurrence.Shift(template.StartAt, shift, zone);
        var end = Recurrence.Shift(template.EndAt, shift, zone);
        if (start.HasValue && end.HasValue && end < start) end = start + (template.EndAt - template.StartAt);
        var item = TaskItem.Create(userId, template with
        {
            ScheduledDate = template.ScheduledDate?.AddDays(shift), DueDate = template.DueDate?.AddDays(shift),
            StartAt = start, EndAt = end
        }, now);
        db.Add(item);
        await reminders.TaskChanged(item, ct);
        return item.Id;
    }

    private async Task EndAfter(RepeatSeries series, DateOnly cutoff, CancellationToken ct)
    {
        if (series.EndsOn is null || series.EndsOn > cutoff) series.EndsOn = cutoff;
        series.NextDate = null;
        var future = db.Set<RepeatOccurrence>().Where(o => o.SeriesId == series.Id && o.UserId == series.UserId && o.Date > cutoff)
            .Select(o => o.ItemId);
        var now = clock.GetUtcNow();
        if (series.Kind == ScheduledKind.Task)
        {
            var tasks = await db.Tasks.Where(t => t.UserId == series.UserId && future.Contains(t.Id) &&
                t.DeletedAt == null && t.Status != Status.Completed).ToListAsync(ct);
            foreach (var item in tasks)
            {
                item.SetDeleted(true, now);
                await reminders.TaskChanged(item, ct);
            }
        }
        else
        {
            var events = await db.Set<CalendarEvent>().Where(e => e.UserId == series.UserId && future.Contains(e.Id) && e.DeletedAt == null).ToListAsync(ct);
            foreach (var item in events)
            {
                item.Delete(now);
                await reminders.EventChanged(item, ct);
            }
        }
    }

    private Task<RepeatOccurrence?> Find(Guid user, ScheduledKind kind, Guid id, CancellationToken ct) =>
        db.Set<RepeatOccurrence>().SingleOrDefaultAsync(o => o.UserId == user && o.Kind == kind && o.ItemId == id, ct);

    private Task<RepeatSeries> Series(Guid userId, Guid id, CancellationToken ct) =>
        db.Set<RepeatSeries>().SingleAsync(s => s.UserId == userId && s.Id == id, ct);

    private static RepeatView View(RepeatSeries series, DateOnly date) =>
        new(series.Id, series.Frequency, series.Interval, series.StartsOn, series.EndsOn, date);

    internal static TaskDetails TaskTemplate(TaskItem t) => new(t.Title, t.Description, t.SpaceId, t.ParentTaskId,
        t.Status, t.Priority, t.ScheduledDate, t.StartAt, t.EndAt, t.DueDate, t.EstimatedDuration, t.SortOrder,
        t.ProjectId, t.GoalId, t.ActualDuration);
}
