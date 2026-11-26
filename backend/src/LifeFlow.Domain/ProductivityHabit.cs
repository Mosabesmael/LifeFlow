namespace LifeFlow.Domain;

public enum HabitFrequency { Daily, Weekly, Custom }
public enum HabitMeasure { YesNo, Count, Duration }

public sealed class ProductivityHabit
{
    private ProductivityHabit() { }

    public ProductivityHabit(Guid userId, string title, Guid? spaceId, bool religious, DateOnly createdOn)
    {
        Id = Guid.CreateVersion7();
        UserId = userId;
        CreatedOn = createdOn;
        Update(title, spaceId, religious);
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string Title { get; private set; } = null!;
    public Guid? SpaceId { get; private set; }
    public bool IsReligious { get; private set; }
    public bool IsPaused { get; private set; }
    public DateOnly CreatedOn { get; private set; }
    public DateTimeOffset? ArchivedAt { get; private set; }
    public long Version { get; private set; }

    public void Update(string title, Guid? spaceId, bool religious)
    {
        Title = ProductivityText.Required(title, 150);
        SpaceId = spaceId;
        IsReligious = religious;
        Version++;
    }

    public void SetState(bool paused, bool archived, DateTimeOffset now)
    {
        IsPaused = paused;
        ArchivedAt = archived ? ArchivedAt ?? now : null;
        Version++;
    }
}

public sealed class ProductivityHabitSchedule
{
    private ProductivityHabitSchedule() { }

    public ProductivityHabitSchedule(Guid userId, Guid habitId, DateOnly startOn, HabitFrequency frequency,
        IReadOnlyCollection<DayOfWeek>? weekdays, HabitMeasure measure, int target, TimeOnly? reminderTime, bool active)
    {
        UserId = userId;
        HabitId = habitId;
        StartOn = startOn;
        Configure(frequency, weekdays, measure, target, reminderTime, active);
    }

    public Guid UserId { get; private set; }
    public Guid HabitId { get; private set; }
    public DateOnly StartOn { get; private set; }
    public HabitFrequency Frequency { get; private set; }
    public int WeekdayMask { get; private set; }
    public HabitMeasure Measure { get; private set; }
    public int Target { get; private set; }
    public TimeOnly? ReminderTime { get; private set; }
    public bool IsActive { get; private set; }

    public DayOfWeek[] GetWeekdays() => Enum.GetValues<DayOfWeek>()
        .Where(day => (WeekdayMask & (1 << (int)day)) != 0).ToArray();

    public void Configure(HabitFrequency frequency, IReadOnlyCollection<DayOfWeek>? weekdays, HabitMeasure measure,
        int target, TimeOnly? reminderTime, bool active)
    {
        if (!Enum.IsDefined(frequency) || !Enum.IsDefined(measure) || target is < 1 or > 100_000 ||
            (measure == HabitMeasure.Duration && target > 1440))
            throw new RuleViolation("Choose a supported habit measure and target.");
        var days = weekdays?.Distinct().ToArray() ?? [];
        if (days.Any(day => !Enum.IsDefined(day)) || (frequency == HabitFrequency.Weekly && days.Length != 1) ||
            (frequency == HabitFrequency.Custom && days.Length == 0))
            throw new RuleViolation("Choose valid weekdays for the schedule.");

        Frequency = frequency;
        WeekdayMask = frequency == HabitFrequency.Daily ? 127 : days.Sum(day => 1 << (int)day);
        Measure = measure;
        Target = measure == HabitMeasure.YesNo ? 1 : target;
        ReminderTime = reminderTime;
        IsActive = active;
    }

    public bool OccursOn(DateOnly date) =>
        IsActive && date >= StartOn && (WeekdayMask & (1 << (int)date.DayOfWeek)) != 0;
}

public sealed class ProductivityHabitLog
{
    private ProductivityHabitLog() { }

    public ProductivityHabitLog(Guid userId, Guid habitId, DateOnly date, int? value, bool isRest, DateTimeOffset now)
    {
        UserId = userId;
        HabitId = habitId;
        Date = date;
        Correct(value, isRest, now);
    }

    public Guid UserId { get; private set; }
    public Guid HabitId { get; private set; }
    public DateOnly Date { get; private set; }
    public int? Value { get; private set; }
    public bool IsRest { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public void Correct(int? value, bool isRest, DateTimeOffset now)
    {
        if (!isRest && (value is null or < 0 or > 100_000))
            throw new RuleViolation("Enter a valid amount or mark a rest day.");
        Value = isRest ? null : value;
        IsRest = isRest;
        UpdatedAt = now;
    }

    public bool Reached(int target) => !IsRest && Value >= target;
}

internal static class ProductivityText
{
    public static string Required(string? value, int limit) =>
        Optional(value, limit) ?? throw new RuleViolation("A title is required.");

    public static string? Optional(string? value, int limit)
    {
        var clean = value?.Trim();
        if (clean?.Length > limit) throw new RuleViolation($"Text cannot exceed {limit} characters.");
        return string.IsNullOrEmpty(clean) ? null : clean;
    }
}
