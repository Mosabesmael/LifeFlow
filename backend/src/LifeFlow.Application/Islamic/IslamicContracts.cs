using LifeFlow.Domain.Islamic;

namespace LifeFlow.Application.Islamic;

public sealed record IslamicSettingsWrite(IslamicLocation Location, PrayerMethod Method, AsrSchool AsrSchool,
    PrayerOffsets Offsets, int HijriAdjustment, IReadOnlyList<PrayerMoment> Reminders);
public sealed record IslamicSettingsView(IslamicLocation Location, PrayerMethod Method, AsrSchool AsrSchool,
    PrayerOffsets Offsets, int HijriAdjustment, IReadOnlyList<PrayerMoment> Reminders, RamadanPlan Ramadan);

public sealed record PrayerCheck(bool Completed);
public sealed record PrayerEntry(DateOnly Date, PrayerMoment Prayer);

public sealed record QuranGoalCreate(QuranGoalKind Kind, string Title, QuranUnit Unit, int DailyTarget);
public sealed record QuranGoalUpdate(string Title, int DailyTarget, bool Archived);
public sealed record QuranGoalView(Guid Id, QuranGoalKind Kind, string Title, QuranUnit Unit, int DailyTarget, bool Archived);
public sealed record QuranLogWrite(int Amount, string? Passage);
public sealed record QuranLogView(Guid GoalId, DateOnly Date, int Amount, string? Passage);
public sealed record IslamicDay(IslamicSchedule Schedule, IReadOnlyList<PrayerMoment> CompletedPrayers,
    IReadOnlyList<QuranLogView> QuranLogs);

public interface IIslamicStore
{
    Task<IslamicSettings?> Settings(Guid userId, CancellationToken ct);
    Task<IReadOnlyList<Guid>> ReminderOwners(Guid? after, int count, CancellationToken ct);
    Task<IslamicPrayerLog?> Prayer(Guid userId, DateOnly date, PrayerMoment moment, CancellationToken ct);
    Task<IReadOnlyList<PrayerEntry>> Prayers(Guid userId, DateOnly from, DateOnly to, CancellationToken ct);
    Task<IslamicQuranGoal?> Goal(Guid userId, Guid goalId, CancellationToken ct);
    Task<IReadOnlyList<QuranGoalView>> Goals(Guid userId, bool archived, CancellationToken ct);
    Task<IslamicQuranLog?> QuranLog(Guid userId, Guid goalId, DateOnly date, CancellationToken ct);
    Task<IReadOnlyList<QuranLogView>> QuranLogs(Guid userId, DateOnly date, CancellationToken ct);
    void Add<T>(T entity) where T : class;
    void Remove<T>(T entity) where T : class;
    Task<T> Write<T>(Func<Task<T>> change, CancellationToken ct);
}
