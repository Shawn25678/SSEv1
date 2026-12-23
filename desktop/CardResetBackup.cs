using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ExileLedger;

// The restarting process verifies the same export again before clearing the
// browser profile. Never accept an arbitrary restore path on the command line.
internal sealed record CardResetBackup(string Name, string Digest)
{
    internal static CardResetBackup Save(string folder, string json)
    {
        Validate(json);
        var bytes = Encoding.UTF8.GetBytes(json);
        var name = $"SSE-Cards-{DateTime.Now:yyyyMMdd-HHmmss}-{Guid.NewGuid():N}.json";
        var backup = new CardResetBackup(name, Convert.ToHexString(SHA256.HashData(bytes)));
        var path = Path.Combine(folder, name);
        using (var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            file.Write(bytes);
            file.Flush(flushToDisk: true);
        }
        backup.Read(folder);
        return backup;
    }

    internal string Read(string folder)
    {
        if (!Regex.IsMatch(Name, @"\ASSE-Cards-[0-9]{8}-[0-9]{6}-[0-9a-f]{32}\.json\z"))
            throw new InvalidDataException();
        var path = Path.Combine(folder, Name);
        var file = new FileInfo(path);
        if ((file.Attributes & FileAttributes.ReparsePoint) != 0 || file.Length > 64 * 1024 * 1024)
            throw new InvalidDataException();
        var bytes = File.ReadAllBytes(path);
        if (Convert.ToHexString(SHA256.HashData(bytes)) != Digest) throw new InvalidDataException();
        var json = Encoding.UTF8.GetString(bytes);
        Validate(json);
        return json;
    }

    // A plain file of a collection that has outgrown the browser's storage.
    // It is replaced in one step, so a power cut leaves the one before.
    internal const string KeptFile = "cards-kept.json";
    static readonly object KeepLock = new();
    internal static bool Keep(string folder, string json)
    {
        try
        {
            Validate(json);
            var path = Path.Combine(folder, KeptFile);
            lock (KeepLock)
            {
                using (var file = new FileStream(path + ".tmp", FileMode.Create, FileAccess.Write, FileShare.None))
                {
                    file.Write(Encoding.UTF8.GetBytes(json));
                    file.Flush(flushToDisk: true);
                }
                File.Move(path + ".tmp", path, overwrite: true);
            }
            return true;
        }
        catch (Exception)
        {
            return false; // The usual copy still stands. The next one tries again.
        }
    }

    internal static string? ReadKept(string folder)
    {
        try
        {
            var json = File.ReadAllText(Path.Combine(folder, KeptFile));
            Validate(json);
            return json;
        }
        catch (Exception)
        {
            return null;
        }
    }

    static void Validate(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object || root.GetProperty("sseCardBackup").GetInt32() != 1
            || root.EnumerateObject().Count() != 2 || root.GetProperty("poe2Cards").ValueKind != JsonValueKind.Object
            || root.GetProperty("poe2Cards").GetProperty("packs").ValueKind != JsonValueKind.Array)
            throw new InvalidDataException();
    }
}
