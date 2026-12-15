using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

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

    internal static string Index() => Read("index.json") is { } bytes ? Encoding.UTF8.GetString(bytes) : "{}";

    // Keep the same local URLs for card faces, CSS masks and WebGL. Serve only
    // the requested hash from this build's embedded art, never a path from the page.
    internal static bool TryStreamImages(CoreWebView2 web, string directory)
    {
        var prefix = new Uri(directory + Path.DirectorySeparatorChar).AbsoluteUri;
        try
        {
            web.AddWebResourceRequestedFilter(prefix + "*" + ImageSuffix, CoreWebView2WebResourceContext.Image,
                CoreWebView2WebResourceRequestSourceKinds.Document);
        }
        catch (Exception ex) when (ex is NotImplementedException or NotSupportedException or System.Runtime.InteropServices.COMException)
        {
            return false; // Older WebViews can use the verified on-disk cache below.
        }
        var env = web.Environment;
        web.WebResourceRequested += (_, e) =>
        {
            var uri = e.Request.Uri;
            if (uri.Length != prefix.Length + HashLength + ImageSuffix.Length ||
                !uri.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) ||
                !uri.EndsWith(ImageSuffix, StringComparison.OrdinalIgnoreCase)) return;
            var key = uri.Substring(prefix.Length, HashLength);
            // WebView reads the stream after this callback. Avoid copying each sprite into a new array.
            if (IsHash(key) && Resource(key + ImageSuffix) is { } stream)
                e.Response = env.CreateWebResourceResponse(stream, 200, "OK", "Content-Type: image/webp");
        };
        return true;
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
            var bytes = Artwork(key) ?? throw new InvalidDataException("Missing card artwork.");
            var file = new FileInfo(Path.Combine(directory, key + ImageSuffix));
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
