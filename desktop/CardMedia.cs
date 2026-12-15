using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace ExileLedger;

// These resources are independent of the user's optional local item database.
// Start serving artwork only when Cards opens, leaving the rest of SSE unaffected.
internal static class CardMedia
{
    const int HashLength = 24;
    const string ImageSuffix = ".webp";

    static Stream? Resource(string name) => typeof(CardMedia).Assembly.GetManifestResourceStream("cards." + name);

    static byte[]? Read(string name)
    {
        using var stream = Resource(name);
        if (stream == null) return null;
        var bytes = new byte[stream.Length];
        stream.ReadExactly(bytes);
        return bytes;
    }

    internal static byte[]? Alert(int number) => number is 1 or 2 or 3 or 6
        ? Read($"AlertSound{number}.wav") : null;

    static bool IsHash(string key) => key.Length == HashLength && key.All(Uri.IsHexDigit);

    internal static byte[]? Artwork(string key) => IsHash(key) ? Read(key + ImageSuffix) : null;

    // WebView2 may accept a file: request filter but never invoke it for
    // missing files. Materialize the embedded images before returning the
    // index, including on a first run without an optional item database.
    internal static string LoadIndex(string directory)
    {
        try { return Prepare(directory); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // Keep the hash lookup available to the embedded image fallback.
            return Read("index.json") is { } bytes ? Encoding.UTF8.GetString(bytes) : "{}";
        }
    }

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
            if (!IsHash(key)) throw new InvalidDataException("Invalid card artwork key.");
            var file = new FileInfo(Path.Combine(directory, key + ImageSuffix));
            if (file.LinkTarget != null) throw new IOException("Invalid artwork cache file.");
            using var image = Resource(key + ImageSuffix) ?? throw new InvalidDataException("Missing card artwork.");
            if (file.Exists && file.Length == image.Length && Matches(File.ReadAllBytes(file.FullName), key)) continue;
            var temp = Path.Combine(directory, Path.GetRandomFileName());
            try
            {
                using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write))
                    image.CopyTo(output);
                File.Move(temp, file.FullName, overwrite: true);
            }
            finally { File.Delete(temp); }
        }
        return Encoding.UTF8.GetString(index);
    }
}
