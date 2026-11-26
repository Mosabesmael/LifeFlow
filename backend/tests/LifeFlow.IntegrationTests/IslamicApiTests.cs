using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace LifeFlow.IntegrationTests;

public sealed class IslamicApiTests(SqlServerApi host) : IClassFixture<SqlServerApi>
{
    [SqlServerFact]
    public async Task Prayer_records_and_location_belong_to_the_signed_in_owner()
    {
        using var owner = await SignIn();
        using var other = await SignIn();
        var location = new { city = "London", latitude = 51.5074, longitude = -0.1278, timeZone = "Europe/London" };
        using var configured = await owner.PutAsJsonAsync("/api/v1/islamic/settings", new
        {
            location, method = "muslimWorldLeague", asrSchool = "hanafi", offsets = new { fajr = 6 },
            hijriAdjustment = -1, reminders = Array.Empty<string>()
        });
        configured.EnsureSuccessStatusCode();
        var saved = await owner.GetFromJsonAsync<JsonElement>("/api/v1/islamic/settings");
        Assert.Equal("London", saved.GetProperty("location").GetProperty("city").GetString());
        var defaultSettings = await other.GetFromJsonAsync<JsonElement>("/api/v1/islamic/settings");
        Assert.Equal("Cairo", defaultSettings.GetProperty("location").GetProperty("city").GetString());

        const string date = "2026-03-20";
        const string check = $"/api/v1/islamic/prayers/{date}/fajr";
        for (var attempt = 0; attempt < 2; attempt++)
        {
            using var checkedPrayer = await owner.PutAsJsonAsync(check, new { completed = true });
            checkedPrayer.EnsureSuccessStatusCode();
        }

        var ownerDay = await owner.GetFromJsonAsync<JsonElement>($"/api/v1/islamic/day?date={date}");
        var otherDay = await other.GetFromJsonAsync<JsonElement>($"/api/v1/islamic/day?date={date}");
        Assert.Equal("fajr", Assert.Single(ownerDay.GetProperty("completedPrayers").EnumerateArray()).GetString());
        Assert.Empty(otherDay.GetProperty("completedPrayers").EnumerateArray());
        Assert.True(ownerDay.GetProperty("schedule").GetProperty("times").TryGetProperty("fajr", out _));

        using var uncheck = await owner.PutAsJsonAsync(check, new { completed = false });
        uncheck.EnsureSuccessStatusCode();
        var ownerHistory = await owner.GetFromJsonAsync<JsonElement>($"/api/v1/islamic/prayers?from={date}&to={date}");
        Assert.Empty(ownerHistory.EnumerateArray());
    }

    [SqlServerFact]
    public async Task Quran_logs_use_one_record_per_goal_and_date_with_owner_isolation()
    {
        using var owner = await SignIn();
        using var other = await SignIn();
        using var created = await owner.PostAsJsonAsync("/api/v1/islamic/quran/goals", new
        {
            kind = "memorization", title = "Surah review", unit = "verses", dailyTarget = 4
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        const string date = "2026-03-20";
        var endpoint = $"/api/v1/islamic/quran/goals/{id}/logs/{date}";
        using var denied = await other.PutAsJsonAsync(endpoint, new { amount = 2, passage = "112:1–2" });
        Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
        foreach (var amount in new[] { 2, 3 })
        {
            using var updated = await owner.PutAsJsonAsync(endpoint, new { amount, passage = "112:1–3" });
            updated.EnsureSuccessStatusCode();
        }
        var day = await owner.GetFromJsonAsync<JsonElement>($"/api/v1/islamic/day?date={date}");
        Assert.Equal(3, Assert.Single(day.GetProperty("quranLogs").EnumerateArray()).GetProperty("amount").GetInt32());
        using var deleted = await owner.DeleteAsync(endpoint);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    private async Task<HttpClient> SignIn()
    {
        var client = host.CreateClient();
        var email = $"islamic-{Guid.NewGuid():N}@example.com";
        const string password = "Long example 731! passphrase";
        using var registered = await client.PostAsJsonAsync("/api/v1/auth/register", new { email, password, displayName = "Islamic Tests" });
        registered.EnsureSuccessStatusCode();
        using var signed = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password, client = "mobile" });
        signed.EnsureSuccessStatusCode();
        var tokens = await signed.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization = new("Bearer", tokens.GetProperty("accessToken").GetString());
        return client;
    }
}
