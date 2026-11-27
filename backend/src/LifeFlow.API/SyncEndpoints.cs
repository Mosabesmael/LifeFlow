using LifeFlow.Application;

namespace LifeFlow.API;

public static class SyncEndpoints
{
    public static void MapSyncEndpoints(this RouteGroupBuilder api)
    {
        var sync = api.MapGroup("/sync").WithTags("Synchronization").RequireAuthorization();
        sync.MapGet("", (string? cursor, IWorkspaceSync service, CancellationToken ct) => service.Pull(cursor, ct));
        sync.MapPost("/operations", async (SyncOperation input, IWorkspaceSync service, CancellationToken ct) =>
        {
            var result = await service.Push(input, ct);
            return result.Conflict ? Results.Conflict(result) : Results.Ok(result);
        });
    }
}
