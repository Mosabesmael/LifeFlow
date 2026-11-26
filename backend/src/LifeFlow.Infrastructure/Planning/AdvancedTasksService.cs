using System.Data;
using System.Text.Json;
using LifeFlow.Application;
using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;
using LifeFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Status = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Planning;

public sealed record CheckItem(Guid Id, string Title, bool Completed = false);
public sealed record TaskProgress(Status Status, DateTimeOffset At);
public sealed record TaskMetadataWrite(long Version, IReadOnlyList<CheckItem> Checklist, IReadOnlyList<string> Tags,
    IReadOnlyList<Guid> Prerequisites);
public sealed record TaskMetadataView(IReadOnlyList<CheckItem> Checklist, IReadOnlyList<string> Tags,
    IReadOnlyList<Guid> Prerequisites, IReadOnlyList<TaskProgress> History, long Version);
public sealed record TaskSelection(Guid Id, long Version);
public enum TaskAction { Complete, Archive, Trash, Restore }
public sealed record BulkTasks(TaskAction Action, IReadOnlyList<TaskSelection> Tasks);

public sealed class TaskContent
{
    public Guid UserId { get; init; }
    public Guid TaskId { get; init; }
    public string Checklist { get; set; } = "[]";
    public string Tags { get; set; } = "[]";
}

public sealed class TaskDependency
{
    public Guid UserId { get; init; }
    public Guid TaskId { get; init; }
    public Guid PrerequisiteId { get; init; }
}

public sealed class TaskCompletionChange
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid UserId { get; init; }
    public Guid TaskId { get; init; }
    public Status Status { get; init; }
    public DateTimeOffset At { get; init; }
}

public sealed class AdvancedTaskConfigurations : IEntityTypeConfiguration<TaskContent>, IEntityTypeConfiguration<TaskDependency>,
    IEntityTypeConfiguration<TaskCompletionChange>
{
    public void Configure(EntityTypeBuilder<TaskContent> b)
    {
        b.ToTable("TaskContent");
        b.HasKey(x => new { x.UserId, x.TaskId });
        b.Property(x => x.Tags).HasMaxLength(1500);
        b.HasOne<TaskItem>().WithOne().HasForeignKey<TaskContent>(x => new { x.UserId, x.TaskId })
            .HasPrincipalKey<TaskItem>(x => new { x.UserId, x.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<TaskDependency> b)
    {
        b.ToTable("TaskDependencies");
        b.HasKey(x => new { x.UserId, x.TaskId, x.PrerequisiteId });
        b.HasOne<TaskItem>().WithMany().HasForeignKey(x => new { x.UserId, x.TaskId })
            .HasPrincipalKey(x => new { x.UserId, x.Id }).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<TaskItem>().WithMany().HasForeignKey(x => new { x.UserId, x.PrerequisiteId })
            .HasPrincipalKey(x => new { x.UserId, x.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<TaskCompletionChange> b)
    {
        b.ToTable("TaskCompletionHistory");
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).ValueGeneratedNever();
        b.HasIndex(x => new { x.UserId, x.TaskId, x.At });
        b.HasOne<TaskItem>().WithMany().HasForeignKey(x => new { x.UserId, x.TaskId })
            .HasPrincipalKey(x => new { x.UserId, x.Id }).OnDelete(DeleteBehavior.NoAction);
    }
}

public sealed class AdvancedTasksService(LifeFlowDbContext db, ICurrentUser actor, TimeProvider clock, ReminderPlanner reminders)
{
    public async Task<TaskMetadataView> Get(Guid id, CancellationToken ct)
    {
        var task = await Require(id, ct);
        var content = await db.Set<TaskContent>().FindAsync([actor.Id, id], ct);
        var prerequisites = await db.Set<TaskDependency>().Where(d => d.UserId == actor.Id && d.TaskId == id)
            .Select(d => d.PrerequisiteId).ToListAsync(ct);
        var history = await db.Set<TaskCompletionChange>().Where(h => h.UserId == actor.Id && h.TaskId == id)
            .OrderByDescending(h => h.At).Take(100).Select(h => new TaskProgress(h.Status, h.At)).ToListAsync(ct);
        return new(Parse<CheckItem>(content?.Checklist), Parse<string>(content?.Tags), prerequisites, history, task.Version);
    }

    public async Task<TaskMetadataView> Save(Guid id, TaskMetadataWrite input, CancellationToken ct)
    {
        if (input.Checklist is null || input.Checklist.Count > 50 || input.Checklist.Any(c =>
                c is null || string.IsNullOrWhiteSpace(c.Title) || c.Title.Length > 140) ||
            input.Tags is null || input.Tags.Count > 20 || input.Tags.Any(tag => string.IsNullOrWhiteSpace(tag) || tag.Length > 35) ||
            input.Prerequisites is null || input.Prerequisites.Count > 30 ||
            input.Checklist.Where(i => i.Id != Guid.Empty).GroupBy(i => i.Id).Any(g => g.Count() > 1))
            throw new RuleViolation("Use up to 50 checklist items, 20 tags and 30 task dependencies.");
        var dependencies = input.Prerequisites.Distinct().ToArray();
        if (dependencies.Contains(id)) throw new RuleViolation("A task cannot depend on itself.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var task = await Require(id, ct);
        if (task.DeletedAt.HasValue) throw new RuleViolation("Restore the task before editing it.");
        if (task.Version != input.Version) throw new VersionConflict();
        if (await db.Tasks.CountAsync(t => t.UserId == actor.Id && t.DeletedAt == null && dependencies.Contains(t.Id), ct) != dependencies.Length)
            throw new MissingRecord("Task dependency");

        var rows = await db.Set<TaskDependency>().Where(d => d.UserId == actor.Id).ToListAsync(ct);
        var graph = rows.Where(d => d.TaskId != id).ToLookup(d => d.TaskId, d => d.PrerequisiteId);
        var pending = new Stack<Guid>(dependencies);
        var visited = new HashSet<Guid>();
        while (pending.TryPop(out var next))
        {
            if (next == id) throw new RuleViolation("Task dependencies cannot form a cycle.");
            if (visited.Add(next))
                foreach (var child in graph[next]) pending.Push(child);
        }
        var existing = rows.Where(d => d.TaskId == id).ToArray();
        db.RemoveRange(existing.Where(d => !dependencies.Contains(d.PrerequisiteId)));
        foreach (var parent in dependencies.Except(existing.Select(d => d.PrerequisiteId)))
            db.Add(new TaskDependency { UserId = actor.Id, TaskId = id, PrerequisiteId = parent });
        var content = await db.Set<TaskContent>().FindAsync([actor.Id, id], ct);
        if (content is null)
        {
            content = new TaskContent { UserId = actor.Id, TaskId = id };
            db.Add(content);
        }
        content.Checklist = JsonSerializer.Serialize(input.Checklist.Select(i => i with
            { Id = i.Id == Guid.Empty ? Guid.CreateVersion7() : i.Id, Title = i.Title.Trim() }));
        content.Tags = JsonSerializer.Serialize(input.Tags.Select(t => t.Trim()).Distinct(StringComparer.OrdinalIgnoreCase));
        task.Touch(clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return await Get(id, ct);
    }

    public async Task<Guid> Duplicate(Guid id, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var original = await Require(id, ct);
        if (original.DeletedAt.HasValue) throw new RuleViolation("Restore the task before duplicating it.");
        var copy = TaskItem.Create(actor.Id, RepeatService.TaskTemplate(original) with
            { Status = Status.Todo, ActualDuration = null }, clock.GetUtcNow());
        db.Add(copy);
        var content = await db.Set<TaskContent>().FindAsync([actor.Id, id], ct);
        if (content is not null)
        {
            db.Add(new TaskContent { UserId = actor.Id, TaskId = copy.Id, Tags = content.Tags,
                Checklist = JsonSerializer.Serialize(Parse<CheckItem>(content.Checklist)
                    .Select(c => c with { Id = Guid.CreateVersion7(), Completed = false })) });
        }
        await reminders.TaskChanged(copy, ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return copy.Id;
    }

    public async Task Bulk(BulkTasks input, CancellationToken ct)
    {
        if (!Enum.IsDefined(input.Action) || input.Tasks is not { Count: > 0 and <= 50 } ||
            input.Tasks.Any(t => t is null) || input.Tasks.Select(t => t.Id).Distinct().Count() != input.Tasks.Count)
            throw new RuleViolation("Choose up to fifty different tasks.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var now = clock.GetUtcNow();
        foreach (var selected in input.Tasks.OrderBy(s => s.Id))
        {
            var item = await Require(selected.Id, ct);
            if (item.Version != selected.Version) throw new VersionConflict();
            var previous = item.Status;
            switch (input.Action)
            {
                case TaskAction.Complete:
                    item.Update(RepeatService.TaskTemplate(item) with { Status = Status.Completed }, now);
                    TrackCompletion(db, item, previous);
                    break;
                case TaskAction.Archive: item.SetArchived(true, now); break;
                case TaskAction.Trash: item.SetDeleted(true, now); break;
                case TaskAction.Restore: item.SetDeleted(false, now); break;
            }
            await reminders.TaskChanged(item, ct);
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    internal static void TrackCompletion(LifeFlowDbContext db, TaskItem task, Status previous)
    {
        if (task.Status == previous || (task.Status != Status.Completed && previous != Status.Completed)) return;
        db.Add(new TaskCompletionChange
        {
            UserId = task.UserId, TaskId = task.Id, Status = task.Status, At = task.UpdatedAt
        });
    }

    private async Task<TaskItem> Require(Guid id, CancellationToken ct) =>
        await db.Tasks.SingleOrDefaultAsync(t => t.UserId == actor.Id && t.Id == id, ct) ?? throw new MissingRecord("Task");

    private static T[] Parse<T>(string? value) => value is null ? [] : JsonSerializer.Deserialize<T[]>(value)!;
}
