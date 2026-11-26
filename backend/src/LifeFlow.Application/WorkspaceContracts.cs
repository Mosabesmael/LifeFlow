using LifeFlow.Domain;
using TaskStatus = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Application;

public sealed class MissingRecord(string resource) : Exception($"{resource} was not found.");
public sealed class VersionConflict() : Exception("The record changed. Reload it and try again.");

public interface ICurrentUser
{
    Guid Id { get; }
    Guid SessionId { get; }
}

public sealed record Page<T>(IReadOnlyList<T> Items, int PageNumber, int PageSize, int Total);
public sealed record TaskQuery(string? View, Guid? SpaceId, Guid? ParentTaskId, string? Search, string? Sort,
    TaskStatus? Status, TaskPriority? Priority, int Page = 1, int PageSize = 30, Guid? ProjectId = null, Guid? GoalId = null);
public sealed record TaskView(Guid Id, Guid? SpaceId, Guid? ParentTaskId, string Title, string? Description,
    TaskStatus Status, TaskPriority Priority, DateOnly? ScheduledDate, DateTimeOffset? StartAt, DateTimeOffset? EndAt,
    DateOnly? DueDate, int? EstimatedDuration, int SortOrder, long Version, DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt, DateTimeOffset? CompletedAt, DateTimeOffset? DeletedAt, DateTimeOffset? ArchivedAt,
    Guid? ProjectId = null, Guid? GoalId = null, int? ActualDuration = null);
public sealed record SpaceView(Guid Id, string Name, string Icon, string Color, Guid? ParentId, int SortOrder,
    bool IsBuiltIn, long Version, DateTimeOffset? ArchivedAt);
public sealed record TaskWrite(string Title, string? Description, Guid? SpaceId, Guid? ParentTaskId,
    TaskStatus Status = TaskStatus.Todo, TaskPriority Priority = TaskPriority.None,
    DateOnly? ScheduledDate = null, DateTimeOffset? StartAt = null, DateTimeOffset? EndAt = null,
    DateOnly? DueDate = null, int? EstimatedDuration = null, int SortOrder = 0, long? Version = null,
    Guid? ProjectId = null, Guid? GoalId = null, int? ActualDuration = null)
{
    public TaskDetails Details => new(Title, Description, SpaceId, ParentTaskId, Status, Priority,
        ScheduledDate, StartAt, EndAt, DueDate, EstimatedDuration, SortOrder, ProjectId, GoalId, ActualDuration);
}
public sealed record SpaceWrite(string Name, string Icon = "folder", string Color = "#174C43",
    Guid? ParentId = null, int SortOrder = 0, long? Version = null)
{
    public SpaceDetails Details => new(Name, Icon, Color, ParentId, SortOrder);
}

public interface IWorkspaceStore
{
    Task<Page<TaskView>> ListTasks(Guid userId, TaskQuery query, LocalDay today, DateTimeOffset now, CancellationToken ct);
    Task<Page<SpaceView>> ListSpaces(Guid userId, bool archived, int page, int pageSize, CancellationToken ct);
    Task<IReadOnlyList<LifeSpace>> LoadSpaces(Guid userId, CancellationToken ct);
    Task<LifeSpace?> FindSpace(Guid userId, Guid id, CancellationToken ct);
    Task<TaskItem?> FindTask(Guid userId, Guid id, CancellationToken ct);
    Task<string> GetTimeZone(Guid userId, CancellationToken ct);
    Task<bool> HasProject(Guid userId, Guid id, CancellationToken ct);
    Task<bool> HasGoal(Guid userId, Guid id, CancellationToken ct);
    void Add(LifeSpace space);
    void Add(TaskItem task);
    Task<T> Write<T>(Func<Task<T>> change, CancellationToken ct);
}
