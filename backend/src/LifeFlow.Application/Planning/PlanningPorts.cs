namespace LifeFlow.Application.Planning;

public enum ReminderKind { Task, Event, Habit, Islamic, Briefing, Motivation, WeeklyPlanning, Goal, System }

public interface IReminderPlanner
{
    Task Replace(Guid userId, ReminderKind kind, Guid sourceId, Guid? spaceId, string title,
        IReadOnlyList<DateTimeOffset> dueTimes, CancellationToken ct);
}

public sealed record CalendarPrayer(string Name, DateTimeOffset StartsAt);

public interface ICalendarPrayerSource
{
    Task<IReadOnlyList<CalendarPrayer>> Read(Guid userId, DateOnly from, DateOnly to, CancellationToken ct);
}

public interface IRecurringReminderSource
{
    Task RefreshScheduled(CancellationToken ct);
}
