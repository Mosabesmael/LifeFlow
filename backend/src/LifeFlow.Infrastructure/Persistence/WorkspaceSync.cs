using System.Text.Json;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Persistence;

internal sealed class WorkspaceSync(LifeFlowDbContext db, IWorkspaceStore store, WorkspaceService workspace,
    ICurrentUser user, WorkspaceOptions options) : IWorkspaceSync
{
    public async Task<SyncChanges> Pull(string? cursor, CancellationToken ct)
    {
        var (epoch, lower) = ParseCursor(cursor);
        // The exclusive watermark excludes every in-flight SQL Server row version.
        var upper = await db.Database.SqlQueryRaw<byte[]>("SELECT MIN_ACTIVE_ROWVERSION() AS [Value]").SingleAsync(ct);
        var reset = epoch != options.SyncEpoch || lower.AsSpan().SequenceCompareTo(upper) > 0;
        var nextCursor = $"{options.SyncEpoch:N}:{Convert.ToHexString(upper)}";
        if (reset) lower = new byte[8];
        if (!reset && lower.AsSpan().SequenceEqual(upper))
            return new(nextCursor, false, [], []);

        var tasks = await db.Tasks.FromSql($"""
            SELECT * FROM [Tasks]
            WHERE [UserId] = {user.Id} AND [SyncStamp] >= {lower} AND [SyncStamp] < {upper}
            """).AsNoTracking().ToListAsync(ct);
        var spaces = await db.Spaces.FromSql($"""
            SELECT * FROM [Spaces]
            WHERE [UserId] = {user.Id} AND [SyncStamp] >= {lower} AND [SyncStamp] < {upper}
            """).AsNoTracking().ToListAsync(ct);
        return new(nextCursor, reset, tasks.Select(WorkspaceService.View).ToArray(),
            spaces.Select(WorkspaceService.View).ToArray());
    }

    public Task<SyncResult> Push(SyncOperation input, CancellationToken ct)
    {
        if (input.OperationId == Guid.Empty || input.EntityId == Guid.Empty)
            throw new RuleViolation("Operation and entity IDs are required.");
        return store.Write(async () =>
        {
            var receipt = await db.Set<SyncReceipt>().FromSql($"""
                SELECT * FROM [SyncReceipts] WITH (UPDLOCK, HOLDLOCK)
                WHERE [UserId] = {user.Id} AND [OperationId] = {input.OperationId}
                """).AsNoTracking().SingleOrDefaultAsync(ct);
            var fingerprint = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                JsonSerializer.SerializeToUtf8Bytes(input)));
            if (receipt is not null)
            {
                if (receipt.Fingerprint != fingerprint) throw new RuleViolation("An operation ID cannot be reused for another change.");
                return JsonSerializer.Deserialize<SyncResult>(receipt.Result)!;
            }

            var id = input.EntityId;
            if (input.Epoch is { } epoch && epoch != options.SyncEpoch)
                return await ReadConflict(input.Kind, id, ct);
            var version = input.Version ?? 0;
            SyncResult result;
            try
            {
                result = input.Kind switch
                {
                    SyncKind.SaveTask when input.Task is { } task => new(Task: await workspace.SaveTask(
                        task.Version is null ? null : id, task, ct, id)),
                    SyncKind.SaveSpace when input.Space is { } space => new(Space: await workspace.SaveSpace(
                        space.Version is null ? null : id, space, ct, id)),
                    SyncKind.DeleteTask or SyncKind.RestoreTask or SyncKind.ArchiveTask or SyncKind.UnarchiveTask =>
                        new(Task: await workspace.ChangeTaskVisibility(id, version,
                            input.Kind is SyncKind.ArchiveTask or SyncKind.UnarchiveTask,
                            input.Kind is SyncKind.DeleteTask or SyncKind.ArchiveTask, ct)),
                    SyncKind.ArchiveSpace or SyncKind.RestoreSpace =>
                        new(Space: await workspace.ArchiveSpace(id, version, input.Kind == SyncKind.ArchiveSpace, ct)),
                    _ => throw new RuleViolation("Supply a supported operation and its data.")
                };
            }
            catch (VersionConflict)
            {
                return await ReadConflict(input.Kind, id, ct);
            }

            db.Set<SyncReceipt>().Add(new SyncReceipt
            {
                UserId = user.Id, OperationId = input.OperationId, Fingerprint = fingerprint,
                Result = JsonSerializer.Serialize(result)
            });
            return result;
        }, ct);
    }

    private async Task<SyncResult> ReadConflict(SyncKind kind, Guid id, CancellationToken ct)
    {
        try
        {
            return kind is SyncKind.SaveSpace or SyncKind.ArchiveSpace or SyncKind.RestoreSpace
                ? new(Space: await workspace.GetSpace(id, ct), Conflict: true, Epoch: options.SyncEpoch)
                : new(Task: await workspace.GetTask(id, ct), Conflict: true, Epoch: options.SyncEpoch);
        }
        catch (MissingRecord) { return new(Conflict: true, Epoch: options.SyncEpoch); }
    }

    private static (Guid? Epoch, byte[] Lower) ParseCursor(string? cursor)
    {
        if (cursor is null) return (null, new byte[8]);
        var pieces = cursor.Split(':');
        if (pieces.Length == 1 && cursor.Length == 16 && cursor.All(char.IsAsciiHexDigit))
            return (null, new byte[8]);
        if (pieces.Length != 2 || !Guid.TryParseExact(pieces[0], "N", out var epoch) ||
            pieces[1].Length != 16 || pieces[1].Any(c => !char.IsAsciiHexDigit(c)))
            throw new RuleViolation("Choose a valid synchronization cursor.");
        return (epoch, Convert.FromHexString(pieces[1]));
    }
}

internal sealed class SyncReceipt
{
    public Guid UserId { get; init; }
    public Guid OperationId { get; init; }
    public string Fingerprint { get; init; } = null!;
    public string Result { get; init; } = null!;
}

internal sealed class SyncReceiptConfiguration : IEntityTypeConfiguration<SyncReceipt>
{
    public void Configure(EntityTypeBuilder<SyncReceipt> b)
    {
        b.ToTable("SyncReceipts");
        b.HasKey(row => new { row.UserId, row.OperationId });
        b.Property(row => row.Fingerprint).HasMaxLength(64).IsUnicode(false).IsRequired();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
