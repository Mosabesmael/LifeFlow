namespace LifeFlow.Application;

public sealed class RejectedCredentials() : Exception("The credentials or session are invalid.");
public sealed class EmailVerificationRequired() : Exception("Verify your email address before signing in.");
public sealed class AccountValidation(IReadOnlyDictionary<string, string[]> errors) : Exception("Check the account details.")
{
    public IReadOnlyDictionary<string, string[]> Errors { get; } = errors;
}

public sealed record Registration(string Email, string Password, string DisplayName, string Language = "en", string TimeZone = "UTC");
public sealed record SignIn(string Email, string Password, string Client, string? DeviceName);
public sealed record TokenPair(string AccessToken, string RefreshToken, DateTimeOffset AccessExpiresAt,
    Guid SessionId, Guid UserId, DateTimeOffset SessionExpiresAt);
public sealed record UserProfile(Guid Id, string Email, string DisplayName, bool EmailVerified);
public sealed record Preferences(string Language = "en", string TimeZone = "UTC", string Theme = "system",
    int FirstDayOfWeek = 1, string DateFormat = "locale", string TimeFormat = "locale", int DefaultReminderMinutes = 60,
    TimeOnly? QuietStartsAt = null, TimeOnly? QuietEndsAt = null, bool NotificationsEnabled = true,
    bool IslamicRemindersEnabled = false, bool ShowIslamicOnDashboard = true);
public sealed record DeviceView(Guid Id, string Name, string Client, DateTimeOffset CreatedAt,
    DateTimeOffset LastUsedAt, DateTimeOffset ExpiresAt, bool IsCurrent);

public interface IAccounts
{
    Task Register(Registration request, CancellationToken ct);
    Task<TokenPair> Login(SignIn request, CancellationToken ct);
    Task<TokenPair> Refresh(string client, string? refreshToken, Guid? expectedSessionId, CancellationToken ct);
    Task<bool> Logout(string client, string? refreshToken, Guid? expectedSessionId, CancellationToken ct);
    Task ConfirmEmail(string email, string code, CancellationToken ct);
    Task SendVerification(string email, CancellationToken ct);
    Task ForgotPassword(string email, CancellationToken ct);
    Task ResetPassword(string email, string code, string newPassword, CancellationToken ct);
    Task ChangePassword(Guid userId, string currentPassword, string newPassword, CancellationToken ct);
    Task<bool> VerifyPassword(Guid userId, string password, CancellationToken ct);
    Task<UserProfile> GetProfile(Guid userId, CancellationToken ct);
    Task<UserProfile> UpdateProfile(Guid userId, string displayName, CancellationToken ct);
    Task<Preferences> GetPreferences(Guid userId, CancellationToken ct);
    Task<Preferences> UpdatePreferences(Guid userId, Preferences input, CancellationToken ct);
    Task<IReadOnlyList<DeviceView>> ListSessions(Guid userId, Guid currentSessionId, CancellationToken ct);
    Task RevokeSession(Guid userId, Guid sessionId, CancellationToken ct);
    Task RevokeAll(Guid userId, CancellationToken ct);
    Task<bool> IsSessionActive(Guid userId, Guid sessionId, CancellationToken ct);
}
