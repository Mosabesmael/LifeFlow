using LifeFlow.Domain;
using LifeFlow.Domain.Planning;

namespace LifeFlow.Application.Planning;

public static class Recurrence
{
    public static DateOnly DueDate(DateOnly anchor, RepeatFrequency frequency, int interval, int index) => frequency switch
    {
        RepeatFrequency.Daily => anchor.AddDays(checked(interval * index)),
        RepeatFrequency.Weekly => anchor.AddDays(checked(interval * index * 7)),
        RepeatFrequency.Monthly => anchor.AddMonths(checked(interval * index)),
        _ => throw new RuleViolation("Choose a valid recurrence frequency.")
    };

    public static DateTimeOffset At(DateOnly date, TimeOnly time, TimeZoneInfo zone)
    {
        var local = date.ToDateTime(time);
        while (zone.IsInvalidTime(local))
            local = local.AddMinutes(1);
        var offset = zone.IsAmbiguousTime(local) ? zone.GetAmbiguousTimeOffsets(local).Max() : zone.GetUtcOffset(local);
        return new DateTimeOffset(local, offset).ToUniversalTime();
    }

    public static DateTimeOffset? Shift(DateTimeOffset? value, int days, TimeZoneInfo zone)
    {
        if (value is null) return null;
        var local = TimeZoneInfo.ConvertTime(value.Value, zone).DateTime;
        return At(DateOnly.FromDateTime(local).AddDays(days), TimeOnly.FromDateTime(local), zone);
    }
}

public static class ReminderPolicy
{
    public static bool IsQuiet(TimeOnly current, TimeOnly start, TimeOnly end) =>
        start < end ? current >= start && current < end : start > end && (current >= start || current < end);
}
