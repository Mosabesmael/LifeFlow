using LifeFlow.Domain.Planning;

namespace LifeFlow.Application.Planning;

public sealed record EventWrite(string Title, DateOnly StartDate, DateOnly? EndDate = null,
    DateTimeOffset? StartAt = null, DateTimeOffset? EndAt = null, string? Notes = null,
    Guid? SpaceId = null, bool TimeBlock = false, long? Version = null, TimeOnly? StartTime = null, TimeOnly? EndTime = null)
{
    public EventDraft Draft => new(Title, StartDate, EndDate, StartAt, EndAt, Notes, SpaceId, TimeBlock);
}

public sealed record CalendarEntry(Guid Id, ScheduledKind Kind, string Title, Guid? SpaceId, DateOnly Date,
    DateOnly EndDate, DateTimeOffset? StartsAt, DateTimeOffset? EndsAt, long Version, bool TimeBlock = false,
    bool Completed = false, bool Overlap = false);

public sealed record CalendarView(IReadOnlyList<CalendarEntry> Entries, IReadOnlyList<CalendarPrayer> Prayers);
public sealed record RepeatWrite(RepeatFrequency Frequency, int Interval = 1, DateOnly? EndsOn = null);
public sealed record RepeatView(Guid SeriesId, RepeatFrequency Frequency, int Interval, DateOnly StartsOn, DateOnly? EndsOn, DateOnly OccurrenceDate);
public sealed record DayPlanView(DateOnly Date, string Intent, IReadOnlyList<Guid> TopTasks);
public sealed record DayPlanWrite(string Intent, IReadOnlyList<Guid> TopTasks);
public sealed record WeekPlanView(DateOnly StartsOn, string Goals, string Plan);
public sealed record WeekPlanWrite(string Goals, string Plan);
public sealed record DailyTemplateWrite(string Name, IReadOnlyList<TemplateBlock> Blocks);
public sealed record DailyTemplateView(Guid Id, string Name, IReadOnlyList<TemplateBlock> Blocks);

public interface ICalendar
{
    Task<CalendarView> Read(DateOnly from, DateOnly to, Guid? spaceId, bool prayers, CancellationToken ct);
    Task<EventWrite> Event(Guid id, CancellationToken ct);
    Task<CalendarEntry> SaveEvent(Guid? id, EventWrite input, CancellationToken ct);
    Task DeleteEvent(Guid id, long version, CancellationToken ct);
    Task Move(ScheduledKind kind, Guid id, DateOnly date, long version, CancellationToken ct);
    Task<RepeatView?> Repeat(ScheduledKind kind, Guid itemId, CancellationToken ct);
    Task<RepeatView> SaveRepeat(ScheduledKind kind, Guid itemId, RepeatWrite input, CancellationToken ct);
    Task CancelRepeat(ScheduledKind kind, Guid itemId, CancellationToken ct);
    Task<DayPlanView> Day(DateOnly date, CancellationToken ct);
    Task<DayPlanView> SaveDay(DateOnly date, DayPlanWrite input, CancellationToken ct);
    Task<WeekPlanView> Week(DateOnly date, CancellationToken ct);
    Task<WeekPlanView> SaveWeek(DateOnly date, WeekPlanWrite input, CancellationToken ct);
    Task<IReadOnlyList<DailyTemplateView>> Templates(CancellationToken ct);
    Task<DailyTemplateView> SaveTemplate(Guid? id, DailyTemplateWrite input, CancellationToken ct);
    Task ApplyTemplate(Guid id, DateOnly date, CancellationToken ct);
    Task DeleteTemplate(Guid id, CancellationToken ct);
}
