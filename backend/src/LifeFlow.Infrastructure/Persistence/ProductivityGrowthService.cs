using LifeFlow.Application;
using LifeFlow.Domain;
using Microsoft.EntityFrameworkCore;
using TaskStatus = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Persistence;

public sealed partial class ProductivityService
{
    private IQueryable<ProductivityProject> OwnedProjects => db.Set<ProductivityProject>().Where(p => p.UserId == Owner);
    private IQueryable<ProductivityGoal> OwnedGoals => db.Set<ProductivityGoal>().Where(g => g.UserId == Owner);
    private IQueryable<ProductivityMilestone> OwnedMilestones => db.Set<ProductivityMilestone>().Where(m => m.UserId == Owner);
    private IQueryable<ProductivityGoalCover> OwnedCovers => db.Set<ProductivityGoalCover>().Where(c => c.UserId == Owner);
    private IQueryable<TaskItem> OpenWorkspaceTasks => db.Tasks.AsNoTracking().Where(t => t.UserId == Owner &&
        t.DeletedAt == null && t.ArchivedAt == null && t.Status != TaskStatus.Cancelled);

    public async Task<IReadOnlyList<ProjectView>> Projects(bool archived, CancellationToken ct)
    {
        var projects = await OwnedProjects.AsNoTracking().Where(p => (p.ArchivedAt != null) == archived)
            .OrderBy(p => p.Title).ThenBy(p => p.Id).ToArrayAsync(ct);
        return await ProjectViews(projects, ct);
    }

    public async Task<ProjectView> SaveProject(Guid? id, ProjectWrite input, CancellationToken ct)
    {
        var project = id is { } projectId ? await FindProject(projectId, ct) : new ProductivityProject(Owner);
        if (id.HasValue) CheckVersion(input.Version, project.Version);
        await ValidateSpace(input.SpaceId, project.SpaceId, ct);
        if (input.GoalId is { } goalId && project.GoalId != goalId &&
            !await OwnedGoals.AnyAsync(g => g.Id == goalId && g.ArchivedAt == null, ct))
            throw new MissingRecord("Goal");
        project.Update(input.Title, input.Description, input.SpaceId, input.GoalId, input.StartDate, input.TargetDate, input.Status, Now);
        if (!id.HasValue) db.Add(project);
        await db.SaveChangesAsync(ct);
        return (await ProjectViews([project], ct))[0];
    }

    public async Task<ProjectView> ArchiveProject(Guid id, GrowthArchive input, CancellationToken ct)
    {
        var project = await FindProject(id, ct);
        CheckVersion(input.Version, project.Version);
        project.Archive(input.Archived, Now);
        await db.SaveChangesAsync(ct);
        return (await ProjectViews([project], ct))[0];
    }

    public async Task<IReadOnlyList<GoalView>> Goals(bool archived, CancellationToken ct)
    {
        var goals = await OwnedGoals.AsNoTracking().Where(g => (g.ArchivedAt != null) == archived)
            .OrderBy(g => g.TargetDate == null).ThenBy(g => g.TargetDate).ThenBy(g => g.Title).ThenBy(g => g.Id).ToArrayAsync(ct);
        return await GoalViews(goals, ct);
    }

    public async Task<GoalView> SaveGoal(Guid? id, GoalWrite input, CancellationToken ct)
    {
        var goal = id is { } goalId ? await FindGoal(goalId, ct) : new ProductivityGoal(Owner);
        if (id.HasValue) CheckVersion(input.Version, goal.Version);
        await ValidateSpace(input.SpaceId, goal.SpaceId, ct);
        goal.Update(input.Title, input.Description, input.Category, input.Reflection, input.SpaceId,
            input.TargetDate, input.Status, input.ProgressMode, input.ManualProgress, Now);
        if (!id.HasValue) db.Add(goal);
        await reminders.Goal(goal, ct);
        await db.SaveChangesAsync(ct);
        return (await GoalViews([goal], ct))[0];
    }

    public async Task<GoalView> ArchiveGoal(Guid id, GrowthArchive input, CancellationToken ct)
    {
        var goal = await FindGoal(id, ct);
        CheckVersion(input.Version, goal.Version);
        goal.Archive(input.Archived, Now);
        await reminders.Goal(goal, ct);
        await db.SaveChangesAsync(ct);
        return (await GoalViews([goal], ct))[0];
    }

    public async Task<MilestoneView> SaveMilestone(Guid goalId, Guid? id, MilestoneWrite input, CancellationToken ct)
    {
        await FindGoal(goalId, ct);
        var milestone = id is { } milestoneId
            ? await FindMilestone(goalId, milestoneId, ct)
            : new ProductivityMilestone(Owner, goalId);
        if (id.HasValue) CheckVersion(input.Version, milestone.Version);
        milestone.Update(input.Title, input.TargetDate, input.Completed);
        if (!id.HasValue) db.Add(milestone);
        await db.SaveChangesAsync(ct);
        return Milestone(milestone);
    }

    public async Task DeleteMilestone(Guid goalId, Guid id, long version, CancellationToken ct)
    {
        var milestone = await FindMilestone(goalId, id, ct);
        CheckVersion(version, milestone.Version);
        db.Remove(milestone);
        await db.SaveChangesAsync(ct);
    }

    public async Task<GoalCoverWrite> GetCover(Guid goalId, CancellationToken ct)
    {
        var cover = await OwnedCovers.AsNoTracking().SingleOrDefaultAsync(c => c.GoalId == goalId, ct) ?? throw new MissingRecord("Goal cover");
        return new(cover.ContentType, Convert.ToBase64String(cover.Content));
    }

    public async Task SaveCover(Guid goalId, GoalCoverWrite input, CancellationToken ct)
    {
        const int maxSize = 2 * 1024 * 1024;
        if (string.IsNullOrEmpty(input.Base64) || input.Base64.Length > (maxSize + 2) / 3 * 4)
            throw new RuleViolation("Choose a cover image of up to 2 MB.");
        byte[] bytes;
        try { bytes = Convert.FromBase64String(input.Base64); }
        catch (FormatException) { throw new RuleViolation("Choose a valid cover image."); }

        var valid = input.ContentType switch
        {
            "image/jpeg" => bytes.AsSpan().StartsWith(new byte[] { 255, 216, 255 }),
            "image/png" => bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }),
            "image/webp" => bytes.Length >= 12 && bytes.AsSpan().StartsWith("RIFF"u8) && bytes.AsSpan(8, 4).SequenceEqual("WEBP"u8),
            _ => false
        };
        if (!valid || bytes.Length > maxSize) throw new RuleViolation("Choose a JPEG, PNG, or WebP cover image of up to 2 MB.");
        await SerialWrite(async () =>
        {
            await FindGoal(goalId, ct);
            var cover = await OwnedCovers.SingleOrDefaultAsync(c => c.GoalId == goalId, ct);
            if (cover is null)
            {
                cover = new ProductivityGoalCover(Owner, goalId);
                db.Add(cover);
            }
            cover.Update(input.ContentType, bytes);
            return true;
        }, ct);
    }

    public async Task DeleteCover(Guid goalId, CancellationToken ct)
    {
        await FindGoal(goalId, ct);
        var cover = await OwnedCovers.SingleOrDefaultAsync(c => c.GoalId == goalId, ct);
        if (cover is null) return;
        db.Remove(cover);
        await db.SaveChangesAsync(ct);
    }

    private async Task<ProductivityProject> FindProject(Guid id, CancellationToken ct) =>
        await OwnedProjects.SingleOrDefaultAsync(p => p.Id == id, ct) ?? throw new MissingRecord("Project");

    private async Task<ProductivityGoal> FindGoal(Guid id, CancellationToken ct) =>
        await OwnedGoals.SingleOrDefaultAsync(g => g.Id == id, ct) ?? throw new MissingRecord("Goal");

    private async Task<ProductivityMilestone> FindMilestone(Guid goalId, Guid id, CancellationToken ct) =>
        await OwnedMilestones.SingleOrDefaultAsync(m => m.Id == id && m.GoalId == goalId, ct) ?? throw new MissingRecord("Milestone");

    private async Task<ProjectView[]> ProjectViews(ProductivityProject[] projects, CancellationToken ct)
    {
        if (projects.Length == 0) return [];
        var ids = projects.Select(p => (Guid?)p.Id).ToArray();
        var counts = await OpenWorkspaceTasks.Where(t => ids.Contains(t.ProjectId))
            .GroupBy(t => t.ProjectId!.Value).Select(g => new
            {
                Id = g.Key, Total = g.Count(), Completed = g.Count(t => t.Status == TaskStatus.Completed)
            }).ToDictionaryAsync(g => g.Id, ct);
        return projects.Select(project =>
        {
            var count = counts.GetValueOrDefault(project.Id);
            var total = count?.Total ?? 0;
            var completed = count?.Completed ?? 0;
            return new ProjectView(project.Id, project.Title, project.Description, project.SpaceId, project.GoalId,
                project.StartDate, project.TargetDate, project.Status, Percentage(completed, total), total, completed,
                project.ArchivedAt.HasValue, project.Version);
        }).ToArray();
    }

    private async Task<GoalView[]> GoalViews(ProductivityGoal[] goals, CancellationToken ct)
    {
        if (goals.Length == 0) return [];
        var ids = goals.Select(g => g.Id).ToArray();
        var nullableIds = ids.Select(id => (Guid?)id).ToArray();
        var milestones = (await OwnedMilestones.AsNoTracking().Where(m => ids.Contains(m.GoalId))
            .OrderBy(m => m.TargetDate == null).ThenBy(m => m.TargetDate).ThenBy(m => m.Title).ThenBy(m => m.Id).ToArrayAsync(ct))
            .ToLookup(m => m.GoalId);
        var projects = (await OwnedProjects.AsNoTracking().Where(p => p.ArchivedAt == null && nullableIds.Contains(p.GoalId))
            .Select(p => new { p.Id, p.GoalId }).ToArrayAsync(ct)).ToLookup(p => p.GoalId);
        var covers = (await OwnedCovers.Where(c => ids.Contains(c.GoalId)).Select(c => c.GoalId).ToArrayAsync(ct)).ToHashSet();
        var projectIds = projects.SelectMany(group => group).Select(p => (Guid?)p.Id).ToArray();
        var taskLinks = await OpenWorkspaceTasks.Where(t => nullableIds.Contains(t.GoalId) || projectIds.Contains(t.ProjectId))
            .Select(t => new { Goal = t.GoalId, Project = t.ProjectId, t.Status })
            .ToArrayAsync(ct);

        return goals.Select(goal =>
        {
            var items = milestones[goal.Id].ToArray();
            var linkedProjects = projects[goal.Id].Select(p => p.Id).ToArray();
            var linkedTasks = taskLinks.Where(t => t.Goal == goal.Id ||
                (t.Project is { } project && linkedProjects.Contains(project))).ToArray();
            var progress = goal.ProgressMode switch
            {
                GoalProgressMode.Milestones => Percentage(items.Count(m => m.Completed), items.Length),
                GoalProgressMode.Tasks => Percentage(linkedTasks.Count(t => t.Status == TaskStatus.Completed), linkedTasks.Length),
                _ => goal.ManualProgress
            };
            return new GoalView(goal.Id, goal.Title, goal.Description, goal.Category, goal.Reflection, goal.SpaceId,
                goal.TargetDate, goal.Status, goal.ProgressMode, goal.ManualProgress, progress, covers.Contains(goal.Id),
                goal.ArchivedAt.HasValue, goal.Version, items.Select(Milestone).ToArray(), linkedProjects);
        }).ToArray();
    }

    private static MilestoneView Milestone(ProductivityMilestone m) => new(m.Id, m.Title, m.TargetDate, m.Completed, m.Version);
}
