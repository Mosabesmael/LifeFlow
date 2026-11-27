using System.Data;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;
using LifeFlow.Infrastructure.Library;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.Extensions.Logging;

namespace LifeFlow.Infrastructure.Persistence;

internal sealed class AccountData(LifeFlowDbContext db, ICurrentUser user, IAccounts accounts, ILibraryObjectStorage storage,
    AccountFileCleanup cleanup, IDataProtectionProvider protection, TimeProvider clock, ILogger<AccountData> logger) : IAccountData
{
    private static readonly JsonSerializerOptions Serialization = new(JsonSerializerDefaults.Web);
    private static readonly HashSet<string> ExportExcluded = ["Sessions", "PushDevices", "SyncReceipts"];

    public async Task WriteArchive(Stream destination, CancellationToken ct)
    {
        var owner = user.Id;
        await using var archive = await ZipArchive.CreateAsync(destination, ZipArchiveMode.Create, leaveOpen: true,
            entryNameEncoding: Encoding.UTF8, cancellationToken: ct);
        await WriteJson(archive, "manifest.json", new { version = 1, exportedAt = clock.GetUtcNow() }, ct);
        await WriteJson(archive, "profile.json", await accounts.GetProfile(owner, ct), ct);
        var devices = await db.Sessions.AsNoTracking().Where(row => row.UserId == owner)
            .Select(row => new { row.Id, row.Name, row.Client, row.CreatedAt, row.LastUsedAt, row.ExpiresAt, row.RevokedAt })
            .ToListAsync(ct);
        await WriteJson(archive, "devices.json", devices, ct);

        await db.Database.OpenConnectionAsync(ct);
        try
        {
            foreach (var type in OwnerTables().OrderBy(type => type.GetTableName(), StringComparer.Ordinal))
            {
                var table = type.GetTableName()!;
                if (ExportExcluded.Contains(table)) continue;
                await WriteTable(archive, type, owner, ct);
            }
        }
        finally { await db.Database.CloseConnectionAsync(); }

        var library = db.Set<LibraryEntry>().AsNoTracking().Where(row => row.UserId == owner);
        var journal = await library.Where(row => row.Kind == LibraryKind.Journal).ToListAsync(ct);
        await WriteJson(archive, "journal.json", journal.Select(entry => JournalContent.Read(protection, entry)), ct);
        var files = await library.Where(row => row.Kind == LibraryKind.File && row.FileSize != null &&
            row.DeletedAt == null && row.UploadExpiresAt == null).Select(row => new { row.Id, row.FileSize }).ToListAsync(ct);
        foreach (var file in files)
        {
            await using var source = await storage.Read(owner, file.Id, ct);
            if (source.CanSeek && source.Length != file.FileSize) throw new IOException("File size changed during export.");
            await using var output = await archive.CreateEntry($"files/{file.Id:N}", CompressionLevel.Fastest).OpenAsync(ct);
            await source.CopyToAsync(output, ct);
        }
    }

    public async Task<bool> Erase(string password, CancellationToken ct)
    {
        var owner = user.Id;
        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            var locked = await db.Database.SqlQuery<Guid>($"""
                SELECT [Id] AS [Value] FROM [AspNetUsers] WITH (XLOCK, HOLDLOCK) WHERE [Id] = {owner}
                """).SingleOrDefaultAsync(ct);
            if (locked == Guid.Empty || !await accounts.VerifyPassword(owner, password, ct))
            {
                await transaction.CommitAsync(ct);
                return false;
            }

            await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO [AccountFileErasure] ([UserId], [FileId])
                SELECT [UserId], [Id] FROM [LibraryEntries] WHERE [UserId] = {owner} AND [FileSize] IS NOT NULL;
                DELETE attempt FROM [PushAttempts] attempt
                INNER JOIN [PushDispatches] dispatch ON attempt.[DispatchId] = dispatch.[Id]
                INNER JOIN [PushDevices] device ON dispatch.[DeviceId] = device.[Id]
                INNER JOIN [Notifications] notification ON dispatch.[NotificationId] = notification.[Id]
                WHERE device.[UserId] = {owner} OR notification.[UserId] = {owner};
                DELETE dispatch FROM [PushDispatches] dispatch
                INNER JOIN [PushDevices] device ON dispatch.[DeviceId] = device.[Id]
                INNER JOIN [Notifications] notification ON dispatch.[NotificationId] = notification.[Id]
                WHERE device.[UserId] = {owner} OR notification.[UserId] = {owner};
                """, ct);

            foreach (var table in DeletionOrder())
            {
                // Identifiers come from the EF model. The account ID is a bound SQL parameter.
                var sql = $"DELETE FROM {TableName(table)} WHERE [UserId] = {{0}}";
                await db.Database.ExecuteSqlRawAsync(sql, [owner], ct);
            }

            await db.Users.Where(row => row.Id == owner).ExecuteDeleteAsync(ct);
            await transaction.CommitAsync(ct);
        }
        try
        {
            using var immediateCleanup = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await cleanup.Drain(owner, immediateCleanup.Token);
        }
        catch (Exception exception) when (exception is System.Data.Common.DbException or IOException or OperationCanceledException)
        {
            logger.LogWarning("Immediate account attachment cleanup did not finish. The worker will retry.");
        }
        return true;
    }

    private IEnumerable<IEntityType> OwnerTables() => db.Model.GetEntityTypes().Where(type =>
        type.FindProperty("UserId")?.ClrType == typeof(Guid) && type.GetTableName() is { } table &&
        !table.StartsWith("AspNet", StringComparison.Ordinal) && table != "AccountFileErasure");

    private IEnumerable<IEntityType> DeletionOrder()
    {
        var remaining = OwnerTables().ToHashSet();
        while (remaining.Count > 0)
        {
            var leaf = remaining.OrderBy(type => type.GetTableName(), StringComparer.Ordinal).FirstOrDefault(principal =>
                !principal.GetReferencingForeignKeys().Any(fk => fk.DeclaringEntityType != principal &&
                    remaining.Contains(fk.DeclaringEntityType)))
                ?? throw new InvalidOperationException("Account data contains a circular table relationship.");
            remaining.Remove(leaf);
            yield return leaf;
        }
    }

    private async Task WriteTable(ZipArchive archive, IEntityType type, Guid owner, CancellationToken ct)
    {
        var table = type.GetTableName()!;
        var target = StoreObjectIdentifier.Table(table, type.GetSchema());
        var columns = type.GetProperties().Select(property => property.GetColumnName(target))
            .Where(column => column is not (null or "SyncStamp")).Select(column => Quote(column!));
        using var command = db.Database.GetDbConnection().CreateCommand();
        var parameter = command.CreateParameter();
        parameter.ParameterName = "@owner";
        parameter.Value = owner;
        command.Parameters.Add(parameter);
        var library = table == "LibraryEntries" ? $" AND [Kind] <> {(int)LibraryKind.Journal} AND [UploadExpiresAt] IS NULL" : "";
        command.CommandText = $"SELECT {string.Join(", ", columns)} FROM {TableName(type)} WHERE [UserId] = @owner{library} FOR JSON PATH, INCLUDE_NULL_VALUES";
        using var reader = await command.ExecuteReaderAsync(ct);
        await using var output = await archive.CreateEntry($"data/{table}.json", CompressionLevel.Fastest).OpenAsync(ct);
        await using var writer = new StreamWriter(output, new UTF8Encoding(false));
        if (!await reader.ReadAsync(ct)) await writer.WriteAsync("[]".AsMemory(), ct);
        else do { await writer.WriteAsync(reader.GetString(0).AsMemory(), ct); } while (await reader.ReadAsync(ct));
    }

    private static async Task WriteJson<T>(ZipArchive archive, string name, T content, CancellationToken ct)
    {
        await using var output = await archive.CreateEntry(name, CompressionLevel.Fastest).OpenAsync(ct);
        await JsonSerializer.SerializeAsync(output, content, Serialization, ct);
    }

    private static string TableName(IEntityType type) => $"{Quote(type.GetSchema() ?? "dbo")}.{Quote(type.GetTableName()!)}";
    private static string Quote(string identifier) => $"[{identifier.Replace("]", "]]", StringComparison.Ordinal)}]";
}
