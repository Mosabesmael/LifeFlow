namespace LifeFlow.Domain;

public enum FocusKind { Focus, Stopwatch, ShortBreak, LongBreak }
public enum FocusStatus { Running, Paused, Completed, Interrupted }
public enum FocusAction { Pause, Resume, Stop }

public sealed class ProductivityFocusSession
{
    private ProductivityFocusSession() { }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public Guid? TaskId { get; private set; }
    public Guid? SpaceId { get; private set; }
    public FocusKind Kind { get; private set; }
    public FocusStatus Status { get; private set; }
    public int? DurationSeconds { get; private set; }
    public DateTimeOffset StartedAt { get; private set; }
    public DateTimeOffset? ResumedAt { get; private set; }
    public DateTimeOffset? EndedAt { get; private set; }
    public long AccumulatedMilliseconds { get; private set; }
    public long Version { get; private set; }

    public static ProductivityFocusSession Start(Guid userId, Guid? taskId, Guid? spaceId, FocusKind kind,
        int? durationSeconds, DateTimeOffset now, Guid? id = null)
    {
        if (!Enum.IsDefined(kind) || (kind == FocusKind.Stopwatch ? durationSeconds.HasValue : durationSeconds is null or < 1 or > 28_800))
            throw new RuleViolation("Choose a supported timer and duration up to eight hours.");
        return new()
        {
            Id = id ?? Guid.CreateVersion7(), UserId = userId, TaskId = taskId, SpaceId = spaceId,
            Kind = kind, DurationSeconds = durationSeconds, StartedAt = now, ResumedAt = now, Version = 1,
            Status = FocusStatus.Running
        };
    }

    public long ElapsedMilliseconds(DateTimeOffset now)
    {
        var elapsed = AccumulatedMilliseconds +
            (ResumedAt is { } resumed ? Math.Max(0, (long)(now - resumed).TotalMilliseconds) : 0);
        return DurationSeconds is { } duration ? Math.Min(elapsed, duration * 1000L) : elapsed;
    }

    public bool CompleteIfExpired(DateTimeOffset now)
    {
        if (ResumedAt is not { } resumed || DurationSeconds is not { } duration) return false;
        var deadline = resumed.AddMilliseconds(duration * 1000L - AccumulatedMilliseconds);
        if (now < deadline) return false;

        Finish(FocusStatus.Completed, deadline);
        return true;
    }

    public void Apply(FocusAction action, DateTimeOffset now)
    {
        if (CompleteIfExpired(now) || EndedAt.HasValue) return;
        switch (action)
        {
            case FocusAction.Pause when Status == FocusStatus.Running:
                AccumulatedMilliseconds = ElapsedMilliseconds(now);
                ResumedAt = null;
                Status = FocusStatus.Paused;
                Version++;
                break;
            case FocusAction.Resume when Status == FocusStatus.Paused:
                ResumedAt = now;
                Status = FocusStatus.Running;
                Version++;
                break;
            case FocusAction.Stop:
                Finish(FocusStatus.Interrupted, now);
                break;
        }
    }

    private void Finish(FocusStatus status, DateTimeOffset end)
    {
        AccumulatedMilliseconds = ElapsedMilliseconds(end);
        ResumedAt = null;
        EndedAt = end;
        Status = status;
        Version++;
    }
}
