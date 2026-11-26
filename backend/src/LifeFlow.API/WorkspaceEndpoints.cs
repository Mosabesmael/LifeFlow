using LifeFlow.Application;
using LifeFlow.Domain;
using DomainStatus = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.API;

public static class WorkspaceEndpoints
{
    public static void MapWorkspaceEndpoints(this RouteGroupBuilder api)
    {
        var spaces = api.MapGroup("/spaces").WithTags("Life Spaces").RequireAuthorization();
        spaces.MapGet("", (bool? archived, int? page, int? pageSize, WorkspaceService service, CancellationToken ct) =>
            service.ListSpaces(archived ?? false, page ?? 1, pageSize ?? 30, ct));
        spaces.MapGet("/{id:guid}", (Guid id, WorkspaceService service, CancellationToken ct) => service.GetSpace(id, ct));
        spaces.MapPost("", async (SpaceWrite input, WorkspaceService service, CancellationToken ct) =>
        {
            var space = await service.SaveSpace(null, input, ct);
            return Results.Created($"/api/v1/spaces/{space.Id}", space);
        });
        spaces.MapPut("/{id:guid}", (Guid id, SpaceWrite input, WorkspaceService service, CancellationToken ct) =>
            service.SaveSpace(id, input, ct));
        spaces.MapPost("/{id:guid}/archive", (Guid id, VersionRequest input, WorkspaceService service, CancellationToken ct) =>
            service.ArchiveSpace(id, input.Version, true, ct));
        spaces.MapPost("/{id:guid}/restore", (Guid id, VersionRequest input, WorkspaceService service, CancellationToken ct) =>
            service.ArchiveSpace(id, input.Version, false, ct));

        var tasks = api.MapGroup("/tasks").WithTags("Tasks").RequireAuthorization();
        tasks.MapGet("", ([AsParameters] TaskFilters filter, WorkspaceService service, CancellationToken ct) =>
            service.ListTasks(filter.Query(filter.View), ct));
        tasks.MapGet("/{id:guid}", (Guid id, WorkspaceService service, CancellationToken ct) => service.GetTask(id, ct));
        tasks.MapPost("", async (TaskWrite input, WorkspaceService service, CancellationToken ct) =>
        {
            var task = await service.SaveTask(null, input, ct);
            return Results.Created($"/api/v1/tasks/{task.Id}", task);
        });
        tasks.MapPut("/{id:guid}", (Guid id, TaskWrite input, WorkspaceService service, CancellationToken ct) =>
            service.SaveTask(id, input, ct));
        tasks.MapDelete("/{id:guid}", async (Guid id, long version, WorkspaceService service, CancellationToken ct) =>
        {
            await service.ChangeTaskVisibility(id, version, archived: false, value: true, ct);
            return Results.NoContent();
        });
        tasks.MapPost("/{id:guid}/restore", (Guid id, VersionRequest input, WorkspaceService service, CancellationToken ct) =>
            service.ChangeTaskVisibility(id, input.Version, archived: false, value: false, ct));
        tasks.MapPost("/{id:guid}/archive", (Guid id, VersionRequest input, WorkspaceService service, CancellationToken ct) =>
            service.ChangeTaskVisibility(id, input.Version, archived: true, value: true, ct));
        tasks.MapPost("/{id:guid}/unarchive", (Guid id, VersionRequest input, WorkspaceService service, CancellationToken ct) =>
            service.ChangeTaskVisibility(id, input.Version, archived: true, value: false, ct));

        api.MapGet("/inbox", ([AsParameters] TaskFilters filter, WorkspaceService service, CancellationToken ct) =>
            service.ListTasks(filter.Query("inbox"), ct)).WithTags("Inbox").RequireAuthorization();
    }

    public sealed record VersionRequest(long Version);

    public sealed class TaskFilters
    {
        public string? View { get; init; }
        public Guid? SpaceId { get; init; }
        public Guid? ParentTaskId { get; init; }
        public Guid? ProjectId { get; init; }
        public Guid? GoalId { get; init; }
        public string? Search { get; init; }
        public string? Sort { get; init; }
        public string? Status { get; init; }
        public string? Priority { get; init; }
        public int? Page { get; init; }
        public int? PageSize { get; init; }

        public TaskQuery Query(string? view) => new(view, SpaceId, ParentTaskId, Search, Sort,
            Status is null ? null : ApiValues.Choice<DomainStatus>(Status), Priority is null ? null : ApiValues.Choice<TaskPriority>(Priority),
            Page ?? 1, PageSize ?? 30, ProjectId, GoalId);
    }
}
