using LifeFlow.Application;
using LifeFlow.Domain;

namespace LifeFlow.API;

public static class ProductivityEndpoints
{
    public static void MapProductivityEndpoints(this RouteGroupBuilder api)
    {
        var root = api.MapGroup("/productivity").WithTags("Productivity").RequireAuthorization();

        var habits = root.MapGroup("/habits");
        habits.MapGet("", (bool? archived, IProductivityService service, CancellationToken ct) => service.Habits(archived ?? false, ct));
        habits.MapPost("", (HabitWrite input, IProductivityService service, CancellationToken ct) => service.SaveHabit(null, input, ct));
        habits.MapPut("/{id:guid}", (Guid id, HabitWrite input, IProductivityService service, CancellationToken ct) => service.SaveHabit(id, input, ct));
        habits.MapPut("/{id:guid}/state", (Guid id, HabitStateWrite input, IProductivityService service, CancellationToken ct) => service.ChangeHabit(id, input, ct));
        habits.MapGet("/{id:guid}/history", (Guid id, DateOnly? from, DateOnly? to, IProductivityService service, CancellationToken ct) =>
            service.HabitHistory(id, from, to, ct));
        habits.MapPut("/{id:guid}/logs/{date}", (Guid id, DateOnly date, HabitLogWrite input, IProductivityService service, CancellationToken ct) =>
            service.LogHabit(id, date, input, ct));
        habits.MapDelete("/{id:guid}/logs/{date}", async (Guid id, DateOnly date, IProductivityService service, CancellationToken ct) =>
        {
            await service.DeleteHabitLog(id, date, ct);
            return Results.NoContent();
        });

        var focus = root.MapGroup("/focus");
        focus.MapGet("", (IProductivityService service, CancellationToken ct) => service.Focus(ct));
        focus.MapPost("", (FocusStart input, IProductivityService service, CancellationToken ct) => service.StartFocus(input, ct));
        focus.MapPut("/{id:guid}", (Guid id, FocusChange input, IProductivityService service, CancellationToken ct) => service.ChangeFocus(id, input, ct));

        var projects = root.MapGroup("/projects");
        projects.MapGet("", (bool? archived, IProductivityService service, CancellationToken ct) => service.Projects(archived ?? false, ct));
        projects.MapPost("", (ProjectWrite input, IProductivityService service, CancellationToken ct) => service.SaveProject(null, input, ct));
        projects.MapPut("/{id:guid}", (Guid id, ProjectWrite input, IProductivityService service, CancellationToken ct) => service.SaveProject(id, input, ct));
        projects.MapPut("/{id:guid}/archive", (Guid id, GrowthArchive input, IProductivityService service, CancellationToken ct) =>
            service.ArchiveProject(id, input, ct));

        var goals = root.MapGroup("/goals");
        goals.MapGet("", (bool? archived, IProductivityService service, CancellationToken ct) => service.Goals(archived ?? false, ct));
        goals.MapPost("", (GoalWrite input, IProductivityService service, CancellationToken ct) => service.SaveGoal(null, input, ct));
        goals.MapPut("/{id:guid}", (Guid id, GoalWrite input, IProductivityService service, CancellationToken ct) => service.SaveGoal(id, input, ct));
        goals.MapPut("/{id:guid}/archive", (Guid id, GrowthArchive input, IProductivityService service, CancellationToken ct) =>
            service.ArchiveGoal(id, input, ct));
        goals.MapPost("/{goalId:guid}/milestones", (Guid goalId, MilestoneWrite input, IProductivityService service, CancellationToken ct) =>
            service.SaveMilestone(goalId, null, input, ct));
        goals.MapPut("/{goalId:guid}/milestones/{id:guid}", (Guid goalId, Guid id, MilestoneWrite input, IProductivityService service, CancellationToken ct) =>
            service.SaveMilestone(goalId, id, input, ct));
        goals.MapDelete("/{goalId:guid}/milestones/{id:guid}", async (Guid goalId, Guid id, long version, IProductivityService service, CancellationToken ct) =>
        {
            await service.DeleteMilestone(goalId, id, version, ct);
            return Results.NoContent();
        });
        goals.MapGet("/{goalId:guid}/cover", (Guid goalId, IProductivityService service, CancellationToken ct) => service.GetCover(goalId, ct));
        goals.MapPut("/{goalId:guid}/cover", async (Guid goalId, GoalCoverWrite input, IProductivityService service, CancellationToken ct) =>
        {
            await service.SaveCover(goalId, input, ct);
            return Results.NoContent();
        });
        goals.MapDelete("/{goalId:guid}/cover", async (Guid goalId, IProductivityService service, CancellationToken ct) =>
        {
            await service.DeleteCover(goalId, ct);
            return Results.NoContent();
        });

        root.MapGet("/analytics", (DateOnly? from, DateOnly? to, IProductivityService service, CancellationToken ct) =>
            service.Analytics(from, to, ct));
        root.MapGet("/reviews/{period}", (string period, DateOnly? date, IProductivityService service, CancellationToken ct) =>
            service.Review(ApiValues.Choice<ReviewPeriod>(period), date, ct));
        root.MapPut("/reviews/{period}/{date}", (string period, DateOnly date, ReviewWrite input, IProductivityService service, CancellationToken ct) =>
            service.SaveReview(ApiValues.Choice<ReviewPeriod>(period), date, input, ct));
        root.MapGet("/motivation", (IProductivityService service, CancellationToken ct) => service.Motivation(ct));
        root.MapPut("/motivation/{id}/favorite", (string id, MotivationFavoriteWrite input, IProductivityService service, CancellationToken ct) =>
            service.Favorite(id, input.Favorite, ct));
    }
}
