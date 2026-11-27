using System.Data;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Planning;
using Microsoft.EntityFrameworkCore;
using DomainStatus = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Persistence;

public sealed class WorkspaceStore(LifeFlowDbContext db, ReminderPlanner reminders) : IWorkspaceStore
{
    public async Task<Page<TaskView>> ListTasks(Guid userId, TaskQuery input, LocalDay today, DateTimeOffset now, CancellationToken ct)
    {
        var query = db.Tasks.AsNoTracking().Where(t => t.UserId == userId);
        query = input.View == "trash" ? query.Where(t => t.DeletedAt != null) : query.Where(t => t.DeletedAt == null);
        if (input.View != "trash")
            query = input.View == "archived" ? query.Where(t => t.ArchivedAt != null) : query.Where(t => t.ArchivedAt == null);

        query = input.View switch
        {
            "inbox" => query.Where(t => t.SpaceId == null),
            "today" => query.Where(t => t.ScheduledDate == today.Date || t.DueDate == today.Date ||
                (t.StartAt >= today.StartUtc && t.StartAt < today.EndUtc)),
            "upcoming" => query.Where(t => t.ScheduledDate > today.Date || t.DueDate > today.Date || t.StartAt >= today.EndUtc),
            "overdue" => query.Where(t => t.Status != DomainStatus.Completed && t.Status != DomainStatus.Cancelled &&
                (t.DueDate < today.Date || ((t.DueDate == null || t.DueDate == today.Date) && t.EndAt < now))),
            "unscheduled" => query.Where(t => t.ScheduledDate == null && t.DueDate == null && t.StartAt == null && t.EndAt == null),
            "completed" => query.Where(t => t.Status == DomainStatus.Completed),
            _ => query
        };

        if (input.SpaceId.HasValue) query = query.Where(t => t.SpaceId == input.SpaceId);
        if (input.ParentTaskId.HasValue) query = query.Where(t => t.ParentTaskId == input.ParentTaskId);
        if (input.ProjectId.HasValue) query = query.Where(t => t.ProjectId == input.ProjectId);
        if (input.GoalId.HasValue) query = query.Where(t => t.GoalId == input.GoalId);
        if (input.Status.HasValue) query = query.Where(t => t.Status == input.Status);
        if (input.Priority.HasValue) query = query.Where(t => t.Priority == input.Priority);
        if (!string.IsNullOrWhiteSpace(input.Search))
        {
            var term = input.Search.Trim();
            query = query.Where(t => t.Title.Contains(term) || (t.Description != null && t.Description.Contains(term)));
        }

        var total = await query.CountAsync(ct);
        var sorted = input.Sort switch
        {
            "due" => query.OrderBy(t => t.DueDate == null).ThenBy(t => t.DueDate).ThenBy(t => t.SortOrder),
            "priority" => query.OrderByDescending(t => t.Priority).ThenBy(t => t.SortOrder),
            "recent" => query.OrderByDescending(t => t.UpdatedAt),
            _ => query.OrderBy(t => t.SortOrder).ThenByDescending(t => t.CreatedAt)
        };
        var items = await sorted.ThenBy(t => t.Id).Skip((input.Page - 1) * input.PageSize).Take(input.PageSize)
            .Select(t => new TaskView(t.Id, t.SpaceId, t.ParentTaskId, t.Title, t.Description, t.Status, t.Priority,
                t.ScheduledDate, t.StartAt, t.EndAt, t.DueDate, t.EstimatedDuration, t.SortOrder, t.Version,
                t.CreatedAt, t.UpdatedAt, t.CompletedAt, t.DeletedAt, t.ArchivedAt, t.ProjectId, t.GoalId, t.ActualDuration)).ToListAsync(ct);
        return new(items, input.Page, input.PageSize, total);
    }

    public async Task<Page<SpaceView>> ListSpaces(Guid userId, bool archived, int page, int pageSize, CancellationToken ct)
    {
        var query = db.Spaces.AsNoTracking().Where(s => s.UserId == userId && (s.ArchivedAt != null) == archived);
        var total = await query.CountAsync(ct);
        var spaces = await query.OrderBy(s => s.SortOrder).ThenBy(s => s.Name).ThenBy(s => s.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).Select(s => new SpaceView(s.Id, s.Name, s.Icon,
                s.Color, s.ParentId, s.SortOrder, s.IsBuiltIn, s.Version, s.ArchivedAt)).ToListAsync(ct);
        return new(spaces, page, pageSize, total);
    }

    public async Task<IReadOnlyList<LifeSpace>> LoadSpaces(Guid userId, CancellationToken ct) =>
        await db.Spaces.AsNoTracking().Where(s => s.UserId == userId).ToListAsync(ct);

    public Task<LifeSpace?> FindSpace(Guid userId, Guid id, CancellationToken ct) =>
        db.Spaces.SingleOrDefaultAsync(s => s.UserId == userId && s.Id == id, ct);

    public Task<TaskItem?> FindTask(Guid userId, Guid id, CancellationToken ct) =>
        db.Tasks.SingleOrDefaultAsync(t => t.UserId == userId && t.Id == id, ct);

    public Task<string> GetTimeZone(Guid userId, CancellationToken ct) =>
        db.Settings.Where(s => s.UserId == userId).Select(s => s.TimeZone).SingleAsync(ct);

    public Task<bool> HasProject(Guid userId, Guid id, CancellationToken ct) =>
        db.Set<ProductivityProject>().AnyAsync(p => p.UserId == userId && p.Id == id && p.ArchivedAt == null, ct);

    public Task<bool> HasGoal(Guid userId, Guid id, CancellationToken ct) =>
        db.Set<ProductivityGoal>().AnyAsync(p => p.UserId == userId && p.Id == id && p.ArchivedAt == null, ct);

    public void Add(LifeSpace space) => db.Spaces.Add(space);

    public void Add(TaskItem task) => db.Tasks.Add(task);

    public async Task<T> Write<T>(Func<Task<T>> change, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is not null) return await change();

        // Serializable reads keep concurrent changes from creating cyclic or invalid relationships.
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var result = await change();
        foreach (var entry in db.ChangeTracker.Entries<TaskItem>()
                     .Where(entry => entry.State is EntityState.Added or EntityState.Modified).ToArray())
        {
            AdvancedTasksService.TrackCompletion(db, entry.Entity,
                entry.State == EntityState.Added ? DomainStatus.Todo : entry.Property(task => task.Status).OriginalValue);
            await reminders.TaskChanged(entry.Entity, ct);
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return result;
    }
}
