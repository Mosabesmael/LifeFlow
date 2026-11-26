using LifeFlow.Application.Islamic;
using LifeFlow.Domain.Islamic;

namespace LifeFlow.Application.Tests;

public sealed class IslamicCalendarTests
{
    [Fact]
    public void Cairo_equinox_times_and_qibla_are_in_expected_ranges()
    {
        var settings = IslamicSettings.Create(Guid.NewGuid());
        var date = new DateOnly(2026, 3, 20);
        var schedule = IslamicCalendar.For(date, settings);
        Assert.InRange(schedule.Times[PrayerMoment.Fajr]!.Value.Hour, 2, 3);
        Assert.InRange(schedule.Times[PrayerMoment.Sunrise]!.Value.Hour, 3, 4);
        Assert.InRange(schedule.Times[PrayerMoment.Dhuhr]!.Value.Hour, 10, 10);
        Assert.InRange(schedule.Times[PrayerMoment.Maghrib]!.Value.Hour, 16, 16);
        Assert.InRange(schedule.QiblaDegrees!.Value, 134, 138);
    }

    [Fact]
    public void Polar_day_reports_unavailable_sunrise_and_sunset()
    {
        var settings = IslamicSettings.Create(Guid.NewGuid());
        settings.Update(new IslamicLocation("Tromsø", 69.6492, 18.9553, "Europe/Oslo"),
            PrayerMethod.MuslimWorldLeague, AsrSchool.Standard, new PrayerOffsets(), 0, []);
        var schedule = IslamicCalendar.For(new DateOnly(2026, 6, 21), settings);
        Assert.Null(schedule.Times[PrayerMoment.Sunrise]);
        Assert.Null(schedule.Times[PrayerMoment.Maghrib]);
    }

    [Fact]
    public void Civil_epoch_and_hijri_adjustment_are_consistent()
    {
        Assert.Equal(new CivilHijriDate(1, 1, 1), IslamicCalendar.CivilHijri(new DateOnly(622, 7, 19)));
        Assert.Equal(IslamicCalendar.CivilHijri(new DateOnly(2026, 3, 19)),
            IslamicCalendar.CivilHijri(new DateOnly(2026, 3, 20), -1));
    }

    [Fact]
    public void Hanafi_asr_is_later_and_a_manual_offset_moves_the_event()
    {
        var settings = IslamicSettings.Create(Guid.NewGuid());
        var date = new DateOnly(2026, 3, 20);
        var standard = IslamicCalendar.For(date, settings);
        settings.Update(settings.Location, PrayerMethod.Egyptian, AsrSchool.Hanafi, new PrayerOffsets(Fajr: 5), 0, []);
        var hanafi = IslamicCalendar.For(date, settings);
        Assert.True(hanafi.Times[PrayerMoment.Asr] > standard.Times[PrayerMoment.Asr]);
        Assert.Equal(5, (hanafi.Times[PrayerMoment.Fajr] - standard.Times[PrayerMoment.Fajr])!.Value.TotalMinutes);
    }
}
