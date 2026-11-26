using LifeFlow.Domain;
using LifeFlow.Domain.Islamic;

namespace LifeFlow.Application.Islamic;

public sealed record CivilHijriDate(int Year, int Month, int Day);
public sealed record IslamicSchedule(DateOnly Date, string TimeZone, CivilHijriDate Hijri,
    IReadOnlyDictionary<PrayerMoment, DateTimeOffset?> Times, double? QiblaDegrees, bool RamadanActive);

public static class IslamicCalendar
{
    private const double Radians = Math.PI / 180;

    public static IslamicSchedule For(DateOnly date, IslamicSettings settings)
    {
        CheckDate(date);
        var location = settings.Location;
        var zone = TimeZone(location.TimeZone);
        var dayStart = new DateTimeOffset(date.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
        var noonDate = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(dayStart.AddMinutes(Noon(date, location.Longitude)), zone).DateTime);
        var solarDate = date.AddDays(date.DayNumber - noonDate.DayNumber);
        dayStart = new DateTimeOffset(solarDate.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
        var latitude = location.Latitude * Radians;
        var (fajrAngle, ishaAngle, ishaMinutes) = settings.Method switch
        {
            PrayerMethod.Egyptian => (19.5, 17.5, 0),
            PrayerMethod.MuslimWorldLeague => (18, 17d, 0),
            PrayerMethod.NorthAmerica => (15, 15d, 0),
            PrayerMethod.Karachi => (18, 18d, 0),
            PrayerMethod.UmmAlQura => (18.5, 0d, 90),
            _ => throw new RuleViolation("Unknown prayer method.")
        };

        var hijri = CivilHijri(date, settings.HijriAdjustment);
        var ramadan = settings.Ramadan.AppliesOn(date) &&
            (settings.Ramadan.StartsOn is not null || hijri.Month == 9);
        var midday = Noon(solarDate, location.Longitude);
        var sunrise = Crossing(solarDate, location.Longitude, latitude, _ => -0.833, beforeNoon: true);
        var sunset = Crossing(solarDate, location.Longitude, latitude, _ => -0.833, beforeNoon: false);
        var priorSunset = Crossing(solarDate.AddDays(-1), location.Longitude, latitude, _ => -0.833, beforeNoon: false) - 1440;
        var nextSunrise = Crossing(solarDate.AddDays(1), location.Longitude, latitude, _ => -0.833, beforeNoon: true) + 1440;
        var fajr = sunrise is null ? null : Crossing(solarDate, location.Longitude, latitude, _ => -fajrAngle, beforeNoon: true);
        var asrFactor = settings.AsrSchool == AsrSchool.Hanafi ? 2 : 1;
        var candidateAsr = Crossing(solarDate, location.Longitude, latitude,
            declination => Math.Atan(1 / (asrFactor + Math.Tan(Math.Abs(latitude - declination)))) / Radians,
            beforeNoon: false);
        var asr = sunset is not null && candidateAsr is not null && candidateAsr > midday && candidateAsr < sunset
            ? candidateAsr : null;
        var isha = ishaMinutes > 0
            ? sunset + ishaMinutes + ((settings.Ramadan.Enabled && settings.Ramadan.StartsOn is not null ? ramadan : hijri.Month == 9) ? 30 : 0)
            : sunset is null ? null : Crossing(solarDate, location.Longitude, latitude, _ => -ishaAngle, beforeNoon: false);

        // Limit twilight to angle / 60 of the relevant adjacent night.
        if (sunrise is { } rise && priorSunset is { } previousSet && rise > previousSet)
        {
            var limit = rise - (rise - previousSet) * fajrAngle / 60;
            fajr = Math.Max(fajr ?? limit, limit);
        }
        if (ishaMinutes == 0 && sunset is { } set && nextSunrise is { } nextRise && nextRise > set)
        {
            var limit = set + (nextRise - set) * ishaAngle / 60;
            isha = Math.Min(isha ?? limit, limit);
        }

        var times = new Dictionary<PrayerMoment, DateTimeOffset?>
        {
            [PrayerMoment.Fajr] = Time(fajr, PrayerMoment.Fajr),
            [PrayerMoment.Sunrise] = Time(sunrise, PrayerMoment.Sunrise),
            [PrayerMoment.Dhuhr] = Time(midday, PrayerMoment.Dhuhr),
            [PrayerMoment.Asr] = Time(asr, PrayerMoment.Asr),
            [PrayerMoment.Maghrib] = Time(sunset, PrayerMoment.Maghrib),
            [PrayerMoment.Isha] = Time(isha, PrayerMoment.Isha)
        };
        return new(date, location.TimeZone, hijri, times, Qibla(location.Latitude, location.Longitude), ramadan);

        DateTimeOffset? Time(double? minutes, PrayerMoment moment) => minutes is { } value
            ? dayStart.AddMinutes(Math.Floor(value + 0.5) + settings.Offsets.For(moment))
            : null;
    }

    public static DateOnly Today(DateTimeOffset now, string zone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, TimeZone(zone)).DateTime);

    public static TimeZoneInfo TimeZone(string id)
    {
        // IANA identifiers also work on the clients and keep the setting portable.
        if (string.IsNullOrWhiteSpace(id) || !TimeZoneInfo.TryConvertIanaIdToWindowsId(id, out _) ||
            !TimeZoneInfo.TryFindSystemTimeZoneById(id, out var zone))
            throw new RuleViolation("Choose an IANA time zone such as Africa/Cairo or Europe/London.");
        return zone;
    }

    public static void CheckDate(DateOnly date)
    {
        if (date.Year is < 1900 or > 2100)
            throw new RuleViolation("Choose a date from 1900 through 2100.");
    }

    public static CivilHijriDate CivilHijri(DateOnly date, int adjustment = 0)
    {
        // Tabular Islamic civil calendar: Friday epoch, alternating months and 11 leap days per 30 years.
        var days = date.DayNumber - new DateOnly(622, 7, 19).DayNumber + adjustment;
        var year = (30 * days + 10646) / 10631;
        var yearStart = 354 * (year - 1) + (3 + 11 * year) / 30;
        var month = Math.Clamp((int)Math.Ceiling((days - yearStart - 29) / 29.5) + 1, 1, 12);
        return new(year, month, days - yearStart - (int)Math.Ceiling(29.5 * (month - 1)) + 1);
    }

    private static double? Crossing(DateOnly date, double longitude, double latitude,
        Func<double, double> altitude, bool beforeNoon)
    {
        var noon = Noon(date, longitude);
        var minutes = noon;
        for (var iteration = 0; iteration < 3; iteration++)
        {
            var (equation, declination) = Solar(date, minutes);
            var cosHour = (Math.Sin(altitude(declination) * Radians) - Math.Sin(latitude) * Math.Sin(declination))
                / (Math.Cos(latitude) * Math.Cos(declination));
            if (cosHour is < -1 or > 1 || !double.IsFinite(cosHour)) return null;
            var angle = Math.Acos(cosHour) / Radians;
            minutes = 720 - 4 * (longitude + (beforeNoon ? angle : -angle)) - equation;
        }
        return minutes;
    }

    private static double Noon(DateOnly date, double longitude)
    {
        var candidate = 720 - 4 * longitude;
        return candidate - Solar(date, candidate).Equation;
    }

    // NOAA General Solar Position Calculations.
    private static (double Equation, double Declination) Solar(DateOnly date, double minutes)
    {
        var fraction = 2 * Math.PI / (DateTime.IsLeapYear(date.Year) ? 366 : 365) *
            (date.DayOfYear - 1 + (minutes - 720) / 1440);
        var equation = 229.18 * (0.000075 + 0.001868 * Math.Cos(fraction) - 0.032077 * Math.Sin(fraction)
            - 0.014615 * Math.Cos(2 * fraction) - 0.040849 * Math.Sin(2 * fraction));
        var declination = 0.006918 - 0.399912 * Math.Cos(fraction) + 0.070257 * Math.Sin(fraction)
            - 0.006758 * Math.Cos(2 * fraction) + 0.000907 * Math.Sin(2 * fraction)
            - 0.002697 * Math.Cos(3 * fraction) + 0.00148 * Math.Sin(3 * fraction);
        return (equation, declination);
    }

    private static double? Qibla(double latitude, double longitude)
    {
        const double kaabaLatitude = 21.4225 * Radians;
        var from = latitude * Radians;
        var difference = (39.8262 - longitude) * Radians;
        var east = Math.Sin(difference) * Math.Cos(kaabaLatitude);
        var north = Math.Cos(from) * Math.Sin(kaabaLatitude) - Math.Sin(from) * Math.Cos(kaabaLatitude) * Math.Cos(difference);
        if (Math.Abs(east) + Math.Abs(north) < 1e-10 || Math.Abs(latitude) == 90) return null;
        return (Math.Atan2(east, north) / Radians + 360) % 360;
    }
}
