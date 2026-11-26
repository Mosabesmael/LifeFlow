using LifeFlow.Domain;
using LifeFlow.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LifeFlow.Infrastructure.Library;

internal sealed class LibraryEntryConfiguration : IEntityTypeConfiguration<LibraryEntry>
{
    public void Configure(EntityTypeBuilder<LibraryEntry> b)
    {
        b.ToTable("LibraryEntries");
        b.HasKey(e => e.Id);
        b.Property(e => e.Id).ValueGeneratedNever();
        b.HasAlternateKey(e => new { e.UserId, e.Id });
        b.Property(e => e.Title).HasMaxLength(200).IsRequired();
        b.Property(e => e.Body).HasMaxLength(LibraryEntry.MaxBodyLength);
        b.Property(e => e.Tags).HasMaxLength(400);
        b.Property(e => e.Url).HasMaxLength(2048);
        b.Property(e => e.FileName).HasMaxLength(180);
        b.Property(e => e.ContentType).HasMaxLength(80).IsUnicode(false);
        b.Property(e => e.Version).IsConcurrencyToken();
        b.HasIndex(e => new { e.UserId, e.Kind, e.DeletedAt, e.ArchivedAt, e.UpdatedAt });
        b.HasIndex(e => new { e.UserId, e.FileSize });
        b.HasIndex(e => e.UploadExpiresAt);
        b.HasOne<ApplicationUser>().WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<LifeSpace>().WithMany().HasForeignKey(e => new { e.UserId, e.SpaceId })
            .HasPrincipalKey(e => new { e.UserId, e.Id }).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<TaskItem>().WithMany().HasForeignKey(e => new { e.UserId, e.TaskId })
            .HasPrincipalKey(e => new { e.UserId, e.Id }).OnDelete(DeleteBehavior.NoAction);
        b.HasOne<ProductivityProject>().WithMany().HasForeignKey(e => new { e.UserId, e.ProjectId })
            .HasPrincipalKey(e => new { e.UserId, e.Id }).OnDelete(DeleteBehavior.NoAction);
    }
}

internal sealed record LibraryConversion(Guid UserId, Guid Id, Guid SourceId, LibraryConversionTarget Target, Guid CreatedId);

internal sealed class LibraryConversionConfiguration : IEntityTypeConfiguration<LibraryConversion>
{
    public void Configure(EntityTypeBuilder<LibraryConversion> b)
    {
        b.ToTable("LibraryConversions");
        b.HasKey(e => new { e.UserId, e.Id });
        b.Property(e => e.Id).ValueGeneratedNever();
        b.HasOne<LibraryEntry>().WithMany().HasForeignKey(e => new { e.UserId, e.SourceId })
            .HasPrincipalKey(e => new { e.UserId, e.Id }).OnDelete(DeleteBehavior.NoAction);
    }
}
