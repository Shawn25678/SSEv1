using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace ExileLedger;

// These resources are independent of the user's optional local item database.
// Only materialize the WebP cache when the Cards page is actually opened.
internal static class CardMedia
{
    static byte[]? Read(string name)
    {
        using var stream = typeof(CardMedia).Assembly.GetManifestResourceStream("cards." + name);
        if (stream == null) return null;
        var bytes = new byte[stream.Length];
        stream.ReadExactly(bytes);
        return bytes;
    }

    internal static byte[]? Alert(int number) => number is 1 or 2 or 3 or 6
        ? Read($"AlertSound{number}.wav") : null;

    internal static byte[]? Artwork(string key) => key.Length == 24 && key.All(Uri.IsHexDigit)
        ? Read(key + ".webp") : null;

    static bool Matches(byte[] bytes, string key) =>
        Convert.ToHexString(SHA256.HashData(bytes).AsSpan(0, 12)).Equals(key, StringComparison.OrdinalIgnoreCase);

    internal static string Prepare(string directory)
    {
        var index = Read("index.json");
        if (index == null) return "{}"; // Development build without the optional bundle.
        var map = JsonSerializer.Deserialize<Dictionary<string, string>>(index) ?? throw new InvalidDataException();
        var cache = Directory.CreateDirectory(directory);
        if (cache.LinkTarget != null || cache.Parent?.LinkTarget != null)
            throw new IOException("Invalid artwork cache directory.");
        foreach (var key in map.Values.Distinct(StringComparer.Ordinal))
        {
            var bytes = Artwork(key) ?? throw new InvalidDataException("Missing card artwork.");
            var file = new FileInfo(Path.Combine(directory, key + ".webp"));
            if (file.LinkTarget != null) throw new IOException("Invalid artwork cache file.");
            if (file.Exists && file.Length == bytes.Length && Matches(File.ReadAllBytes(file.FullName), key)) continue;
            var temp = Path.Combine(directory, Path.GetRandomFileName());
            try
            {
                using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write))
                    output.Write(bytes);
                File.Move(temp, file.FullName, overwrite: true);
            }
            finally { File.Delete(temp); }
        }
        return Encoding.UTF8.GetString(index);
    }
}
