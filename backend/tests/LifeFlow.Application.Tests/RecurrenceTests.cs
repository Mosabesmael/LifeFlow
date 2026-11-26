using LifeFlow.Application.Planning;
using LifeFlow.Domain.Planning;

namespace LifeFlow.Application.Tests;

public sealed class RecurrenceTests
{
    [Fact]
    public void Monthly_series_preserves_the_original_day_after_a_short_month()
    {
        var jan = new DateOnly(2026, 1, 31);
        Assert.Equal(new DateOnly(2026, 2, 28), Recurrence.DueDate(jan, RepeatFrequency.Monthly, 1, 1));
        Assert.Equal(new DateOnly(2026, 3, 31), Recurrence.DueDate(jan, RepeatFrequency.Monthly, 1, 2));
    }

    [Fact]
    public void Weekly_series_keeps_local_time_across_daylight_saving()
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
        var stamp = DateTimeOffset.Parse("2026-03-01T14:00:00Z");
        Assert.Equal(DateTimeOffset.Parse("2026-03-08T13:00:00Z"), Recurrence.Shift(stamp, 7, zone));
    }

    [Fact]
    public void Quiet_hours_cross_midnight()
    {
        Assert.True(ReminderPolicy.IsQuiet(new TimeOnly(23, 0), new TimeOnly(22, 0), new TimeOnly(7, 0)));
        Assert.True(ReminderPolicy.IsQuiet(new TimeOnly(6, 59), new TimeOnly(22, 0), new TimeOnly(7, 0)));
        Assert.False(ReminderPolicy.IsQuiet(new TimeOnly(7, 0), new TimeOnly(22, 0), new TimeOnly(7, 0)));
    }
}
