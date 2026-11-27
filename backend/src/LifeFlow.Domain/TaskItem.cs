namespace LifeFlow.Domain;

public enum TaskStatus { Todo, InProgress, Completed, Cancelled }
public enum TaskPriority { None, Low, Medium, High, Urgent }

public sealed record TaskDetails(
    string Title,
    string? Description = null,
    Guid? SpaceId = null,
    Guid? ParentTaskId = null,
    TaskStatus Status = TaskStatus.Todo,
    TaskPriority Priority = TaskPriority.None,
    DateOnly? ScheduledDate = null,
    DateTimeOffset? StartAt = null,
    DateTimeOffset? EndAt = null,
    DateOnly? DueDate = null,
    int? EstimatedDuration = null,
    int SortOrder = 0,
    Guid? ProjectId = null,
    Guid? GoalId = null,
    int? ActualDuration = null);

public sealed class TaskItem
{
    private TaskItem() { }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public Guid? SpaceId { get; private set; }
    public Guid? ParentTaskId { get; private set; }
    public Guid? ProjectId { get; private set; }
    public Guid? GoalId { get; private set; }
    public string Title { get; private set; } = null!;
    public string? Description { get; private set; }
    public TaskStatus Status { get; private set; }
    public TaskPriority Priority { get; private set; }
    public DateOnly? ScheduledDate { get; private set; }
    public DateTimeOffset? StartAt { get; private set; }
    public DateTimeOffset? EndAt { get; private set; }
    public DateOnly? DueDate { get; private set; }
    public int? EstimatedDuration { get; private set; }
    public int? ActualDuration { get; private set; }
    public int SortOrder { get; private set; }
    public long Version { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public DateTimeOffset? CompletedAt { get; private set; }
    public DateTimeOffset? DeletedAt { get; private set; }
    public DateTimeOffset? ArchivedAt { get; private set; }

    public static TaskItem Create(Guid userId, TaskDetails details, DateTimeOffset now, Guid? id = null)
    {
        var task = new TaskItem { Id = id ?? Guid.CreateVersion7(), UserId = userId, CreatedAt = now.ToUniversalTime() };
        task.Update(details, now);
        return task;
    }

    public void Update(TaskDetails details, DateTimeOffset now)
    {
        if (DeletedAt.HasValue) throw new RuleViolation("Restore the task before editing it.");
        var title = details.Title?.Trim();
        if (string.IsNullOrEmpty(title) || title.Length > 200)
            throw new RuleViolation("Task title must contain 1 to 200 characters.");
        if (details.Description?.Length > 4000)
            throw new RuleViolation("Task description cannot exceed 4000 characters.");
        if (details.EndAt < details.StartAt)
            throw new RuleViolation("End time cannot be before start time.");
        if (details.EstimatedDuration is <= 0 or > 10080)
            throw new RuleViolation("Estimated duration must be between 1 and 10080 minutes.");
        if (details.ActualDuration is <= 0 or > 10080)
            throw new RuleViolation("Actual duration must be between 1 and 10080 minutes.");
        if (!Enum.IsDefined(details.Status) || !Enum.IsDefined(details.Priority))
            throw new RuleViolation("Choose a valid task status and priority.");
        if (details.ParentTaskId == Id)
            throw new RuleViolation("A task cannot be its own parent.");

        Title = title;
        Description = string.IsNullOrWhiteSpace(details.Description) ? null : details.Description.Trim();
        SpaceId = details.SpaceId;
        ParentTaskId = details.ParentTaskId;
        ProjectId = details.ProjectId;
        GoalId = details.GoalId;
        Status = details.Status;
        Priority = details.Priority;
        ScheduledDate = details.ScheduledDate;
        StartAt = details.StartAt?.ToUniversalTime();
        EndAt = details.EndAt?.ToUniversalTime();
        DueDate = details.DueDate;
        EstimatedDuration = details.EstimatedDuration;
        ActualDuration = details.ActualDuration;
        SortOrder = details.SortOrder;
        CompletedAt = Status == TaskStatus.Completed ? CompletedAt ?? now.ToUniversalTime() : null;
        Touch(now);
    }

    public void SetDeleted(bool deleted, DateTimeOffset now)
    {
        if (DeletedAt.HasValue == deleted) return;
        DeletedAt = deleted ? now.ToUniversalTime() : null;
        Touch(now);
    }

    public void SetArchived(bool archived, DateTimeOffset now)
    {
        if (DeletedAt.HasValue) throw new RuleViolation("Restore the task before archiving it.");
        if (ArchivedAt.HasValue == archived) return;
        ArchivedAt = archived ? now.ToUniversalTime() : null;
        Touch(now);
    }

    public void Touch(DateTimeOffset now)
    {
        UpdatedAt = now.ToUniversalTime();
        Version++;
    }
}
