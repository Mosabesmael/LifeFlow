using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace LifeFlow.IntegrationTests;

public sealed class WorkspaceApiTests : IClassFixture<SqlServerApi>
{
    private readonly SqlServerApi host;

    public WorkspaceApiTests(SqlServerApi host) => this.host = host;

    [SqlServerFact]
    public async Task Registration_login_quick_capture_and_restore()
    {
        using var client = host.CreateClient();
        var token = await RegisterAndLogin(client);
        client.DefaultRequestHeaders.Authorization = new("Bearer", token.AccessToken);

        var spaces = await client.GetFromJsonAsync<Page<Space>>("/api/v1/spaces");
        Assert.Single(spaces!.Items, space => space.IsBuiltIn);

        using var created = await client.PostAsJsonAsync("/api/v1/tasks", new { title = "  Learn EF Core  " });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var item = (await created.Content.ReadFromJsonAsync<Item>())!;
        Assert.Equal("Learn EF Core", item.Title);

        var inbox = await client.GetFromJsonAsync<Page<Item>>("/api/v1/inbox");
        Assert.Contains(inbox!.Items, task => task.Id == item.Id);

        using var completed = await client.PutAsJsonAsync($"/api/v1/tasks/{item.Id}",
            new { title = item.Title, status = "completed", version = item.Version });
        completed.EnsureSuccessStatusCode();
        var latest = (await completed.Content.ReadFromJsonAsync<Item>())!;
        Assert.NotNull(latest.CompletedAt);

        using var stale = await client.PutAsJsonAsync($"/api/v1/tasks/{item.Id}",
            new { title = "Conflicting update", version = item.Version });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);

        using var deleted = await client.DeleteAsync($"/api/v1/tasks/{item.Id}?version={latest.Version}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        using var restored = await client.PostAsJsonAsync($"/api/v1/tasks/{item.Id}/restore",
            new { version = latest.Version + 1 });
        Assert.Equal(HttpStatusCode.OK, restored.StatusCode);
    }

    [SqlServerFact]
    public async Task Owners_cannot_read_or_reference_another_owners_items()
    {
        using var first = host.CreateClient();
        using var second = host.CreateClient();
        first.DefaultRequestHeaders.Authorization = new("Bearer", (await RegisterAndLogin(first)).AccessToken);
        second.DefaultRequestHeaders.Authorization = new("Bearer", (await RegisterAndLogin(second)).AccessToken);

        using var created = await first.PostAsJsonAsync("/api/v1/spaces", new { name = "Private" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var space = (await created.Content.ReadFromJsonAsync<Space>())!;

        using var taskResponse = await first.PostAsJsonAsync("/api/v1/tasks", new { title = "Private task", spaceId = space.Id });
        Assert.Equal(HttpStatusCode.Created, taskResponse.StatusCode);
        var task = (await taskResponse.Content.ReadFromJsonAsync<Item>())!;

        Assert.Equal(HttpStatusCode.NotFound, (await second.GetAsync($"/api/v1/tasks/{task.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await second.GetAsync($"/api/v1/spaces/{space.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await second.PutAsJsonAsync($"/api/v1/tasks/{task.Id}",
            new { title = "Other account", version = task.Version })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await second.PostAsJsonAsync("/api/v1/tasks",
            new { title = "My task", spaceId = space.Id })).StatusCode);

        var list = await second.GetFromJsonAsync<Page<Item>>("/api/v1/tasks");
        Assert.Empty(list!.Items);
    }

    [SqlServerFact]
    public async Task A_different_session_credential_cannot_refresh_the_current_session()
    {
        using var client = host.CreateClient();
        var first = await RegisterAndLogin(client);
        var second = await RegisterAndLogin(client);

        using var wrongSession = await client.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            client = "mobile", refreshToken = second.RefreshToken, expectedSessionId = first.SessionId
        });
        Assert.Equal(HttpStatusCode.Unauthorized, wrongSession.StatusCode);

        using var rightSession = await client.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            client = "mobile", refreshToken = second.RefreshToken, expectedSessionId = second.SessionId
        });
        rightSession.EnsureSuccessStatusCode();
        Assert.Equal(second.SessionId, (await rightSession.Content.ReadFromJsonAsync<Tokens>())!.SessionId);
    }

    [SqlServerFact]
    public async Task Refresh_rotates_and_revocation_ends_the_session()
    {
        using var client = host.CreateClient();
        var current = await RegisterAndLogin(client);
        using var rotated = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { client = "mobile", refreshToken = current.RefreshToken });
        rotated.EnsureSuccessStatusCode();
        var next = (await rotated.Content.ReadFromJsonAsync<Tokens>())!;
        Assert.NotEqual(current.RefreshToken, next.RefreshToken);

        using var replay = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { client = "mobile", refreshToken = current.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);

        client.DefaultRequestHeaders.Authorization = new("Bearer", next.AccessToken);
        using var logout = await client.PostAsJsonAsync("/api/v1/auth/logout",
            new { client = "mobile", refreshToken = next.RefreshToken });
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/profile")).StatusCode);
    }

    private static async Task<Tokens> RegisterAndLogin(HttpClient client)
    {
        var email = $"test-{Guid.NewGuid():N}@example.com";
        const string password = "Long example 731! passphrase";
        using var registered = await client.PostAsJsonAsync("/api/v1/auth/register",
            new { email, password, displayName = "Test User" });
        Assert.Equal(HttpStatusCode.Accepted, registered.StatusCode);

        using var login = await client.PostAsJsonAsync("/api/v1/auth/login",
            new { email, password, client = "mobile", deviceName = "Integration test" });
        login.EnsureSuccessStatusCode();
        return (await login.Content.ReadFromJsonAsync<Tokens>())!;
    }

    private sealed record Tokens(string AccessToken, string RefreshToken, Guid SessionId);
    private sealed record Page<T>(IReadOnlyList<T> Items);
    private sealed record Item(Guid Id, string Title, long Version, DateTimeOffset? CompletedAt);
    private sealed record Space(Guid Id, bool IsBuiltIn);
}

public sealed class SqlServerFactAttribute : FactAttribute
{
    public SqlServerFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("LIFEFLOW_TEST_SQL")))
            Skip = "Set LIFEFLOW_TEST_SQL to a SQL Server instance that can create a dedicated test database.";
    }
}

public sealed class SqlServerApi : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string? server = Environment.GetEnvironmentVariable("LIFEFLOW_TEST_SQL");
    private readonly string databaseName = $"LifeFlowTests_{Guid.NewGuid():N}";
    private bool hostStarted;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
    }

    protected override IHost CreateHost(IHostBuilder builder)
    {
        if (string.IsNullOrWhiteSpace(server)) return base.CreateHost(builder);
        var connection = new SqlConnectionStringBuilder(server) { InitialCatalog = databaseName };
        builder.ConfigureHostConfiguration(config => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:LifeFlow"] = connection.ConnectionString,
            ["Auth:SigningKey"] = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(48)),
            ["Auth:RequireConfirmedEmail"] = "false"
        }));
        return base.CreateHost(builder);
    }

    async Task IAsyncLifetime.InitializeAsync()
    {
        if (string.IsNullOrWhiteSpace(server)) return;
        using var scope = Services.CreateScope();
        hostStarted = true;
        await scope.ServiceProvider.GetRequiredService<LifeFlowDbContext>().Database.MigrateAsync();
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        if (hostStarted)
        {
            using var scope = Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<LifeFlowDbContext>().Database.EnsureDeletedAsync();
        }
        await base.DisposeAsync();
    }
}
