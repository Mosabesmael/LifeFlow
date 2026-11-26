namespace LifeFlow.Domain;

public enum GrowthStatus { Planned, Active, Completed, OnHold }
public enum GoalProgressMode { Manual, Milestones, Tasks }

public sealed class ProductivityGoal
{
    private ProductivityGoal() { }

    public ProductivityGoal(Guid userId)
    {
        UserId = userId;
        Id = Guid.CreateVersion7();
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string Title { get; private set; } = null!;
    public string? Description { get; private set; }
    public string? Category { get; private set; }
    public string? Reflection { get; private set; }
    public Guid? SpaceId { get; private set; }
    public DateOnly? TargetDate { get; private set; }
    public GrowthStatus Status { get; private set; }
    public GoalProgressMode ProgressMode { get; private set; }
    public int ManualProgress { get; private set; }
    public DateTimeOffset? CompletedAt { get; private set; }
    public DateTimeOffset? ArchivedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public long Version { get; private set; }

    public void Update(string title, string? description, string? category, string? reflection, Guid? spaceId,
        DateOnly? targetDate, GrowthStatus status, GoalProgressMode progressMode, int progress, DateTimeOffset now)
    {
        if (!Enum.IsDefined(status) || !Enum.IsDefined(progressMode) || progress is < 0 or > 100)
            throw new RuleViolation("Choose a valid goal status and progress.");
        Title = ProductivityText.Required(title, 160);
        Description = ProductivityText.Optional(description, 4000);
        Category = ProductivityText.Optional(category, 80);
        Reflection = ProductivityText.Optional(reflection, 4000);
        SpaceId = spaceId;
        TargetDate = targetDate;
        Status = status;
        ProgressMode = progressMode;
        ManualProgress = progress;
        CompletedAt = status == GrowthStatus.Completed ? CompletedAt ?? now : null;
        UpdatedAt = now;
        Version++;
    }

    public void Archive(bool archive, DateTimeOffset now)
    {
        ArchivedAt = archive ? ArchivedAt ?? now : null;
        UpdatedAt = now;
        Version++;
    }
}

public sealed class ProductivityProject
{
    private ProductivityProject() { }

    public ProductivityProject(Guid userId)
    {
        UserId = userId;
        Id = Guid.CreateVersion7();
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public Guid? GoalId { get; private set; }
    public string Title { get; private set; } = null!;
    public string? Description { get; private set; }
    public Guid? SpaceId { get; private set; }
    public DateOnly? StartDate { get; private set; }
    public DateOnly? TargetDate { get; private set; }
    public GrowthStatus Status { get; private set; }
    public DateTimeOffset? ArchivedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public long Version { get; private set; }

    public void Update(string title, string? description, Guid? spaceId, Guid? goalId, DateOnly? startDate,
        DateOnly? targetDate, GrowthStatus status, DateTimeOffset now)
    {
        if (!Enum.IsDefined(status) || targetDate < startDate)
            throw new RuleViolation("Choose a valid project status and date range.");
        Title = ProductivityText.Required(title, 160);
        Description = ProductivityText.Optional(description, 4000);
        SpaceId = spaceId;
        GoalId = goalId;
        StartDate = startDate;
        TargetDate = targetDate;
        Status = status;
        UpdatedAt = now;
        Version++;
    }

    public void Archive(bool archive, DateTimeOffset now)
    {
        ArchivedAt = archive ? ArchivedAt ?? now : null;
        UpdatedAt = now;
        Version++;
    }
}

public sealed class ProductivityMilestone
{
    private ProductivityMilestone() { }

    public ProductivityMilestone(Guid userId, Guid goalId)
    {
        Id = Guid.CreateVersion7();
        UserId = userId;
        GoalId = goalId;
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public Guid GoalId { get; private set; }
    public string Title { get; private set; } = null!;
    public DateOnly? TargetDate { get; private set; }
    public bool Completed { get; private set; }
    public long Version { get; private set; }

    public void Update(string title, DateOnly? targetDate, bool completed)
    {
        Title = ProductivityText.Required(title, 160);
        TargetDate = targetDate;
        Completed = completed;
        Version++;
    }
}

public sealed class ProductivityGoalCover
{
    private ProductivityGoalCover() { }

    public ProductivityGoalCover(Guid userId, Guid goalId)
    {
        UserId = userId;
        GoalId = goalId;
    }

    public Guid UserId { get; private set; }
    public Guid GoalId { get; private set; }
    public string ContentType { get; private set; } = null!;
    public byte[] Content { get; private set; } = [];

    public void Update(string contentType, byte[] content)
    {
        ContentType = contentType;
        Content = content;
    }
}
