using LifeFlow.Application;
using LifeFlow.Domain;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Persistence;

public sealed partial class ProductivityService
{
    private IQueryable<ProductivityHabit> OwnedHabits => db.Set<ProductivityHabit>().Where(h => h.UserId == Owner);
    private IQueryable<ProductivityHabitSchedule> OwnedSchedules => db.Set<ProductivityHabitSchedule>().Where(s => s.UserId == Owner);
    private IQueryable<ProductivityHabitLog> OwnedLogs => db.Set<ProductivityHabitLog>().Where(l => l.UserId == Owner);

    public async Task<HabitList> Habits(bool archived, CancellationToken ct)
    {
        var habits = await OwnedHabits.AsNoTracking().Where(h => (h.ArchivedAt != null) == archived)
            .OrderBy(h => h.Title).ThenBy(h => h.Id).ToArrayAsync(ct);
        var ids = habits.Select(h => h.Id).ToArray();
        var schedules = await OwnedSchedules.AsNoTracking().Where(s => ids.Contains(s.HabitId))
            .GroupBy(s => s.HabitId).Select(group => group.OrderByDescending(s => s.StartOn).First()).ToArrayAsync(ct);
        var byHabit = schedules.ToDictionary(s => s.HabitId);
        return new(await Today(ct), habits.Select(h => Habit(h, byHabit[h.Id])).ToArray());
    }

    public async Task<HabitView> SaveHabit(Guid? id, HabitWrite input, CancellationToken ct)
    {
        var date = await Today(ct);
        return await SerialWrite(async () =>
        {
            var habit = id is { } habitId
                ? await FindHabit(habitId, ct)
                : new ProductivityHabit(Owner, input.Title, input.SpaceId, input.IsReligious, date);
            await ValidateSpace(input.SpaceId, id.HasValue ? habit.SpaceId : null, ct);
            if (id.HasValue)
            {
                CheckVersion(input.Version, habit.Version);
                habit.Update(input.Title, input.SpaceId, input.IsReligious);
            }
            else
            {
                db.Add(habit);
            }

            var previous = id.HasValue ? await Schedule(habit.Id, date, ct) : null;
            var schedule = new ProductivityHabitSchedule(Owner, habit.Id, date, input.Frequency, input.Weekdays,
                input.Measure, input.Target, input.ReminderTime, !habit.IsPaused && habit.ArchivedAt == null);
            if (previous is null || previous.Frequency != schedule.Frequency || previous.WeekdayMask != schedule.WeekdayMask ||
                previous.Measure != schedule.Measure || previous.Target != schedule.Target ||
                previous.ReminderTime != schedule.ReminderTime || previous.IsActive != schedule.IsActive)
            {
                if (previous?.StartOn == date)
                    previous.Configure(schedule.Frequency, schedule.GetWeekdays(), schedule.Measure, schedule.Target,
                        schedule.ReminderTime, schedule.IsActive);
                else
                    db.Add(schedule);
            }

            await reminders.Habit(habit, schedule, await Zone(ct), ct);
            return Habit(habit, schedule);
        }, ct);
    }

    public async Task<HabitView> ChangeHabit(Guid id, HabitStateWrite input, CancellationToken ct)
    {
        var date = await Today(ct);
        return await SerialWrite(async () =>
        {
            var habit = await FindHabit(id, ct);
            CheckVersion(input.Version, habit.Version);
            var previous = await Schedule(id, date, ct) ?? throw new MissingRecord("Habit schedule");
            habit.SetState(input.IsPaused, input.IsArchived, Now);
            var active = !input.IsPaused && !input.IsArchived;
            if (active == previous.IsActive)
            {
                await reminders.Habit(habit, previous, await Zone(ct), ct);
                return Habit(habit, previous);
            }
            if (previous.StartOn == date)
            {
                previous.Configure(previous.Frequency, previous.GetWeekdays(), previous.Measure, previous.Target,
                    previous.ReminderTime, active);
                await reminders.Habit(habit, previous, await Zone(ct), ct);
                return Habit(habit, previous);
            }
            var schedule = new ProductivityHabitSchedule(Owner, id, date, previous.Frequency, previous.GetWeekdays(),
                previous.Measure, previous.Target, previous.ReminderTime, active);
            db.Add(schedule);
            await reminders.Habit(habit, schedule, await Zone(ct), ct);
            return Habit(habit, schedule);
        }, ct);
    }

    public async Task<HabitHistory> HabitHistory(Guid id, DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        await FindHabit(id, ct);
        var (start, end) = Range(from, to, await Today(ct), 28);
        var schedules = await OwnedSchedules.AsNoTracking().Where(s => s.HabitId == id && s.StartOn <= end)
            .OrderByDescending(s => s.StartOn).ToArrayAsync(ct);
        var logs = await OwnedLogs.AsNoTracking().Where(l => l.HabitId == id && l.Date >= start && l.Date <= end)
            .ToDictionaryAsync(l => l.Date, ct);
        var days = Enumerable.Range(start.DayNumber, end.DayNumber - start.DayNumber + 1).Select(number =>
        {
            var date = DateOnly.FromDayNumber(number);
            return Day(date, schedules.FirstOrDefault(s => s.StartOn <= date), logs.GetValueOrDefault(date));
        }).ToArray();
        return new(start, end, days.Count(d => d.IsScheduled && !d.IsRest), days.Count(d => d.Completed),
            days.Count(d => d.IsRest), days);
    }

    public async Task<HabitDay> LogHabit(Guid id, DateOnly date, HabitLogWrite input, CancellationToken ct)
    {
        if (date > await Today(ct)) throw new RuleViolation("A habit can only be logged today or in the past.");
        return await SerialWrite(async () =>
        {
            await FindHabit(id, ct);
            var log = await OwnedLogs.SingleOrDefaultAsync(l => l.HabitId == id && l.Date == date, ct);
            var schedule = await Schedule(id, date, ct);
            if (schedule is null || (!schedule.OccursOn(date) && log is null))
                throw new RuleViolation("This habit has no occurrence on the selected date.");
            if (!input.IsRest && ((schedule.Measure == HabitMeasure.YesNo && input.Value is not (0 or 1)) ||
                (schedule.Measure == HabitMeasure.Duration && input.Value > 1440)))
                throw new RuleViolation("Enter a valid value for the habit measure.");

            if (log is null)
            {
                log = new(Owner, id, date, input.Value, input.IsRest, Now);
                db.Add(log);
            }
            else
            {
                log.Correct(input.Value, input.IsRest, Now);
            }
            return Day(date, schedule, log);
        }, ct);
    }

    public async Task DeleteHabitLog(Guid id, DateOnly date, CancellationToken ct)
    {
        await FindHabit(id, ct);
        var log = await OwnedLogs.SingleOrDefaultAsync(l => l.HabitId == id && l.Date == date, ct);
        if (log is null) return;
        db.Remove(log);
        await db.SaveChangesAsync(ct);
    }

    private async Task<ProductivityHabit> FindHabit(Guid id, CancellationToken ct) =>
        await OwnedHabits.SingleOrDefaultAsync(h => h.Id == id, ct) ?? throw new MissingRecord("Habit");

    private Task<ProductivityHabitSchedule?> Schedule(Guid id, DateOnly date, CancellationToken ct) =>
        OwnedSchedules.Where(s => s.HabitId == id && s.StartOn <= date)
            .OrderByDescending(s => s.StartOn).FirstOrDefaultAsync(ct);

    private static HabitView Habit(ProductivityHabit habit, ProductivityHabitSchedule schedule) =>
        new(habit.Id, habit.Title, habit.SpaceId, habit.IsReligious, schedule.Frequency, schedule.GetWeekdays(),
            schedule.Measure, schedule.Target, schedule.ReminderTime, habit.IsPaused, habit.ArchivedAt.HasValue,
            habit.CreatedOn, habit.Version);

    private static HabitDay Day(DateOnly date, ProductivityHabitSchedule? schedule, ProductivityHabitLog? log) =>
        new(date, schedule?.OccursOn(date) == true, log?.IsRest == true, log?.Value, schedule?.Target,
            schedule is not null && log?.Reached(schedule.Target) == true, schedule?.Measure);
}
