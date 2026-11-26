using System.Security.Cryptography;
using System.Text;
using LifeFlow.Application.Planning;
using LifeFlow.Domain.Islamic;

namespace LifeFlow.Application.Islamic;

public sealed class IslamicPlanning(IIslamicStore store, IReminderPlanner reminders, IAccounts accounts, TimeProvider clock)
    : ICalendarPrayerSource, IRecurringReminderSource
{
    private static readonly (PrayerMoment Moment, string Name, string Arabic)[] PrayerNames =
    [
        (PrayerMoment.Fajr, "fajr", "الفجر"),
        (PrayerMoment.Dhuhr, "dhuhr", "الظهر"),
        (PrayerMoment.Asr, "asr", "العصر"),
        (PrayerMoment.Maghrib, "maghrib", "المغرب"),
        (PrayerMoment.Isha, "isha", "العشاء")
    ];

    public async Task<IReadOnlyList<CalendarPrayer>> Read(Guid userId, DateOnly from, DateOnly to, CancellationToken ct)
    {
        var settings = await store.Settings(userId, ct) ?? IslamicSettings.Create(userId);
        var result = new List<CalendarPrayer>();
        var count = Math.Min(94, to.DayNumber - from.DayNumber + 1);
        for (var index = 0; index < count; index++)
        {
            var date = from.AddDays(index);
            if (date.Year is < 1900 or > 2100) continue;
            var schedule = IslamicCalendar.For(date, settings);
            foreach (var (moment, name, _) in PrayerNames)
                if (schedule.Times[moment] is { } time) result.Add(new(name, time));
        }
        return result;
    }

    public async Task Refresh(IslamicSettings settings, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var local = IslamicCalendar.Today(now, settings.Location.TimeZone);
        if (local.Year is < 1900 or > 2100) return;
        var days = Enumerable.Range(0, 15).Select(local.AddDays).Where(date => date.Year <= 2100)
            .Select(date => IslamicCalendar.For(date, settings)).ToArray();
        var arabic = (await accounts.GetPreferences(settings.UserId, ct)).Language == "ar";

        foreach (var (moment, name, label) in PrayerNames)
        {
            var due = days.Where(_ => settings.RemindsFor(moment)).Select(day => day.Times[moment]);
            await Replace(name, arabic ? label : char.ToUpperInvariant(name[0]) + name[1..], due);
        }

        var ramadan = days.Where(day => day.RamadanActive).ToArray();
        var suhoor = ramadan.Where(_ => settings.Ramadan.SuhoorReminder)
            .Select(day => day.Times[PrayerMoment.Fajr]?.AddMinutes(-settings.Ramadan.SuhoorMinutesBeforeFajr));
        var iftar = ramadan.Where(_ => settings.Ramadan.IftarReminder).Select(day => day.Times[PrayerMoment.Maghrib]);
        await Replace("suhoor", arabic ? "السحور" : "Suhoor", suhoor);
        await Replace("iftar", arabic ? "الإفطار" : "Iftar", iftar);

        Task Replace(string key, string title, IEnumerable<DateTimeOffset?> values)
        {
            // Distinct source IDs allow users to disable each reminder independently.
            var source = new Guid(SHA256.HashData(Encoding.UTF8.GetBytes("LifeFlow.Islamic." + key))[..16]);
            return reminders.Replace(settings.UserId, ReminderKind.Islamic, source, null, title,
                values.OfType<DateTimeOffset>().Where(time => time > now).Distinct().ToArray(), ct);
        }
    }

    public async Task RefreshScheduled(CancellationToken ct)
    {
        const int batchSize = 50;
        Guid? after = null;
        while (true)
        {
            var owners = await store.ReminderOwners(after, batchSize, ct);
            foreach (var owner in owners)
            {
                await store.Write(async () =>
                {
                    var settings = await store.Settings(owner, ct);
                    if (settings is not null) await Refresh(settings, ct);
                    return true;
                }, ct);
            }
            if (owners.Count < batchSize) return;
            after = owners[^1];
        }
    }
}
