using System.Security.Cryptography;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Persistence;
using LifeFlow.Infrastructure.Library;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.API;

public static class JournalEndpoints
{
    public static void MapJournalEndpoints(this RouteGroupBuilder api)
    {
        var journal = api.MapGroup("/journal").WithTags("Private journal").RequireAuthorization();
        journal.MapPost("/unlock", async (UnlockJournal input, ICurrentUser user, IAccounts accounts,
            IDataProtectionProvider protection, CancellationToken ct) =>
        {
            if (!await accounts.VerifyPassword(user.Id, input.Password, ct))
                return Results.Problem(statusCode: 403, extensions: new Dictionary<string, object?> { ["code"] = "journalPassword" });
            var token = Grant(protection).Protect(SessionKey(user), TimeSpan.FromMinutes(10));
            return Results.Ok(new { token });
        }).RequireRateLimiting("auth");

        var entries = journal.MapGroup("").AddEndpointFilter(async (context, next) =>
        {
            var services = context.HttpContext.RequestServices;
            var user = services.GetRequiredService<ICurrentUser>();
            var token = context.HttpContext.Request.Headers["X-LifeFlow-Journal"].ToString();
            var allowed = false;
            if (token.Length is > 0 and <= 512)
            {
                try
                {
                    allowed = Grant(services.GetRequiredService<IDataProtectionProvider>()).Unprotect(token) == SessionKey(user);
                }
                catch (CryptographicException) { }
            }
            if (allowed) return await next(context);
            return Results.Problem(statusCode: 403, extensions: new Dictionary<string, object?> { ["code"] = "journalLocked" });
        });

        entries.MapGet("", async (int? page, ICurrentUser user, LifeFlowDbContext db, IDataProtectionProvider protection, CancellationToken ct) =>
        {
            var rows = await Owned(db, user.Id).AsNoTracking().OrderByDescending(e => e.UpdatedAt).ThenBy(e => e.Id)
                .Skip((Math.Clamp(page ?? 1, 1, 10000) - 1) * 25).Take(25).ToListAsync(ct);
            return rows.Select(e => JournalContent.Read(protection, e)).ToArray();
        });
        entries.MapPost("", (JournalWrite input, ICurrentUser user, LifeFlowDbContext db, IDataProtectionProvider protection,
            TimeProvider clock, CancellationToken ct) => Save(null, input, user, db, protection, clock, ct));
        entries.MapPut("/{id:guid}", (Guid id, JournalWrite input, ICurrentUser user, LifeFlowDbContext db, IDataProtectionProvider protection,
            TimeProvider clock, CancellationToken ct) => Save(id, input, user, db, protection, clock, ct));
    }

    private static async Task<JournalContent.JournalEntry> Save(Guid? id, JournalWrite input, ICurrentUser user,
        LifeFlowDbContext db, IDataProtectionProvider protection, TimeProvider clock, CancellationToken ct)
    {
        var title = input.Title?.Trim();
        var body = input.Body?.Trim();
        if (string.IsNullOrEmpty(title) || title.Length > 200 || string.IsNullOrEmpty(body) || body.Length > 6000 ||
            input.Category is not ("positives" or "negatives" or "notes"))
            throw new RuleViolation("Enter a journal title, category and up to 6000 characters of text.");
        var encrypted = JournalContent.Encrypt(protection, user.Id, title, body);
        var details = new LibraryDetails("Journal entry", encrypted, LibraryFormat.Text, null, input.Category, null,
            null, null, null, LibraryProgress.NotStarted);
        var now = clock.GetUtcNow();
        LibraryEntry entry;
        if (id is { } existing)
        {
            entry = await Owned(db, user.Id).SingleOrDefaultAsync(e => e.Id == existing, ct) ?? throw new MissingRecord("Journal entry");
            if (entry.Version != input.Version) throw new VersionConflict();
            entry.Update(details, now);
        }
        else
        {
            entry = LibraryEntry.Create(user.Id, LibraryKind.Journal, details, now);
            db.Add(entry);
        }
        await db.SaveChangesAsync(ct);
        return JournalContent.Read(protection, entry);
    }

    private static IQueryable<LibraryEntry> Owned(LifeFlowDbContext db, Guid owner) =>
        db.Set<LibraryEntry>().Where(e => e.UserId == owner && e.Kind == LibraryKind.Journal && e.DeletedAt == null);

    private static string SessionKey(ICurrentUser user) => $"{user.Id:N}:{user.SessionId:N}";
    private static ITimeLimitedDataProtector Grant(IDataProtectionProvider protection) =>
        protection.CreateProtector("LifeFlow.Journal.Unlock.v1").ToTimeLimitedDataProtector();
    public sealed record UnlockJournal(string Password);
    public sealed record JournalWrite(string Title, string Body, string Category, long? Version);
}
