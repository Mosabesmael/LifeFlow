using System.Data;
using System.Linq.Expressions;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Library;

internal sealed class LibraryService(LifeFlowDbContext db, ICurrentUser user, TimeProvider clock, ILibraryObjectStorage storage,
    ILibraryFileScanner scanner, LibraryStorageLimits limits) : ILibraryService
{
    private static readonly Expression<Func<LibraryEntry, LibraryEntryView>> ProjectEntry = e => new LibraryEntryView(e.Id, e.Kind,
        e.Title, e.Body, e.Format, e.Url, e.Tags, e.SpaceId, e.TaskId, e.ProjectId, e.ResourceType, e.Progress, e.IsPinned,
        e.IsFavorite, e.FileName, e.ContentType, e.FileSize, e.ArchivedAt, e.DeletedAt, e.CreatedAt, e.UpdatedAt, e.Version);
    private static readonly Func<LibraryEntry, LibraryEntryView> Describe = ProjectEntry.Compile();

    public async Task<Page<LibraryEntryView>> List(LibraryQuery query, CancellationToken ct)
    {
        var entries = Visible(user.Id).AsNoTracking();
        entries = query.State switch
        {
            LibraryState.Active => entries.Where(e => e.DeletedAt == null && e.ArchivedAt == null),
            LibraryState.Archived => entries.Where(e => e.DeletedAt == null && e.ArchivedAt != null),
            LibraryState.Trash => entries.Where(e => e.DeletedAt != null && e.Kind != LibraryKind.File),
            _ => throw new RuleViolation("Choose a valid library state.")
        };
        entries = query.Section switch
        {
            LibrarySection.Notes => entries.Where(e => e.Kind == LibraryKind.Note),
            LibrarySection.BrainDump => entries.Where(e => e.Kind == LibraryKind.BrainDump),
            LibrarySection.Resources => entries.Where(e => e.Kind == LibraryKind.Link || e.Kind == LibraryKind.File),
            null => entries,
            _ => throw new RuleViolation("Choose a valid library section.")
        };
        if (query.SpaceId is Guid spaceId) entries = entries.Where(e => e.SpaceId == spaceId);
        if (query.ProjectId is Guid projectId) entries = entries.Where(e => e.ProjectId == projectId);
        if (query.ResourceType is LibraryResourceType type) entries = entries.Where(e => e.ResourceType == type);
        if (query.Progress is LibraryProgress progress) entries = entries.Where(e => e.Progress == progress);
        if (query.Favorite) entries = entries.Where(e => e.IsFavorite);
        var term = SearchTerm(query.Q);
        if (term.Length > 0) entries = entries.Where(e => e.Title.Contains(term) || e.Body!.Contains(term) ||
            e.Tags!.Contains(term) || e.Url!.Contains(term) || e.FileName!.Contains(term));
        return await Paginate(entries.OrderByDescending(e => e.IsPinned).ThenByDescending(e => e.UpdatedAt)
            .ThenBy(e => e.Id).Select(ProjectEntry), query.Page, query.PageSize, ct);
    }

    public async Task<LibraryEntryView> Get(Guid id, CancellationToken ct) => Describe(await Find(user.Id, id, ct));

    public async Task<LibraryEntryView> Save(Guid? id, LibraryInput input, CancellationToken ct)
    {
        if (input.Kind == LibraryKind.Journal) throw new RuleViolation("Use the private journal.");
        await ValidateRelationships(input, ct);
        var now = clock.GetUtcNow();
        LibraryEntry entry;
        if (id is Guid entryId)
        {
            entry = await Find(user.Id, entryId, ct);
            CheckVersion(entry, input.Version);
            if (input.Kind != entry.Kind) throw new RuleViolation("The entry type cannot be changed.");
            entry.Update(input.Details, now);
        }
        else
        {
            if (input.Kind == LibraryKind.File) throw new RuleViolation("Use the file upload endpoint for a file resource.");
            entry = LibraryEntry.Create(user.Id, input.Kind, input.Details, now);
            Entries.Add(entry);
        }
        await db.SaveChangesAsync(ct);
        return Describe(entry);
    }

    public async Task<LibraryEntryView> Upload(LibraryInput input, LibraryFile file, CancellationToken ct)
    {
        var validated = await LibraryUploadValidation.Read(file, limits.MaxUploadBytes, ct);
        await scanner.Scan(validated.Bytes, validated.Type, ct);
        await ValidateRelationships(input, ct);
        var now = clock.GetUtcNow();
        var details = input.Details with { Title = string.IsNullOrWhiteSpace(input.Title) ? validated.Name : input.Title };
        var entry = LibraryEntry.Create(user.Id, LibraryKind.File, details, now);
        entry.ReserveUpload(validated.Name, validated.Type, validated.Bytes.LongLength, validated.ResourceType, now);

        // The committed reservation serializes quota checks and records the cleanup key before any object write.
        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            var used = await UsedBytes(user.Id, ct);
            if (used > limits.QuotaBytes - validated.Bytes.LongLength)
                throw new RuleViolation("This upload exceeds your personal library storage quota.");
            Entries.Add(entry);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            var owner = await db.Database.SqlQuery<Guid>($"""
                SELECT [Id] AS [Value] FROM [AspNetUsers] WITH (HOLDLOCK) WHERE [Id] = {user.Id}
                """).SingleOrDefaultAsync(ct);
            if (owner == Guid.Empty) throw new MissingRecord("Account");
            await storage.Write(owner, entry.Id, validated.Bytes, ct);
            entry.CompleteUpload(clock.GetUtcNow());
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        return Describe(entry);
    }

    public async Task<LibraryEntryView> ChangeState(Guid id, LibraryStateInput input, CancellationToken ct)
    {
        var entry = await Find(user.Id, id, ct);
        CheckVersion(entry, input.Version);
        entry.ChangeState(input.Action, clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        if (entry.Kind == LibraryKind.File && entry.DeletedAt.HasValue && entry.FileSize.HasValue)
        {
            await storage.Delete(entry.UserId, entry.Id, ct);
            entry.RemoveStoredFile(clock.GetUtcNow());
            await db.SaveChangesAsync(ct);
        }
        return Describe(entry);
    }

    public async Task<LibraryConversionView> Convert(Guid id, LibraryConvertInput input, CancellationToken ct)
    {
        if (input.RequestId == Guid.Empty || !Enum.IsDefined(input.Target))
            throw new RuleViolation("Choose a conversion target and include a valid request ID.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var conversions = db.Set<LibraryConversion>();
        var prior = await conversions.AsNoTracking().SingleOrDefaultAsync(e => e.UserId == user.Id && e.Id == input.RequestId, ct);
        if (prior is not null)
        {
            if (prior.SourceId != id || prior.Target != input.Target) throw new RuleViolation("This request ID was already used.");
            return new LibraryConversionView(prior.CreatedId, prior.Target);
        }

        var source = await Find(user.Id, id, ct);
        if (source.Kind != LibraryKind.BrainDump || source.DeletedAt.HasValue) throw new MissingRecord("Brain Dump entry");
        CheckVersion(source, input.Version);
        var body = source.Body!;
        if (!string.IsNullOrWhiteSpace(input.SelectedText))
        {
            if (!body.Contains(input.SelectedText, StringComparison.Ordinal))
                throw new RuleViolation("Select text from the saved draft.");
            body = input.SelectedText;
        }
        var now = clock.GetUtcNow();
        Guid createdId;
        if (input.Target == LibraryConversionTarget.Inbox)
        {
            if (body.Length > 4000) throw new RuleViolation("Select up to 4,000 characters for the Inbox task.");
            var task = TaskItem.Create(user.Id, new TaskDetails(LibraryEntry.ShortTitle(body, 200), body), now);
            db.Tasks.Add(task);
            createdId = task.Id;
        }
        else
        {
            var details = new LibraryInput(LibraryKind.Note, LibraryEntry.ShortTitle(body, 200), body).Details;
            var note = LibraryEntry.Create(user.Id, LibraryKind.Note, details, now);
            Entries.Add(note);
            createdId = note.Id;
        }
        conversions.Add(new LibraryConversion(user.Id, input.RequestId, id, input.Target, createdId));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new LibraryConversionView(createdId, input.Target);
    }

    public async Task<Page<LibrarySearchResult>> Search(string? query, LibrarySearchKind? kind, int page, int pageSize, CancellationToken ct)
    {
        if (kind.HasValue && !Enum.IsDefined(kind.Value)) throw new RuleViolation("Choose a valid result type.");
        var term = SearchTerm(query);
        if (term.Length == 0) return new Page<LibrarySearchResult>([], Math.Clamp(page, 1, 10000), Math.Clamp(pageSize, 1, 100), 0);
        var owner = user.Id;
        var tasks = db.Tasks.Where(e => e.UserId == owner && e.DeletedAt == null && e.ArchivedAt == null &&
            (e.Title.Contains(term) || e.Description!.Contains(term)))
            .Select(e => new { e.Id, Kind = LibrarySearchKind.Task, e.Title, e.UpdatedAt });
        var spaces = db.Spaces.Where(e => e.UserId == owner && e.ArchivedAt == null && e.Name.Contains(term))
            .Select(e => new { e.Id, Kind = LibrarySearchKind.Space, Title = e.Name, e.UpdatedAt });
        var projects = db.Set<ProductivityProject>().Where(e => e.UserId == owner && e.ArchivedAt == null &&
            (e.Title.Contains(term) || e.Description!.Contains(term)))
            .Select(e => new { e.Id, Kind = LibrarySearchKind.Project, e.Title, e.UpdatedAt });
        var goals = db.Set<ProductivityGoal>().Where(e => e.UserId == owner && e.ArchivedAt == null &&
            (e.Title.Contains(term) || e.Description!.Contains(term)))
            .Select(e => new { e.Id, Kind = LibrarySearchKind.Goal, e.Title, e.UpdatedAt });
        var entries = Visible(owner).Where(e => e.ArchivedAt == null && e.DeletedAt == null &&
            (e.Title.Contains(term) || e.Body!.Contains(term) || e.Tags!.Contains(term) || e.Url!.Contains(term) || e.FileName!.Contains(term)))
            .Select(e => new { e.Id, Kind = e.Kind == LibraryKind.Note ? LibrarySearchKind.Note :
                e.Kind == LibraryKind.BrainDump ? LibrarySearchKind.BrainDump : LibrarySearchKind.Resource, e.Title, e.UpdatedAt });
        var results = tasks.Concat(spaces).Concat(projects).Concat(goals).Concat(entries);
        if (kind.HasValue) results = results.Where(e => e.Kind == kind.Value);
        return await Paginate(results.OrderByDescending(e => e.Title.StartsWith(term)).ThenByDescending(e => e.UpdatedAt)
            .ThenBy(e => e.Id).Select(e => new LibrarySearchResult(e.Id, e.Kind, e.Title, e.UpdatedAt)), page, pageSize, ct);
    }

    public async Task<LibraryStorageUsage> StorageUsage(CancellationToken ct) =>
        new(await UsedBytes(user.Id, ct), limits.QuotaBytes, limits.MaxUploadBytes);

    public async Task EnsureDownload(Guid id, CancellationToken ct) => await FindFile(user.Id, id, ct);

    public async Task<LibraryFile> OpenDownload(Guid userId, Guid id, CancellationToken ct)
    {
        var entry = await FindFile(userId, id, ct);
        var stream = await storage.Read(userId, id, ct);
        if (stream.CanSeek && stream.Length != entry.FileSize)
        {
            await stream.DisposeAsync();
            throw new IOException("The stored file length does not match its metadata.");
        }
        return new LibraryFile(stream, entry.FileName!, entry.ContentType!, entry.FileSize!.Value);
    }

    public async Task CleanStorage(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var entries = await Entries.Where(e => e.Kind == LibraryKind.File && e.FileSize != null &&
            (e.UploadExpiresAt < now || e.DeletedAt != null)).OrderBy(e => e.UpdatedAt).Take(100).ToListAsync(ct);
        foreach (var entry in entries)
        {
            await storage.Delete(entry.UserId, entry.Id, ct);
            Entries.Remove(entry);
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateConcurrencyException) { db.Entry(entry).State = EntityState.Detached; }
        }
    }

    private DbSet<LibraryEntry> Entries => db.Set<LibraryEntry>();
    private IQueryable<LibraryEntry> Visible(Guid owner) => Entries
        .Where(e => e.UserId == owner && e.UploadExpiresAt == null && e.Kind != LibraryKind.Journal);
    private Task<long> UsedBytes(Guid owner, CancellationToken ct) => Entries.Where(e => e.UserId == owner)
        .SumAsync(e => e.FileSize ?? 0L, ct);

    private async Task<LibraryEntry> Find(Guid owner, Guid id, CancellationToken ct) =>
        await Visible(owner).SingleOrDefaultAsync(e => e.Id == id, ct) ?? throw new MissingRecord("Library entry");

    private async Task<LibraryEntry> FindFile(Guid owner, Guid id, CancellationToken ct) =>
        await Visible(owner).AsNoTracking().SingleOrDefaultAsync(e => e.Id == id && e.Kind == LibraryKind.File &&
            e.DeletedAt == null && e.FileSize != null, ct) ?? throw new MissingRecord("File");

    private async Task ValidateRelationships(LibraryInput input, CancellationToken ct)
    {
        if (input.SpaceId.HasValue && !await db.Spaces.AnyAsync(e => e.UserId == user.Id && e.Id == input.SpaceId && e.ArchivedAt == null, ct))
            throw new MissingRecord("Space");
        if (input.TaskId.HasValue && !await db.Tasks.AnyAsync(e => e.UserId == user.Id && e.Id == input.TaskId && e.DeletedAt == null, ct))
            throw new MissingRecord("Task");
        if (input.ProjectId.HasValue && !await db.Set<ProductivityProject>().AnyAsync(e => e.UserId == user.Id &&
            e.Id == input.ProjectId && e.ArchivedAt == null, ct))
            throw new MissingRecord("Project");
    }

    private static void CheckVersion(LibraryEntry entry, long? version)
    {
        if (entry.Version != version) throw new VersionConflict();
    }

    private static string SearchTerm(string? input)
    {
        var term = input?.Trim() ?? string.Empty;
        if (term.Length > 120) throw new RuleViolation("Use up to 120 characters to search.");
        return term;
    }

    private static async Task<Page<T>> Paginate<T>(IQueryable<T> entries, int page, int pageSize, CancellationToken ct)
    {
        page = Math.Clamp(page, 1, 10000);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await entries.CountAsync(ct);
        var items = await entries.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new Page<T>(items, page, pageSize, total);
    }
}
