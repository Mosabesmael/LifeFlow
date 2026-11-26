namespace LifeFlow.Domain.Islamic;

public enum PrayerMoment { Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha }
public enum PrayerMethod { Egyptian, MuslimWorldLeague, NorthAmerica, Karachi, UmmAlQura }
public enum AsrSchool { Standard, Hanafi }
public enum QuranGoalKind { Reading, Memorization }
public enum QuranUnit { Pages, Verses, Minutes }

public sealed record IslamicLocation(string City, double Latitude, double Longitude, string TimeZone)
{
    public static IslamicLocation Cairo { get; } = new("Cairo", 30.0444, 31.2357, "Africa/Cairo");
}

public sealed record PrayerOffsets(int Fajr = 0, int Sunrise = 0, int Dhuhr = 0, int Asr = 0, int Maghrib = 0, int Isha = 0)
{
    public int For(PrayerMoment moment) => moment switch
    {
        PrayerMoment.Fajr => Fajr, PrayerMoment.Sunrise => Sunrise, PrayerMoment.Dhuhr => Dhuhr,
        PrayerMoment.Asr => Asr, PrayerMoment.Maghrib => Maghrib, PrayerMoment.Isha => Isha,
        _ => throw new RuleViolation("Unknown prayer.")
    };
}

public sealed record RamadanPlan(bool Enabled = false, DateOnly? StartsOn = null, DateOnly? EndsOn = null,
    bool SuhoorReminder = false, bool IftarReminder = false, int SuhoorMinutesBeforeFajr = 30)
{
    public bool AppliesOn(DateOnly date) => Enabled &&
        (StartsOn is null || date >= StartsOn) && (EndsOn is null || date <= EndsOn);
}

public sealed class IslamicSettings
{
    private IslamicSettings() { }
    public Guid UserId { get; private set; }
    public IslamicLocation Location { get; private set; } = IslamicLocation.Cairo;
    public PrayerMethod Method { get; private set; } = PrayerMethod.Egyptian;
    public AsrSchool AsrSchool { get; private set; }
    public PrayerOffsets Offsets { get; private set; } = new();
    public int HijriAdjustment { get; private set; }
    public int ReminderMask { get; private set; }
    public RamadanPlan Ramadan { get; private set; } = new();

    public static IslamicSettings Create(Guid userId) => new() { UserId = userId };

    public void Update(IslamicLocation location, PrayerMethod method, AsrSchool asrSchool,
        PrayerOffsets offsets, int hijriAdjustment, IReadOnlyList<PrayerMoment> reminders)
    {
        if (string.IsNullOrWhiteSpace(location.City) || location.City.Trim().Length > 100 ||
            !double.IsFinite(location.Latitude) || Math.Abs(location.Latitude) > 90 ||
            !double.IsFinite(location.Longitude) || Math.Abs(location.Longitude) > 180 ||
            string.IsNullOrWhiteSpace(location.TimeZone) || location.TimeZone.Trim().Length > 100)
            throw new RuleViolation("Enter a city, valid coordinates, and a time zone.");
        if (!Enum.IsDefined(method) || !Enum.IsDefined(asrSchool))
            throw new RuleViolation("Choose a supported prayer calculation convention.");
        if (hijriAdjustment is < -2 or > 2 || Enum.GetValues<PrayerMoment>().Any(moment => Math.Abs((long)offsets.For(moment)) > 120))
            throw new RuleViolation("Prayer offsets must be within two hours and Hijri adjustment within two days.");
        var mask = 0;
        foreach (var prayer in reminders)
        {
            CheckPrayer(prayer);
            mask |= 1 << (int)prayer;
        }
        Location = location with { City = location.City.Trim(), TimeZone = location.TimeZone.Trim() };
        Method = method;
        AsrSchool = asrSchool;
        Offsets = offsets;
        HijriAdjustment = hijriAdjustment;
        ReminderMask = mask;
    }

    public void ConfigureRamadan(RamadanPlan plan)
    {
        if ((plan.StartsOn is null) != (plan.EndsOn is null) ||
            (plan.StartsOn is { } start && plan.EndsOn is { } end && (end < start || end.DayNumber - start.DayNumber > 30)) ||
            plan.SuhoorMinutesBeforeFajr is < 0 or > 180)
            throw new RuleViolation("Enter a Ramadan date range of up to 31 days and a suhoor offset of up to three hours.");
        Ramadan = plan;
    }

    public bool RemindsFor(PrayerMoment prayer) => (ReminderMask & (1 << (int)prayer)) != 0;

    public static void CheckPrayer(PrayerMoment prayer)
    {
        if (!Enum.IsDefined(prayer) || prayer == PrayerMoment.Sunrise)
            throw new RuleViolation("Choose one of the five daily prayers.");
    }
}

public sealed class IslamicPrayerLog
{
    private IslamicPrayerLog() { }
    public Guid UserId { get; private init; }
    public DateOnly Date { get; private init; }
    public PrayerMoment Prayer { get; private init; }

    public static IslamicPrayerLog Complete(Guid userId, DateOnly date, PrayerMoment prayer)
    {
        IslamicSettings.CheckPrayer(prayer);
        return new() { UserId = userId, Date = date, Prayer = prayer };
    }
}

public sealed class IslamicQuranGoal
{
    private IslamicQuranGoal() { }

    public Guid Id { get; private init; }
    public Guid UserId { get; private init; }
    public QuranGoalKind Kind { get; private set; }
    public string Title { get; private set; } = "";
    public QuranUnit Unit { get; private set; }
    public int DailyTarget { get; private set; }
    public bool Archived { get; private set; }

    public static IslamicQuranGoal Create(Guid userId, QuranGoalKind kind, string title, QuranUnit unit, int dailyTarget)
    {
        var goal = new IslamicQuranGoal { Id = Guid.NewGuid(), UserId = userId, Kind = kind, Unit = unit };
        goal.Update(title, dailyTarget, false);
        if (!Enum.IsDefined(kind) || !Enum.IsDefined(unit))
            throw new RuleViolation("Choose a Quran goal type and unit.");
        return goal;
    }

    public void Update(string title, int dailyTarget, bool archived)
    {
        if (string.IsNullOrWhiteSpace(title) || title.Trim().Length > 120 || dailyTarget is < 1 or > 10000)
            throw new RuleViolation("Enter a goal title and a daily target between 1 and 10,000.");
        Title = title.Trim();
        DailyTarget = dailyTarget;
        Archived = archived;
    }
}

public sealed class IslamicQuranLog
{
    private IslamicQuranLog() { }

    public Guid UserId { get; private init; }
    public Guid GoalId { get; private init; }
    public DateOnly Date { get; private init; }
    public int Amount { get; private set; }
    public string? Passage { get; private set; }

    public static IslamicQuranLog Create(Guid userId, Guid goalId, DateOnly date, int amount, string? passage)
    {
        var log = new IslamicQuranLog { UserId = userId, GoalId = goalId, Date = date };
        log.Update(amount, passage);
        return log;
    }

    public void Update(int amount, string? passage)
    {
        if (amount is < 1 or > 10000 || passage?.Trim().Length > 200)
            throw new RuleViolation("Enter an amount between 1 and 10,000 and an optional passage reference.");
        Amount = amount;
        Passage = string.IsNullOrWhiteSpace(passage) ? null : passage.Trim();
    }
}
