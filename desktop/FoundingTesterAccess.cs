using System.Security.Cryptography;
using System.Reflection;
using System.Security.Principal;
using System.Text;
using Microsoft.Win32;

namespace ExileLedger;

sealed class FoundingTesterAccess
{
    const string SigningPurpose = "StillSaneExile.FoundingTester.v1";
    const string PublicKey = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE7NHmppcyyZzT0w27p+uJ2LARXfFq+oKBTV7IUEJ7NQ3YBOVMAev2VSx8/YhYiam2w5gAcjDSUsMk0xESMQJw8Q==";
    const string CodePrefix = "SSE1-";
    const int CodeLength = 91;

    readonly string _identityPath;
    readonly string _codePath;
    readonly string _betaPath;
    // Only invited builds carry a reusable beta code. Keep this separate from
    // signed, installation-specific founding tester codes and their storage.
    static readonly string? BetaHash = typeof(FoundingTesterAccess).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>().FirstOrDefault(a => a.Key == "BetaInviteHash")?.Value;
    public bool Standalone { get; private set; }
    public bool CanRedeem => !Unlocked || (BetaHash is { Length: 64 } && !Standalone);
    readonly string _profile;
    byte[]? _identityScope;
    string? _installationId;

    public FoundingTesterAccess(string dataDirectory)
    {
        _identityPath = Path.Combine(dataDirectory, "founding-tester.installation");
        _codePath = Path.Combine(dataDirectory, "founding-tester.code");
        _betaPath = Path.Combine(dataDirectory, "standalone-beta.activation");
        _profile = Path.TrimEndingDirectorySeparator(Path.GetFullPath(dataDirectory)).ToUpperInvariant();

        try
        {
            if (ReadInstallationId() is not { } id) return;
            if (File.Exists(_codePath) && new FileInfo(_codePath).Length == CodeLength)
                Unlocked = VerifyCode(id, File.ReadAllText(_codePath));
            if (BetaHash is { Length: 64 } && File.Exists(_betaPath) && new FileInfo(_betaPath).Length <= 4096)
            {
                var saved = ProtectedData.Unprotect(File.ReadAllBytes(_betaPath), IdentityScope, DataProtectionScope.CurrentUser);
                Standalone = CryptographicOperations.FixedTimeEquals(saved, BetaActivation(id));
                Unlocked |= Standalone;
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or CryptographicException)
        {
            // An unreadable activation leaves the standard icon in place.
        }
    }

    public bool Unlocked { get; private set; }

    public string GetInstallationId()
    {
        if (ReadInstallationId() is { } id) return id;

        var identity = RandomNumberGenerator.GetBytes(16);
        var protectedIdentity = ProtectedData.Protect(identity, IdentityScope, DataProtectionScope.CurrentUser);
        WriteAtomically(_identityPath, protectedIdentity);
        return _installationId = DeriveInstallationId(identity);
    }

    static byte[] BetaActivation(string id) => SHA256.HashData(Encoding.ASCII.GetBytes("SSE.Beta:" + id + ":" + BetaHash));

    // Leave the signed tester identity and all preferences intact on return.
    public void LeaveBeta() => File.Delete(_betaPath);

    public bool Redeem(string code)
    {
        code = code.Trim();
        if (ReadInstallationId() is not { } id) return false;
        if (BetaHash is { Length: 64 } && string.Equals(BetaHash,
            Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(code.ToUpperInvariant()))), StringComparison.Ordinal))
        {
            WriteAtomically(_betaPath, ProtectedData.Protect(BetaActivation(id), IdentityScope, DataProtectionScope.CurrentUser));
            Standalone = Unlocked = true;
            return true;
        }
        if (!VerifyCode(id, code)) return false;

        WriteAtomically(_codePath, Encoding.ASCII.GetBytes(code));
        Unlocked = true;
        return true;
    }

    string? ReadInstallationId()
    {
        if (_installationId is not null) return _installationId;
        try
        {
            if (!File.Exists(_identityPath) || new FileInfo(_identityPath).Length > 4096) return null;
            var protectedIdentity = File.ReadAllBytes(_identityPath);
            var identity = ProtectedData.Unprotect(protectedIdentity, IdentityScope, DataProtectionScope.CurrentUser);
            return identity.Length == 16 ? _installationId = DeriveInstallationId(identity) : null;
        }
        catch (CryptographicException)
        {
            // Copied or damaged identity files cannot be used in this profile.
            return null;
        }
    }

    byte[] IdentityScope
    {
        get
        {
            if (_identityScope is not null) return _identityScope;
            using var account = WindowsIdentity.GetCurrent();
            var machine = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Cryptography", "MachineGuid", null) as string
                ?? Environment.MachineName;
            return _identityScope = SHA256.HashData(Encoding.UTF8.GetBytes($"{SigningPurpose}\0{_profile}\0{account.User}\0{machine}"));
        }
    }

    string DeriveInstallationId(byte[] identity) =>
        Convert.ToHexString(SHA256.HashData([..identity, ..IdentityScope]).AsSpan(0, 16));

    static bool VerifyCode(string installationId, string code)
    {
        if (code.Length != CodeLength || !code.StartsWith(CodePrefix, StringComparison.Ordinal)) return false;
        var base64 = code[CodePrefix.Length..].Replace('-', '+').Replace('_', '/') + "==";
        Span<byte> signature = stackalloc byte[64];
        if (!Convert.TryFromBase64String(base64, signature, out int bytes) || bytes != signature.Length) return false;

        using var verifier = ECDsa.Create();
        verifier.ImportSubjectPublicKeyInfo(Convert.FromBase64String(PublicKey), out _);
        var payload = Encoding.ASCII.GetBytes(SigningPurpose + ":" + installationId);
        return verifier.VerifyData(payload, signature, HashAlgorithmName.SHA256,
            DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
    }

    static void WriteAtomically(string path, byte[] data)
    {
        var temp = path + ".tmp";
        File.WriteAllBytes(temp, data);
        File.Move(temp, path, overwrite: true);
    }
}
