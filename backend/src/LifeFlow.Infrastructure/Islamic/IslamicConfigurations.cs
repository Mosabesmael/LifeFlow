using LifeFlow.Domain.Islamic;
using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Islamic;

public sealed class IslamicSettingsConfiguration : IEntityTypeConfiguration<IslamicSettings>
{
    public void Configure(EntityTypeBuilder<IslamicSettings> b)
    {
        b.ToTable("IslamicSettings");
        b.HasKey(settings => settings.UserId);
        b.Property(settings => settings.UserId).ValueGeneratedNever();
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(settings => settings.UserId).OnDelete(DeleteBehavior.Cascade);
        b.ComplexProperty(settings => settings.Location, location =>
        {
            location.Property(value => value.City).HasMaxLength(100);
            location.Property(value => value.TimeZone).HasMaxLength(100).IsUnicode(false);
        });
        b.ComplexProperty(settings => settings.Offsets);
        b.ComplexProperty(settings => settings.Ramadan);
    }
}

public sealed class IslamicPrayerLogConfiguration : IEntityTypeConfiguration<IslamicPrayerLog>
{
    public void Configure(EntityTypeBuilder<IslamicPrayerLog> b)
    {
        b.ToTable("IslamicPrayerLogs");
        b.HasKey(log => new { log.UserId, log.Date, log.Prayer });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(log => log.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class IslamicQuranGoalConfiguration : IEntityTypeConfiguration<IslamicQuranGoal>
{
    public void Configure(EntityTypeBuilder<IslamicQuranGoal> b)
    {
        b.ToTable("IslamicQuranGoals");
        b.HasKey(goal => new { goal.UserId, goal.Id });
        b.Property(goal => goal.Id).ValueGeneratedNever();
        b.Property(goal => goal.Title).HasMaxLength(120);
        b.HasIndex(goal => new { goal.UserId, goal.Archived });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(goal => goal.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class IslamicQuranLogConfiguration : IEntityTypeConfiguration<IslamicQuranLog>
{
    public void Configure(EntityTypeBuilder<IslamicQuranLog> b)
    {
        b.ToTable("IslamicQuranLogs");
        b.HasKey(log => new { log.UserId, log.GoalId, log.Date });
        b.Property(log => log.Passage).HasMaxLength(200);
        b.HasIndex(log => new { log.UserId, log.Date });
        b.HasOne<IslamicQuranGoal>().WithMany().HasForeignKey(log => new { log.UserId, log.GoalId }).OnDelete(DeleteBehavior.Cascade);
    }
}
