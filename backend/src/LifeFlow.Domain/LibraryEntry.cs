namespace LifeFlow.Domain;

public enum LibraryKind { Note, BrainDump, Link, File, Journal }
public enum LibraryFormat { Text, Markdown }
public enum LibraryState { Active, Archived, Trash }
public enum LibraryAction { Pin, Unpin, Archive, Unarchive, Trash, Restore, Favorite, Unfavorite }
public enum LibraryResourceType { Pdf, Document, Image, File, Website, YouTube, GitHub, Article, Book, Course, CustomLink }
public enum LibraryProgress { NotStarted, InProgress, Completed, ToReview }
public enum LibraryConversionTarget { Inbox, Note }

public sealed record LibraryDetails(string? Title, string? Body, LibraryFormat Format, string? Url, string? Tags,
    Guid? SpaceId, Guid? TaskId, Guid? ProjectId, LibraryResourceType? ResourceType, LibraryProgress Progress);

public sealed class LibraryEntry
{
    public const int MaxBodyLength = 32000;

    private LibraryEntry() { }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public LibraryKind Kind { get; private set; }
    public string Title { get; private set; } = null!;
    public string? Body { get; private set; }
    public LibraryFormat Format { get; private set; }
    public string? Url { get; private set; }
    public string? Tags { get; private set; }
    public Guid? SpaceId { get; private set; }
    public Guid? TaskId { get; private set; }
    public Guid? ProjectId { get; private set; }
    public LibraryResourceType? ResourceType { get; private set; }
    public LibraryProgress Progress { get; private set; }
    public bool IsPinned { get; private set; }
    public bool IsFavorite { get; private set; }
    public string? FileName { get; private set; }
    public string? ContentType { get; private set; }
    public long? FileSize { get; private set; }
    public DateTimeOffset? UploadExpiresAt { get; private set; }
    public DateTimeOffset? ArchivedAt { get; private set; }
    public DateTimeOffset? DeletedAt { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public long Version { get; private set; }

    public static LibraryEntry Create(Guid userId, LibraryKind kind, LibraryDetails details, DateTimeOffset now)
    {
        if (!Enum.IsDefined(kind)) throw new RuleViolation("Choose a valid library entry type.");
        var entry = new LibraryEntry { Id = Guid.CreateVersion7(), UserId = userId, Kind = kind, CreatedAt = now };
        entry.Update(details, now);
        return entry;
    }

    public void Update(LibraryDetails details, DateTimeOffset now)
    {
        if (DeletedAt.HasValue) throw new RuleViolation("Restore this entry before editing it.");
        var title = details.Title?.Trim();
        var body = details.Body;
        var tags = details.Tags?.Trim();
        if (body?.Length > MaxBodyLength || tags?.Length > 400)
            throw new RuleViolation("Use up to 32,000 characters for the text and 400 for tags.");
        if (!Enum.IsDefined(details.Format) || !Enum.IsDefined(details.Progress))
            throw new RuleViolation("Choose a valid text format and progress status.");

        if (Kind == LibraryKind.BrainDump)
        {
            if (string.IsNullOrWhiteSpace(body)) throw new RuleViolation("Enter some draft text.");
            title = ShortTitle(body, 100);
            if (details.SpaceId.HasValue || details.TaskId.HasValue || details.ProjectId.HasValue)
                throw new RuleViolation("Brain Dump entries do not have links to other items.");
        }

        if (string.IsNullOrWhiteSpace(title) || title.Length > 200)
            throw new RuleViolation("Title must contain 1 to 200 characters.");
        if (Kind == LibraryKind.Link)
        {
            var type = details.ResourceType ?? LibraryResourceType.Website;
            if (type is < LibraryResourceType.Website or > LibraryResourceType.CustomLink)
                throw new RuleViolation("Choose a link resource type.");
            Url = ValidateUrl(details.Url);
            ResourceType = type;
        }
        else if (!string.IsNullOrWhiteSpace(details.Url))
        {
            throw new RuleViolation("Only link resources have an external URL.");
        }

        Title = title;
        Body = body;
        Tags = string.IsNullOrEmpty(tags) ? null : tags;
        SpaceId = details.SpaceId;
        TaskId = details.TaskId;
        ProjectId = details.ProjectId;
        Format = Kind == LibraryKind.Note ? details.Format : LibraryFormat.Text;
        Progress = Kind is LibraryKind.Link or LibraryKind.File ? details.Progress : LibraryProgress.NotStarted;
        Touch(now);
    }

    public void ReserveUpload(string fileName, string contentType, long size, LibraryResourceType resourceType, DateTimeOffset now)
    {
        FileName = fileName;
        ContentType = contentType;
        FileSize = size;
        ResourceType = resourceType;
        UploadExpiresAt = now.AddHours(1);
    }

    public void CompleteUpload(DateTimeOffset now)
    {
        if (UploadExpiresAt is null || UploadExpiresAt <= now)
            throw new RuleViolation("The upload reservation expired.");
        UploadExpiresAt = null;
        Touch(now);
    }

    public void RemoveStoredFile(DateTimeOffset now)
    {
        FileSize = null;
        FileName = null;
        ContentType = null;
        Touch(now);
    }

    public void ChangeState(LibraryAction action, DateTimeOffset now)
    {
        if (DeletedAt.HasValue && action != LibraryAction.Restore)
            throw new RuleViolation("Restore this entry to change it.");
        switch (action)
        {
            case LibraryAction.Pin when Kind == LibraryKind.Note:
                IsPinned = true;
                break;
            case LibraryAction.Unpin when Kind == LibraryKind.Note:
                IsPinned = false;
                break;
            case LibraryAction.Favorite when Kind is LibraryKind.Link or LibraryKind.File:
                IsFavorite = true;
                break;
            case LibraryAction.Unfavorite when Kind is LibraryKind.Link or LibraryKind.File:
                IsFavorite = false;
                break;
            case LibraryAction.Archive:
                ArchivedAt ??= now;
                break;
            case LibraryAction.Unarchive:
                ArchivedAt = null;
                break;
            case LibraryAction.Trash:
                DeletedAt = now;
                break;
            case LibraryAction.Restore when Kind != LibraryKind.File:
                DeletedAt = null;
                ArchivedAt = null;
                break;
            default:
                throw new RuleViolation("This action does not apply to the entry.");
        }
        Touch(now);
    }

    public static string ShortTitle(string text, int maxLength)
    {
        var firstLine = text.Trim().Split('\n', 2)[0].Trim();
        if (firstLine.Length <= maxLength) return firstLine;
        return firstLine[..(char.IsHighSurrogate(firstLine[maxLength - 1]) ? maxLength - 1 : maxLength)];
    }

    private static string ValidateUrl(string? value)
    {
        var raw = value?.Trim();
        if (string.IsNullOrEmpty(raw) || raw.Length > 2048 || raw.Any(char.IsControl) || raw.Contains('\\') ||
            !Uri.TryCreate(raw, UriKind.Absolute, out var uri) ||
            uri.Scheme is not ("http" or "https") || uri.Host.Length == 0 || uri.UserInfo.Length > 0 || uri.AbsoluteUri.Length > 2048)
            throw new RuleViolation("Enter a valid HTTP or HTTPS link without embedded credentials.");
        return uri.AbsoluteUri;
    }

    private void Touch(DateTimeOffset now)
    {
        UpdatedAt = now;
        Version++;
    }
}
