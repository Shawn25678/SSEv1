// Offline, Release configuration. The linked updater resolves HTTP, environment
// and process calls to the doubles below. Nothing is downloaded or executed.
using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using ExileLedger;

static void Assert(bool ok, string message)
{
    if (!ok) throw new Exception(message);
}

const string asset = "StillSaneExile-Setup.exe";
const string repo = "https://github.com/Shawn25678/SSEv1";
var folder = Directory.CreateTempSubdirectory("SSE-updater-").FullName;
var image = new byte[1_050_000];
image[0] = (byte)'M';
image[1] = (byte)'Z';
var sha = Convert.ToHexString(SHA256.HashData(image));
var directory = Path.Combine(folder, "SSE test");
Directory.CreateDirectory(directory);
ExileLedger.Environment.ProcessPath = Path.Combine(directory, "StillSaneExile.exe");
foreach (var key in new[] { "TEMP", "TMP", "TMPDIR" })
    System.Environment.SetEnvironmentVariable(key, folder);
try
{
    Assert(AppUpdate.CurrentLabel() == "1.0.119", "Test version changed");
    Assert(AppUpdate.InstallerUrl == repo + "/releases/latest/download/" + asset, "Unexpected retry URL");
    Assert(!AppUpdate.CanInstall, "Loose copy allowed");
    File.WriteAllText(Path.Combine(directory, "unins000.dat"), "");
    Assert(!AppUpdate.CanInstall, "Incomplete uninstaller allowed");
    File.WriteAllText(Path.Combine(directory, "unins000.exe"), "");
    Assert(!AppUpdate.IsInstalledBuild(directory, null, "1.0.120+local.updater"), "Local stamp ignored");
    ExileLedger.Environment.Profile = folder;
    Assert(!AppUpdate.CanInstall, "Isolated profile allowed");
    await Reject("local install");
    Assert(Mock.Requests.Count == 0, "Local install reached the network boundary");
    ExileLedger.Environment.Profile = null;
    Assert(AppUpdate.CanInstall, "Expected an installed release. Run with -c Release.");
    foreach (var (tag, newer) in new[] { ("v1.0.118", false), ("v1.0.119", false), ("v1.0.120", true) })
    {
        Mock.Seed(Release(tag));
        using var check = JsonDocument.Parse(await AppUpdate.CheckJsonAsync());
        Assert(check.RootElement.GetProperty("newer").GetBoolean() == newer, tag);
        Assert(Mock.Requests.Single() == "https://api.github.com/repos/Shawn25678/SSEv1/releases/latest", "Wrong repository");
    }
    await Reject("downgrade", Release("v1.0.118"));
    await Reject("same version", Release("v1.0.119"));
    await Reject("API throttle", new HttpResponseMessage(HttpStatusCode.TooManyRequests));
    await Reject("missing asset", Release(name: "other.exe"));
    await Reject("wrong project", Release(url: "https://github.com/other/repo/releases/download/v1.0.120/" + asset));
    await Reject("missing digest", Release(digest: ""));
    await Reject("malformed digest", Release(digest: "sha256:" + new string('z', 64)));
    await Reject("oversize", Release(size: 250_000_001));
    await Reject("missing download", Release(), new HttpResponseMessage(HttpStatusCode.NotFound));
    await Reject("bad redirect", Release(), Download(image, "https://example.invalid/file"));
    await Reject("size mismatch", Release(size: image.Length + 1), Download(image));
    await Reject("invalid header", Release(), Download(new byte[image.Length]));
    var changed = (byte[])image.Clone();
    changed[^1]++;
    await Reject("wrong hash, correct length", Release(), Download(changed));
    var truncated = Download(image[..^1]);
    truncated.Content.Headers.ContentLength = image.Length;
    await Reject("short body", Release(), truncated);
    var overrun = Download(image);
    overrun.Content.Headers.ContentLength = image.Length - 1;
    await Reject("long body", Release(size: image.Length - 1), overrun);
    Mock.Seed(Release(), Download(image));
    Assert((await AppUpdate.InstallJsonAsync()).Contains("error") && Mock.Launch != null, "Windows refusal");
    Assert(!File.Exists(Mock.Launch!.FileName), "Failed launch left a file");
    await Accept(Release(), Download(image), sha);
    Console.WriteLine("PASS local isolation, version and URL checks, size and digest, cleanup and intercepted handoff.");
    // Optional local installer and a previously recorded SHA-256 text file.
    if (args.Length == 2)
    {
        var expected = File.ReadAllText(args[1]).Trim();
        var file = new FileInfo(args[0]);
        await Accept(Release(size: file.Length, digest: "sha256:" + expected),
            new HttpResponseMessage(HttpStatusCode.OK) { Content = new StreamContent(file.OpenRead()) }, expected);
        Console.WriteLine("PASS local release installer bytes and recorded SHA-256. Launch intercepted.");
    }
}
finally
{
    Directory.Delete(folder, true);
}

HttpResponseMessage Release(string tag = "v1.0.120", string name = asset, string? url = null, long? size = null, string? digest = null)
{
    var item = new { name, size = size ?? image.Length, digest = digest ?? "sha256:" + sha.ToLowerInvariant(),
        browser_download_url = url ?? $"{repo}/releases/download/{tag}/{name}" };
    return new(HttpStatusCode.OK) { Content = new StringContent(JsonSerializer.Serialize(new { tag_name = tag, assets = new[] { item } })) };
}

static HttpResponseMessage Download(byte[] body, string final = "https://release-assets.githubusercontent.com/test") =>
    new(HttpStatusCode.OK) { Content = new ByteArrayContent(body), RequestMessage = new HttpRequestMessage(HttpMethod.Get, final) };

async Task Reject(string name, params HttpResponseMessage[] replies)
{
    Mock.Seed(replies);
    var json = await AppUpdate.InstallJsonAsync();
    Assert(json.Contains("error") && Mock.Launch == null, name);
    Assert(!Directory.EnumerateFiles(folder, "StillSaneExile-Setup*").Any(), "Leftover file after " + name);
}

async Task Accept(HttpResponseMessage release, HttpResponseMessage content, string hash)
{
    Mock.Seed(release, content);
    Mock.AllowLaunch = true;
    Assert((await AppUpdate.InstallJsonAsync()).Contains("\"ok\":true"), "Valid installer rejected");
    var start = Mock.Launch!;
    Assert(start.Arguments.Contains("/DIR=\"" + directory + "\""), "Wrong installer folder");
    Assert(Path.GetDirectoryName(start.FileName) == folder, "Installer escaped temporary folder");
    using var stream = File.OpenRead(start.FileName);
    Assert(Convert.ToHexString(SHA256.HashData(stream)).Equals(hash, StringComparison.OrdinalIgnoreCase), "Wrong file");
}

namespace ExileLedger
{
    static class Environment
    {
        public static string? ProcessPath, Profile;
        public static string? GetEnvironmentVariable(string key) => key == "SSE_APPDATA" ? Profile : null;
    }

    static class Mock
    {
        public static readonly Queue<HttpResponseMessage> Replies = new();
        public static readonly List<string> Requests = new();
        public static ProcessStartInfo? Launch;
        public static bool AllowLaunch;
        public static void Seed(params HttpResponseMessage[] replies)
        {
            Replies.Clear();
            foreach (var reply in replies) Replies.Enqueue(reply);
            Requests.Clear();
            Launch = null;
            AllowLaunch = false;
        }
    }

    sealed class OfflineHandler : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Mock.Requests.Add(request.RequestUri!.AbsoluteUri);
            return Task.FromResult(Mock.Replies.Dequeue());
        }
    }

    sealed class HttpClient : System.Net.Http.HttpClient
    {
        public HttpClient(SocketsHttpHandler unused) : base(new OfflineHandler()) => unused.Dispose();
    }

    static class Process
    {
        public static IDisposable? Start(ProcessStartInfo info)
        {
            Mock.Launch = info;
            return Mock.AllowLaunch ? new MemoryStream() : null;
        }
    }
}
