namespace LifeFlow.Infrastructure.Identity;

public sealed class AuthOptions
{
    public string Issuer { get; init; } = "LifeFlow";
    public string Audience { get; init; } = "LifeFlow.Clients";
    public string SigningKey { get; init; } = "";
    public bool RequireConfirmedEmail { get; init; } = true;
    public int AccessMinutes { get; init; } = 10;
    public int SessionDays { get; init; } = 30;
}

public sealed class EmailOptions
{
    public string WebBaseUrl { get; init; } = "http://localhost:5173";
    public string? DevelopmentMailbox { get; init; }
    public string Host { get; init; } = "";
    public int Port { get; init; } = 587;
    public string From { get; init; } = "";
    public string Username { get; init; } = "";
    public string Password { get; init; } = "";
}
