using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace ExileLedger;

// Only this fixed, signed data file can supply offers. Codes, claims and
// collection data never leave the client. No GitHub credentials are needed.
static class CardRewards
{
    const string Feed = "https://gist.githubusercontent.com/Shawn25678/57f74c327f74ef007698a15574735d48/raw/rewards.json";
    const string PublicKey = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEbiG/JyWLvG/7vVZK0zHSlFLVT4rv5CFCGe+1Q1UzXrL9beQlhtMhwubAFvHvPFuNMbRaKcJQO3G5oOdovMFoFw==";
    static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        Timeout = TimeSpan.FromSeconds(6),
        MaxResponseContentBufferSize = 128 * 1024
    };

    internal static string Verify(string envelope)
    {
        using var doc = JsonDocument.Parse(envelope);
        var payload = doc.RootElement.GetProperty("data").GetString() ?? throw new InvalidDataException();
        var signature = doc.RootElement.GetProperty("signature").GetBytesFromBase64();
        using var verifier = ECDsa.Create();
        verifier.ImportSubjectPublicKeyInfo(Convert.FromBase64String(PublicKey), out _);
        if (!verifier.VerifyData(Encoding.UTF8.GetBytes(payload), signature, HashAlgorithmName.SHA256))
            throw new InvalidDataException("Invalid reward signature.");
        return payload;
    }

    internal static async Task<string> ReadAsync()
    {
        // Short shared cache window so activating or withdrawing a code
        // doesn't have to wait for the full raw file cache lifetime.
        var window = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 10;
        using var response = await Http.GetAsync(Feed + "?t=" + window);
        response.EnsureSuccessStatusCode();
        var data = Verify(await response.Content.ReadAsStringAsync());
        var now = response.Headers.Date is { } date
            ? date + (response.Headers.Age ?? TimeSpan.Zero) : DateTimeOffset.UtcNow;
        return JsonSerializer.Serialize(new { data, now = now.ToUnixTimeMilliseconds(), real = response.Headers.Date is not null });
    }
}
