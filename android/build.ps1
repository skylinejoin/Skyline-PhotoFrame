param(
    [string]$SdkPath = $env:ANDROID_HOME,
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$OutputPath = (Join-Path $PSScriptRoot '.build/skyline-photoframe-review-unsigned.apk')
)

$ErrorActionPreference = 'Stop'
if (!$SdkPath -or !$JavaHome) { throw 'Set ANDROID_HOME and JAVA_HOME or pass -SdkPath and -JavaHome.' }
$SdkPath = (Resolve-Path -LiteralPath $SdkPath).Path
$JavaHome = (Resolve-Path -LiteralPath $JavaHome).Path
$platform = Join-Path $SdkPath 'platforms/android-35/android.jar'
$tools = Get-ChildItem (Join-Path $SdkPath 'build-tools') -Directory |
    Where-Object {
        (Test-Path (Join-Path $_.FullName 'aapt2.exe')) -and
        (Test-Path (Join-Path $_.FullName 'apksigner.bat'))
    } | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
if (!(Test-Path -LiteralPath $platform) -or !$tools) { throw 'Install Android SDK Platform 35 and Android SDK Build-Tools 35.0.0.' }

$env:JAVA_HOME = $JavaHome
$web = Join-Path $PSScriptRoot 'web'
$buildRoot = Join-Path $PSScriptRoot '.build'
$job = Join-Path $buildRoot ([guid]::NewGuid().ToString('N'))
$classes = Join-Path $job 'classes'
New-Item -ItemType Directory -Path $classes -Force | Out-Null

function Invoke-BuildCommand($Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Build command failed ($LASTEXITCODE): $Program" }
}

Push-Location $web
try {
    if (!(Test-Path 'node_modules/.bin/vite.cmd')) {
        Invoke-BuildCommand npm.cmd @('ci', '--no-audit', '--no-fund')
    }
    Invoke-BuildCommand npm.cmd @('run', 'build')
} finally { Pop-Location }

$aapt = Join-Path $tools 'aapt2.exe'
$manifest = Join-Path $PSScriptRoot 'AndroidManifest.xml'
$resources = Join-Path $job 'resources.zip'
$unsigned = Join-Path $job 'unsigned.apk'
$aligned = Join-Path $job 'aligned.apk'
Invoke-BuildCommand $aapt @('compile', '--dir', (Join-Path $PSScriptRoot 'res'), '-o', $resources)
Invoke-BuildCommand $aapt @('link', '-I', $platform, '--manifest', $manifest, '-o', $unsigned, $resources)

$sources = Get-ChildItem (Join-Path $PSScriptRoot 'src') -Recurse -Filter '*.java' |
    Select-Object -ExpandProperty FullName
Invoke-BuildCommand (Join-Path $JavaHome 'bin/javac.exe') (
    @('-encoding', 'UTF-8', '-source', '8', '-target', '8', '-bootclasspath', $platform, '-d', $classes) + $sources
)
$classJar = Join-Path $job 'classes.jar'
Invoke-BuildCommand (Join-Path $JavaHome 'bin/jar.exe') @('cf', $classJar, '-C', $classes, '.')
Invoke-BuildCommand (Join-Path $tools 'd8.bat') @('--lib', $platform, '--min-api', '29', '--output', $job, $classJar)

Add-Type -AssemblyName System.IO.Compression.FileSystem
$compress = [IO.Compression.CompressionLevel]::Optimal
if ([Enum]::IsDefined([IO.Compression.CompressionLevel], 'SmallestSize')) {
    $compress = [IO.Compression.CompressionLevel]::SmallestSize
}
$archive = [IO.Compression.ZipFile]::Open($unsigned, [IO.Compression.ZipArchiveMode]::Update)
try {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $job 'classes.dex'), 'classes.dex', $compress) | Out-Null
    $dist = (Resolve-Path (Join-Path $web 'dist')).Path
    foreach ($file in (Get-ChildItem $dist -File -Recurse)) {
        $relative = $file.FullName.Substring($dist.Length + 1).Replace('\', '/')
        $level = if ($file.Extension -eq '.woff2') { [IO.Compression.CompressionLevel]::NoCompression } else { $compress }
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, "assets/www/$relative", $level) | Out-Null
    }
    $root = Split-Path -Parent $PSScriptRoot
    $licenseFiles = @(
      (Join-Path $root 'LICENSE'),
      (Join-Path $root 'COPYRIGHT.md'),
      (Join-Path $root 'THIRD_PARTY_NOTICES.md'),
      (Join-Path $PSScriptRoot 'EXIFREADER-LICENSE.txt'),
      (Join-Path $PSScriptRoot 'third-party/NOTICES.md')
    ) + (Get-ChildItem (Join-Path $PSScriptRoot 'third-party/raw-licenses') -File | Select-Object -ExpandProperty FullName)
    foreach ($license in $licenseFiles) {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $license, "assets/licenses/$(Split-Path -Leaf $license)", $compress) | Out-Null
    }
} finally { $archive.Dispose() }

Invoke-BuildCommand (Join-Path $tools 'zipalign.exe') @('-f', '4', $unsigned, $aligned)
# Review build intentionally unsigned. No credentials or persistent signing passwords are generated.
if (Test-Path -LiteralPath $OutputPath) { throw 'Output already exists; choose a fresh output path.' }
Copy-Item -LiteralPath $aligned -Destination $OutputPath
Write-Output (Get-Item -LiteralPath $OutputPath).FullName
