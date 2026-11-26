using System.Data;
using System.Text;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Identity;

public sealed class Accounts(
    LifeFlowDbContext db, UserManager<ApplicationUser> users, SignInManager<ApplicationUser> signIn,
    SessionTokens tokens, AccountEmail mail, AuthOptions options, TimeProvider clock) : IAccounts
{
    public async Task Register(Registration input, CancellationToken ct)
    {
        var email = AccountInputs.Email(input.Email);
        var name = AccountInputs.DisplayName(input.DisplayName);
        AccountInputs.CheckPassword(input.Password);
        AccountInputs.CheckPreferences(new Preferences(input.Language, input.TimeZone));
        var now = clock.GetUtcNow();
        var account = new ApplicationUser { Id = Guid.CreateVersion7(), UserName = email, Email = email, DisplayName = name };

        await using (var transaction = await db.Database.BeginTransactionAsync(ct))
        {
            try
            {
                var result = await users.CreateAsync(account, input.Password);
                if (result.Errors.Any(error => error.Code is "DuplicateEmail" or "DuplicateUserName")) return;
                Check(result);
                db.Settings.Add(new UserSettings { UserId = account.Id, Language = input.Language, TimeZone = input.TimeZone });
                db.Spaces.Add(LifeSpace.CreateIslamic(account.Id, now));
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 2601 or 2627 })
            {
                return;
            }
        }

        await SendCode(account, verification: true, ct);
    }

    public async Task<TokenPair> Login(SignIn input, CancellationToken ct)
    {
        AccountInputs.CheckClient(input.Client);
        AccountInputs.CheckPassword(input.Password);
        var email = AccountInputs.Email(input.Email);
        if (input.DeviceName?.Length > 80) throw new RuleViolation("Device name cannot exceed 80 characters.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var account = await users.FindByEmailAsync(email) ?? throw new RejectedCredentials();

        // Check password before displaying confirmation status.
        var result = await signIn.CheckPasswordSignInAsync(account, input.Password, lockoutOnFailure: true);
        if (!result.Succeeded)
        {
            await transaction.CommitAsync(ct);
            throw new RejectedCredentials();
        }
        if (options.RequireConfirmedEmail && !account.EmailConfirmed)
            throw new EmailVerificationRequired();

        var now = clock.GetUtcNow();
        var refresh = SessionTokens.NewRefresh();
        var session = new UserSession
        {
            Id = Guid.CreateVersion7(), UserId = account.Id, Client = input.Client,
            Name = string.IsNullOrWhiteSpace(input.DeviceName) ? (input.Client == "web" ? "Browser" : "Mobile") : input.DeviceName.Trim(),
            RefreshHash = SessionTokens.Hash(refresh), CreatedAt = now, LastUsedAt = now, ExpiresAt = now.AddDays(options.SessionDays)
        };
        db.Sessions.Add(session);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return tokens.Issue(session, refresh, now);
    }

    public async Task<TokenPair> Refresh(string client, string? refreshToken, Guid? expectedSessionId, CancellationToken ct)
    {
        AccountInputs.CheckClient(client);
        if (refreshToken is not { Length: 64 }) throw new RejectedCredentials();
        var now = clock.GetUtcNow();
        var hash = SessionTokens.Hash(refreshToken);
        var active = Active(hash, client, now, expectedSessionId);
        var session = await active.AsNoTracking().SingleOrDefaultAsync(ct)
            ?? throw new RejectedCredentials();
        var refresh = SessionTokens.NewRefresh();
        var nextHash = SessionTokens.Hash(refresh);
        var updated = await active.ExecuteUpdateAsync(update => update
            .SetProperty(s => s.RefreshHash, nextHash).SetProperty(s => s.LastUsedAt, now), ct);
        if (updated != 1) throw new RejectedCredentials();
        return tokens.Issue(session, refresh, now);
    }

    public async Task<bool> Logout(string client, string? refreshToken, Guid? expectedSessionId, CancellationToken ct)
    {
        AccountInputs.CheckClient(client);
        if (refreshToken is not { Length: 64 }) return false;
        var now = clock.GetUtcNow();
        return await Active(SessionTokens.Hash(refreshToken), client, now, expectedSessionId)
            .ExecuteUpdateAsync(update => update.SetProperty(s => s.RevokedAt, now), ct) == 1;
    }

    private IQueryable<UserSession> Active(string hash, string client, DateTimeOffset now, Guid? expectedSessionId) => db.Sessions
        .Where(s => s.RefreshHash == hash && s.Client == client && s.RevokedAt == null && s.ExpiresAt > now &&
            (expectedSessionId == null || s.Id == expectedSessionId));

    public async Task ConfirmEmail(string email, string code, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        var account = await users.FindByEmailAsync(AccountInputs.Email(email)) ?? throw new RejectedCredentials();
        Check(await users.ConfirmEmailAsync(account, DecodeCode(code)));
    }

    public async Task SendVerification(string email, CancellationToken ct)
    {
        var account = await users.FindByEmailAsync(AccountInputs.Email(email));
        if (account is { EmailConfirmed: false }) await SendCode(account, verification: true, ct);
    }

    public async Task ForgotPassword(string email, CancellationToken ct)
    {
        var account = await users.FindByEmailAsync(AccountInputs.Email(email));
        if (account is { EmailConfirmed: true }) await SendCode(account, verification: false, ct);
    }

    public async Task ResetPassword(string email, string code, string newPassword, CancellationToken ct)
    {
        AccountInputs.CheckPassword(newPassword);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var account = await users.FindByEmailAsync(AccountInputs.Email(email)) ?? throw new RejectedCredentials();
        Check(await users.ResetPasswordAsync(account, DecodeCode(code), newPassword));
        await RevokeAll(account.Id, ct);
        await transaction.CommitAsync(ct);
    }

    public async Task<bool> VerifyPassword(Guid userId, string password, CancellationToken ct)
    {
        AccountInputs.CheckPassword(password);
        ct.ThrowIfCancellationRequested();
        var account = await users.FindByIdAsync(userId.ToString());
        return account is not null && (await signIn.CheckPasswordSignInAsync(account, password, lockoutOnFailure: true)).Succeeded;
    }

    public async Task ChangePassword(Guid userId, string currentPassword, string newPassword, CancellationToken ct)
    {
        AccountInputs.CheckPassword(currentPassword);
        AccountInputs.CheckPassword(newPassword);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var account = await RequireUser(userId);
        Check(await users.ChangePasswordAsync(account, currentPassword, newPassword));
        await RevokeAll(userId, ct);
        await transaction.CommitAsync(ct);
    }

    public async Task<UserProfile> GetProfile(Guid userId, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        return Profile(await RequireUser(userId));
    }

    public async Task<UserProfile> UpdateProfile(Guid userId, string displayName, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        var account = await RequireUser(userId);
        account.DisplayName = AccountInputs.DisplayName(displayName);
        Check(await users.UpdateAsync(account));
        return Profile(account);
    }

    public async Task<Preferences> GetPreferences(Guid userId, CancellationToken ct) =>
        View(await db.Settings.AsNoTracking().SingleAsync(s => s.UserId == userId, ct));

    public async Task<Preferences> UpdatePreferences(Guid userId, Preferences input, CancellationToken ct)
    {
        AccountInputs.CheckPreferences(input);
        var settings = await db.Settings.SingleAsync(s => s.UserId == userId, ct);
        settings.Language = input.Language;
        settings.TimeZone = input.TimeZone;
        settings.Theme = input.Theme;
        settings.FirstDayOfWeek = input.FirstDayOfWeek;
        settings.DateFormat = input.DateFormat;
        settings.TimeFormat = input.TimeFormat;
        settings.DefaultReminderMinutes = input.DefaultReminderMinutes;
        settings.QuietStartsAt = input.QuietStartsAt;
        settings.QuietEndsAt = input.QuietEndsAt;
        settings.NotificationsEnabled = input.NotificationsEnabled;
        settings.IslamicRemindersEnabled = input.IslamicRemindersEnabled;
        settings.ShowIslamicOnDashboard = input.ShowIslamicOnDashboard;
        await db.SaveChangesAsync(ct);
        return View(settings);
    }

    public async Task<IReadOnlyList<DeviceView>> ListSessions(Guid userId, Guid currentSessionId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        return await db.Sessions.AsNoTracking().Where(s => s.UserId == userId && s.RevokedAt == null && s.ExpiresAt > now)
            .OrderByDescending(s => s.LastUsedAt).Select(s => new DeviceView(s.Id, s.Name, s.Client, s.CreatedAt,
                s.LastUsedAt, s.ExpiresAt, s.Id == currentSessionId)).ToListAsync(ct);
    }

    public async Task RevokeSession(Guid userId, Guid sessionId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var count = await db.Sessions.Where(s => s.Id == sessionId && s.UserId == userId && s.RevokedAt == null)
            .ExecuteUpdateAsync(update => update.SetProperty(s => s.RevokedAt, now), ct);
        if (count == 0) throw new MissingRecord("Session");
    }

    public async Task RevokeAll(Guid userId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        await db.Sessions.Where(s => s.UserId == userId && s.RevokedAt == null)
            .ExecuteUpdateAsync(update => update.SetProperty(s => s.RevokedAt, now), ct);
    }

    public Task<bool> IsSessionActive(Guid userId, Guid sessionId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        return db.Sessions.AnyAsync(s => s.Id == sessionId && s.UserId == userId && s.RevokedAt == null && s.ExpiresAt > now, ct);
    }

    private async Task SendCode(ApplicationUser account, bool verification, CancellationToken ct)
    {
        var token = verification ? await users.GenerateEmailConfirmationTokenAsync(account) :
            await users.GeneratePasswordResetTokenAsync(account);
        var route = verification ? "verify-email" : "reset-password";
        var subject = verification ? "Verify your LifeFlow email" : "Reset your LifeFlow password";
        var code = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
        await mail.Send(account.Email!, route, subject, code, ct);
    }

    private async Task<ApplicationUser> RequireUser(Guid id) =>
        await users.FindByIdAsync(id.ToString()) ?? throw new MissingRecord("Account");

    private static string DecodeCode(string? code)
    {
        if (string.IsNullOrWhiteSpace(code) || code.Length > 2048) throw new RejectedCredentials();
        try { return Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(code)); }
        catch (FormatException) { throw new RejectedCredentials(); }
    }

    private static UserProfile Profile(ApplicationUser user) => new(user.Id, user.Email!, user.DisplayName, user.EmailConfirmed);

    private static Preferences View(UserSettings s) => new(s.Language, s.TimeZone, s.Theme, s.FirstDayOfWeek, s.DateFormat,
        s.TimeFormat, s.DefaultReminderMinutes, s.QuietStartsAt, s.QuietEndsAt, s.NotificationsEnabled,
        s.IslamicRemindersEnabled, s.ShowIslamicOnDashboard);

    private static void Check(IdentityResult result)
    {
        if (!result.Succeeded)
            throw new AccountValidation(new Dictionary<string, string[]> { ["account"] = result.Errors.Select(e => e.Description).ToArray() });
    }
}
