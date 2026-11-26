using LifeFlow.Domain;

namespace LifeFlow.Application;

public enum LibrarySection { Notes, BrainDump, Resources }
public enum LibrarySearchKind { Task, Space, Project, Goal, Note, BrainDump, Resource }

public sealed record LibraryInput(LibraryKind Kind, string? Title, string? Body, LibraryFormat Format = LibraryFormat.Text,
    string? Url = null, string? Tags = null, Guid? SpaceId = null, Guid? TaskId = null, Guid? ProjectId = null,
    LibraryResourceType? ResourceType = null, LibraryProgress Progress = LibraryProgress.NotStarted, long? Version = null)
{
    public LibraryDetails Details => new(Title, Body, Format, Url, Tags, SpaceId, TaskId, ProjectId, ResourceType, Progress);
}

public sealed record LibraryEntryView(Guid Id, LibraryKind Kind, string Title, string? Body, LibraryFormat Format, string? Url,
    string? Tags, Guid? SpaceId, Guid? TaskId, Guid? ProjectId, LibraryResourceType? ResourceType, LibraryProgress Progress,
    bool IsPinned, bool IsFavorite, string? FileName, string? ContentType, long? FileSize, DateTimeOffset? ArchivedAt,
    DateTimeOffset? DeletedAt, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, long Version);

public sealed record LibraryQuery(LibrarySection? Section, LibraryState State, string? Q, Guid? SpaceId, Guid? ProjectId,
    LibraryResourceType? ResourceType, LibraryProgress? Progress, bool Favorite, int Page, int PageSize);
public sealed record LibraryStateInput(LibraryAction Action, long Version);
public sealed record LibraryConvertInput(LibraryConversionTarget Target, long Version, Guid RequestId, string? SelectedText);
public sealed record LibraryConversionView(Guid Id, LibraryConversionTarget Target);
public sealed record LibraryFile(Stream Content, string Name, string ContentType, long Length);
public sealed record LibrarySearchResult(Guid Id, LibrarySearchKind Kind, string Title, DateTimeOffset UpdatedAt);
public sealed record LibraryStorageUsage(long UsedBytes, long QuotaBytes, long MaxUploadBytes);

public interface ILibraryFileScanner
{
    ValueTask Scan(ReadOnlyMemory<byte> file, string contentType, CancellationToken ct);
}

public interface ILibraryObjectStorage
{
    Task Write(Guid userId, Guid objectId, byte[] content, CancellationToken ct);
    Task<Stream> Read(Guid userId, Guid objectId, CancellationToken ct);
    Task Delete(Guid userId, Guid objectId, CancellationToken ct);
}

public interface ILibraryService
{
    Task<Page<LibraryEntryView>> List(LibraryQuery query, CancellationToken ct);
    Task<LibraryEntryView> Get(Guid id, CancellationToken ct);
    Task<LibraryEntryView> Save(Guid? id, LibraryInput input, CancellationToken ct);
    Task<LibraryEntryView> Upload(LibraryInput input, LibraryFile file, CancellationToken ct);
    Task<LibraryEntryView> ChangeState(Guid id, LibraryStateInput input, CancellationToken ct);
    Task<LibraryConversionView> Convert(Guid id, LibraryConvertInput input, CancellationToken ct);
    Task<Page<LibrarySearchResult>> Search(string? query, LibrarySearchKind? kind, int page, int pageSize, CancellationToken ct);
    Task<LibraryStorageUsage> StorageUsage(CancellationToken ct);
    Task EnsureDownload(Guid id, CancellationToken ct);
    Task<LibraryFile> OpenDownload(Guid userId, Guid id, CancellationToken ct);
}
