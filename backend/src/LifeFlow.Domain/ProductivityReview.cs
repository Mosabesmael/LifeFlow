namespace LifeFlow.Domain;

public enum ReviewPeriod { Daily, Weekly }

public sealed class ProductivityReview
{
    private ProductivityReview() { }

    public ProductivityReview(Guid userId, ReviewPeriod period, DateOnly anchorDate)
    {
        UserId = userId;
        Period = period;
        AnchorDate = anchorDate;
    }

    public Guid UserId { get; private set; }
    public ReviewPeriod Period { get; private set; }
    public DateOnly AnchorDate { get; private set; }
    public string? Accomplishments { get; private set; }
    public string? Learned { get; private set; }
    public string? Improvements { get; private set; }
    public string? Priorities { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public long Version { get; private set; }

    public void Update(string? accomplishments, string? learned, string? improvements, string? priorities, DateTimeOffset now)
    {
        Accomplishments = ProductivityText.Optional(accomplishments, 4000);
        Learned = ProductivityText.Optional(learned, 4000);
        Improvements = ProductivityText.Optional(improvements, 4000);
        Priorities = ProductivityText.Optional(priorities, 4000);
        UpdatedAt = now;
        Version++;
    }
}

public sealed class ProductivityMotivationFavorite
{
    private ProductivityMotivationFavorite() { }

    public ProductivityMotivationFavorite(Guid userId, string messageId)
    {
        UserId = userId;
        MessageId = messageId;
    }

    public Guid UserId { get; private set; }
    public string MessageId { get; private set; } = null!;
}
