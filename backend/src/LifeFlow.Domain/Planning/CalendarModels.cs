namespace LifeFlow.Domain.Planning;

public enum RepeatFrequency { Daily, Weekly, Monthly }
public enum ScheduledKind { Task, Event }

public sealed record EventDraft(string Title, DateOnly StartDate, DateOnly? EndDate = null,
    DateTimeOffset? StartAt = null, DateTimeOffset? EndAt = null, string? Notes = null,
    Guid? SpaceId = null, bool TimeBlock = false);

public sealed class CalendarEvent
{
    private CalendarEvent() { }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string Title { get; private set; } = "";
    public string? Notes { get; private set; }
    public Guid? SpaceId { get; private set; }
    public DateOnly StartDate { get; private set; }
    public DateOnly EndDate { get; private set; }
    public DateTimeOffset? StartAt { get; private set; }
    public DateTimeOffset? EndAt { get; private set; }
    public bool TimeBlock { get; private set; }
    public long Version { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public DateTimeOffset? DeletedAt { get; private set; }

    public static CalendarEvent Create(Guid userId, EventDraft draft, DateTimeOffset now)
    {
        var item = new CalendarEvent { Id = Guid.CreateVersion7(), UserId = userId, CreatedAt = now };
        item.Update(draft, now);
        return item;
    }

    public void Update(EventDraft draft, DateTimeOffset now)
    {
        if (DeletedAt.HasValue) throw new RuleViolation("The event is deleted.");
        var title = draft.Title?.Trim();
        if (string.IsNullOrEmpty(title) || title.Length > 200 || draft.Notes?.Length > 4000)
            throw new RuleViolation("Enter an event title with up to 200 characters and notes with up to 4000 characters.");
        var last = draft.EndDate ?? draft.StartDate;
        if (last < draft.StartDate || last.DayNumber - draft.StartDate.DayNumber > 366 ||
            draft.StartDate.Year is < 1900 or > 2200 || (draft.EndAt.HasValue && !draft.StartAt.HasValue) ||
            (draft.EndAt.HasValue && draft.EndAt <= draft.StartAt) || (draft.TimeBlock && !draft.EndAt.HasValue))
            throw new RuleViolation("Choose a valid event date and time range.");
        Title = title;
        Notes = string.IsNullOrWhiteSpace(draft.Notes) ? null : draft.Notes.Trim();
        SpaceId = draft.SpaceId;
        StartDate = draft.StartDate;
        EndDate = last;
        StartAt = draft.StartAt?.ToUniversalTime();
        EndAt = draft.EndAt?.ToUniversalTime();
        TimeBlock = draft.TimeBlock;
        UpdatedAt = now;
        Version++;
    }

    public void Delete(DateTimeOffset now)
    {
        if (DeletedAt.HasValue) return;
        DeletedAt = now;
        UpdatedAt = now;
        Version++;
    }

    public EventDraft Draft => new(Title, StartDate, EndDate, StartAt, EndAt, Notes, SpaceId, TimeBlock);
}

public sealed class RepeatSeries
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid UserId { get; init; }
    public ScheduledKind Kind { get; init; }
    public DateOnly StartsOn { get; init; }
    public DateOnly? EndsOn { get; set; }
    public RepeatFrequency Frequency { get; init; }
    public int Interval { get; init; }
    public string TimeZone { get; init; } = "UTC";
    public string Template { get; init; } = "";
    public int NextIndex { get; set; } = 1;
    public DateOnly? NextDate { get; set; }
}

public sealed class RepeatOccurrence
{
    public Guid UserId { get; init; }
    public ScheduledKind Kind { get; init; }
    public Guid ItemId { get; init; }
    public Guid SeriesId { get; set; }
    public DateOnly Date { get; set; }
}

public sealed class DayPlan
{
    public Guid UserId { get; init; }
    public DateOnly Date { get; init; }
    public string Intent { get; set; } = "";
    public Guid? FirstTaskId { get; set; }
    public Guid? SecondTaskId { get; set; }
    public Guid? ThirdTaskId { get; set; }
}

public sealed class WeekPlan
{
    public Guid UserId { get; init; }
    public DateOnly StartsOn { get; init; }
    public string Goals { get; set; } = "";
    public string Plan { get; set; } = "";
}

public sealed record TemplateBlock(string Title, TimeOnly Start, TimeOnly End);

public sealed class DailyTemplate
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid UserId { get; init; }
    public string Name { get; set; } = "";
    public string Blocks { get; set; } = "[]";
}

public sealed class AppliedTemplate
{
    public Guid UserId { get; init; }
    public Guid TemplateId { get; init; }
    public DateOnly Date { get; init; }
}
