using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Persistence;

public sealed class ProductivityConfigurations :
    IEntityTypeConfiguration<ProductivityHabit>, IEntityTypeConfiguration<ProductivityHabitSchedule>,
    IEntityTypeConfiguration<ProductivityHabitLog>, IEntityTypeConfiguration<ProductivityFocusSession>,
    IEntityTypeConfiguration<ProductivityGoal>, IEntityTypeConfiguration<ProductivityProject>,
    IEntityTypeConfiguration<ProductivityMilestone>, IEntityTypeConfiguration<ProductivityGoalCover>,
    IEntityTypeConfiguration<ProductivityReview>, IEntityTypeConfiguration<ProductivityMotivationFavorite>
{
    public void Configure(EntityTypeBuilder<ProductivityHabit> b)
    {
        OwnerEntity(b, "ProductivityHabits");
        b.Property(h => h.Title).HasMaxLength(150);
        b.HasIndex(h => new { h.UserId, h.ArchivedAt, h.Id });
        Space(b);
    }

    public void Configure(EntityTypeBuilder<ProductivityHabitSchedule> b)
    {
        b.ToTable("ProductivityHabitSchedules");
        b.HasKey(s => new { s.UserId, s.HabitId, s.StartOn });
        b.HasOne<ProductivityHabit>().WithMany().HasForeignKey(s => new { s.UserId, s.HabitId })
            .HasPrincipalKey(h => new { h.UserId, h.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<ProductivityHabitLog> b)
    {
        b.ToTable("ProductivityHabitLogs");
        b.HasKey(l => new { l.UserId, l.HabitId, l.Date });
        b.HasIndex(l => new { l.UserId, l.Date });
        b.HasOne<ProductivityHabit>().WithMany().HasForeignKey(l => new { l.UserId, l.HabitId })
            .HasPrincipalKey(h => new { h.UserId, h.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<ProductivityFocusSession> b)
    {
        OwnerEntity(b, "ProductivityFocusSessions");
        Space(b);
        b.HasIndex(s => s.UserId).IsUnique().HasFilter("[EndedAt] IS NULL");
        b.HasIndex(s => new { s.UserId, s.EndedAt });
        b.HasOne<TaskItem>().WithMany().HasForeignKey(s => new { s.UserId, s.TaskId })
            .HasPrincipalKey(t => new { t.UserId, t.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<ProductivityGoal> b)
    {
        OwnerEntity(b, "ProductivityGoals");
        GrowthText(b);
        b.Property(g => g.Category).HasMaxLength(80);
        b.Property(g => g.Reflection).HasMaxLength(4000);
        b.HasIndex(g => new { g.UserId, g.ArchivedAt, g.Id });
        Space(b);
    }

    public void Configure(EntityTypeBuilder<ProductivityProject> b)
    {
        OwnerEntity(b, "ProductivityProjects");
        GrowthText(b);
        b.HasIndex(p => new { p.UserId, p.ArchivedAt, p.Id });
        Space(b);
        b.HasOne<ProductivityGoal>().WithMany().HasForeignKey(p => new { p.UserId, p.GoalId })
            .HasPrincipalKey(g => new { g.UserId, g.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<ProductivityMilestone> b)
    {
        OwnerEntity(b, "ProductivityMilestones");
        b.Property(m => m.Title).HasMaxLength(160);
        b.HasOne<ProductivityGoal>().WithMany().HasForeignKey(m => new { m.UserId, m.GoalId })
            .HasPrincipalKey(g => new { g.UserId, g.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<ProductivityGoalCover> b)
    {
        b.ToTable("ProductivityGoalCovers");
        b.HasKey(c => new { c.UserId, c.GoalId });
        b.Property(c => c.ContentType).HasMaxLength(24).IsUnicode(false);
        b.HasOne<ProductivityGoal>().WithOne().HasForeignKey<ProductivityGoalCover>(c => new { c.UserId, c.GoalId })
            .HasPrincipalKey<ProductivityGoal>(g => new { g.UserId, g.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<ProductivityReview> b)
    {
        b.ToTable("ProductivityReviews");
        b.HasKey(r => new { r.UserId, r.Period, r.AnchorDate });
        b.Property(r => r.Version).IsConcurrencyToken();
        b.Property(r => r.Accomplishments).HasMaxLength(4000);
        b.Property(r => r.Learned).HasMaxLength(4000);
        b.Property(r => r.Improvements).HasMaxLength(4000);
        b.Property(r => r.Priorities).HasMaxLength(4000);
        Owner(b);
    }

    public void Configure(EntityTypeBuilder<ProductivityMotivationFavorite> b)
    {
        b.ToTable("ProductivityMotivationFavorites");
        b.HasKey(f => new { f.UserId, f.MessageId });
        b.Property(f => f.MessageId).HasMaxLength(32).IsUnicode(false);
        Owner(b);
    }

    private static void OwnerEntity<T>(EntityTypeBuilder<T> b, string table) where T : class
    {
        b.ToTable(table);
        b.HasKey("Id");
        b.Property<Guid>("Id").ValueGeneratedNever();
        b.HasAlternateKey("UserId", "Id");
        b.Property<long>("Version").IsConcurrencyToken();
        Owner(b);
    }

    private static void Owner<T>(EntityTypeBuilder<T> b) where T : class =>
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.NoAction);

    private static void Space<T>(EntityTypeBuilder<T> b) where T : class =>
        b.HasOne<LifeSpace>().WithMany().HasForeignKey("UserId", "SpaceId")
            .HasPrincipalKey(nameof(LifeSpace.UserId), nameof(LifeSpace.Id)).OnDelete(DeleteBehavior.NoAction);

    private static void GrowthText<T>(EntityTypeBuilder<T> b) where T : class
    {
        b.Property<string>("Title").HasMaxLength(160);
        b.Property<string>("Description").HasMaxLength(4000);
    }
}
