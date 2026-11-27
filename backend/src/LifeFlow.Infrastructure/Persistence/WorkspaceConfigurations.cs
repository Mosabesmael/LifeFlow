using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Persistence;

public sealed class LifeSpaceConfiguration : IEntityTypeConfiguration<LifeSpace>
{
    public void Configure(EntityTypeBuilder<LifeSpace> b)
    {
        b.HasKey(s => s.Id);
        b.Property(s => s.Id).ValueGeneratedNever();
        b.HasAlternateKey(s => new { s.UserId, s.Id });
        b.Property(s => s.Name).HasMaxLength(80).IsRequired();
        b.Property(s => s.Icon).HasMaxLength(32).IsRequired();
        b.Property(s => s.Color).HasMaxLength(7).IsUnicode(false).IsRequired();
        b.Property(s => s.Version).IsConcurrencyToken();
        b.Property<byte[]>("SyncStamp").HasColumnType("rowversion").IsRowVersion().IsConcurrencyToken(false).IsRequired();
        b.HasIndex("UserId", "SyncStamp");
        b.HasIndex(s => new { s.UserId, s.IsBuiltIn }).IsUnique().HasFilter("[IsBuiltIn] = 1");
        b.HasIndex(s => new { s.UserId, s.ArchivedAt, s.SortOrder });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<LifeSpace>().WithMany().HasForeignKey(s => new { s.UserId, s.ParentId })
            .HasPrincipalKey(s => new { s.UserId, s.Id }).OnDelete(DeleteBehavior.NoAction);
    }
}

public sealed class TaskItemConfiguration : IEntityTypeConfiguration<TaskItem>
{
    public void Configure(EntityTypeBuilder<TaskItem> b)
    {
        b.HasKey(t => t.Id);
        b.Property(t => t.Id).ValueGeneratedNever();
        b.HasAlternateKey(t => new { t.UserId, t.Id });
        b.Property(t => t.Title).HasMaxLength(200).IsRequired();
        b.Property(t => t.Description).HasMaxLength(4000);
        b.Property(t => t.Version).IsConcurrencyToken();
        b.Property<byte[]>("SyncStamp").HasColumnType("rowversion").IsRowVersion().IsConcurrencyToken(false).IsRequired();
        b.HasIndex("UserId", "SyncStamp");
        b.HasIndex(t => new { t.UserId, t.DeletedAt, t.ArchivedAt, t.ScheduledDate });
        b.HasIndex(t => new { t.UserId, t.DueDate, t.Status });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<LifeSpace>().WithMany().HasForeignKey(t => new { t.UserId, t.SpaceId })
            .HasPrincipalKey(s => new { s.UserId, s.Id }).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<TaskItem>().WithMany().HasForeignKey(t => new { t.UserId, t.ParentTaskId })
            .HasPrincipalKey(t => new { t.UserId, t.Id }).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<ProductivityProject>().WithMany().HasForeignKey(t => new { t.UserId, t.ProjectId })
            .HasPrincipalKey(p => new { p.UserId, p.Id }).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<ProductivityGoal>().WithMany().HasForeignKey(t => new { t.UserId, t.GoalId })
            .HasPrincipalKey(g => new { g.UserId, g.Id }).OnDelete(DeleteBehavior.NoAction);
    }
}
