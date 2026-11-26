using LifeFlow.Application;

namespace LifeFlow.Application.Tests;

public sealed class LocalDayTests
{
    [Fact]
    public void Spring_clock_change_creates_a_twenty_three_hour_day()
    {
        var now = DateTimeOffset.Parse("2026-03-08T16:00:00Z");
        var window = LocalDay.From(now, TimeZoneInfo.FindSystemTimeZoneById("America/New_York"));

        Assert.Equal(new DateOnly(2026, 3, 8), window.Date);
        Assert.Equal(DateTimeOffset.Parse("2026-03-08T05:00:00Z"), window.StartUtc);
        Assert.Equal(DateTimeOffset.Parse("2026-03-09T04:00:00Z"), window.EndUtc);
    }
}
