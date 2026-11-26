using System.Data;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Planning;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Persistence;

public sealed partial class ProductivityService(LifeFlowDbContext db, ICurrentUser current, IWorkspaceStore workspace,
    IAccounts accounts, TimeProvider clock, ProductivityReminders reminders) : IProductivityService
{
    private Guid Owner => current.Id;
    private DateTimeOffset Now => clock.GetUtcNow();

    private async Task<TimeZoneInfo> Zone(CancellationToken ct) =>
        TimeZoneInfo.FindSystemTimeZoneById(await workspace.GetTimeZone(Owner, ct));

    private async Task<DateOnly> Today(CancellationToken ct) => LocalDay.From(Now, await Zone(ct)).Date;

    private static void CheckVersion(long? received, long stored)
    {
        if (received != stored) throw new VersionConflict();
    }

    private async Task ValidateSpace(Guid? id, Guid? existingId, CancellationToken ct)
    {
        if (id is { } spaceId && id != existingId &&
            !await db.Spaces.AnyAsync(s => s.UserId == Owner && s.Id == spaceId && s.ArchivedAt == null, ct))
            throw new MissingRecord("Space");
    }

    private async Task<T> SerialWrite<T>(Func<Task<T>> change, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var result = await change();
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return result;
    }

    private static (DateOnly From, DateOnly To) Range(DateOnly? from, DateOnly? to, DateOnly today, int defaultDays)
    {
        var end = to ?? today;
        var start = from ?? DateOnly.FromDayNumber(Math.Max(0, end.DayNumber - defaultDays + 1));
        if (end.DayNumber - start.DayNumber is < 0 or > 92 || end > today)
            throw new RuleViolation("Choose up to 93 calendar days, ending no later than today.");
        return (start, end);
    }

    private static int Percentage(int amount, int target) =>
        target == 0 ? 0 : (int)Math.Round(amount * 100.0 / target, MidpointRounding.AwayFromZero);
}
