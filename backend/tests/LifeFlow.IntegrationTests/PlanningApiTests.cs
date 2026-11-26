using System.Net;
using System.Net.Http.Json;
using LifeFlow.Application.Planning;
using LifeFlow.Infrastructure.Persistence;
using LifeFlow.Infrastructure.Planning;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace LifeFlow.IntegrationTests;

public sealed class PlanningApiTests(SqlServerApi host) : IClassFixture<SqlServerApi>
{
    [SqlServerFact]
    public async Task Calendar_keeps_events_distinct_and_generates_one_occurrence_per_date()
    {
        using var owner = host.CreateClient();
        using var stranger = host.CreateClient();
        await Authorize(owner);
        await Authorize(stranger);
        var date = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(3);
        using var task = await owner.PostAsJsonAsync("/api/v1/tasks", new { title = "Read", scheduledDate = date });
        Assert.Equal(HttpStatusCode.Created, task.StatusCode);

        using var created = await owner.PostAsJsonAsync("/api/v1/events", new { title = "Study group", startDate = date });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var item = (await created.Content.ReadFromJsonAsync<Entry>())!;
        var recurrence = $"/api/v1/calendar/event/{item.Id}/recurrence";
        var input = new { frequency = "daily", interval = 1, endsOn = date.AddDays(2) };
        (await owner.PutAsJsonAsync(recurrence, input)).EnsureSuccessStatusCode();

        var range = $"/api/v1/calendar?from={date:yyyy-MM-dd}&to={date.AddDays(3):yyyy-MM-dd}";
        var calendar = (await owner.GetFromJsonAsync<Calendar>(range))!;
        Assert.Single(calendar.Entries, entry => entry.Kind == "task");
        Assert.Equal(3, calendar.Entries.Where(entry => entry.Kind == "event").Select(entry => entry.Date).Distinct().Count());
        Assert.Empty((await stranger.GetFromJsonAsync<Calendar>(range))!.Entries);
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.GetAsync($"/api/v1/events/{item.Id}")).StatusCode);

        (await owner.PutAsJsonAsync(recurrence, input)).EnsureSuccessStatusCode();
        Assert.Equal(3, (await owner.GetFromJsonAsync<Calendar>(range))!.Entries.Count(entry => entry.Kind == "event"));
        using var moved = await owner.PostAsJsonAsync($"/api/v1/calendar/event/{item.Id}/move", new { date = date.AddDays(3), version = item.Version });
        Assert.Equal(HttpStatusCode.NoContent, moved.StatusCode);
    }

    [SqlServerFact]
    public async Task Vacation_suppresses_matching_reminders_and_due_work_is_idempotent()
    {
        using var owner = host.CreateClient();
        await Authorize(owner);
        var now = DateTimeOffset.UtcNow;

        using var first = await owner.PostAsJsonAsync("/api/v1/reminders", new { kind = "system", title = "Pause this", dueAt = now.AddMinutes(5) });
        first.EnsureSuccessStatusCode();
        var paused = (await first.Content.ReadFromJsonAsync<Reminder>())!;
        var today = DateOnly.FromDateTime(now.UtcDateTime);
        (await owner.PutAsJsonAsync("/api/v1/notifications/vacation",
            new { startsOn = today, endsOn = today, categories = new[] { "system" }, spaceIds = Array.Empty<Guid>(), keepEssential = true }))
            .EnsureSuccessStatusCode();
        using var second = await owner.PostAsJsonAsync("/api/v1/reminders",
            new { kind = "system", title = "Keep this", dueAt = now.AddMinutes(5), essential = true });
        second.EnsureSuccessStatusCode();
        var essential = (await second.Content.ReadFromJsonAsync<Reminder>())!;

        using var scope = host.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<LifeFlowDbContext>();
        var due = now.AddSeconds(-1);
        await db.Set<ReminderRow>().Where(r => r.Id == paused.Id || r.Id == essential.Id)
            .ExecuteUpdateAsync(update => update.SetProperty(r => r.AvailableAt, due).SetProperty(r => r.DueAt, due));
        var worker = scope.ServiceProvider.GetRequiredService<NotificationWorker>();
        await worker.ProcessDue(default);
        await worker.ProcessDue(default);

        var feed = (await owner.GetFromJsonAsync<Notification[]>("/api/v1/notifications"))!;
        Assert.Equal(essential.Id, Assert.Single(feed).Id);
        Assert.Equal(ReminderState.Cancelled, (await db.Set<ReminderRow>().FindAsync(paused.Id))!.State);
    }

    [SqlServerFact]
    public async Task Productivity_persists_habits_focus_and_owner_scoped_goal_progress()
    {
        using var owner = host.CreateClient();
        using var stranger = host.CreateClient();
        await Authorize(owner);
        await Authorize(stranger);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        using var createdHabit = await owner.PostAsJsonAsync("/api/v1/productivity/habits", new
        {
            title = "Practice", isReligious = false, frequency = "daily", weekdays = Array.Empty<string>(),
            measure = "count", target = 2, reminderTime = "21:00:00"
        });
        createdHabit.EnsureSuccessStatusCode();
        var habit = (await createdHabit.Content.ReadFromJsonAsync<Reminder>())!;
        var log = $"/api/v1/productivity/habits/{habit.Id}/logs/{today:yyyy-MM-dd}";
        using var logged = await owner.PutAsJsonAsync(log, new { value = 2, isRest = false });
        logged.EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.PutAsJsonAsync(log, new { value = 2, isRest = false })).StatusCode);

        using var started = await owner.PostAsJsonAsync("/api/v1/productivity/focus", new { kind = "focus", durationSeconds = 1500 });
        started.EnsureSuccessStatusCode();
        var timer = (await started.Content.ReadFromJsonAsync<FocusSession>())!;
        using var paused = await owner.PutAsJsonAsync($"/api/v1/productivity/focus/{timer.Id}", new { action = "pause", timer.Version });
        paused.EnsureSuccessStatusCode();
        Assert.Equal("paused", (await paused.Content.ReadFromJsonAsync<FocusSession>())!.Status);

        using var goalResponse = await owner.PostAsJsonAsync("/api/v1/productivity/goals", new
        {
            title = "Learn", status = "active", progressMode = "tasks", manualProgress = 0, targetDate = today.AddDays(7)
        });
        goalResponse.EnsureSuccessStatusCode();
        var goal = (await goalResponse.Content.ReadFromJsonAsync<Goal>())!;
        var link = new { title = "Read documentation", goalId = goal.Id, status = "completed" };
        Assert.Equal(HttpStatusCode.Created, (await owner.PostAsJsonAsync("/api/v1/tasks", link)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.PostAsJsonAsync("/api/v1/tasks", link)).StatusCode);
        var goals = (await owner.GetFromJsonAsync<Goal[]>("/api/v1/productivity/goals"))!;
        Assert.Equal(100, Assert.Single(goals).Progress);
    }

    private static async Task Authorize(HttpClient client)
    {
        var email = $"planning-{Guid.NewGuid():N}@example.com";
        const string password = "Strong SQL test password 742";
        (await client.PostAsJsonAsync("/api/v1/auth/register", new { email, password, displayName = "Planning test" })).EnsureSuccessStatusCode();
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password, client = "mobile" });
        login.EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Authorization = new("Bearer", (await login.Content.ReadFromJsonAsync<Session>())!.AccessToken);
    }

    private sealed record Session(string AccessToken);
    private sealed record Entry(Guid Id, string Kind, DateOnly Date, long Version);
    private sealed record Calendar(Entry[] Entries);
    private sealed record Reminder(Guid Id);
    private sealed record Notification(Guid Id);
    private sealed record FocusSession(Guid Id, long Version, string Status);
    private sealed record Goal(Guid Id, int Progress);
}
