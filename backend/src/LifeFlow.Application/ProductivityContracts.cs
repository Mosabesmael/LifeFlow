using LifeFlow.Domain;

namespace LifeFlow.Application;

public sealed record HabitWrite(string Title, Guid? SpaceId = null, bool IsReligious = false,
    HabitFrequency Frequency = HabitFrequency.Daily, DayOfWeek[]? Weekdays = null,
    HabitMeasure Measure = HabitMeasure.YesNo, int Target = 1, TimeOnly? ReminderTime = null, long? Version = null);
public sealed record HabitStateWrite(bool IsPaused, bool IsArchived, long Version);
public sealed record HabitLogWrite(int? Value, bool IsRest = false);
public sealed record HabitView(Guid Id, string Title, Guid? SpaceId, bool IsReligious, HabitFrequency Frequency,
    DayOfWeek[] Weekdays, HabitMeasure Measure, int Target, TimeOnly? ReminderTime, bool IsPaused,
    bool IsArchived, DateOnly CreatedOn, long Version);
public sealed record HabitDay(DateOnly Date, bool IsScheduled, bool IsRest, int? Value, int? Target, bool Completed,
    HabitMeasure? Measure);
public sealed record HabitHistory(DateOnly From, DateOnly To, int Expected, int Completed, int RestDays,
    IReadOnlyList<HabitDay> Days);
public sealed record HabitList(DateOnly Today, IReadOnlyList<HabitView> Items);

public sealed record FocusStart(FocusKind Kind, int? DurationSeconds, Guid? TaskId = null);
public sealed record FocusChange(FocusAction Action, long Version);
public sealed record FocusView(Guid Id, Guid? TaskId, Guid? SpaceId, FocusKind Kind, FocusStatus Status,
    int? DurationSeconds, long ElapsedMilliseconds, DateTimeOffset StartedAt, DateTimeOffset? EndedAt, long Version);
public sealed record FocusBoard(FocusView? Active, IReadOnlyList<FocusView> History, int CompletedSinceLongBreak);

public sealed record ProjectWrite(string Title, string? Description = null, Guid? SpaceId = null,
    Guid? GoalId = null, DateOnly? StartDate = null, DateOnly? TargetDate = null,
    GrowthStatus Status = GrowthStatus.Planned, long? Version = null);
public sealed record GrowthArchive(bool Archived, long Version);
public sealed record ProjectView(Guid Id, string Title, string? Description, Guid? SpaceId, Guid? GoalId,
    DateOnly? StartDate, DateOnly? TargetDate, GrowthStatus Status, int Progress, int TaskCount,
    int CompletedTasks, bool IsArchived, long Version);

public sealed record GoalWrite(string Title, string? Description = null, string? Category = null,
    string? Reflection = null, Guid? SpaceId = null, DateOnly? TargetDate = null, GrowthStatus Status = GrowthStatus.Planned,
    GoalProgressMode ProgressMode = GoalProgressMode.Manual, int ManualProgress = 0, long? Version = null);
public sealed record GoalView(Guid Id, string Title, string? Description, string? Category, string? Reflection,
    Guid? SpaceId, DateOnly? TargetDate, GrowthStatus Status, GoalProgressMode ProgressMode, int ManualProgress, int Progress,
    bool HasCover, bool IsArchived, long Version, IReadOnlyList<MilestoneView> Milestones, IReadOnlyList<Guid> ProjectIds);
public sealed record GoalCoverWrite(string ContentType, string Base64);
public sealed record MilestoneWrite(string Title, DateOnly? TargetDate = null, bool Completed = false, long? Version = null);
public sealed record MilestoneView(Guid Id, string Title, DateOnly? TargetDate, bool Completed, long Version);

public sealed record ActivityDay(DateOnly Date, int CompletedTasks, long FocusMilliseconds, int CompletedHabits);
public sealed record SpaceTime(Guid? SpaceId, string? SpaceName, long FocusMilliseconds);
public sealed record ProductivityAnalytics(DateOnly From, DateOnly To, int CompletedTasks, int PendingTasks, int OverdueTasks,
    int CompletionRate, int ScheduledTasks, long FocusMilliseconds, IReadOnlyList<ActivityDay> Activity,
    IReadOnlyList<SpaceTime> Spaces, IReadOnlyList<GoalView> Goals);
public sealed record ReviewWrite(string? Accomplishments, string? Learned, string? Improvements, string? Priorities, long? Version);
public sealed record ReviewView(ReviewPeriod Period, DateOnly From, DateOnly To, string? Accomplishments, string? Learned,
    string? Improvements, string? Priorities, long? Version, int CompletedGoals, int UnfinishedTasks, long FocusMilliseconds);
public sealed record MotivationMessage(string Id, string Category, string En, string Ar, bool Favorite = false);
public sealed record MotivationBoard(MotivationMessage Today, IReadOnlyList<MotivationMessage> Favorites);
public sealed record MotivationFavoriteWrite(bool Favorite);

public interface IProductivityService
{
    Task<HabitList> Habits(bool archived, CancellationToken ct);
    Task<HabitView> SaveHabit(Guid? id, HabitWrite input, CancellationToken ct);
    Task<HabitView> ChangeHabit(Guid id, HabitStateWrite input, CancellationToken ct);
    Task<HabitHistory> HabitHistory(Guid id, DateOnly? from, DateOnly? to, CancellationToken ct);
    Task<HabitDay> LogHabit(Guid id, DateOnly date, HabitLogWrite input, CancellationToken ct);
    Task DeleteHabitLog(Guid id, DateOnly date, CancellationToken ct);
    Task<FocusBoard> Focus(CancellationToken ct);
    Task<FocusView> StartFocus(FocusStart input, CancellationToken ct);
    Task<FocusView> ChangeFocus(Guid id, FocusChange input, CancellationToken ct);
    Task<IReadOnlyList<ProjectView>> Projects(bool archived, CancellationToken ct);
    Task<ProjectView> SaveProject(Guid? id, ProjectWrite input, CancellationToken ct);
    Task<ProjectView> ArchiveProject(Guid id, GrowthArchive input, CancellationToken ct);
    Task<IReadOnlyList<GoalView>> Goals(bool archived, CancellationToken ct);
    Task<GoalView> SaveGoal(Guid? id, GoalWrite input, CancellationToken ct);
    Task<GoalView> ArchiveGoal(Guid id, GrowthArchive input, CancellationToken ct);
    Task<MilestoneView> SaveMilestone(Guid goalId, Guid? id, MilestoneWrite input, CancellationToken ct);
    Task DeleteMilestone(Guid goalId, Guid id, long version, CancellationToken ct);
    Task<GoalCoverWrite> GetCover(Guid goalId, CancellationToken ct);
    Task SaveCover(Guid goalId, GoalCoverWrite input, CancellationToken ct);
    Task DeleteCover(Guid goalId, CancellationToken ct);
    Task<ProductivityAnalytics> Analytics(DateOnly? from, DateOnly? to, CancellationToken ct);
    Task<ReviewView> Review(ReviewPeriod period, DateOnly? date, CancellationToken ct);
    Task<ReviewView> SaveReview(ReviewPeriod period, DateOnly date, ReviewWrite input, CancellationToken ct);
    Task<MotivationBoard> Motivation(CancellationToken ct);
    Task<MotivationMessage> Favorite(string id, bool favorite, CancellationToken ct);
}
