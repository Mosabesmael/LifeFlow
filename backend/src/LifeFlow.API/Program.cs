using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using LifeFlow.API;
using LifeFlow.Application;
using LifeFlow.Infrastructure;
using LifeFlow.Infrastructure.Identity;
using LifeFlow.Infrastructure.Library;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSerilog(new LoggerConfiguration().MinimumLevel.Information()
    .MinimumLevel.Override("Microsoft.AspNetCore", Serilog.Events.LogEventLevel.Warning)
    .MinimumLevel.Override("Microsoft.EntityFrameworkCore", Serilog.Events.LogEventLevel.Warning)
    .Enrich.FromLogContext().WriteTo.Console().CreateLogger(), dispose: true);

var auth = builder.Configuration.GetSection("Auth").Get<AuthOptions>() ?? new();
var email = builder.Configuration.GetSection("Email").Get<EmailOptions>() ?? new();
byte[] signingKey;
if (string.IsNullOrWhiteSpace(auth.SigningKey) && (builder.Environment.IsDevelopment() || builder.Environment.IsEnvironment("Testing")))
    signingKey = RandomNumberGenerator.GetBytes(48);
else
    signingKey = Convert.FromBase64String(auth.SigningKey);
if (signingKey.Length < 32 || auth.AccessMinutes is < 1 or > 30 || auth.SessionDays is < 1 or > 90)
    throw new InvalidOperationException("Configure a base64 signing key with at least 32 bytes and valid session lifetimes.");
if (builder.Environment.IsProduction() &&
    (string.IsNullOrWhiteSpace(email.Host) || string.IsNullOrWhiteSpace(email.From) ||
     !Uri.TryCreate(email.WebBaseUrl, UriKind.Absolute, out var emailWebUrl) || emailWebUrl.Scheme != "https"))
    throw new InvalidOperationException("Configure SMTP and an HTTPS email link base URL in production.");

var origins = builder.Configuration.GetSection("Web:Origins").Get<string[]>() ?? [];
if (builder.Environment.IsProduction() && (origins.Length == 0 ||
    origins.Any(origin => !Uri.TryCreate(origin, UriKind.Absolute, out var parsed) || parsed.Scheme != "https")))
    throw new InvalidOperationException("Configure the allowed HTTPS web origins in production.");
builder.Services.AddSingleton(new WebOrigins(origins));
builder.Services.AddSingleton(new WorkspaceOptions(Math.Clamp(builder.Configuration.GetValue("Workspace:MaxSpaceDepth", 4), 1, 12),
    builder.Configuration.GetValue("Workspace:SyncEpoch", Guid.Empty)));
builder.Services.AddInfrastructure(builder.Configuration, auth, email, signingKey);
builder.Services.AddPlanning(builder.Configuration, builder.Environment);
builder.Services.AddLibrary(builder.Configuration, builder.Environment);
builder.Services.AddIslamicLife();
builder.Services.AddProductivity();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();
builder.Services.AddAuthorization();
builder.Services.AddCors(cors => cors.AddDefaultPolicy(policy => policy.WithOrigins(origins)
    .WithHeaders("Authorization", "Content-Type", "X-LifeFlow-Client", "X-LifeFlow-Journal")
    .WithMethods("GET", "POST", "PUT", "DELETE").AllowCredentials()));
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = 429;
    options.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "local",
        _ => new FixedWindowRateLimiterOptions { Window = TimeSpan.FromMinutes(1), PermitLimit = 30, QueueLimit = 0 }));
});
builder.Services.AddHealthChecks();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiErrors>();
builder.Services.AddOpenApi();
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false)));

var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();
if (app.Environment.IsProduction())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}
app.Use(async (context, next) =>
{
    context.Response.Headers.XContentTypeOptions = "nosniff";
    context.Response.Headers["Referrer-Policy"] = "no-referrer";
    if (context.Request.Path.StartsWithSegments("/api")) context.Response.Headers.CacheControl = "no-store";
    await next(context);
});
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
if (app.Environment.IsDevelopment()) app.MapOpenApi();
app.MapHealthChecks("/health/live");
app.MapGet("/health/ready", async (LifeFlowDbContext db, CancellationToken ct) =>
    await db.Database.CanConnectAsync(ct) && !(await db.Database.GetPendingMigrationsAsync(ct)).Any()
        ? Results.Ok() : Results.StatusCode(503));
var api = app.MapGroup("/api/v1");
api.MapAccountEndpoints();
api.MapWorkspaceEndpoints();
api.MapSyncEndpoints();
api.MapPlanningEndpoints();
api.MapLibraryEndpoints();
api.MapJournalEndpoints();
api.MapIslamicEndpoints();
api.MapProductivityEndpoints();
app.StartPlanningJobs();
app.Run();

public partial class Program;
