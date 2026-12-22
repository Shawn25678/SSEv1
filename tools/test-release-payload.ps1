#Requires -Version 7.2
# Compare the recovered [Files] payload with the release inputs, before running WebView2.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Executable,
    [Parameter(Mandatory)][string]$BuildDirectory,
    [string]$GameModel,
    [switch]$Unpacked
)
$ErrorActionPreference = 'Stop'
$root = (Get-Item -LiteralPath "$PSScriptRoot/..").FullName
$exe = Get-Item -LiteralPath $Executable
$payload = $exe.Directory.FullName
$media = "$root/desktop/obj/card-media"
$embedded = @{}
$external = @{}

# Keep an independent inventory so that removing an include from the installer or
# project fails the check. Reconcile totals with the catalogue on artwork changes.
foreach ($name in 'index.html','overlay.html','overlay.css','styles.css','shared.js','app.js','card-link.js',
    'cards.html','cards.js','card-ledger.js','unique-vault-logic.js',
    'unique-vault.js','unique-vault-data.js','unique-vault.css','affix-ladders.js','bosses.js','icons.js','still-sane-sigil.png') {
    $embedded.Add("www.$name","$root/$name")
}
foreach ($name in 'Inter-Bold.ttf','Inter-Regular.ttf','LICENSE.txt') {
    $embedded.Add("www.fonts.$name","$root/fonts/$name")
}
# The game's own Arbiter model stays outside the source. A release holds it only
# when -GameModel names the approved file.
if (Test-Path "$root/rank-coins/raid-arbiter-model.js") { throw 'Keep the game model out of the source folder.' }
$extra = 0
if ($GameModel) {
    if ((Get-FileHash -LiteralPath $GameModel).Hash -ne 'f2b91c3526be8687ba29dacb9cefcbf8c561cdaf850f2d36b4557c8945093664') { throw 'This is not the approved game model.' }
    $embedded.Add('www.rank-coins.raid-arbiter-model.js',(Get-Item -LiteralPath $GameModel).FullName)
    $extra = 1
}
foreach ($file in Get-ChildItem "$root/rank-coins" -Filter '*.js' -File) {
    if ($file.Name -ne 'die.js') { $embedded.Add("www.rank-coins.$($file.Name)",$file.FullName) }
}
foreach ($print in 'standard','celestial','eclipse','currency','mirror','jester','cow','celestial-marks','eclipse-marks','currency-marks','mirror-marks') {
    $embedded.Add("www.rank-coins.shop-$print.png","$media/shop-$print.png")
}
$embedded.Add('www.rank-coins.currency-pack.js',"$media/currency-pack.js")
foreach ($name in 'index.json','AlertSound1.wav','AlertSound2.wav','AlertSound3.wav','AlertSound6.wav') {
    $embedded.Add("cards.$name","$media/$name")
}
$index = Get-Content "$media/index.json" -Raw | ConvertFrom-Json -AsHashtable
foreach ($key in $index.Values | Sort-Object -Unique) {
    if ($key -cnotmatch '^[a-f0-9]{24}$') { throw 'Invalid card artwork key' }
    $embedded.Add("cards.$key.webp","$media/$key.webp")
}
foreach ($file in Get-ChildItem "$root/art" -File) {
    $name = $file.Name
    if ($file.Extension -notin '.jpg','.gif','.png','.webp' -or
        $name -match '^(rank-|item-header-(foil|magic|rare|unique|symbol)-.*\.webp$|item-header-frame\.png$|window-(minimize|maximize)\.png$)') { continue }
    $external.Add("art/$name",$file.FullName)
    if ($name -match '^(sse-tester-banner(-static)?\.webp|item-header-unique-.*\.png|unique-reveal\.png|unique-pack-front\.webp|unique-pack-back\.jpg|unique-vault-.*\.webp)$') {
        $embedded.Add("www.art.$name",$file.FullName)
    }
}
foreach ($name in 'crystalline-egg','prismatic-hatch','refracted-free','lucent-ice','spirecrystal','anim/prism-debris','anim/refract-debris') {
    $path = "art/rank-elemental/$name.png"
    $external.Add($path,"$root/$path")
}
if ($external.Count -ne 97 -or $embedded.Count -ne 638 + $extra) { throw 'Review changed resource inventory against the release inputs.' }
if ($Unpacked) {
    foreach ($file in Get-ChildItem -LiteralPath $payload -File -Recurse -Force) {
        $relative = [IO.Path]::GetRelativePath($payload,$file.FullName).Replace('\','/')
        if ($relative -ne 'StillSaneExile.exe' -and !$external.ContainsKey($relative)) {
            throw "Unexpected release file: $relative"
        }
    }
}
foreach ($path in $external.Keys) {
    if ((Get-FileHash -LiteralPath "$payload/$path").Hash -ne (Get-FileHash -LiteralPath $external[$path]).Hash) {
        throw "Changed external artwork: $path"
    }
}
# ReleaseArt.cs separately verifies this assembly occurs verbatim in the executable.
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Get-Item "$BuildDirectory/StillSaneExile.dll").FullName))
# A release preserves the complete embedded backup as well as installed artwork.
# Local -p:ExcludeArt=true test builds have only the essential subset.
if ($assembly.GetManifestResourceNames().Length -ne 638 + $extra -or !$Unpacked) {
    foreach ($path in $external.Keys) {
        $embedded['www.art.'+$path.Substring(4)]=$external[$path]
    }
    if ($embedded.Count -ne 719 + $extra) { throw 'Review the full artwork backup inventory.' }
}
if (!$GameModel -and $assembly.GetManifestResourceNames() -match 'raid-arbiter-model') { throw 'This build holds the game model, but the release was not approved for it.' }
if ($assembly.GetManifestResourceNames().Length -ne $embedded.Count) { throw 'Unexpected embedded resource count.' }
foreach ($name in $embedded.Keys) {
    $stream = $assembly.GetManifestResourceStream($name)
    if (!$stream) { throw "Missing embedded resource: $name" }
    try {
        if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $embedded[$name]).Hash) {
            throw "Changed embedded resource: $name"
        }
    } finally { $stream.Dispose() }
}
Write-Host "PASS SHA-256 comparison of $($external.Count) external and $($embedded.Count) embedded resources."
