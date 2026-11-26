using Hangfire;
using Hangfire.SqlServer;
using LifeFlow.Application.Planning;
using LifeFlow.Domain.Planning;
using LifeFlow.Infrastructure.Planning;

namespace LifeFlow.API;

public static class PlanningEndpoints
{
    public static IServiceCollection AddPlanning(this IServiceCollection services, IConfiguration config, IHostEnvironment environment)
    {
        services.AddScoped<ReminderPlanner>();
        services.AddScoped<IReminderPlanner>(provider => provider.GetRequiredService<ReminderPlanner>());
        services.AddScoped<ICalendar, CalendarService>();
        services.AddScoped<INotifications, NotificationsService>();
        services.AddScoped<RepeatService>();
        services.AddScoped<NotificationWorker>();
        services.AddScoped<PushTransport>();
        services.AddScoped<AdvancedTasksService>();
        services.AddScoped<ProductivityReminders>();
        services.AddScoped<IRecurringReminderSource>(provider => provider.GetRequiredService<ProductivityReminders>());
        services.AddSingleton(config.GetSection("Push").Get<PushOptions>() ?? new());
        services.AddHttpClient("LifeFlowPush", client => client.Timeout = TimeSpan.FromSeconds(12))
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });

        if (JobsEnabled(config, environment))
        {
            var connection = config.GetConnectionString("LifeFlow") ??
                throw new InvalidOperationException("Configure a SQL Server connection for background jobs.");
            services.AddHangfire(options => options.SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
                .UseSimpleAssemblyNameTypeSerializer().UseRecommendedSerializerSettings()
                .UseSqlServerStorage(connection, new SqlServerStorageOptions { TryAutoDetectSchemaDependentOptions = false }));
            services.AddHangfireServer(options => options.WorkerCount = 2);
            services.AddAuthorizationBuilder().AddPolicy("JobOperator", policy => policy.RequireAuthenticatedUser()
                .RequireAssertion(context => Guid.TryParse(context.User.FindFirst("sub")?.Value, out var id) &&
                    config.GetSection("BackgroundJobs:Operators").Get<Guid[]>()?.Contains(id) == true));
        }
        return services;
    }

    public static void StartPlanningJobs(this WebApplication app)
    {
        if (!JobsEnabled(app.Configuration, app.Environment)) return;
        var jobs = app.Services.GetRequiredService<IRecurringJobManager>();
        jobs.AddOrUpdate<PlanningJobs>("lifeflow-reminders", work => work.Deliver(CancellationToken.None), Cron.Minutely);
        jobs.AddOrUpdate<PlanningJobs>("lifeflow-recurrence", work => work.Generate(CancellationToken.None), Cron.Hourly);
        if (app.Configuration.GetValue("BackgroundJobs:ShowDashboard", false))
            app.MapHangfireDashboard("/jobs", new DashboardOptions { Authorization = [] }).RequireAuthorization("JobOperator");
    }

    private static bool JobsEnabled(IConfiguration config, IHostEnvironment environment) =>
        config.GetValue("BackgroundJobs:Enabled", !environment.IsEnvironment("Testing"));

    public static void MapPlanningEndpoints(this RouteGroupBuilder api)
    {
        var taskTools = api.MapGroup("/tasks").WithTags("Task tools").RequireAuthorization();
        taskTools.MapGet("/{id:guid}/details", (Guid id, AdvancedTasksService service, CancellationToken ct) => service.Get(id, ct));
        taskTools.MapPut("/{id:guid}/details", (Guid id, TaskMetadataWrite input, AdvancedTasksService service, CancellationToken ct) =>
            service.Save(id, input, ct));
        taskTools.MapPost("/{id:guid}/duplicate", async (Guid id, AdvancedTasksService service, CancellationToken ct) =>
        {
            var copy = await service.Duplicate(id, ct);
            return Results.Created($"/api/v1/tasks/{copy}", new { id = copy });
        });
        taskTools.MapPost("/bulk", async (BulkTasks input, AdvancedTasksService service, CancellationToken ct) =>
        {
            await service.Bulk(input, ct);
            return Results.NoContent();
        });
        var calendar = api.MapGroup("/calendar").WithTags("Calendar").RequireAuthorization();
        calendar.MapGet("", (DateOnly from, DateOnly to, Guid? spaceId, bool? prayers, ICalendar service, CancellationToken ct) =>
            service.Read(from, to, spaceId, prayers ?? false, ct));
        calendar.MapPost("/{kind}/{id:guid}/move", async (string kind, Guid id, CalendarMove input, ICalendar service, CancellationToken ct) =>
        {
            await service.Move(ApiValues.Choice<ScheduledKind>(kind), id, input.Date, input.Version, ct);
            return Results.NoContent();
        });

        var events = api.MapGroup("/events").WithTags("Calendar").RequireAuthorization();
        events.MapGet("/{id:guid}", (Guid id, ICalendar service, CancellationToken ct) => service.Event(id, ct));
        events.MapPost("", async (EventWrite input, ICalendar service, CancellationToken ct) =>
        {
            var item = await service.SaveEvent(null, input, ct);
            return Results.Created($"/api/v1/events/{item.Id}", item);
        });
        events.MapPut("/{id:guid}", (Guid id, EventWrite input, ICalendar service, CancellationToken ct) => service.SaveEvent(id, input, ct));
        events.MapDelete("/{id:guid}", async (Guid id, long version, ICalendar service, CancellationToken ct) =>
        {
            await service.DeleteEvent(id, version, ct);
            return Results.NoContent();
        });
        var repeat = calendar.MapGroup("/{kind}/{id:guid}/recurrence");
        repeat.MapGet("", async (string kind, Guid id, ICalendar service, CancellationToken ct) =>
        {
            var recurrence = await service.Repeat(ApiValues.Choice<ScheduledKind>(kind), id, ct);
            return recurrence is null ? Results.NoContent() : Results.Ok(recurrence);
        });
        repeat.MapPut("", (string kind, Guid id, RepeatWrite input, ICalendar service, CancellationToken ct) =>
            service.SaveRepeat(ApiValues.Choice<ScheduledKind>(kind), id, input, ct));
        repeat.MapDelete("", async (string kind, Guid id, ICalendar service, CancellationToken ct) =>
        {
            await service.CancelRepeat(ApiValues.Choice<ScheduledKind>(kind), id, ct);
            return Results.NoContent();
        });

        calendar.MapGet("/days/{date}", (DateOnly date, ICalendar service, CancellationToken ct) => service.Day(date, ct));
        calendar.MapPut("/days/{date}", (DateOnly date, DayPlanWrite input, ICalendar service, CancellationToken ct) => service.SaveDay(date, input, ct));
        calendar.MapGet("/weeks/{date}", (DateOnly date, ICalendar service, CancellationToken ct) => service.Week(date, ct));
        calendar.MapPut("/weeks/{date}", (DateOnly date, WeekPlanWrite input, ICalendar service, CancellationToken ct) => service.SaveWeek(date, input, ct));
        calendar.MapGet("/templates", (ICalendar service, CancellationToken ct) => service.Templates(ct));
        calendar.MapPost("/templates", (DailyTemplateWrite input, ICalendar service, CancellationToken ct) => service.SaveTemplate(null, input, ct));
        calendar.MapPut("/templates/{id:guid}", (Guid id, DailyTemplateWrite input, ICalendar service, CancellationToken ct) =>
            service.SaveTemplate(id, input, ct));
        calendar.MapDelete("/templates/{id:guid}", async (Guid id, ICalendar service, CancellationToken ct) =>
        {
            await service.DeleteTemplate(id, ct);
            return Results.NoContent();
        });
        calendar.MapPost("/templates/{id:guid}/apply", async (Guid id, TemplateApply input, ICalendar service, CancellationToken ct) =>
        {
            await service.ApplyTemplate(id, input.Date, ct);
            return Results.NoContent();
        });

        var reminders = api.MapGroup("/reminders").WithTags("Reminders").RequireAuthorization();
        reminders.MapGet("", (string? kind, Guid? sourceId, INotifications service, CancellationToken ct) =>
            service.Reminders(kind is null ? null : ApiValues.Choice<ReminderKind>(kind), sourceId, ct));
        reminders.MapPost("", (ReminderWrite input, INotifications service, CancellationToken ct) => service.SaveReminder(null, input, ct));
        reminders.MapPut("/{id:guid}", (Guid id, ReminderWrite input, INotifications service, CancellationToken ct) =>
            service.SaveReminder(id, input, ct));
        reminders.MapDelete("/{id:guid}", async (Guid id, INotifications service, CancellationToken ct) =>
        {
            await service.Cancel(id, ct);
            return Results.NoContent();
        });
        reminders.MapGet("/settings", (INotifications service, CancellationToken ct) => service.Settings(ct));
        reminders.MapPut("/settings", (ReminderSettingsView input, INotifications service, CancellationToken ct) => service.SaveSettings(input, ct));

        var feed = api.MapGroup("/notifications").WithTags("Notifications").RequireAuthorization();
        feed.MapGet("", (bool? unread, int? offset, INotifications service, CancellationToken ct) => service.Inbox(unread ?? false, offset ?? 0, ct));
        feed.MapPost("/read", async (INotifications service, CancellationToken ct) =>
        {
            await service.Read(null, ct);
            return Results.NoContent();
        });
        feed.MapPost("/{id:guid}/read", async (Guid id, INotifications service, CancellationToken ct) =>
        {
            await service.Read(id, ct);
            return Results.NoContent();
        });
        feed.MapPost("/{id:guid}/snooze", (Guid id, SnoozeWrite input, INotifications service, CancellationToken ct) =>
            service.Snooze(id, input.Minutes, ct));
        feed.MapGet("/push", (INotifications service) => service.PushInfo());
        feed.MapPut("/push", async (PushWrite input, INotifications service, CancellationToken ct) =>
        {
            await service.RegisterPush(input, ct);
            return Results.NoContent();
        });
        feed.MapDelete("/push/{channel}", async (string channel, INotifications service, CancellationToken ct) =>
        {
            await service.UnregisterPush(ApiValues.Choice<PushChannel>(channel), ct);
            return Results.NoContent();
        });
        feed.MapGet("/vacation", async (INotifications service, CancellationToken ct) =>
        {
            var record = await service.Vacation(ct);
            return record is null ? Results.NoContent() : Results.Ok(record);
        });
        feed.MapPut("/vacation", (VacationWrite input, INotifications service, CancellationToken ct) => service.SaveVacation(input, ct));
        feed.MapDelete("/vacation", async (INotifications service, CancellationToken ct) =>
        {
            await service.ClearVacation(ct);
            return Results.NoContent();
        });
    }

    public sealed record CalendarMove(DateOnly Date, long Version);
    public sealed record TemplateApply(DateOnly Date);
}

public sealed class PlanningJobs(NotificationWorker worker, RepeatService repeat, IEnumerable<IRecurringReminderSource> sources)
{
    [DisableConcurrentExecution(90)]
    public async Task Deliver(CancellationToken ct)
    {
        await worker.ProcessDue(ct);
        await worker.Dispatch(ct);
    }

    [DisableConcurrentExecution(120)]
    public async Task Generate(CancellationToken ct)
    {
        await repeat.FillHorizon(ct);
        await worker.PlanRegularNotifications(ct);
        foreach (var source in sources) await source.RefreshScheduled(ct);
        await worker.CheckReceipts(ct);
    }
}
