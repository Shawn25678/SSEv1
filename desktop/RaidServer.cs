using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace ExileLedger;

// The link to the shared boss of the day. The page can only ask for a few fixed
// things and never sees this player's key. Opened cards, how long the raid
// takes, its dearest card's value, passives, jewel trades and the chosen name are all
// that is sent.
static class RaidServer
{
    // The shared server on Cloudflare: dist/raid-server.
    const string Home = "https://raid.stillsane-exile.workers.dev";
    const int AnswerLimit = 256 * 1024;
    // The server takes no more than this either: about 13,000 packs at once.
    const int RaidLimit = 4 * 1024 * 1024;
    static readonly byte[] Scope = "SSE raid key"u8.ToArray();
    static readonly Uri? Server = FindServer();
    static readonly SemaphoreSlim KeyGate = new(1, 1);
    static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        Timeout = Timeout.InfiniteTimeSpan,
        MaxResponseContentBufferSize = AnswerLimit
    };

    internal static bool Ready => Server is not null;

    static Uri? FindServer()
    {
        var address = Home;
#if DEBUG || SSE_LOCAL_TEST
        // Local testing only: use a server on this PC instead.
        if (Environment.GetEnvironmentVariable("SSE_RAID_SERVER") is { Length: > 0 } local) address = local;
#endif
        return Uri.TryCreate(address, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttps || (uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback)) ? uri : null;
    }

    internal static async Task<(int Status, string Body)> AskAsync(string folder, string? action, string? body)
    {
        const string offline = "{\"error\":\"offline\"}";
        if (Server is null || action is not ("boss" or "board" or "raid" or "party" or "name" or "profile" or "jewels")) return (400, offline);
        // A huge raid gets longer to upload. The page waits in the same way.
        // The party server holds its answer for up to 20 seconds, until there is news.
        using var late = new CancellationTokenSource(TimeSpan.FromSeconds(action == "party" ? 30 : 8) + TimeSpan.FromMilliseconds((body?.Length ?? 0) / 100));
        try
        {
            var look = action is "boss" or "board";
            using var request = new HttpRequestMessage(look ? HttpMethod.Get : HttpMethod.Post, new Uri(Server, "/v1/" + action));
            request.Headers.Authorization = new("Bearer", await KeyAsync(folder));
            // The bosses this version can show: RAID_BOSSES in unique-vault-logic.js.
            request.Headers.Add("X-SSE-Bosses", "arbiter,atziri");
            if (!look)
            {
                if (body is null || Encoding.UTF8.GetByteCount(body) > RaidLimit) return (413, "{\"error\":\"too_big\"}");
                request.Content = new StringContent(body, Encoding.UTF8, "application/json");
            }
            using var response = await Http.SendAsync(request, late.Token);
            var text = await response.Content.ReadAsStringAsync(late.Token);
            using var checkedJson = JsonDocument.Parse(text);
            return checkedJson.RootElement.ValueKind == JsonValueKind.Object ? ((int)response.StatusCode, text) : (502, offline);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or IOException
            or UnauthorizedAccessException or CryptographicException)
        {
            return (503, offline);
        }
    }

    // A long random number made on this PC, locked to this Windows account.
    static async Task<string> KeyAsync(string folder)
    {
        var path = Path.Combine(folder, "raid-key.dat");
        await KeyGate.WaitAsync();
        try
        {
            if (File.Exists(path))
            {
                try
                {
                    var saved = ProtectedData.Unprotect(File.ReadAllBytes(path), Scope, DataProtectionScope.CurrentUser);
                    if (saved.Length == 32) return Convert.ToHexString(saved).ToLowerInvariant();
                }
                catch (CryptographicException)
                {
                    // Copied from another PC or damaged. Start as a new player.
                }
            }
            var key = RandomNumberGenerator.GetBytes(32);
            Directory.CreateDirectory(folder);
            File.WriteAllBytes(path + ".tmp", ProtectedData.Protect(key, Scope, DataProtectionScope.CurrentUser));
            File.Move(path + ".tmp", path, overwrite: true);
            return Convert.ToHexString(key).ToLowerInvariant();
        }
        finally { KeyGate.Release(); }
    }
}
