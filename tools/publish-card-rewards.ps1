#Requires -Version 7.2
#Requires -PSEdition Core
<#
Preview with ./tools/publish-card-rewards.ps1 -Code EXAMPLE -DivinePacks 2 -EndsAt '2027-01-01T00:00:00-06:00'
Add -Publish to apply a change. Use -Code EXAMPLE -Disable -Publish to withdraw it.
StartsAt and EndsAt accept ISO timestamps with offsets. Use a new code for a new giveaway.
Unlisted omits the plaintext code from the feed. Use long random codes for unlisted gifts.
Use -CowPacks for CoW gifts. SSE v1.0.117 and earlier skip codes containing CoW.
Use -Pack67 for the retired 67 Pack, one per collection. SSE v1.0.123 and earlier skip codes containing it.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$')][string]$Code,
    [ValidateRange(0,100)][int]$StandardPacks,
    [ValidateRange(0,100)][int]$ExaltPacks,
    [ValidateRange(0,100)][int]$DivinePacks,
    [ValidateRange(0,100)][int]$CurrencyPacks,
    [ValidateRange(0,100)][int]$MirrorPacks,
    [ValidateRange(0,10)][int]$BoosterBoxes,
    [ValidateRange(0,1000)][int]$Divines,
    [ValidateRange(0,10000)][int]$Exalts,
    [DateTimeOffset]$StartsAt,
    [DateTimeOffset]$EndsAt,
    [switch]$Unlisted,
    [switch]$Disable,
    [switch]$Publish,
    [ValidateRange(0,100)][int]$CowPacks,
    [switch]$Pack67
)
$ErrorActionPreference = 'Stop'
$Code = $Code.ToUpperInvariant()
if ($Code -in @('WELCOME','TYBT','BOOSTERBOX','RESIN')) { throw 'Reserved built-in reward code' }
$items = [ordered]@{
    standard=$StandardPacks; exalt=$ExaltPacks; divine=$DivinePacks; currency=$CurrencyPacks
    mirror=$MirrorPacks; booster=$BoosterBoxes; divines=$Divines; exalts=$Exalts; cow=$CowPacks; jester=[int][bool]$Pack67
}
foreach ($kind in @($items.Keys)) { if (!$items[$kind]) { $items.Remove($kind) } }
$start = if ($StartsAt) { $StartsAt.ToUnixTimeMilliseconds() } else { 0 }
$end = if ($EndsAt) { $EndsAt.ToUnixTimeMilliseconds() } else { 0 }
if ($Disable) {
    if ($items.Count -or $Unlisted -or $StartsAt -or $EndsAt) { throw 'Disable accepts only the code' }
} elseif (!$items.Count -or $start -lt 0 -or ($EndsAt -and ($end -le $start -or $EndsAt -le [DateTimeOffset]::UtcNow))) {
    throw 'Choose rewards and an optional end time after the start and current time'
}

# Use the exact destination and verification key compiled into the desktop client.
$hostSource = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../desktop/CardRewards.cs') -Raw
if ($hostSource -cnotmatch '/Shawn25678/([a-f0-9]{32})/raw/rewards\.json"') { throw 'Missing rewards location' }
$endpoint = 'gists/' + $Matches[1]
if ($hostSource -cnotmatch 'const string PublicKey = "([^"]+)";') { throw 'Missing verification key' }
$public = $Matches[1]
$sha = [Security.Cryptography.HashAlgorithmName]::SHA256
$utf8 = [Text.Encoding]::UTF8
$id = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($utf8.GetBytes($Code))).ToLowerInvariant()
$key = [Security.Cryptography.CngKey]::Open('SSE.CardRewards.Publisher.v1')
$signer = [Security.Cryptography.ECDsaCng]::new($key)
try {
    if ([Convert]::ToBase64String($signer.ExportSubjectPublicKeyInfo()) -cne $public) { throw 'Wrong signing key' }
    $gist = gh api $endpoint | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $gist.owner.login -cne 'Shawn25678' -or $gist.files.'rewards.json'.truncated) {
        throw 'Cannot read the current rewards file'
    }
    $signed = $gist.files.'rewards.json'.content | ConvertFrom-Json
    if (!$signer.VerifyData($utf8.GetBytes($signed.data),[Convert]::FromBase64String($signed.signature),$sha)) {
        throw 'Current file has an invalid signature'
    }
    $feed = $signed.data | ConvertFrom-Json
    if ($feed.version -ne 1 -or $feed.revision -lt 1 -or $feed.offers -isnot [array]) { throw 'Unexpected reward format' }
    $all = @($feed.offers)
    if ($feed.PSObject.Properties['cowOffers']) {
        if ($feed.cowOffers -isnot [array]) { throw 'Unexpected CoW reward format' }
        $all += $feed.cowOffers
    }
    if ($feed.PSObject.Properties['promoOffers']) {
        if ($feed.promoOffers -isnot [array]) { throw 'Unexpected 67 Pack reward format' }
        $all += $feed.promoOffers
    }
    $others = @($all | Where-Object { $_.id -ne $id })
    $exists = $others.Count -ne $all.Count
    if ($Disable -and !$exists) { throw 'No such offer' }
    if (!$Disable) {
        if ($exists) { throw 'Code already exists. Withdraw the old offer or choose another code.' }
        if ($others.Count -ge 256) { throw 'Withdraw older offers first' }
        $label = if ($Unlisted) { '' } else { $Code }
        $offer = [ordered]@{ id=$id; code=$label; start=$start; end=$end; items=$items }
        $others = @($offer) + $others
    }
    # Keep mixed gifts atomic and invisible to clients that reject unknown items.
    $feed.offers = @($others | Where-Object { !$_.items.cow -and !$_.items.jester })
    $cowOffers = @($others | Where-Object { $_.items.cow -and !$_.items.jester })
    $promoOffers = @($others | Where-Object { $_.items.jester })
    $feed.PSObject.Properties.Remove('cowOffers')
    $feed.PSObject.Properties.Remove('promoOffers')
    if ($promoOffers.Count) { $feed | Add-Member -NotePropertyName promoOffers -NotePropertyValue $promoOffers }
    if ($cowOffers.Count) { $feed | Add-Member -NotePropertyName cowOffers -NotePropertyValue $cowOffers }
    $feed.revision++
    $data = ConvertTo-Json -InputObject $feed -Depth 8 -Compress
    $signature = $signer.SignData($utf8.GetBytes($data),$sha)
    $file = [ordered]@{data=$data;signature=[Convert]::ToBase64String($signature)} | ConvertTo-Json -Compress
    if ($utf8.GetByteCount($file) -gt 120KB) { throw 'Withdraw older offers to reduce the file size' }
    if (!$Publish) {
        Write-Output "Preview only. Revision $($feed.revision), $($others.Count) offers."
        if (!$Disable) { $offer | ConvertTo-Json -Depth 5 } else { Write-Output "Withdraw $Code" }
        return
    }
    $latest = gh api $endpoint --jq '.history[0].version'
    if ($LASTEXITCODE -ne 0 -or $latest -cne $gist.history[0].version) { throw 'File changed. Review and retry.' }
    $request = @{files=@{'rewards.json'=@{content=$file}}} | ConvertTo-Json -Depth 5 -Compress
    $written = $request | gh api $endpoint --method PATCH --input - | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $written.files.'rewards.json'.content -cne $file) { throw 'Could not verify the published file' }
    Write-Output "Published revision $($feed.revision) with $($others.Count) offers."
} finally {
    $signer.Dispose()
    $key.Dispose()
}
