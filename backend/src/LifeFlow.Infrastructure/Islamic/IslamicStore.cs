using System.Data;
using LifeFlow.Application.Islamic;
using LifeFlow.Domain.Islamic;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Islamic;

public sealed class IslamicStore(LifeFlowDbContext db) : IIslamicStore
{
    public Task<IslamicSettings?> Settings(Guid userId, CancellationToken ct) =>
        db.Set<IslamicSettings>().SingleOrDefaultAsync(settings => settings.UserId == userId, ct);

    public async Task<IReadOnlyList<Guid>> ReminderOwners(Guid? after, int count, CancellationToken ct)
    {
        var owners = db.Set<IslamicSettings>().Where(settings => settings.ReminderMask != 0 ||
            (settings.Ramadan.Enabled && (settings.Ramadan.SuhoorReminder || settings.Ramadan.IftarReminder)));
        if (after is { } cursor) owners = owners.Where(settings => settings.UserId.CompareTo(cursor) > 0);
        return await owners.OrderBy(settings => settings.UserId).Select(settings => settings.UserId).Take(count).ToListAsync(ct);
    }

    public Task<IslamicPrayerLog?> Prayer(Guid userId, DateOnly date, PrayerMoment moment, CancellationToken ct) =>
        db.Set<IslamicPrayerLog>().SingleOrDefaultAsync(log => log.UserId == userId && log.Date == date && log.Prayer == moment, ct);

    public async Task<IReadOnlyList<PrayerEntry>> Prayers(Guid userId, DateOnly from, DateOnly to, CancellationToken ct) =>
        await db.Set<IslamicPrayerLog>().AsNoTracking().Where(log => log.UserId == userId && log.Date >= from && log.Date <= to)
            .OrderBy(log => log.Date).ThenBy(log => log.Prayer).Select(log => new PrayerEntry(log.Date, log.Prayer)).ToListAsync(ct);

    public Task<IslamicQuranGoal?> Goal(Guid userId, Guid goalId, CancellationToken ct) =>
        db.Set<IslamicQuranGoal>().SingleOrDefaultAsync(goal => goal.UserId == userId && goal.Id == goalId, ct);

    public async Task<IReadOnlyList<QuranGoalView>> Goals(Guid userId, bool archived, CancellationToken ct) =>
        await db.Set<IslamicQuranGoal>().AsNoTracking().Where(goal => goal.UserId == userId && goal.Archived == archived)
            .OrderBy(goal => goal.Title).ThenBy(goal => goal.Id)
            .Select(goal => new QuranGoalView(goal.Id, goal.Kind, goal.Title, goal.Unit, goal.DailyTarget, goal.Archived)).ToListAsync(ct);

    public Task<IslamicQuranLog?> QuranLog(Guid userId, Guid goalId, DateOnly date, CancellationToken ct) =>
        db.Set<IslamicQuranLog>().SingleOrDefaultAsync(log => log.UserId == userId && log.GoalId == goalId && log.Date == date, ct);

    public async Task<IReadOnlyList<QuranLogView>> QuranLogs(Guid userId, DateOnly date, CancellationToken ct) =>
        await db.Set<IslamicQuranLog>().AsNoTracking().Where(log => log.UserId == userId && log.Date == date)
            .Select(log => new QuranLogView(log.GoalId, log.Date, log.Amount, log.Passage)).ToListAsync(ct);

    public void Add<T>(T entity) where T : class => db.Set<T>().Add(entity);
    public void Remove<T>(T entity) where T : class => db.Set<T>().Remove(entity);

    public async Task<T> Write<T>(Func<Task<T>> change, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var result = await change();
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return result;
        }
        finally { db.ChangeTracker.Clear(); }
    }
}
