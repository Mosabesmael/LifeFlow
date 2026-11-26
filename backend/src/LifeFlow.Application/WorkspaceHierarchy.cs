using LifeFlow.Domain;

namespace LifeFlow.Application;

public static class WorkspaceHierarchy
{
    public static void CheckSpaceParent(
        IReadOnlyCollection<LifeSpace> spaces, Guid? id, Guid? parentId, int maxDepth)
    {
        var byId = spaces.ToDictionary(space => space.Id);
        var depth = 1;
        var visited = new HashSet<Guid>();
        if (id is { } existing) visited.Add(existing);

        for (var ancestor = parentId; ancestor is { } parent; ancestor = byId[parent].ParentId)
        {
            if (!byId.TryGetValue(parent, out var space) || space.ArchivedAt.HasValue)
                throw new MissingRecord("Space parent");
            if (!visited.Add(parent)) throw new RuleViolation("Space parents cannot form a cycle.");
            depth++;
        }

        if (id is { } root)
        {
            var children = spaces.ToLookup(space => space.ParentId);
            var pending = new Queue<(Guid Id, int Depth)>();
            pending.Enqueue((root, depth));
            while (pending.TryDequeue(out var current))
            {
                if (current.Depth > maxDepth) throw new RuleViolation("The space nesting limit has been reached.");
                foreach (var child in children[current.Id])
                    pending.Enqueue((child.Id, current.Depth + 1));
            }
        }
        else if (depth > maxDepth)
        {
            throw new RuleViolation("The space nesting limit has been reached.");
        }
    }
}
