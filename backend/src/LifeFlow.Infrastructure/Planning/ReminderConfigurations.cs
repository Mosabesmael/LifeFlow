using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Planning;

public sealed class ReminderConfigurations : IEntityTypeConfiguration<ReminderRow>, IEntityTypeConfiguration<NotificationRow>,
    IEntityTypeConfiguration<ReminderSettingsRow>, IEntityTypeConfiguration<VacationRow>, IEntityTypeConfiguration<PushDevice>,
    IEntityTypeConfiguration<PushDispatch>, IEntityTypeConfiguration<PushAttempt>
{
    public void Configure(EntityTypeBuilder<ReminderRow> b)
    {
        b.ToTable("Reminders");
        b.HasKey(r => r.Id);
        b.Property(r => r.Id).ValueGeneratedNever();
        b.Property(r => r.Title).HasMaxLength(200);
        b.HasIndex(r => new { r.State, r.AvailableAt });
        b.HasIndex(r => new { r.UserId, r.Kind, r.SourceId, r.State });
        b.HasIndex(r => new { r.UserId, r.Kind, r.SourceId, r.DueAt })
            .HasFilter("[State] <> 2 AND [SourceId] IS NOT NULL").IsUnique();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<NotificationRow> b)
    {
        b.ToTable("Notifications");
        b.HasKey(n => n.Id);
        b.Property(n => n.Id).ValueGeneratedNever();
        b.Property(n => n.Title).HasMaxLength(200);
        b.HasIndex(n => new { n.UserId, n.CreatedAt });
        b.HasOne<ReminderRow>().WithOne().HasForeignKey<NotificationRow>(n => n.Id).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<ReminderSettingsRow> b)
    {
        b.ToTable("ReminderSettings");
        b.HasKey(r => r.UserId);
        b.HasOne<ApplicationUser>().WithOne().HasForeignKey<ReminderSettingsRow>(r => r.UserId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<VacationRow> b)
    {
        b.ToTable("VacationSettings");
        b.HasKey(r => r.UserId);
        b.Property(r => r.Categories).HasMaxLength(200);
        b.Property(r => r.SpaceIds).HasMaxLength(4000);
        b.HasOne<ApplicationUser>().WithOne().HasForeignKey<VacationRow>(r => r.UserId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<PushDevice> b)
    {
        b.ToTable("PushDevices");
        b.HasKey(r => r.Id);
        b.Property(r => r.Id).ValueGeneratedNever();
        b.Property(r => r.Endpoint).HasMaxLength(2048);
        b.Property(r => r.EndpointHash).HasMaxLength(64).IsUnicode(false);
        b.Property(r => r.PublicKey).HasMaxLength(128).IsUnicode(false);
        b.Property(r => r.Auth).HasMaxLength(64).IsUnicode(false);
        b.HasIndex(r => new { r.Channel, r.EndpointHash }).IsUnique().HasFilter("[DisabledAt] IS NULL");
        b.HasIndex(r => new { r.UserId, r.SessionId, r.Channel });
        b.HasOne<UserSession>().WithMany().HasForeignKey(r => r.SessionId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<PushDispatch> b)
    {
        b.ToTable("PushDispatches");
        b.HasKey(r => r.Id);
        b.Property(r => r.Id).ValueGeneratedNever();
        b.HasIndex(r => new { r.NotificationId, r.DeviceId }).IsUnique();
        b.Property(r => r.ProviderReceipt).HasMaxLength(128);
        b.HasIndex(r => new { r.State, r.NextAttemptAt });
        b.HasOne<NotificationRow>().WithMany().HasForeignKey(r => r.NotificationId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<PushDevice>().WithMany().HasForeignKey(r => r.DeviceId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<PushAttempt> b)
    {
        b.ToTable("PushAttempts");
        b.HasKey(r => r.Id);
        b.Property(r => r.Id).ValueGeneratedNever();
        b.Property(r => r.Reason).HasMaxLength(40);
        b.HasOne<PushDispatch>().WithMany().HasForeignKey(r => r.DispatchId).OnDelete(DeleteBehavior.NoAction);
    }
}
