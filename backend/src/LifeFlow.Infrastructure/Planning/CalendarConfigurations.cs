using LifeFlow.Domain;
using LifeFlow.Domain.Planning;
using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Planning;

public sealed class CalendarConfiguration : IEntityTypeConfiguration<CalendarEvent>, IEntityTypeConfiguration<RepeatSeries>,
    IEntityTypeConfiguration<RepeatOccurrence>, IEntityTypeConfiguration<DayPlan>, IEntityTypeConfiguration<WeekPlan>,
    IEntityTypeConfiguration<DailyTemplate>, IEntityTypeConfiguration<AppliedTemplate>
{
    public void Configure(EntityTypeBuilder<CalendarEvent> b)
    {
        b.ToTable("CalendarEvents");
        b.HasKey(e => e.Id);
        b.Property(e => e.Id).ValueGeneratedNever();
        b.Property(e => e.Title).HasMaxLength(200);
        b.Property(e => e.Notes).HasMaxLength(4000);
        b.Property(e => e.Version).IsConcurrencyToken();
        b.HasIndex(e => new { e.UserId, e.DeletedAt, e.StartDate, e.EndDate });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<LifeSpace>().WithMany().HasForeignKey(e => new { e.UserId, e.SpaceId })
            .HasPrincipalKey(s => new { s.UserId, s.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<RepeatSeries> b)
    {
        b.ToTable("RepeatSeries");
        b.HasKey(s => s.Id);
        b.Property(s => s.Id).ValueGeneratedNever();
        b.HasAlternateKey(s => new { s.UserId, s.Id });
        b.Property(s => s.TimeZone).HasMaxLength(100);
        b.HasIndex(s => s.NextDate);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<RepeatOccurrence> b)
    {
        b.ToTable("RepeatOccurrences");
        b.HasKey(x => new { x.UserId, x.Kind, x.ItemId });
        b.HasIndex(x => new { x.SeriesId, x.Date }).IsUnique();
        b.HasOne<RepeatSeries>().WithMany().HasForeignKey(x => new { x.UserId, x.SeriesId })
            .HasPrincipalKey(s => new { s.UserId, s.Id }).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<DayPlan> b)
    {
        b.ToTable("DayPlans");
        b.HasKey(p => new { p.UserId, p.Date });
        b.Property(p => p.Intent).HasMaxLength(1000);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<WeekPlan> b)
    {
        b.ToTable("WeekPlans");
        b.HasKey(p => new { p.UserId, p.StartsOn });
        b.Property(p => p.Goals).HasMaxLength(3000);
        b.Property(p => p.Plan).HasMaxLength(3000);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<DailyTemplate> b)
    {
        b.ToTable("DailyTemplates");
        b.HasKey(p => p.Id);
        b.Property(p => p.Id).ValueGeneratedNever();
        b.Property(p => p.Name).HasMaxLength(100);
        b.HasAlternateKey(p => new { p.UserId, p.Id });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.NoAction);
    }

    public void Configure(EntityTypeBuilder<AppliedTemplate> b)
    {
        b.ToTable("AppliedTemplates");
        b.HasKey(p => new { p.UserId, p.TemplateId, p.Date });
        b.HasOne<DailyTemplate>().WithMany().HasForeignKey(p => new { p.UserId, p.TemplateId })
            .HasPrincipalKey(p => new { p.UserId, p.Id }).OnDelete(DeleteBehavior.Cascade);
    }
}
