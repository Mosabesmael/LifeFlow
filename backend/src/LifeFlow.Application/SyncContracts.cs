namespace LifeFlow.Application;

public enum SyncKind { SaveTask, DeleteTask, RestoreTask, ArchiveTask, UnarchiveTask, SaveSpace, ArchiveSpace, RestoreSpace }

public sealed record SyncOperation(Guid OperationId, Guid EntityId, SyncKind Kind, TaskWrite? Task,
    SpaceWrite? Space, long? Version, Guid? Epoch = null);
public sealed record SyncResult(TaskView? Task = null, SpaceView? Space = null, bool Conflict = false, Guid? Epoch = null);
public sealed record SyncChanges(string Cursor, bool Reset, IReadOnlyList<TaskView> Tasks, IReadOnlyList<SpaceView> Spaces);

public interface IWorkspaceSync
{
    Task<SyncChanges> Pull(string? cursor, CancellationToken ct);
    Task<SyncResult> Push(SyncOperation input, CancellationToken ct);
}
