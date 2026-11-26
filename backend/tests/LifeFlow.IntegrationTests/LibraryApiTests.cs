using System.Net;
using System.Net.Http.Json;
using System.Text;

namespace LifeFlow.IntegrationTests;

public sealed class LibraryApiTests(SqlServerApi host) : IClassFixture<SqlServerApi>
{
    [SqlServerFact]
    public async Task Journal_requires_the_current_accounts_password_and_stays_out_of_library_search()
    {
        using var owner = await SignIn();
        using var other = await SignIn();
        Assert.Equal(HttpStatusCode.Forbidden, (await owner.GetAsync("/api/v1/journal")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await owner.PostAsJsonAsync("/api/v1/journal/unlock",
            new { password = "Wrong password" })).StatusCode);
        using var unlocked = await owner.PostAsJsonAsync("/api/v1/journal/unlock",
            new { password = "Long example 731! passphrase" });
        unlocked.EnsureSuccessStatusCode();
        var grant = (await unlocked.Content.ReadFromJsonAsync<JournalGrant>())!;
        owner.DefaultRequestHeaders.Add("X-LifeFlow-Journal", grant.Token);
        other.DefaultRequestHeaders.Add("X-LifeFlow-Journal", grant.Token);
        using var created = await owner.PostAsJsonAsync("/api/v1/journal",
            new { title = "Private journal", body = "SecretMarker365", category = "notes" });
        created.EnsureSuccessStatusCode();
        var entry = (await created.Content.ReadFromJsonAsync<Entry>())!;
        Assert.Equal("SecretMarker365", Assert.Single((await owner.GetFromJsonAsync<Entry[]>("/api/v1/journal"))!).Body);
        Assert.Equal(HttpStatusCode.Forbidden, (await other.GetAsync("/api/v1/journal")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await owner.GetAsync($"/api/v1/library/{entry.Id}")).StatusCode);
        Assert.Empty((await owner.GetFromJsonAsync<Page<SearchHit>>("/api/v1/search?q=SecretMarker365"))!.Items);
    }

    private sealed record JournalGrant(string Token);

    [SqlServerFact]
    public async Task Notes_are_owned_searchable_and_restorable()
    {
        using var owner = await SignIn();
        using var other = await SignIn();
        using var created = await owner.PostAsJsonAsync("/api/v1/library", new
        {
            kind = "note", title = "Personal note", body = "واجهة <script> stays text", format = "markdown"
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var note = (await created.Content.ReadFromJsonAsync<Entry>())!;
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/v1/library/{note.Id}")).StatusCode);
        var ownResults = await owner.GetFromJsonAsync<Page<SearchHit>>("/api/v1/search?q=واجهة");
        var otherResults = await other.GetFromJsonAsync<Page<SearchHit>>("/api/v1/search?q=واجهة");
        Assert.Contains(ownResults!.Items, x => x.Id == note.Id);
        Assert.Empty(otherResults!.Items);

        var pinned = await Change(owner, note, "pin");
        Assert.True(pinned.IsPinned);
        var archived = await Change(owner, pinned, "archive");
        Assert.NotNull(archived.ArchivedAt);
        var trashed = await Change(owner, archived, "trash");
        Assert.NotNull(trashed.DeletedAt);
        var restored = await Change(owner, trashed, "restore");
        Assert.Null(restored.DeletedAt);
        Assert.Null(restored.ArchivedAt);
    }

    [SqlServerFact]
    public async Task Brain_dump_conversion_preserves_original_and_creates_an_inbox_task_once()
    {
        using var owner = await SignIn();
        const string body = "Call the library\nRemember a book";
        using var draft = await owner.PostAsJsonAsync("/api/v1/library", new { kind = "brainDump", body });
        Assert.Equal(HttpStatusCode.Created, draft.StatusCode);
        var entry = (await draft.Content.ReadFromJsonAsync<Entry>())!;
        var request = new { target = "inbox", selectedText = "Remember a book", version = entry.Version, requestId = Guid.NewGuid() };
        using var converted = await owner.PostAsJsonAsync($"/api/v1/library/{entry.Id}/convert", request);
        converted.EnsureSuccessStatusCode();
        using var retried = await owner.PostAsJsonAsync($"/api/v1/library/{entry.Id}/convert", request);
        retried.EnsureSuccessStatusCode();
        var task = (await converted.Content.ReadFromJsonAsync<Conversion>())!;
        Assert.Equal(task.Id, (await retried.Content.ReadFromJsonAsync<Conversion>())!.Id);
        var inbox = (await owner.GetFromJsonAsync<Page<SearchHit>>("/api/v1/inbox"))!;
        Assert.Single(inbox.Items, x => x.Id == task.Id && x.Title == request.selectedText);
        Assert.Equal(body, (await owner.GetFromJsonAsync<Entry>($"/api/v1/library/{entry.Id}"))!.Body);
    }

    [SqlServerFact]
    public async Task Private_files_require_a_session_bound_ticket_and_validate_content()
    {
        using var owner = await SignIn();
        using var other = await SignIn();
        using var rejected = await Upload(owner, "bad.png", "image/png", "not an image");
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        using var file = await Upload(owner, "readme.txt", "text/plain", "Private file content");
        Assert.Equal(HttpStatusCode.Created, file.StatusCode);
        var entry = (await file.Content.ReadFromJsonAsync<Entry>())!;
        var endpoint = $"/api/v1/library/{entry.Id}/download-ticket";
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsync(endpoint, null)).StatusCode);
        using var issued = await owner.PostAsync(endpoint, null);
        issued.EnsureSuccessStatusCode();
        var ticket = (await issued.Content.ReadFromJsonAsync<Download>())!;
        using var anonymous = host.CreateClient();
        using var response = await anonymous.GetAsync(ticket.Path);
        Assert.Equal("attachment", response.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Equal("Private file content", await response.Content.ReadAsStringAsync());
        using var loggedOut = await owner.DeleteAsync("/api/v1/devices");
        loggedOut.EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(ticket.Path)).StatusCode);
    }

    private async Task<HttpClient> SignIn()
    {
        var client = host.CreateClient();
        var email = $"library-{Guid.NewGuid():N}@example.com";
        const string password = "Long example 731! passphrase";
        using var registered = await client.PostAsJsonAsync("/api/v1/auth/register", new { email, password, displayName = "Library Tests" });
        registered.EnsureSuccessStatusCode();
        using var loggedIn = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password, client = "mobile" });
        loggedIn.EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Authorization = new("Bearer", (await loggedIn.Content.ReadFromJsonAsync<Auth>())!.AccessToken);
        return client;
    }

    private static async Task<Entry> Change(HttpClient client, Entry entry, string action)
    {
        using var result = await client.PostAsJsonAsync($"/api/v1/library/{entry.Id}/state", new { action, entry.Version });
        result.EnsureSuccessStatusCode();
        return (await result.Content.ReadFromJsonAsync<Entry>())!;
    }

    private static async Task<HttpResponseMessage> Upload(HttpClient client, string name, string mime, string value)
    {
        using var form = new MultipartFormDataContent();
        form.Add(new StringContent(value, Encoding.UTF8, mime), "file", name);
        form.Add(new StringContent(name), "title");
        return await client.PostAsync("/api/v1/library/upload", form);
    }

    private sealed record Auth(string AccessToken);
    private sealed record Entry(Guid Id, string Body, long Version, bool IsPinned, DateTimeOffset? ArchivedAt, DateTimeOffset? DeletedAt);
    private sealed record Conversion(Guid Id);
    private sealed record Download(string Path);
    private sealed record SearchHit(Guid Id, string Title);
    private sealed record Page<T>(IReadOnlyList<T> Items);
}
