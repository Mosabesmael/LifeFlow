using LifeFlow.Application;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.Extensions.Logging;

namespace LifeFlow.Infrastructure.Library;

internal sealed record AccountFileErasure(Guid UserId, Guid FileId)
{
    public DateTimeOffset? RetryAt { get; init; }
}

internal sealed class AccountFileErasureConfiguration : IEntityTypeConfiguration<AccountFileErasure>
{
    public void Configure(EntityTypeBuilder<AccountFileErasure> b)
    {
        b.ToTable("AccountFileErasure");
        b.HasKey(row => new { row.UserId, row.FileId });
    }
}

internal sealed class AccountFileCleanup(LifeFlowDbContext db, ILibraryObjectStorage storage, TimeProvider clock,
    ILogger<AccountFileCleanup> logger)
{
    public async Task Drain(Guid? owner, CancellationToken ct)
    {
        var pending = db.Set<AccountFileErasure>();
        var now = clock.GetUtcNow();
        var items = await pending.AsNoTracking().Where(row => (owner == null || row.UserId == owner) &&
                (row.RetryAt == null || row.RetryAt <= now))
            .OrderBy(row => row.RetryAt).ThenBy(row => row.UserId).ThenBy(row => row.FileId).Take(100).ToListAsync(ct);
        foreach (var item in items)
        {
            try { await storage.Delete(item.UserId, item.FileId, ct); }
            catch (Exception error) when (error is IOException or HttpRequestException or UnauthorizedAccessException ||
                error is OperationCanceledException && !ct.IsCancellationRequested)
            {
                logger.LogWarning("A private object could not be erased. It will be retried.");
                await pending.Where(row => row.UserId == item.UserId && row.FileId == item.FileId)
                    .ExecuteUpdateAsync(update => update.SetProperty(row => row.RetryAt, now.AddMinutes(15)), ct);
                continue;
            }
            await pending.Where(row => row.UserId == item.UserId && row.FileId == item.FileId).ExecuteDeleteAsync(ct);
        }
    }
}
