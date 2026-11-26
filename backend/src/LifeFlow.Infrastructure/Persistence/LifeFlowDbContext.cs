using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Persistence;

public sealed class LifeFlowDbContext(DbContextOptions<LifeFlowDbContext> options)
    : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>(options)
{
    public DbSet<UserSettings> Settings => Set<UserSettings>();
    public DbSet<UserSession> Sessions => Set<UserSession>();
    public DbSet<LifeSpace> Spaces => Set<LifeSpace>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ApplyConfigurationsFromAssembly(typeof(LifeFlowDbContext).Assembly);
        builder.Entity<ApplicationUser>().HasIndex(u => u.NormalizedEmail).IsUnique();
        builder.Entity<ApplicationUser>().Property(u => u.DisplayName).HasMaxLength(80);
    }
}
