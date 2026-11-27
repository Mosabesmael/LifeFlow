using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;

namespace LifeFlow.API;

public static class AccountEndpoints
{
    private const string RefreshCookie = "lifeflow-refresh";
    private const string AuthPath = "/api/v1/auth";

    public static void MapAccountEndpoints(this RouteGroupBuilder api)
    {
        var auth = api.MapGroup("/auth").WithTags("Authentication").RequireRateLimiting("auth");
        auth.MapPost("/register", async (Registration input, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.Register(input, ct);
            return Results.Accepted();
        });
        auth.MapPost("/login", async (SignIn input, IAccounts accounts, HttpContext http,
            WebOrigins origins, AuthOptions options, CancellationToken ct) =>
        {
            if (!AllowClient(input.Client, http, origins)) return Results.Forbid();
            var tokens = await accounts.Login(input, ct);
            return SendTokens(http, input.Client, tokens, options);
        });
        auth.MapPost("/refresh", async (RefreshRequest input, IAccounts accounts, HttpContext http,
            WebOrigins origins, AuthOptions options, CancellationToken ct) =>
        {
            if (!AllowClient(input.Client, http, origins)) return Results.Forbid();
            var token = input.Client == "web" ? http.Request.Cookies[RefreshCookie] : input.RefreshToken;
            return SendTokens(http, input.Client, await accounts.Refresh(input.Client, token, input.ExpectedSessionId, ct), options);
        });
        auth.MapPost("/logout", async (RefreshRequest input, IAccounts accounts, HttpContext http,
            ICurrentUser user, WebOrigins origins, CancellationToken ct) =>
        {
            if (!AllowClient(input.Client, http, origins)) return Results.Forbid();
            var authenticated = http.User.Identity?.IsAuthenticated == true;
            var expected = authenticated ? user.SessionId : input.ExpectedSessionId;
            var token = input.Client == "web" ? http.Request.Cookies[RefreshCookie] : input.RefreshToken;
            var matched = await accounts.Logout(input.Client, token, expected, ct);
            if (authenticated && !matched)
            {
                try { await accounts.RevokeSession(user.Id, user.SessionId, ct); }
                catch (MissingRecord) { }
            }
            if (input.Client == "web" && (matched || token is null || expected is null))
                http.Response.Cookies.Delete(RefreshCookie, CookieSettings(http));
            return Results.NoContent();
        });
        auth.MapPost("/confirm-email", async (ConfirmRequest input, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.ConfirmEmail(input.Email, input.Code, ct);
            return Results.NoContent();
        });
        auth.MapPost("/resend-verification", async (EmailRequest input, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.SendVerification(input.Email, ct);
            return Results.Accepted();
        });
        auth.MapPost("/forgot-password", async (EmailRequest input, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.ForgotPassword(input.Email, ct);
            return Results.Accepted();
        });
        auth.MapPost("/reset-password", async (ResetRequest input, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.ResetPassword(input.Email, input.Code, input.NewPassword, ct);
            return Results.NoContent();
        });
        auth.MapPost("/change-password", async (ChangePasswordRequest input, ICurrentUser user, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.ChangePassword(user.Id, input.CurrentPassword, input.NewPassword, ct);
            return Results.NoContent();
        }).RequireAuthorization();

        var account = api.MapGroup("").WithTags("Account").RequireAuthorization();
        account.MapGet("/profile", (ICurrentUser user, IAccounts accounts, CancellationToken ct) => accounts.GetProfile(user.Id, ct));
        account.MapPut("/profile", (ProfileRequest input, ICurrentUser user, IAccounts accounts, CancellationToken ct) =>
            accounts.UpdateProfile(user.Id, input.DisplayName, ct));
        account.MapGet("/settings", (ICurrentUser user, IAccounts accounts, CancellationToken ct) => accounts.GetPreferences(user.Id, ct));
        account.MapPut("/settings", (Preferences input, ICurrentUser user, IAccounts accounts, CancellationToken ct) =>
            accounts.UpdatePreferences(user.Id, input, ct));
        account.MapPost("/account/export", async (AccountDataRequest input, ICurrentUser user, IAccounts accounts,
            IAccountData data, CancellationToken ct) =>
        {
            if (!await accounts.VerifyPassword(user.Id, input.Password, ct)) return DataPasswordFailure();
            var archive = CreateTemporaryArchive();
            try
            {
                await data.WriteArchive(archive, ct);
                archive.Position = 0;
                return Results.File(archive, "application/octet-stream");
            }
            catch
            {
                await archive.DisposeAsync();
                throw;
            }
        }).RequireRateLimiting("auth");
        account.MapPost("/account/delete", async (AccountDataRequest input, IAccountData data, CancellationToken ct) =>
        {
            if (input.Confirmation != "delete") throw new RuleViolation("Confirm account deletion.");
            return await data.Erase(input.Password, ct) ? Results.NoContent() : DataPasswordFailure();
        }).RequireRateLimiting("auth");
        account.MapGet("/devices", (ICurrentUser user, IAccounts accounts, CancellationToken ct) =>
            accounts.ListSessions(user.Id, user.SessionId, ct));
        account.MapDelete("/devices/{id:guid}", async (Guid id, ICurrentUser user, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.RevokeSession(user.Id, id, ct);
            return Results.NoContent();
        });
        account.MapDelete("/devices", async (ICurrentUser user, IAccounts accounts, CancellationToken ct) =>
        {
            await accounts.RevokeAll(user.Id, ct);
            return Results.NoContent();
        });
    }

    private static IResult DataPasswordFailure() => Results.Problem(statusCode: 403,
        extensions: new Dictionary<string, object?> { ["code"] = "accountPassword" });

    private static FileStream CreateTemporaryArchive()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lifeflow-export-{Guid.NewGuid():N}.zip");
        var options = new FileStreamOptions
        {
            Mode = FileMode.CreateNew, Access = FileAccess.ReadWrite, Share = FileShare.None,
            Options = FileOptions.Asynchronous | FileOptions.DeleteOnClose
        };
        if (!OperatingSystem.IsWindows()) options.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
        return new FileStream(path, options);
    }

    private static bool AllowClient(string? client, HttpContext http, WebOrigins origins) => client switch
    {
        "web" => origins.Allows(http.Request),
        "mobile" => !http.Request.Headers.ContainsKey("Origin"),
        _ => throw new RuleViolation("Choose a supported client.")
    };

    private static IResult SendTokens(HttpContext http, string client, TokenPair tokens, AuthOptions options)
    {
        if (client == "mobile") return Results.Ok(new SessionResponse(tokens.AccessToken, tokens.AccessExpiresAt,
            tokens.SessionId, tokens.UserId, tokens.SessionExpiresAt, tokens.RefreshToken));
        var cookie = CookieSettings(http);
        cookie.MaxAge = TimeSpan.FromDays(options.SessionDays);
        http.Response.Cookies.Append(RefreshCookie, tokens.RefreshToken, cookie);
        return Results.Ok(new SessionResponse(tokens.AccessToken, tokens.AccessExpiresAt, tokens.SessionId, tokens.UserId, tokens.SessionExpiresAt));
    }

    private static CookieOptions CookieSettings(HttpContext http) => new()
    {
        HttpOnly = true, SameSite = SameSiteMode.Strict, Path = AuthPath,
        Secure = http.Request.IsHttps || !http.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment() ||
            http.Request.Host.Host is not ("localhost" or "127.0.0.1" or "[::1]")
    };

    public sealed record SessionResponse(string AccessToken, DateTimeOffset AccessExpiresAt, Guid SessionId, Guid UserId,
        DateTimeOffset SessionExpiresAt,
        [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
        string? RefreshToken = null);
    public sealed record RefreshRequest(string Client, string? RefreshToken, Guid? ExpectedSessionId);
    public sealed record ConfirmRequest(string Email, string Code);
    public sealed record EmailRequest(string Email);
    public sealed record ResetRequest(string Email, string Code, string NewPassword);
    public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
    public sealed record ProfileRequest(string DisplayName);
    public sealed record AccountDataRequest(string Password, string? Confirmation);
}
