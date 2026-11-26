using LifeFlow.Domain;

namespace LifeFlow.Domain.Tests;

public sealed class WorkspaceRulesTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-11-26T10:00:00Z");

    [Fact]
    public void Quick_add_trims_title_and_keeps_task_in_inbox()
    {
        var item = TaskItem.Create(Guid.NewGuid(), new TaskDetails("  Read  "), Now);

        Assert.Equal("Read", item.Title);
        Assert.Null(item.SpaceId);
        Assert.Null(item.ScheduledDate);
        Assert.Equal(LifeFlow.Domain.TaskStatus.Todo, item.Status);
    }

    [Fact]
    public void Blank_title_is_rejected()
    {
        Assert.Throws<RuleViolation>(() =>
            TaskItem.Create(Guid.NewGuid(), new TaskDetails("  "), Now));
    }

    [Fact]
    public void End_before_start_is_rejected()
    {
        var details = new TaskDetails("Read", StartAt: Now, EndAt: Now.AddMinutes(-5));
        Assert.Throws<RuleViolation>(() => TaskItem.Create(Guid.NewGuid(), details, Now));
    }

    [Fact]
    public void Completing_and_reopening_a_task_updates_the_completion_timestamp()
    {
        var item = TaskItem.Create(Guid.NewGuid(), new TaskDetails("Read"), Now);

        item.Update(new TaskDetails("Read", Status: LifeFlow.Domain.TaskStatus.Completed), Now.AddMinutes(5));
        Assert.Equal(Now.AddMinutes(5), item.CompletedAt);

        item.Update(new TaskDetails("Read"), Now.AddMinutes(10));
        Assert.Null(item.CompletedAt);
        Assert.Equal(3, item.Version);
    }

    [Fact]
    public void Built_in_space_cannot_be_archived()
    {
        var builtIn = LifeSpace.CreateIslamic(Guid.NewGuid(), Now);
        Assert.Throws<RuleViolation>(() => builtIn.SetArchived(true, Now));
    }
}
