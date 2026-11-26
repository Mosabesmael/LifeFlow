namespace LifeFlow.Application;

public sealed record LocalDay(DateOnly Date, DateTimeOffset StartUtc, DateTimeOffset EndUtc)
{
    public static LocalDay From(DateTimeOffset now, TimeZoneInfo zone)
    {
        var date = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, zone).DateTime);
        return new(date, UtcBoundary(date, zone), UtcBoundary(date.AddDays(1), zone));
    }

    private static DateTimeOffset UtcBoundary(DateOnly date, TimeZoneInfo zone)
    {
        var local = date.ToDateTime(TimeOnly.MinValue);
        while (zone.IsInvalidTime(local))
            local = local.AddMinutes(1);
        var offset = zone.IsAmbiguousTime(local) ? zone.GetAmbiguousTimeOffsets(local).Max() : zone.GetUtcOffset(local);
        return new DateTimeOffset(local, offset).ToUniversalTime();
    }
}
