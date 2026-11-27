using LifeFlow.Domain;

namespace LifeFlow.Application;

public sealed class WorkspaceService(IWorkspaceStore store, ICurrentUser user, TimeProvider clock, WorkspaceOptions options)
{
    public async Task<Page<TaskView>> ListTasks(TaskQuery query, CancellationToken ct)
    {
        CheckPage(query.Page, query.PageSize);
        if (query.Search?.Length > 200) throw new RuleViolation("Search cannot exceed 200 characters.");
        if (query.View is not (null or "all" or "inbox" or "today" or "upcoming" or "overdue" or "unscheduled"
            or "completed" or "trash" or "archived")) throw new RuleViolation("Choose a valid task view.");
        if (query.Sort is not (null or "manual" or "due" or "priority" or "recent"))
            throw new RuleViolation("Choose a valid task order.");
        var zone = TimeZoneInfo.FindSystemTimeZoneById(await store.GetTimeZone(user.Id, ct));
        var now = clock.GetUtcNow();
        var today = LocalDay.From(now, zone);
        return await store.ListTasks(user.Id, query, today, now, ct);
    }

    public Task<Page<SpaceView>> ListSpaces(bool archived, int page, int pageSize, CancellationToken ct)
    {
        CheckPage(page, pageSize);
        return store.ListSpaces(user.Id, archived, page, pageSize, ct);
    }

    public async Task<SpaceView> GetSpace(Guid id, CancellationToken ct) => View(await RequireSpace(id, ct));

    public async Task<TaskView> GetTask(Guid id, CancellationToken ct) => View(await RequireTask(id, ct));

    public Task<SpaceView> SaveSpace(Guid? id, SpaceWrite input, CancellationToken ct, Guid? createId = null) => store.Write(async () =>
    {
        var current = id is { } target ? await RequireSpace(target, ct) : null;
        if (current is not null) CheckVersion(current.Version, input.Version);
        if (current?.ParentId != input.ParentId)
        {
            var spaces = await store.LoadSpaces(user.Id, ct);
            WorkspaceHierarchy.CheckSpaceParent(spaces, id ?? createId, input.ParentId, options.MaxSpaceDepth);
        }
        var now = clock.GetUtcNow();
        if (current is null)
        {
            current = LifeSpace.Create(user.Id, input.Details, now, createId);
            store.Add(current);
        }
        else
        {
            current.Update(input.Details, now);
        }
        return View(current);
    }, ct);

    public Task<SpaceView> ArchiveSpace(Guid id, long version, bool archived, CancellationToken ct) => store.Write(async () =>
    {
        var space = await RequireSpace(id, ct);
        CheckVersion(space.Version, version);
        var spaces = await store.LoadSpaces(user.Id, ct);
        if (archived && spaces.Any(child => child.ParentId == space.Id && !child.ArchivedAt.HasValue))
            throw new RuleViolation("Move or archive active child spaces first.");
        if (!archived && space.ParentId is { } parent && spaces.Any(item => item.Id == parent && item.ArchivedAt.HasValue))
            throw new RuleViolation("Restore the parent space first.");

        space.SetArchived(archived, clock.GetUtcNow());
        return View(space);
    }, ct);

    public Task<TaskView> SaveTask(Guid? id, TaskWrite input, CancellationToken ct, Guid? createId = null) => store.Write(async () =>
    {
        var current = id is { } target ? await RequireTask(target, ct) : null;
        if (current is not null) CheckVersion(current.Version, input.Version);
        if (input.SpaceId is { } spaceId)
        {
            var space = await RequireSpace(spaceId, ct);
            if (space.ArchivedAt.HasValue && spaceId != current?.SpaceId)
                throw new RuleViolation("Tasks cannot be assigned to an archived space.");
        }
        if (input.ParentTaskId.HasValue && input.ParentTaskId != current?.ParentTaskId)
            await CheckTaskParent(id ?? createId, input.ParentTaskId, ct);
        if (input.ProjectId is { } projectId && input.ProjectId != current?.ProjectId &&
            !await store.HasProject(user.Id, projectId, ct)) throw new MissingRecord("Project");
        if (input.GoalId is { } goalId && input.GoalId != current?.GoalId &&
            !await store.HasGoal(user.Id, goalId, ct)) throw new MissingRecord("Goal");

        var now = clock.GetUtcNow();
        if (current is null)
        {
            current = TaskItem.Create(user.Id, input.Details, now, createId);
            store.Add(current);
        }
        else
        {
            current.Update(input.Details, now);
        }
        return View(current);
    }, ct);

    public Task<TaskView> ChangeTaskVisibility(Guid id, long version, bool archived, bool value, CancellationToken ct) =>
        store.Write(async () =>
        {
            var task = await RequireTask(id, ct);
            CheckVersion(task.Version, version);
            if (archived) task.SetArchived(value, clock.GetUtcNow());
            else task.SetDeleted(value, clock.GetUtcNow());
            return View(task);
        }, ct);

    private async Task CheckTaskParent(Guid? id, Guid? parentId, CancellationToken ct)
    {
        var visited = new HashSet<Guid>();
        if (id is { } current) visited.Add(current);
        for (var ancestor = parentId; ancestor is { } parent;)
        {
            if (!visited.Add(parent)) throw new RuleViolation("Task parents cannot form a cycle.");
            var task = await RequireTask(parent, ct);
            if (task.DeletedAt.HasValue) throw new MissingRecord("Parent task");
            ancestor = task.ParentTaskId;
        }
    }

    private async Task<LifeSpace> RequireSpace(Guid id, CancellationToken ct) =>
        await store.FindSpace(user.Id, id, ct) ?? throw new MissingRecord("Space");

    private async Task<TaskItem> RequireTask(Guid id, CancellationToken ct) =>
        await store.FindTask(user.Id, id, ct) ?? throw new MissingRecord("Task");

    private static void CheckVersion(long actual, long? expected)
    {
        if (expected is null or <= 0) throw new RuleViolation("The current version is required.");
        if (actual != expected) throw new VersionConflict();
    }

    private static void CheckPage(int page, int size)
    {
        if (page is < 1 or > 100000 || size is < 1 or > 100)
            throw new RuleViolation("Choose a valid page and a page size between 1 and 100.");
    }

    public static SpaceView View(LifeSpace s) => new(s.Id, s.Name, s.Icon, s.Color, s.ParentId, s.SortOrder,
        s.IsBuiltIn, s.Version, s.ArchivedAt);

    public static TaskView View(TaskItem t) => new(t.Id, t.SpaceId, t.ParentTaskId, t.Title, t.Description, t.Status,
        t.Priority, t.ScheduledDate, t.StartAt, t.EndAt, t.DueDate, t.EstimatedDuration, t.SortOrder, t.Version,
        t.CreatedAt, t.UpdatedAt, t.CompletedAt, t.DeletedAt, t.ArchivedAt, t.ProjectId, t.GoalId, t.ActualDuration);
}

public sealed record WorkspaceOptions(int MaxSpaceDepth, Guid SyncEpoch = default);
