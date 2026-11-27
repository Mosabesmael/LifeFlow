using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace LifeFlow.IntegrationTests;

public sealed class SyncApiTests(SqlServerApi host) : IClassFixture<SqlServerApi>
{
    [SqlServerFact]
    public async Task Replayed_operation_returns_the_same_result_without_creating_another_task()
    {
        using var client = await SignIn();
        var id = Guid.NewGuid();
        var operation = new { operationId = Guid.NewGuid(), entityId = id, kind = "saveTask", task = new { title = "Draft offline" } };
        using var first = await client.PostAsJsonAsync("/api/v1/sync/operations", operation);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        var accepted = await first.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(id, accepted.GetProperty("task").GetProperty("id").GetGuid());
        await client.PutAsJsonAsync($"/api/v1/tasks/{id}", new { title = "Changed online", version = 1 });
        using var replay = await client.PostAsJsonAsync("/api/v1/sync/operations", operation);
        var repeated = await replay.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Draft offline", repeated.GetProperty("task").GetProperty("title").GetString());
        var tasks = await client.GetFromJsonAsync<JsonElement>("/api/v1/tasks");
        Assert.Equal("Changed online", Assert.Single(tasks.GetProperty("items").EnumerateArray()).GetProperty("title").GetString());
    }

    [SqlServerFact]
    public async Task Delta_includes_online_changes_and_tombstones_only_for_the_current_account()
    {
        using var client = await SignIn();
        using var other = await SignIn();
        var snapshot = await client.GetFromJsonAsync<JsonElement>("/api/v1/sync");
        var cursor = snapshot.GetProperty("cursor").GetString();
        var task = await (await client.PostAsJsonAsync("/api/v1/tasks", new { title = "Visible" })).Content.ReadFromJsonAsync<JsonElement>();
        var id = task.GetProperty("id").GetGuid();
        (await client.DeleteAsync($"/api/v1/tasks/{id}?version=1")).EnsureSuccessStatusCode();
        (await other.PostAsJsonAsync("/api/v1/tasks", new { title = "Private" })).EnsureSuccessStatusCode();
        var delta = await client.GetFromJsonAsync<JsonElement>($"/api/v1/sync?cursor={cursor}");
        var tombstone = Assert.Single(delta.GetProperty("tasks").EnumerateArray());
        Assert.Equal(id, tombstone.GetProperty("id").GetGuid());
        Assert.Equal(JsonValueKind.String, tombstone.GetProperty("deletedAt").ValueKind);

        using var conflict = await client.PostAsJsonAsync("/api/v1/sync/operations",
            new { operationId = Guid.NewGuid(), entityId = id, kind = "saveTask", task = new { title = "Stale", version = 1 } });
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
        var current = await conflict.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, current.GetProperty("task").GetProperty("version").GetInt64());

        var retiredEpoch = Guid.NewGuid();
        var reset = await client.GetFromJsonAsync<JsonElement>($"/api/v1/sync?cursor={retiredEpoch:N}:0000000000000001");
        Assert.True(reset.GetProperty("reset").GetBoolean());
        using var restoredDatabaseConflict = await client.PostAsJsonAsync("/api/v1/sync/operations",
            new { operationId = Guid.NewGuid(), entityId = id, kind = "restoreTask", version = 2, epoch = retiredEpoch });
        Assert.Equal(HttpStatusCode.Conflict, restoredDatabaseConflict.StatusCode);

        using var foreign = await other.PostAsJsonAsync("/api/v1/sync/operations",
            new { operationId = Guid.NewGuid(), entityId = id, kind = "saveTask", task = new { title = "Unauthorized", version = 2 } });
        Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
    }

    internal async Task<HttpClient> SignIn()
    {
        var client = host.CreateClient();
        var email = $"test-{Guid.NewGuid():N}@example.com";
        const string password = "Long example 731! passphrase";
        (await client.PostAsJsonAsync("/api/v1/auth/register", new { email, password, displayName = "Sync Test" })).EnsureSuccessStatusCode();
        using var login = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password, client = "mobile" });
        login.EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Authorization = new("Bearer",
            (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("accessToken").GetString());
        return client;
    }
}
