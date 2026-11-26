using System.Buffers.Binary;
using System.Text;
using LifeFlow.Application;
using LifeFlow.Domain;

namespace LifeFlow.Infrastructure.Library;

internal static class LibraryUploadValidation
{
    private static readonly UTF8Encoding Utf8 = new(false, true);

    public static async Task<(byte[] Bytes, string Name, string Type, LibraryResourceType ResourceType)> Read(
        LibraryFile file, long maxBytes, CancellationToken ct)
    {
        if (file.Length <= 0 || file.Length > maxBytes)
            throw new RuleViolation("The file is empty or exceeds the upload size limit.");
        var bytes = new byte[(int)file.Length];
        if (await file.Content.ReadAtLeastAsync(bytes, bytes.Length, false, ct) != bytes.Length ||
            await file.Content.ReadAsync(new byte[1], ct) != 0)
            throw new RuleViolation("The file length does not match the upload.");

        var name = file.Name.Split('/', '\\').Last().Trim();
        if (name.Length is 0 or > 180 || name.Any(c => char.IsControl(c) || c is ':' or '<' or '>' or '"' or '|' or '?' or '*'))
            throw new RuleViolation("Use a valid file name of up to 180 characters.");

        var (type, resourceType) = Path.GetExtension(name).ToLowerInvariant() switch
        {
            ".png" when IsPng(bytes) => ("image/png", LibraryResourceType.Image),
            ".jpg" or ".jpeg" when IsJpeg(bytes) => ("image/jpeg", LibraryResourceType.Image),
            ".pdf" when IsPdf(bytes) => ("application/pdf", LibraryResourceType.Pdf),
            ".txt" or ".md" when IsText(bytes) => ("text/plain", LibraryResourceType.Document),
            _ => throw new RuleViolation("Upload a valid PNG, JPEG, PDF, UTF-8 text, or Markdown file.")
        };
        var claimed = file.ContentType.Split(';', 2)[0].Trim().ToLowerInvariant();
        if (claimed.Length != 0 && claimed != "application/octet-stream" && claimed != type &&
            !(type == "text/plain" && claimed == "text/markdown"))
            throw new RuleViolation("The file type does not match its content.");
        return (bytes, name, type, resourceType);
    }

    private static bool IsText(ReadOnlySpan<byte> bytes)
    {
        try
        {
            var text = Utf8.GetString(bytes);
            return !text.Any(c => char.IsControl(c) && c is not ('\t' or '\r' or '\n'));
        }
        catch (DecoderFallbackException) { return false; }
    }

    private static bool IsPdf(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length < 30 || !bytes.StartsWith("%PDF-"u8) || !char.IsAsciiDigit((char)bytes[5]) ||
            bytes[6] != '.' || !char.IsAsciiDigit((char)bytes[7]) || bytes[8] is not (10 or 13)) return false;
        while (bytes.Length > 0 && bytes[^1] is 9 or 10 or 13 or 32) bytes = bytes[..^1];
        if (!bytes.EndsWith("%%EOF"u8)) return false;
        var tailStart = Math.Max(0, bytes.Length - 1024);
        var marker = bytes[tailStart..].LastIndexOf("startxref"u8);
        if (marker < 0) return false;
        var offset = Encoding.ASCII.GetString(bytes[(tailStart + marker + 9)..^5]).Trim();
        if (!int.TryParse(offset, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture,
            out var index) || index < 9 || index >= tailStart + marker) return false;
        return bytes[index..].StartsWith("xref"u8) || bytes[index] is >= (byte)'0' and <= (byte)'9';
    }

    private static bool IsJpeg(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length < 20 || bytes[0] != 0xff || bytes[1] != 0xd8 || bytes[^2] != 0xff || bytes[^1] != 0xd9)
            return false;
        var position = 2;
        var hasFrame = false;
        while (position + 4 <= bytes.Length - 2 && bytes[position++] == 0xff)
        {
            while (position < bytes.Length - 4 && bytes[position] == 0xff) position++;
            var marker = bytes[position++];
            var length = BinaryPrimitives.ReadUInt16BigEndian(bytes[position..]);
            if (length < 2 || length > bytes.Length - 2 - position) return false;
            if (marker is 0xc0 or 0xc1 or 0xc2)
            {
                if (length < 11 || bytes[position + 2] != 8 ||
                    BinaryPrimitives.ReadUInt16BigEndian(bytes[(position + 3)..]) == 0 ||
                    BinaryPrimitives.ReadUInt16BigEndian(bytes[(position + 5)..]) == 0)
                    return false;
                hasFrame = true;
            }
            if (marker == 0xda) return hasFrame && length >= 8 && position + length < bytes.Length - 2;
            if (marker is 0 or 1 or >= 0xd0 and <= 0xd9) return false;
            position += length;
        }
        return false;
    }

    private static bool IsPng(ReadOnlySpan<byte> bytes)
    {
        ReadOnlySpan<byte> signature = [137, 80, 78, 71, 13, 10, 26, 10];
        if (!bytes.StartsWith(signature)) return false;
        var offset = signature.Length;
        var hasImageData = false;
        while (bytes.Length - offset >= 12)
        {
            var chunk = bytes[offset..];
            var declared = BinaryPrimitives.ReadUInt32BigEndian(chunk);
            if (declared > chunk.Length - 12) return false;
            var size = (int)declared;
            var type = chunk.Slice(4, 4);
            if (offset == signature.Length)
            {
                if (!type.SequenceEqual("IHDR"u8) || size != 13 ||
                    BinaryPrimitives.ReadUInt32BigEndian(chunk[8..]) is 0 or > 32768 ||
                    BinaryPrimitives.ReadUInt32BigEndian(chunk[12..]) is 0 or > 32768) return false;
            }
            if (Crc32(chunk.Slice(4, size + 4)) != BinaryPrimitives.ReadUInt32BigEndian(chunk[(size + 8)..]))
                return false;
            if (type.SequenceEqual("IDAT"u8) && size > 0) hasImageData = true;
            if (type.SequenceEqual("IEND"u8)) return hasImageData && size == 0 && chunk.Length == 12;
            offset += size + 12;
        }
        return false;
    }

    private static uint Crc32(ReadOnlySpan<byte> bytes)
    {
        var crc = uint.MaxValue;
        foreach (var value in bytes)
        {
            crc ^= value;
            for (var i = 0; i < 8; i++) crc = (crc >> 1) ^ ((crc & 1) == 1 ? 0xedb88320U : 0);
        }
        return ~crc;
    }
}
