using System.Text.Encodings.Web;
using System.Text.Json;
using LifeFlow.Domain;
using Microsoft.AspNetCore.DataProtection;

namespace LifeFlow.Infrastructure.Library;

public static class JournalContent
{
    private static readonly JsonSerializerOptions Serialization = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public static string Encrypt(IDataProtectionProvider protection, Guid owner, string title, string body) =>
        Protector(protection, owner).Protect(JsonSerializer.Serialize(new JournalText(title, body), Serialization));

    public static JournalEntry Read(IDataProtectionProvider protection, LibraryEntry entry)
    {
        var text = JsonSerializer.Deserialize<JournalText>(Protector(protection, entry.UserId).Unprotect(entry.Body!))!;
        return new(entry.Id, text.Title, text.Body, entry.Tags!, entry.UpdatedAt, entry.Version);
    }

    private static IDataProtector Protector(IDataProtectionProvider protection, Guid owner) =>
        protection.CreateProtector("LifeFlow.Journal.Content.v1", owner.ToString("N"));

    private sealed record JournalText(string Title, string Body);
    public sealed record JournalEntry(Guid Id, string Title, string Body, string Category, DateTimeOffset UpdatedAt, long Version);
}
