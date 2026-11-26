using LifeFlow.Application;
using LifeFlow.Domain;

namespace LifeFlow.Application.Tests;

public sealed class HierarchyTests
{
    [Fact]
    public void Moving_a_space_below_its_own_child_is_rejected()
    {
        var owner = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var root = LifeSpace.Create(owner, new SpaceDetails("Root"), now);
        var child = LifeSpace.Create(owner, new SpaceDetails("Child", ParentId: root.Id), now);

        Assert.Throws<RuleViolation>(() => WorkspaceHierarchy.CheckSpaceParent(
            [root, child], root.Id, child.Id, maxDepth: 4));
    }

    [Fact]
    public void Moving_a_subtree_checks_descendants_against_max_depth()
    {
        var owner = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var root = LifeSpace.Create(owner, new SpaceDetails("Root"), now);
        var child = LifeSpace.Create(owner, new SpaceDetails("Child", ParentId: root.Id), now);
        var target = LifeSpace.Create(owner, new SpaceDetails("Target"), now);

        Assert.Throws<RuleViolation>(() => WorkspaceHierarchy.CheckSpaceParent(
            [root, child, target], root.Id, target.Id, maxDepth: 2));
    }
}
