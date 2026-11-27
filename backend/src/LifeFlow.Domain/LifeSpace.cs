namespace LifeFlow.Domain;

public sealed record SpaceDetails(
    string Name,
    string Icon = "folder",
    string Color = "#174C43",
    Guid? ParentId = null,
    int SortOrder = 0);

public sealed class LifeSpace
{
    private LifeSpace() { }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string Name { get; private set; } = null!;
    public string Icon { get; private set; } = null!;
    public string Color { get; private set; } = null!;
    public Guid? ParentId { get; private set; }
    public int SortOrder { get; private set; }
    public long Version { get; private set; }
    public bool IsBuiltIn { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public DateTimeOffset? ArchivedAt { get; private set; }

    public static LifeSpace Create(Guid userId, SpaceDetails details, DateTimeOffset now, Guid? id = null)
    {
        var space = new LifeSpace { Id = id ?? Guid.CreateVersion7(), UserId = userId, CreatedAt = now.ToUniversalTime() };
        space.Update(details, now);
        return space;
    }

    public static LifeSpace CreateIslamic(Guid userId, DateTimeOffset now)
    {
        var space = Create(userId, new SpaceDetails("Islamic Life", "moon", "#174C43"), now);
        space.IsBuiltIn = true;
        return space;
    }

    public void Update(SpaceDetails details, DateTimeOffset now)
    {
        var name = details.Name?.Trim();
        if (string.IsNullOrEmpty(name) || name.Length > 80)
            throw new RuleViolation("Space name must contain 1 to 80 characters.");
        if (string.IsNullOrWhiteSpace(details.Icon) || details.Icon.Length > 32 ||
            details.Icon.Any(c => !char.IsAsciiLetterOrDigit(c) && c != '-'))
            throw new RuleViolation("Choose a valid space icon.");
        if (details.Color is not { Length: 7 } || details.Color[0] != '#' ||
            details.Color.Skip(1).Any(c => !char.IsAsciiHexDigit(c)))
            throw new RuleViolation("Space color must be a six-digit hex color.");
        if (details.ParentId == Id || (IsBuiltIn && details.ParentId.HasValue))
            throw new RuleViolation("The space cannot be moved to that parent.");

        Name = name;
        Icon = details.Icon;
        Color = details.Color.ToUpperInvariant();
        ParentId = details.ParentId;
        SortOrder = details.SortOrder;
        Touch(now);
    }

    public void SetArchived(bool archived, DateTimeOffset now)
    {
        if (IsBuiltIn && archived) throw new RuleViolation("The Islamic Life space cannot be archived.");
        if (ArchivedAt.HasValue == archived) return;
        ArchivedAt = archived ? now.ToUniversalTime() : null;
        Touch(now);
    }

    private void Touch(DateTimeOffset now)
    {
        UpdatedAt = now.ToUniversalTime();
        Version++;
    }
}
