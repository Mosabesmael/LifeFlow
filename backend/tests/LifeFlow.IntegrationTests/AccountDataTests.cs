using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace LifeFlow.IntegrationTests;

public sealed class AccountDataTests(SqlServerApi host) : IClassFixture<SqlServerApi>
{
    private const string Password = "Long example 731! passphrase";

    [SqlServerFact]
    public async Task Export_contains_owned_records_and_files_without_session_credentials()
    {
        using var owner = await new SyncApiTests(host).SignIn();
        using var other = await new SyncApiTests(host).SignIn();
        (await owner.PostAsJsonAsync("/api/v1/tasks", new { title = "Export this" })).EnsureSuccessStatusCode();
        (await other.PostAsJsonAsync("/api/v1/tasks", new { title = "Other account's task" })).EnsureSuccessStatusCode();
        var file = await CreateFile(owner);
        using var grant = await owner.PostAsJsonAsync("/api/v1/journal/unlock", new { Password });
        owner.DefaultRequestHeaders.Add("X-LifeFlow-Journal", (await grant.Content.ReadFromJsonAsync<JsonElement>())
            .GetProperty("token").GetString());
        (await owner.PostAsJsonAsync("/api/v1/journal", new { title = "Private entry", body = "Exported journal text", category = "notes" }))
            .EnsureSuccessStatusCode();

        using var denied = await owner.PostAsJsonAsync("/api/v1/account/export", new { password = "A different passphrase" });
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        using var response = await owner.PostAsJsonAsync("/api/v1/account/export", new { Password });
        response.EnsureSuccessStatusCode();
        using var archive = new ZipArchive(new MemoryStream(await response.Content.ReadAsByteArrayAsync()));
        Assert.Contains("Export this", await Read(archive, "data/Tasks.json"));
        Assert.DoesNotContain("Other account", await Read(archive, "data/Tasks.json"));
        Assert.Contains("Exported journal text", await Read(archive, "journal.json"));
        Assert.Equal("Owned attachment", await Read(archive, $"files/{file:N}"));
        Assert.Null(archive.GetEntry("data/Sessions.json"));
        Assert.Null(archive.GetEntry("data/AspNetUsers.json"));
    }

    [SqlServerFact]
    public async Task Erasure_revokes_sessions_and_removes_owned_records_without_affecting_another_account()
    {
        using var owner = await new SyncApiTests(host).SignIn();
        using var other = await new SyncApiTests(host).SignIn();
        var profile = await owner.GetFromJsonAsync<JsonElement>("/api/v1/profile");
        var id = profile.GetProperty("id").GetGuid();
        var email = profile.GetProperty("email").GetString();
        var file = await CreateFile(owner);
        (await owner.PostAsJsonAsync("/api/v1/sync/operations", new
        {
            operationId = Guid.NewGuid(), entityId = Guid.NewGuid(), kind = "saveTask", task = new { title = "Erase me" }
        })).EnsureSuccessStatusCode();
        (await other.PostAsJsonAsync("/api/v1/tasks", new { title = "Keep me" })).EnsureSuccessStatusCode();
        using var rejected = await owner.PostAsJsonAsync("/api/v1/account/delete", new { Password, confirmation = "wrong" });
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        using var erased = await owner.PostAsJsonAsync("/api/v1/account/delete", new { Password, confirmation = "delete" });
        Assert.Equal(HttpStatusCode.NoContent, erased.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await owner.GetAsync("/api/v1/profile")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await owner.PostAsJsonAsync("/api/v1/auth/login",
            new { email, Password, client = "mobile" })).StatusCode);
        var tasks = await other.GetFromJsonAsync<JsonElement>("/api/v1/tasks");
        Assert.Equal("Keep me", Assert.Single(tasks.GetProperty("items").EnumerateArray()).GetProperty("title").GetString());
        Assert.False(File.Exists(Path.Combine(Path.GetTempPath(), "LifeFlowLibraryTests", id.ToString("N"), file.ToString("N"))));
    }

    private static async Task<Guid> CreateFile(HttpClient client)
    {
        using var form = new MultipartFormDataContent();
        form.Add(new StringContent("Owned attachment", Encoding.UTF8, "text/plain"), "file", "example.txt");
        form.Add(new StringContent("example.txt"), "title");
        using var result = await client.PostAsync("/api/v1/library/upload", form);
        result.EnsureSuccessStatusCode();
        return (await result.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<string> Read(ZipArchive archive, string path)
    {
        using var reader = new StreamReader(Assert.IsType<ZipArchiveEntry>(archive.GetEntry(path)).Open());
        return await reader.ReadToEndAsync();
    }
}
