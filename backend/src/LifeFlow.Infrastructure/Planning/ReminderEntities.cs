using LifeFlow.Application.Planning;

namespace LifeFlow.Infrastructure.Planning;

public sealed class ReminderRow
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid UserId { get; init; }
    public ReminderKind Kind { get; init; }
    public Guid? SourceId { get; init; }
    public Guid? SpaceId { get; set; }
    public string Title { get; set; } = "";
    public DateTimeOffset DueAt { get; set; }
    public DateTimeOffset AvailableAt { get; set; }
    public ReminderState State { get; set; }
    public bool Automatic { get; init; }
    public bool Essential { get; set; }
    public int? OffsetMinutes { get; set; }
}

public sealed class NotificationRow
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public ReminderKind Kind { get; init; }
    public string Title { get; init; } = "";
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? ReadAt { get; set; }
}

public sealed class ReminderSettingsRow
{
    public Guid UserId { get; init; }
    public TimeOnly DateOnlyTime { get; set; } = new(9, 0);
    public bool Briefing { get; set; }
    public bool Motivation { get; set; }
    public bool WeeklyPlanning { get; set; }
}

public sealed class VacationRow
{
    public Guid UserId { get; init; }
    public DateOnly StartsOn { get; set; }
    public DateOnly EndsOn { get; set; }
    public string Categories { get; set; } = "[]";
    public string SpaceIds { get; set; } = "[]";
    public bool KeepEssential { get; set; }
}

public sealed class PushDevice
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid UserId { get; init; }
    public Guid SessionId { get; init; }
    public PushChannel Channel { get; init; }
    public string Endpoint { get; init; } = "";
    public string EndpointHash { get; init; } = "";
    public string? PublicKey { get; init; }
    public string? Auth { get; init; }
    public DateTimeOffset? DisabledAt { get; set; }
}

public sealed class PushDispatch
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid NotificationId { get; init; }
    public Guid DeviceId { get; init; }
    public DeliveryState State { get; set; }
    public int Attempts { get; set; }
    public DateTimeOffset NextAttemptAt { get; set; }
    public string? ProviderReceipt { get; set; }
    public DateTimeOffset? ReceiptCheckedAt { get; set; }
}

public sealed class PushAttempt
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid DispatchId { get; init; }
    public DateTimeOffset At { get; init; }
    public DeliveryState Result { get; set; }
    public string? Reason { get; set; }
}
