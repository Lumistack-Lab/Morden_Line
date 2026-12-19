param(
    [switch]$PrepareOnly
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$scriptRoot = $PSScriptRoot
$runtimeRoot = Join-Path $scriptRoot 'runtime'
$runtimeDir = Join-Path $runtimeRoot 'node'
$runtimeExe = Join-Path $runtimeDir 'node.exe'
$serverScript = Join-Path $scriptRoot 'server.mjs'

function Test-UsableNode([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    try {
        $versionText = (& $Path --version 2>$null | Select-Object -First 1)
        if ($versionText -match '^v?(\d+)\.') {
            return ([int]$Matches[1] -ge 18)
        }
    } catch { }
    return $false
}

function Find-NodeExe {
    if (Test-UsableNode $runtimeExe) { return $runtimeExe }
    $installed = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($installed -and (Test-UsableNode $installed.Source)) { return $installed.Source }
    return $null
}

function Wait-Before-Close {
    if (-not $PrepareOnly) {
        Write-Host ''
        [void](Read-Host '按 Enter 键关闭窗口')
    }
}

Write-Host '=========================================='
Write-Host '现代战线 - 正在检查游戏运行环境...'
Write-Host '=========================================='

$nodeExe = Find-NodeExe

if (-not $nodeExe) {
    if (Test-Path -LiteralPath $runtimeDir) {
        Write-Host '检测到不完整的运行环境，正在清理后重新下载...'
        Remove-Item -LiteralPath $runtimeDir -Recurse -Force
    }

    $tempRoot = $null
    try {
        Write-Host '未检测到可用的 Node.js，正在从 Node.js 官方网站获取长期支持版信息...'
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $releases = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -TimeoutSec 30
        $release = @($releases) | Where-Object {
            $_.lts -and ($_.files -contains 'win-x64-zip')
        } | Select-Object -First 1
        if (-not $release) {
            throw 'Node.js 官方发布列表中没有找到 Windows x64 LTS 压缩包。'
        }

        $version = $release.version
        $archiveName = "node-$version-win-x64.zip"
        $baseUrl = "https://nodejs.org/dist/$version"
        $tempRoot = Join-Path ([IO.Path]::GetTempPath()) ("morden-line-node-" + [Guid]::NewGuid().ToString('N'))
        $extractRoot = Join-Path $tempRoot 'extract'
        $archivePath = Join-Path $tempRoot $archiveName
        $checksumsPath = Join-Path $tempRoot 'SHASUMS256.txt'
        New-Item -ItemType Directory -Path $extractRoot -Force | Out-Null

        Write-Host "正在下载 Node.js $version Windows x64 运行环境..."
        Invoke-WebRequest -Uri "$baseUrl/$archiveName" -OutFile $archivePath -TimeoutSec 180
        Invoke-WebRequest -Uri "$baseUrl/SHASUMS256.txt" -OutFile $checksumsPath -TimeoutSec 30
        Write-Host '下载完成，正在校验文件并解压...'

        $checksumLine = Get-Content -LiteralPath $checksumsPath | Where-Object {
            $_ -match ('\*?' + [regex]::Escape($archiveName) + '$')
        } | Select-Object -First 1
        if (-not $checksumLine -or $checksumLine -notmatch '^([a-fA-F0-9]{64})\s+') {
            throw '官方校验文件中没有找到对应的 SHA-256。'
        }
        $expectedHash = $Matches[1].ToLowerInvariant()
        $actualHash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actualHash -ne $expectedHash) {
            throw '下载的 Node.js 压缩包未通过 SHA-256 校验。'
        }

        Expand-Archive -LiteralPath $archivePath -DestinationPath $extractRoot -Force
        $extractedDir = Join-Path $extractRoot ("node-$version-win-x64")
        if (-not (Test-Path -LiteralPath (Join-Path $extractedDir 'node.exe'))) {
            throw '下载的压缩包中没有找到 node.exe。'
        }
        New-Item -ItemType Directory -Path $runtimeRoot -Force | Out-Null
        Move-Item -LiteralPath $extractedDir -Destination $runtimeDir
        if (-not (Test-UsableNode $runtimeExe)) {
            throw '下载的 Node.js 运行环境未通过版本检查。'
        }
        $nodeExe = $runtimeExe
    } catch {
        Write-Host ''
        Write-Host ('运行环境准备失败：' + $_.Exception.Message)
        Write-Host '请检查网络连接和当前文件夹的写入权限，然后重试。'
        Wait-Before-Close
        exit 1
    } finally {
        if ($tempRoot -and (Test-Path -LiteralPath $tempRoot)) {
            Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

$nodeVersion = (& $nodeExe --version 2>$null | Select-Object -First 1)
Write-Host "Node.js $nodeVersion 已就绪。"

if ($PrepareOnly) {
    exit 0
}

$env:MF_OPEN_BROWSER = '1'
Write-Host '正在启动游戏服务器。服务器就绪后会自动打开浏览器。'
Write-Host '保持此窗口开启以进行游戏；结束时按 Ctrl+C。'
Write-Host '=========================================='

& $nodeExe $serverScript
$serverExit = $LASTEXITCODE

if ($serverExit -ne 0) {
    Write-Host ''
    Write-Host "游戏服务器未能正常启动（退出代码 $serverExit）。请查看上方错误信息。"
}

Wait-Before-Close
exit $serverExit
