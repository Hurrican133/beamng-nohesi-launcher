param(
    [string]$RootDir = (Split-Path -Parent $PSScriptRoot),
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$RootDir = $RootDir.Trim('"', "'").TrimEnd('\', '/')

$releaseDir = Join-Path $RootDir 'release'
$launcherDir = Join-Path $RootDir 'launcher'
$launcherPkg = Join-Path $launcherDir 'package.json'
$expectedVer = ''

if (Test-Path $launcherPkg) {
    try {
        $expectedVer = (Get-Content -Raw -Encoding UTF8 $launcherPkg | ConvertFrom-Json).version
    } catch {
        $expectedVer = ''
    }
}

# 1. If we know the project version, prefer an exact-version Portable .exe in release\
if ($expectedVer -and (Test-Path $releaseDir)) {
    $exactPortable = Get-ChildItem -Path $releaseDir -Filter "*$expectedVer*Portable*.exe" -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
    if ($exactPortable) {
        if ($DryRun) {
            Write-Host "[DRY-RUN] Launching exact-version portable: $($exactPortable.FullName)"
            exit 0
        }
        Start-Process -FilePath $exactPortable.FullName
        exit 0
    }
}

# 2. If a fresh local compiled Electron build exists in launcher\, prefer it over any stale older .exe in release\
$electronExe = Join-Path $launcherDir 'node_modules\electron\dist\electron.exe'
$mainJs = Join-Path $launcherDir 'dist-electron\electron\main.js'
$indexHtml = Join-Path $launcherDir 'dist\index.html'
if ((Test-Path $electronExe) -and (Test-Path $mainJs) -and (Test-Path $indexHtml)) {
    if ($DryRun) {
        Write-Host "[DRY-RUN] Launching fresh local Electron build ($expectedVer): $electronExe $launcherDir"
        exit 0
    }
    Start-Process -FilePath $electronExe -ArgumentList "`"$launcherDir`""
    exit 0
}

# 3. Otherwise prefer the newest Portable .exe in release\ (e.g. non-dev / friend PC)
if (Test-Path $releaseDir) {
    $portable = Get-ChildItem -Path $releaseDir -Filter '*Portable*.exe' -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
    if ($portable) {
        if ($DryRun) {
            Write-Host "[DRY-RUN] Launching local portable: $($portable.FullName)"
            exit 0
        }
        Start-Process -FilePath $portable.FullName
        exit 0
    }
}

# 4. Check installed Windows version in %LOCALAPPDATA%\Programs
$installedExe = Join-Path $env:LOCALAPPDATA 'Programs\beamng-nohesi-launcher\BeamNG NoHesi Launcher.exe'
if ($env:LOCALAPPDATA -and (Test-Path $installedExe)) {
    if ($DryRun) {
        Write-Host "[DRY-RUN] Launching installed app: $installedExe"
        exit 0
    }
    Start-Process -FilePath $installedExe
    exit 0
}

# 5. Auto-download latest Portable .exe from GitHub Releases (works on any Windows PC without Node.js!)
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  BeamNG NoHesi Launcher - Download Automatico' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Nenhum executavel (.exe) foi encontrado nesta pasta.'
Write-Host 'A descarregar automaticamente a ultima versao do GitHub...'
Write-Host '(Isto so acontece uma vez e nao precisa de Node.js!)'
Write-Host ''

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $headers = @{
        'User-Agent' = 'BeamNG-NoHesi-Launcher'
        'Accept'     = 'application/vnd.github+json'
    }

    if ($DryRun) {
        Write-Host '[DRY-RUN] Would fetch https://api.github.com/repos/Hurrican133/beamng-nohesi-launcher/releases/latest and download *Portable*.exe into release\'
        exit 0
    }

    $rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/Hurrican133/beamng-nohesi-launcher/releases/latest' -Headers $headers -TimeoutSec 20
    $asset = $rel.assets | Where-Object { $_.name -like '*Portable*.exe' } | Select-Object -First 1
    if (-not $asset) {
        $asset = $rel.assets | Where-Object { $_.name -like '*.exe' } | Select-Object -First 1
    }
    if (-not $asset) {
        throw 'Nenhum ficheiro .exe foi encontrado na ultima release do GitHub.'
    }

    if (-not (Test-Path $releaseDir)) {
        New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null
    }

    $outPath = Join-Path $releaseDir $asset.name
    $tmpPath = "$outPath.tmp"
    $sizeMb = [math]::Round(($asset.size / 1MB), 1)
    Write-Host ("A descarregar {0} ({1}, {2} MB)..." -f $asset.name, $rel.tag_name, $sizeMb) -ForegroundColor Yellow

    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $tmpPath -Headers $headers -UseBasicParsing
    Move-Item -Path $tmpPath -Destination $outPath -Force

    Write-Host ''
    Write-Host 'Download concluido! A abrir o BeamNG NoHesi Launcher...' -ForegroundColor Green
    Start-Process -FilePath $outPath
    exit 0
}
catch {
    Write-Host ''
    Write-Host "[ERRO] Nao foi possivel descarregar automaticamente: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ''
    Write-Host 'Podes descarregar diretamente o ficheiro .exe no browser:' -ForegroundColor Yellow
    Write-Host '  https://github.com/Hurrican133/beamng-nohesi-launcher/releases/latest' -ForegroundColor White
    Write-Host '  (Escolhe o ficheiro Portable.exe ou Setup.exe - NAO o Source code zip!)'
    Write-Host ''
    exit 1
}
