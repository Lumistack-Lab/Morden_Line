$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$runtimeRoot = Join-Path $PSScriptRoot 'runtime'
$runtimeDir = Join-Path $runtimeRoot 'node'
$runtimeExe = Join-Path $runtimeDir 'node.exe'

function Test-UsableNode([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    try {
        $versionText = (& $Path --version 2>$null | Select-Object -First 1)
        if ($versionText -match '^v?(\d+)\.') { return ([int]$Matches[1] -ge 18) }
    } catch { }
    return $false
}

if (Test-UsableNode $runtimeExe) { exit 0 }
$installed = Get-Command node.exe -ErrorAction SilentlyContinue
if ($installed -and (Test-UsableNode $installed.Source)) { exit 0 }
if (Test-Path -LiteralPath $runtimeDir) {
    Write-Host '检测到不完整的运行环境，正在清理后重新下载...'
    Remove-Item -LiteralPath $runtimeDir -Recurse -Force
}

$tempRoot = $null
try {
    Write-Host '未检测到可用的 Node.js，正在从 Node.js 官方网站下载长期支持版运行环境...'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $releases = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -TimeoutSec 30
    $release = $releases | Where-Object { $_.lts -and $_.files -contains 'win-x64-zip' } | Select-Object -First 1
    if (-not $release) { throw 'No Windows x64 LTS archive was found in the official release index.' }

    $version = $release.version
    $archiveName = "node-$version-win-x64.zip"
    $baseUrl = "https://nodejs.org/dist/$version"
    $tempRoot = Join-Path ([IO.Path]::GetTempPath()) ("morden-line-node-" + [Guid]::NewGuid().ToString('N'))
    $extractRoot = Join-Path $tempRoot 'extract'
    New-Item -ItemType Directory -Path $extractRoot -Force | Out-Null
    $archivePath = Join-Path $tempRoot $archiveName
    $checksumsPath = Join-Path $tempRoot 'SHASUMS256.txt'

    Invoke-WebRequest -Uri "$baseUrl/$archiveName" -OutFile $archivePath -TimeoutSec 180
    Invoke-WebRequest -Uri "$baseUrl/SHASUMS256.txt" -OutFile $checksumsPath -TimeoutSec 30
    $checksumLine = Get-Content -LiteralPath $checksumsPath | Where-Object { $_ -match ('\*?' + [regex]::Escape($archiveName) + '$') } | Select-Object -First 1
    if (-not $checksumLine -or $checksumLine -notmatch '^([a-fA-F0-9]{64})\s+') { throw 'Could not find the archive SHA-256 in the official checksum file.' }
    $expectedHash = $Matches[1].ToLowerInvariant()
    $actualHash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $expectedHash) { throw 'The downloaded Node.js archive failed SHA-256 verification.' }

    Expand-Archive -LiteralPath $archivePath -DestinationPath $extractRoot -Force
    $extractedDir = Join-Path $extractRoot ("node-$version-win-x64")
    if (-not (Test-Path -LiteralPath (Join-Path $extractedDir 'node.exe'))) { throw 'The downloaded archive did not contain node.exe.' }
    New-Item -ItemType Directory -Path $runtimeRoot -Force | Out-Null
    Move-Item -LiteralPath $extractedDir -Destination $runtimeDir
    if (-not (Test-UsableNode $runtimeExe)) { throw 'The downloaded Node.js runtime did not pass its version check.' }
    Write-Host "Node.js $version is ready."
} catch {
    Write-Error ("Node.js setup failed: " + $_.Exception.Message)
    exit 1
} finally {
    if ($tempRoot -and (Test-Path -LiteralPath $tempRoot)) {
        Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
exit 0
