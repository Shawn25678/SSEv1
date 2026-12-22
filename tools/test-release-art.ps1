#Requires -Version 7.2
# Run on Windows with the actual installed or unpacked setup payload.
# A developer profile or an old artwork cache must never make this pass.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Executable,
    [string]$BuildDirectory = (Join-Path $PSScriptRoot '../desktop/bin/Release/net8.0-windows/win-x64'),
    [string]$PreviewDirectory,
    [string]$GameModel,
    [switch]$Unpacked
)
$ErrorActionPreference = 'Stop'
$exe = (Get-Item -LiteralPath $Executable).FullName
$build = (Get-Item -LiteralPath $BuildDirectory).FullName
& "$PSScriptRoot/test-release-payload.ps1" -Executable $exe -BuildDirectory $build -GameModel $GameModel -Unpacked:$Unpacked
$src = Join-Path $PSScriptRoot 'ReleaseArt.cs'
if (!(Select-String -LiteralPath (Join-Path $PSScriptRoot '../desktop/Program.cs') -SimpleMatch 'CardMedia.LoadIndex(cache)' -Quiet)) {
    throw 'Update this check to use the production card-index route before publishing.'
}
$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$work = Join-Path $temp ("SSE-art-check-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
try {
    Copy-Item -LiteralPath $src -Destination $work
    foreach ($lib in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll') {
        Copy-Item -LiteralPath (Join-Path $build $lib) -Destination $work
    }
    $project = Join-Path $work 'ArtCheck.csproj'
    @'
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType><TargetFramework>net8.0-windows</TargetFramework>
    <UseWindowsForms>true</UseWindowsForms><ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable><PlatformTarget>x64</PlatformTarget>
  </PropertyGroup>
  <ItemGroup>
    <Reference Include="Microsoft.Web.WebView2.Core" />
    <Reference Include="Microsoft.Web.WebView2.WinForms" />
  </ItemGroup>
</Project>
'@ | Set-Content -LiteralPath $project
    $out = Join-Path $work 'runner'
    '<configuration><packageSources><clear /></packageSources></configuration>' | Set-Content (Join-Path $work 'NuGet.Config')
    dotnet build $project -c Release -o $out --nologo -p:NuGetAudit=false
    if ($LASTEXITCODE -ne 0) { throw 'Release art check failed to build' }
    Copy-Item -LiteralPath (Join-Path $build 'WebView2Loader.dll') -Destination $out
    # InstallDir() resolves to the runner directory when calling the production loader.
    # Stage only the supplied payload's external art, never the checkout's art folder.
    $art = Join-Path (Split-Path $exe) 'art'
    if (Test-Path -LiteralPath $art) {
        Copy-Item -LiteralPath $art -Destination $out -Recurse
    }
    if ($PreviewDirectory) {
        $PreviewDirectory = (New-Item -ItemType Directory -Path $PreviewDirectory).FullName
    }
    $dll = Join-Path $build 'StillSaneExile.dll'
    foreach ($mode in 'default','software','fallback') {
        & (Join-Path $out 'ArtCheck.exe') $exe $dll $mode $PreviewDirectory
        if ($LASTEXITCODE -ne 0) { throw "Release art check failed in $mode mode" }
    }
} finally {
    $resolved = (Get-Item -LiteralPath $work).FullName
    if ($resolved -eq $work -and $resolved.StartsWith((Join-Path $temp 'SSE-art-check-'), [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $resolved -Force -Recurse -ErrorAction SilentlyContinue
    }
}
