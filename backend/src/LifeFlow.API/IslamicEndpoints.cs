using LifeFlow.Application.Islamic;
using LifeFlow.Application.Planning;
using LifeFlow.Domain.Islamic;
using LifeFlow.Infrastructure.Islamic;

namespace LifeFlow.API;

public static class IslamicEndpoints
{
    public static IServiceCollection AddIslamicLife(this IServiceCollection services)
    {
        services.AddScoped<IIslamicStore, IslamicStore>();
        services.AddScoped<IslamicService>();
        services.AddScoped<IslamicPlanning>();
        services.AddScoped<ICalendarPrayerSource>(provider => provider.GetRequiredService<IslamicPlanning>());
        services.AddScoped<IRecurringReminderSource>(provider => provider.GetRequiredService<IslamicPlanning>());
        return services;
    }

    public static void MapIslamicEndpoints(this RouteGroupBuilder api)
    {
        var islamic = api.MapGroup("/islamic").WithTags("Islamic Life").RequireAuthorization();
        islamic.MapGet("/settings", (IslamicService service, CancellationToken ct) => service.Settings(ct));
        islamic.MapPut("/settings", (IslamicSettingsWrite input, IslamicService service, CancellationToken ct) =>
            service.SaveSettings(input, ct));
        islamic.MapPut("/ramadan", (RamadanPlan input, IslamicService service, CancellationToken ct) =>
            service.SaveRamadan(input, ct));
        islamic.MapPost("/reminders/refresh", async (IslamicService service, CancellationToken ct) =>
        {
            await service.RefreshReminders(ct);
            return Results.NoContent();
        });
        islamic.MapGet("/day", (DateOnly? date, IslamicService service, CancellationToken ct) => service.Day(date, ct));
        islamic.MapGet("/prayers", (DateOnly from, DateOnly to, IslamicService service, CancellationToken ct) =>
            service.PrayerHistory(from, to, ct));
        islamic.MapPut("/prayers/{date}/{prayer}", (DateOnly date, string prayer, PrayerCheck input,
            IslamicService service, CancellationToken ct) => service.SetPrayer(date, ApiValues.Choice<PrayerMoment>(prayer), input, ct));
        islamic.MapGet("/quran/goals", (bool? archived, IslamicService service, CancellationToken ct) =>
            service.Goals(archived ?? false, ct));
        islamic.MapPost("/quran/goals", async (QuranGoalCreate input, IslamicService service, CancellationToken ct) =>
        {
            var goal = await service.AddGoal(input, ct);
            return Results.Created($"/api/v1/islamic/quran/goals/{goal.Id}", goal);
        });
        islamic.MapPut("/quran/goals/{id:guid}", (Guid id, QuranGoalUpdate input, IslamicService service, CancellationToken ct) =>
            service.UpdateGoal(id, input, ct));
        islamic.MapGet("/quran/goals/{id:guid}", (Guid id, IslamicService service, CancellationToken ct) => service.GetGoal(id, ct));
        islamic.MapPut("/quran/goals/{id:guid}/logs/{date}", (Guid id, DateOnly date, QuranLogWrite input,
            IslamicService service, CancellationToken ct) => service.SaveQuranLog(id, date, input, ct));
        islamic.MapDelete("/quran/goals/{id:guid}/logs/{date}", async (Guid id, DateOnly date,
            IslamicService service, CancellationToken ct) =>
        {
            await service.DeleteQuranLog(id, date, ct);
            return Results.NoContent();
        });
    }
}
