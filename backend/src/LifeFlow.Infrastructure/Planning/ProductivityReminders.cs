using System.Data;
using LifeFlow.Application.Planning;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Planning;

public sealed class ProductivityReminders(LifeFlowDbContext db, TimeProvider clock, ReminderPlanner reminders) : IRecurringReminderSource
{
    public async Task Habit(ProductivityHabit habit, ProductivityHabitSchedule schedule, TimeZoneInfo zone, CancellationToken ct)
    {
        var today = CalendarService.DateIn(clock.GetUtcNow(), zone);
        var due = schedule.ReminderTime is { } time && !habit.IsPaused && habit.ArchivedAt is null
            ? Enumerable.Range(0, 14).Select(today.AddDays).Where(schedule.OccursOn).Select(date => Recurrence.At(date, time, zone)).ToArray()
            : [];
        var kind = habit.IsReligious ? ReminderKind.Islamic : ReminderKind.Habit;
        await reminders.Replace(habit.UserId, habit.IsReligious ? ReminderKind.Habit : ReminderKind.Islamic,
            habit.Id, habit.SpaceId, habit.Title, [], ct);
        await reminders.Replace(habit.UserId, kind, habit.Id, habit.SpaceId, habit.Title, due, ct);
    }

    public async Task Goal(ProductivityGoal goal, CancellationToken ct)
    {
        var due = goal.ArchivedAt is null && goal.Status != GrowthStatus.Completed
            ? await reminders.TargetTime(goal.UserId, null, goal.TargetDate, ct) : null;
        await reminders.Replace(goal.UserId, ReminderKind.Goal, goal.Id, goal.SpaceId, goal.Title, due is { } time ? [time] : [], ct);
    }

    public async Task RefreshScheduled(CancellationToken ct)
    {
        Guid? after = null;
        while (true)
        {
            var ids = await db.Set<ProductivityHabit>().AsNoTracking().Where(h => h.ArchivedAt == null && !h.IsPaused &&
                    (after == null || h.Id.CompareTo(after.Value) > 0))
                .OrderBy(h => h.Id).Select(h => new { h.Id, h.UserId }).Take(100).ToListAsync(ct);
            if (ids.Count == 0) break;
            foreach (var id in ids)
            {
                await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
                var habit = await db.Set<ProductivityHabit>().AsNoTracking().SingleAsync(h => h.Id == id.Id && h.UserId == id.UserId, ct);
                var settings = await db.Settings.AsNoTracking().SingleAsync(s => s.UserId == id.UserId, ct);
                var zone = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZone);
                var date = CalendarService.DateIn(clock.GetUtcNow(), zone);
                var schedule = await db.Set<ProductivityHabitSchedule>().AsNoTracking().Where(s => s.UserId == id.UserId &&
                        s.HabitId == id.Id && s.StartOn <= date)
                    .OrderByDescending(s => s.StartOn).FirstOrDefaultAsync(ct);
                if (schedule is not null) await Habit(habit, schedule, zone, ct);
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                db.ChangeTracker.Clear();
            }
            after = ids[^1].Id;
        }
    }
}
