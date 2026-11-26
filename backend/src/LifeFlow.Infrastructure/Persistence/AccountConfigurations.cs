using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Persistence;

public sealed class UserSettingsConfiguration : IEntityTypeConfiguration<UserSettings>
{
    public void Configure(EntityTypeBuilder<UserSettings> b)
    {
        b.HasKey(s => s.UserId);
        b.Property(s => s.Language).HasMaxLength(5);
        b.Property(s => s.TimeZone).HasMaxLength(100);
        b.Property(s => s.Theme).HasMaxLength(10);
        b.Property(s => s.DateFormat).HasMaxLength(10);
        b.Property(s => s.TimeFormat).HasMaxLength(10);
        b.HasOne<ApplicationUser>().WithOne().HasForeignKey<UserSettings>(s => s.UserId).OnDelete(DeleteBehavior.NoAction);
    }
}

public sealed class UserSessionConfiguration : IEntityTypeConfiguration<UserSession>
{
    public void Configure(EntityTypeBuilder<UserSession> b)
    {
        b.HasKey(s => s.Id);
        b.Property(s => s.Id).ValueGeneratedNever();
        b.Property(s => s.Client).HasMaxLength(10).IsUnicode(false);
        b.Property(s => s.Name).HasMaxLength(80);
        b.Property(s => s.RefreshHash).HasMaxLength(64).IsUnicode(false);
        b.HasIndex(s => s.RefreshHash).IsUnique();
        b.HasIndex(s => new { s.UserId, s.RevokedAt, s.ExpiresAt });
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.NoAction);
    }
}
