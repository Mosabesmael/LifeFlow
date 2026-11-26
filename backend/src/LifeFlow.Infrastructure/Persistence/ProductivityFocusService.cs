using LifeFlow.Application;
using LifeFlow.Domain;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Persistence;

public sealed partial class ProductivityService
{
    private IQueryable<ProductivityFocusSession> OwnedFocus => db.Set<ProductivityFocusSession>().Where(s => s.UserId == Owner);

    public async Task<FocusBoard> Focus(CancellationToken ct)
    {
        var now = Now;
        var active = await ReconcileFocus(now, ct);
        var history = await OwnedFocus.AsNoTracking().Where(s => s.EndedAt != null).OrderByDescending(s => s.EndedAt)
            .ThenByDescending(s => s.Id).Take(50).ToArrayAsync(ct);
        var lastLongBreak = await OwnedFocus.Where(s => s.Kind == FocusKind.LongBreak && s.Status == FocusStatus.Completed)
            .MaxAsync(s => s.EndedAt, ct);
        var completed = await OwnedFocus.CountAsync(s => s.Kind == FocusKind.Focus && s.Status == FocusStatus.Completed &&
            (lastLongBreak == null || s.EndedAt >= lastLongBreak), ct);
        return new(active is null ? null : FocusViewOf(active, now), history.Select(s => FocusViewOf(s, now)).ToArray(), completed);
    }

    public Task<FocusView> StartFocus(FocusStart input, CancellationToken ct) => SerialWrite(async () =>
    {
        var now = Now;
        if (await ReconcileFocus(now, ct) is not null)
            throw new RuleViolation("Stop the active timer before starting another.");
        Guid? spaceId = null;
        if (input.TaskId is { } taskId)
        {
            var task = await db.Tasks.AsNoTracking().SingleOrDefaultAsync(t => t.Id == taskId && t.UserId == Owner &&
                t.ArchivedAt == null && t.DeletedAt == null, ct) ?? throw new MissingRecord("Task");
            spaceId = task.SpaceId;
        }
        var session = ProductivityFocusSession.Start(Owner, input.TaskId, spaceId, input.Kind, input.DurationSeconds, now);
        db.Add(session);
        return FocusViewOf(session, now);
    }, ct);

    public async Task<FocusView> ChangeFocus(Guid id, FocusChange input, CancellationToken ct)
    {
        var session = await OwnedFocus.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw new MissingRecord("Focus session");
        var now = Now;
        if (!session.EndedAt.HasValue)
        {
            CheckVersion(input.Version, session.Version);
            session.Apply(input.Action, now);
            await db.SaveChangesAsync(ct);
        }
        return FocusViewOf(session, now);
    }

    private async Task<ProductivityFocusSession?> ReconcileFocus(DateTimeOffset now, CancellationToken ct)
    {
        var active = await OwnedFocus.SingleOrDefaultAsync(s => s.EndedAt == null, ct);
        if (active?.CompleteIfExpired(now) != true) return active;
        await db.SaveChangesAsync(ct);
        return null;
    }

    private static FocusView FocusViewOf(ProductivityFocusSession session, DateTimeOffset now) =>
        new(session.Id, session.TaskId, session.SpaceId, session.Kind, session.Status, session.DurationSeconds,
            session.ElapsedMilliseconds(now), session.StartedAt, session.EndedAt, session.Version);
}
