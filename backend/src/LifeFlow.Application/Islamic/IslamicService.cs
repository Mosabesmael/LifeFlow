using LifeFlow.Domain;
using LifeFlow.Domain.Islamic;

namespace LifeFlow.Application.Islamic;

public sealed class IslamicService(ICurrentUser user, IIslamicStore store, IslamicPlanning planning, TimeProvider clock)
{
    internal static readonly PrayerMoment[] Prayers =
        [PrayerMoment.Fajr, PrayerMoment.Dhuhr, PrayerMoment.Asr, PrayerMoment.Maghrib, PrayerMoment.Isha];

    public async Task<IslamicSettingsView> Settings(CancellationToken ct) => View(await CurrentSettings(ct));

    public Task<IslamicSettingsView> SaveSettings(IslamicSettingsWrite input, CancellationToken ct)
    {
        if (input.Location is null || input.Offsets is null || input.Reminders is null)
            throw new RuleViolation("Enter all prayer settings.");
        IslamicCalendar.TimeZone(input.Location.TimeZone?.Trim() ?? "");

        return store.Write(async () =>
        {
            var settings = await EditableSettings(ct);
            settings.Update(input.Location, input.Method, input.AsrSchool, input.Offsets, input.HijriAdjustment, input.Reminders);
            await planning.Refresh(settings, ct);
            return View(settings);
        }, ct);
    }

    public Task<IslamicSettingsView> SaveRamadan(RamadanPlan input, CancellationToken ct)
    {
        if (input.StartsOn is { } start) IslamicCalendar.CheckDate(start);
        if (input.EndsOn is { } end) IslamicCalendar.CheckDate(end);
        return store.Write(async () =>
        {
            var settings = await EditableSettings(ct);
            settings.ConfigureRamadan(input);
            await planning.Refresh(settings, ct);
            return View(settings);
        }, ct);
    }

    public async Task<IslamicDay> Day(DateOnly? date, CancellationToken ct)
    {
        var owner = user.Id;
        var settings = await CurrentSettings(ct);
        var localDate = date ?? IslamicCalendar.Today(clock.GetUtcNow(), settings.Location.TimeZone);
        var schedule = IslamicCalendar.For(localDate, settings);
        var checkedPrayers = await store.Prayers(owner, localDate, localDate, ct);
        var logs = await store.QuranLogs(owner, localDate, ct);
        return new(schedule, checkedPrayers.Select(p => p.Prayer).ToArray(), logs);
    }

    public Task<bool> RefreshReminders(CancellationToken ct) => store.Write(async () =>
    {
        var settings = await store.Settings(user.Id, ct);
        if (settings is not null && (settings.ReminderMask != 0 || settings.Ramadan.Enabled))
            await planning.Refresh(settings, ct);
        return true;
    }, ct);

    public Task<IReadOnlyList<PrayerEntry>> PrayerHistory(DateOnly from, DateOnly to, CancellationToken ct)
    {
        IslamicCalendar.CheckDate(from);
        IslamicCalendar.CheckDate(to);
        if (to < from || to.DayNumber - from.DayNumber > 89)
            throw new RuleViolation("Choose a history range of up to 90 days.");
        return store.Prayers(user.Id, from, to, ct);
    }

    public Task<PrayerCheck> SetPrayer(DateOnly date, PrayerMoment prayer, PrayerCheck input, CancellationToken ct)
    {
        IslamicCalendar.CheckDate(date);
        IslamicSettings.CheckPrayer(prayer);
        var owner = user.Id;
        return store.Write(async () =>
        {
            var log = await store.Prayer(owner, date, prayer, ct);
            if (log is null && input.Completed) store.Add(IslamicPrayerLog.Complete(owner, date, prayer));
            if (log is not null && !input.Completed) store.Remove(log);
            return input;
        }, ct);
    }

    public Task<IReadOnlyList<QuranGoalView>> Goals(bool archived, CancellationToken ct) =>
        store.Goals(user.Id, archived, ct);

    public async Task<QuranGoalView> GetGoal(Guid id, CancellationToken ct) => View(await OwnedGoal(id, ct));

    public Task<QuranGoalView> AddGoal(QuranGoalCreate input, CancellationToken ct)
    {
        var goal = IslamicQuranGoal.Create(user.Id, input.Kind, input.Title, input.Unit, input.DailyTarget);
        return store.Write(async () =>
        {
            if ((await store.Goals(goal.UserId, archived: false, ct)).Count >= 100)
                throw new RuleViolation("Archive a goal before adding another active goal.");
            store.Add(goal);
            return View(goal);
        }, ct);
    }

    public Task<QuranGoalView> UpdateGoal(Guid id, QuranGoalUpdate input, CancellationToken ct) =>
        store.Write(async () =>
        {
            var goal = await OwnedGoal(id, ct);
            if (goal.Archived && !input.Archived && (await store.Goals(goal.UserId, archived: false, ct)).Count >= 100)
                throw new RuleViolation("Archive a goal before restoring another active goal.");
            goal.Update(input.Title, input.DailyTarget, input.Archived);
            return View(goal);
        }, ct);

    public Task<QuranLogView> SaveQuranLog(Guid id, DateOnly date, QuranLogWrite input, CancellationToken ct)
    {
        IslamicCalendar.CheckDate(date);
        return store.Write(async () =>
        {
            var goal = await OwnedGoal(id, ct);
            var log = await store.QuranLog(goal.UserId, id, date, ct);
            if (log is null)
            {
                if (goal.Archived) throw new RuleViolation("Restore the goal before recording new progress.");
                log = IslamicQuranLog.Create(goal.UserId, id, date, input.Amount, input.Passage);
                store.Add(log);
            }
            else log.Update(input.Amount, input.Passage);
            return new QuranLogView(log.GoalId, log.Date, log.Amount, log.Passage);
        }, ct);
    }

    public Task<bool> DeleteQuranLog(Guid id, DateOnly date, CancellationToken ct)
    {
        IslamicCalendar.CheckDate(date);
        return store.Write(async () =>
        {
            var goal = await OwnedGoal(id, ct);
            var log = await store.QuranLog(goal.UserId, id, date, ct);
            if (log is not null) store.Remove(log);
            return true;
        }, ct);
    }

    private async Task<IslamicSettings> CurrentSettings(CancellationToken ct) =>
        await store.Settings(user.Id, ct) ?? IslamicSettings.Create(user.Id);

    private async Task<IslamicSettings> EditableSettings(CancellationToken ct)
    {
        var settings = await store.Settings(user.Id, ct);
        if (settings is not null) return settings;
        settings = IslamicSettings.Create(user.Id);
        store.Add(settings);
        return settings;
    }

    private async Task<IslamicQuranGoal> OwnedGoal(Guid id, CancellationToken ct) =>
        await store.Goal(user.Id, id, ct) ?? throw new MissingRecord("The Quran goal was not found.");

    private static IslamicSettingsView View(IslamicSettings settings) =>
        new(settings.Location, settings.Method, settings.AsrSchool, settings.Offsets, settings.HijriAdjustment,
            Prayers.Where(settings.RemindsFor).ToArray(), settings.Ramadan);

    private static QuranGoalView View(IslamicQuranGoal goal) =>
        new(goal.Id, goal.Kind, goal.Title, goal.Unit, goal.DailyTarget, goal.Archived);
}
