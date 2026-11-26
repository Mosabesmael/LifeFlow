namespace LifeFlow.Application.Planning;

public enum ReminderState { Scheduled, DeliveredInApp, Cancelled }
public enum PushChannel { Expo, Web }
public enum DeliveryState { Scheduled, Attempted, ProviderAccepted, Failed, Cancelled }

public sealed record ReminderView(Guid Id, ReminderKind Kind, Guid? SourceId, Guid? SpaceId,
    string Title, DateTimeOffset DueAt, ReminderState State, bool Automatic, bool Essential,
    int? OffsetMinutes);
public sealed record ReminderWrite(ReminderKind Kind, Guid? SourceId, string? Title, DateTimeOffset? DueAt,
    int? OffsetMinutes = null, bool Essential = false, Guid? SpaceId = null);
public sealed record NotificationView(Guid Id, string Title, ReminderKind Kind, DateTimeOffset CreatedAt, DateTimeOffset? ReadAt);
public sealed record ReminderSettingsView(TimeOnly DateOnlyTime, bool Briefing, bool Motivation, bool WeeklyPlanning);
public sealed record VacationWrite(DateOnly StartsOn, DateOnly EndsOn, IReadOnlyList<ReminderKind> Categories,
    IReadOnlyList<Guid> SpaceIds, bool KeepEssential = true);
public sealed record PushWrite(PushChannel Channel, string Endpoint, string? PublicKey = null, string? Auth = null);
public sealed record PushView(string? WebPublicKey, string? ExpoProjectId, bool ExpoEnabled);
public sealed record SnoozeWrite(int Minutes = 10);

public interface INotifications
{
    Task<IReadOnlyList<ReminderView>> Reminders(ReminderKind? kind, Guid? sourceId, CancellationToken ct);
    Task<ReminderView> SaveReminder(Guid? id, ReminderWrite input, CancellationToken ct);
    Task Cancel(Guid id, CancellationToken ct);
    Task<IReadOnlyList<NotificationView>> Inbox(bool unreadOnly, int before, CancellationToken ct);
    Task Read(Guid? id, CancellationToken ct);
    Task<ReminderView> Snooze(Guid id, int minutes, CancellationToken ct);
    Task<ReminderSettingsView> Settings(CancellationToken ct);
    Task<ReminderSettingsView> SaveSettings(ReminderSettingsView input, CancellationToken ct);
    Task<VacationWrite?> Vacation(CancellationToken ct);
    Task<VacationWrite> SaveVacation(VacationWrite input, CancellationToken ct);
    Task ClearVacation(CancellationToken ct);
    Task RegisterPush(PushWrite input, CancellationToken ct);
    Task UnregisterPush(PushChannel channel, CancellationToken ct);
    PushView PushInfo();
}
