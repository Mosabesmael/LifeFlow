using System.Security.Cryptography;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Library;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http.Features;

namespace LifeFlow.API;

public static class LibraryEndpoints
{
    public static void MapLibraryEndpoints(this RouteGroupBuilder api)
    {
        var library = api.MapGroup("/library").WithTags("Library").RequireAuthorization();
        library.MapGet("", ([AsParameters] LibraryFilters input, ILibraryService service, CancellationToken ct) =>
            service.List(input.ToQuery(), ct));
        library.MapGet("/{id:guid}", (Guid id, ILibraryService service, CancellationToken ct) => service.Get(id, ct));
        library.MapPost("", async (LibraryInput input, ILibraryService service, CancellationToken ct) =>
        {
            var result = await service.Save(null, input, ct);
            return Results.Created($"/api/v1/library/{result.Id}", result);
        });
        library.MapPut("/{id:guid}", (Guid id, LibraryInput input, ILibraryService service, CancellationToken ct) =>
            service.Save(id, input, ct));
        library.MapPost("/{id:guid}/state", (Guid id, LibraryStateInput input, ILibraryService service, CancellationToken ct) =>
            service.ChangeState(id, input, ct));
        library.MapPost("/{id:guid}/convert", (Guid id, LibraryConvertInput input, ILibraryService service, CancellationToken ct) =>
            service.Convert(id, input, ct));
        library.MapPost("/upload", Upload).Accepts<LibraryUploadFields>("multipart/form-data");
        library.MapGet("/storage", (ILibraryService service, CancellationToken ct) => service.StorageUsage(ct));
        library.MapPost("/{id:guid}/download-ticket", IssueTicket);

        // The protected ticket is a two-minute bearer credential checked against its issuing session on every read.
        api.MapGet("/library/download", Download).WithTags("Library").AllowAnonymous();
        api.MapGet("/search", (string? q, LibrarySearchKind? kind, int? page, int? pageSize, ILibraryService service, CancellationToken ct) =>
            service.Search(q, kind, page ?? 1, pageSize ?? 20, ct)).WithTags("Search").RequireAuthorization();
    }

    private static async Task<IResult> Upload(HttpContext context, ILibraryService service, CancellationToken ct)
    {
        const long maxRequestBytes = LibraryRegistration.MaximumFileBytes + 64 * 1024;
        if (context.Request.ContentLength > maxRequestBytes) return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
        var size = context.Features.Get<IHttpMaxRequestBodySizeFeature>();
        if (size is { IsReadOnly: false }) size.MaxRequestBodySize = maxRequestBytes;
        if (!context.Request.HasFormContentType) throw new RuleViolation("Send the upload as a multipart form.");
        IFormCollection form;
        try { form = await context.Request.ReadFormAsync(ct); }
        catch (InvalidDataException) { throw new RuleViolation("The file upload could not be read."); }
        if (form.Files.Count != 1 || form.Files.GetFile("file") is not IFormFile file)
            throw new RuleViolation("Choose one file to upload.");
        var fileInfo = new LibraryInput(LibraryKind.File, form["title"], form["body"], Tags: form["tags"],
            SpaceId: ReadGuid(form["spaceId"]), TaskId: ReadGuid(form["taskId"]), ProjectId: ReadGuid(form["projectId"]));
        await using var stream = file.OpenReadStream();
        var entry = await service.Upload(fileInfo, new LibraryFile(stream, file.FileName, file.ContentType, file.Length), ct);
        return Results.Created($"/api/v1/library/{entry.Id}", entry);
    }

    private static async Task<IResult> IssueTicket(Guid id, bool? preview, ILibraryService service, ICurrentUser user,
        IDataProtectionProvider protection, CancellationToken ct)
    {
        await service.EnsureDownload(id, ct);
        var token = Protector(protection).Protect($"{user.Id:N}:{user.SessionId:N}:{id:N}:{(preview == true ? 1 : 0)}", TimeSpan.FromMinutes(2));
        return Results.Ok(new { path = $"/api/v1/library/download?ticket={Uri.EscapeDataString(token)}" });
    }

    private static async Task<IResult> Download(string? ticket, HttpContext context, IDataProtectionProvider protection,
        IAccounts accounts, ILibraryService service, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(ticket) || ticket.Length > 1024) return Results.NotFound();
        string[] values;
        try { values = Protector(protection).Unprotect(ticket).Split(':'); }
        catch (CryptographicException) { return Results.NotFound(); }
        if (values.Length != 4 || !Guid.TryParseExact(values[0], "N", out var owner) ||
            !Guid.TryParseExact(values[1], "N", out var session) || !Guid.TryParseExact(values[2], "N", out var file) ||
            !await accounts.IsSessionActive(owner, session, ct)) return Results.NotFound();
        var resource = await service.OpenDownload(owner, file, ct);
        var preview = values[3] == "1" && resource.ContentType is "image/png" or "image/jpeg" or "text/plain";
        context.Response.Headers.ContentSecurityPolicy = "sandbox; default-src 'none'";
        return Results.File(resource.Content, resource.ContentType, preview ? null : resource.Name);
    }

    private static ITimeLimitedDataProtector Protector(IDataProtectionProvider protection) =>
        protection.CreateProtector("LifeFlow.Library.Download.v1").ToTimeLimitedDataProtector();

    private static Guid? ReadGuid(string? value)
    {
        if (string.IsNullOrEmpty(value)) return null;
        return Guid.TryParse(value, out var id) ? id : throw new RuleViolation("Choose a valid linked record.");
    }

    public sealed class LibraryFilters
    {
        public LibrarySection? Section { get; init; }
        public LibraryState? State { get; init; }
        public string? Q { get; init; }
        public Guid? SpaceId { get; init; }
        public Guid? ProjectId { get; init; }
        public LibraryResourceType? ResourceType { get; init; }
        public LibraryProgress? Progress { get; init; }
        public bool? Favorite { get; init; }
        public int? Page { get; init; }
        public int? PageSize { get; init; }

        public LibraryQuery ToQuery() => new(Section, State ?? LibraryState.Active, Q, SpaceId, ProjectId, ResourceType,
            Progress, Favorite ?? false, Page ?? 1, PageSize ?? 30);
    }

    public sealed record LibraryUploadFields(IFormFile File, string? Title, string? Body, string? Tags, Guid? SpaceId,
        Guid? TaskId, Guid? ProjectId);
}
