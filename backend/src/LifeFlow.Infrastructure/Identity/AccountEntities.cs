using Microsoft.AspNetCore.Identity;

namespace LifeFlow.Infrastructure.Identity;

public sealed class ApplicationUser : IdentityUser<Guid>
{
    public string DisplayName { get; set; } = string.Empty;
}

public sealed class UserSettings
{
    public Guid UserId { get; set; }
    public string Language { get; set; } = "en";
    public string TimeZone { get; set; } = "UTC";
    public string Theme { get; set; } = "system";
    public int FirstDayOfWeek { get; set; } = 1;
    public string DateFormat { get; set; } = "locale";
    public string TimeFormat { get; set; } = "locale";
    public int DefaultReminderMinutes { get; set; } = 60;
    public TimeOnly? QuietStartsAt { get; set; }
    public TimeOnly? QuietEndsAt { get; set; }
    public bool NotificationsEnabled { get; set; } = true;
    public bool IslamicRemindersEnabled { get; set; }
    public bool ShowIslamicOnDashboard { get; set; } = true;
}

public sealed class UserSession
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Client { get; set; } = null!;
    public string Name { get; set; } = null!;
    public string RefreshHash { get; set; } = null!;
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset LastUsedAt { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
}
