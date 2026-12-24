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
# The game's own models and icons stay outside the source. A release holds them only
# when -GameModel names the folder with the approved files.
if (Test-Path "$root/rank-coins/raid-*-model.js") { throw 'Keep the game models out of the source folder.' }
$approved = @{
    'atziri.jpg' = 'adcf7ab1dd826a24017b196133085457170e976b934d284ae03951b15431e6de'
    'debuff-bleed.webp' = 'b2ee26a43909c45692f6239460394e2b88db1bd7a4f2cc98d3d42b4f14d46df7'
    'debuff-broken.webp' = '242f0c0644b521265a9826f22307debe2f384b89e5d10052aa1cacada8987d9c'
    'debuff-chaos.webp' = '372a77c7fc17018a7b9757d0b0841eb0569c44f2e142a2a975945926ec63a79a'
    'debuff-cold.webp' = '037ecd286a559bb4afb2a00249ab72110cf087789c575bdc00fb2ae6ce5a670e'
    'debuff-fire.webp' = 'a5a3c85dca4ab9ff6cf72d9c40127863b6e2b1f762b2eb0cb24cc8c199990312'
    'debuff-frozen.webp' = 'fc1aad1d318f2c1a7c648757994179c77c5ad24d34493aa1aff32540b800676b'
    'debuff-lightning.webp' = '25a84fc1d16750c8adcc41d366e0690d1b15630f6a1f45337226258f665f9b41'
    'debuff-poison.webp' = 'f9bab0945dcfd76d575a8f522378d02cbc989bd479612ec0caae32682e8c0ac6'
    'debuff-stun.webp' = 'ad5d94a7c610254b73cbe5c330ad6d8472edea6fe096bce3a594d5b9fbf310e9'
    'raid-arbiter-model.js' = 'f2b91c3526be8687ba29dacb9cefcbf8c561cdaf850f2d36b4557c8945093664'
    'raid-atziri-model.js' = '0e5a3345c1062df018f9b55cb2377f68d009e68d9c9d694601bfdd51e53ed74d'
}
$extra = 0
if ($GameModel) {
    foreach ($name in $approved.Keys) {
        $file = Get-Item -LiteralPath (Join-Path $GameModel $name)
        if ((Get-FileHash -LiteralPath $file).Hash -ne $approved[$name]) { throw "This is not the approved game file: $name" }
        $embedded.Add($(if ($name -like '*.js') { "www.rank-coins.$name" } else { "www.art.$name" }),$file.FullName)
    }
    $extra = $approved.Count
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
if ($external.Count -ne 176 -or $embedded.Count -ne 628 + $extra) { throw 'Review changed resource inventory against the release inputs.' }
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
if ($assembly.GetManifestResourceNames().Length -ne 628 + $extra -or !$Unpacked) {
    foreach ($path in $external.Keys) {
        $embedded['www.art.'+$path.Substring(4)]=$external[$path]
    }
    if ($embedded.Count -ne 788 + $extra) { throw 'Review the full artwork backup inventory.' }
}
if (!$GameModel -and $assembly.GetManifestResourceNames() -match 'raid-(arbiter|atziri)-model') { throw 'This build holds the game model, but the release was not approved for it.' }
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
