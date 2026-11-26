using System.ComponentModel.DataAnnotations;
using System.Net.Mail;
using LifeFlow.Application;
using LifeFlow.Domain;

namespace LifeFlow.Infrastructure.Identity;

internal static class AccountInputs
{
    public static string Email(string? input)
    {
        var value = input?.Trim();
        if (string.IsNullOrEmpty(value) || value.Length > 254 || !new EmailAddressAttribute().IsValid(value) ||
            !MailAddress.TryCreate(value, out var parsed) || parsed.Address != value)
            throw new RuleViolation("Enter a valid email address.");
        return value;
    }

    public static string DisplayName(string? input)
    {
        var value = input?.Trim();
        if (string.IsNullOrEmpty(value) || value.Length > 80)
            throw new RuleViolation("Display name must contain 1 to 80 characters.");
        return value;
    }

    public static void CheckPassword(string? value)
    {
        if (string.IsNullOrEmpty(value) || value.Length > 128)
            throw new RuleViolation("Enter a password up to 128 characters.");
    }

    public static void CheckClient(string? client)
    {
        if (client is not ("web" or "mobile")) throw new RuleViolation("Choose a supported client.");
    }

    public static void CheckPreferences(Preferences input)
    {
        if (input.Language is not ("ar" or "en")) throw new RuleViolation("Choose a supported language.");
        if (input.TimeZone is not { Length: > 0 and <= 100 } ||
            (input.TimeZone != "UTC" && !TimeZoneInfo.TryConvertIanaIdToWindowsId(input.TimeZone, out _)) ||
            !TimeZoneInfo.TryFindSystemTimeZoneById(input.TimeZone, out _))
            throw new RuleViolation("Choose a valid IANA time zone.");
        if (input.Theme is not ("system" or "light" or "dark") || input.FirstDayOfWeek is < 0 or > 6 ||
            input.DateFormat is not ("locale" or "iso") || input.TimeFormat is not ("locale" or "12h" or "24h") ||
            input.DefaultReminderMinutes is < 0 or > 10080 ||
            input.QuietStartsAt.HasValue != input.QuietEndsAt.HasValue)
            throw new RuleViolation("Choose valid preference values.");
    }
}
