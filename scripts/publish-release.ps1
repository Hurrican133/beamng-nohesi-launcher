param(
    [string]$RootDir = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'
$RootDir = $RootDir.Trim('"', "'").TrimEnd('\', '/')
Set-Location $RootDir

$launcherPkg = Join-Path $RootDir 'launcher\package.json'
$rootPkg = Join-Path $RootDir 'package.json'

if (-not (Test-Path $launcherPkg)) {
    Write-Host "[ERRO] Nao encontrei launcher\package.json em $RootDir." -ForegroundColor Red
    exit 1
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host '[ERRO] Git nao esta instalado neste PC (https://git-scm.com/download/win).' -ForegroundColor Red
    exit 1
}

$curVer = (Get-Content -Raw -Encoding UTF8 $launcherPkg | ConvertFrom-Json).version
if (-not $curVer) { $curVer = '1.0.0' }

$parts = $curVer.Split('.')
$nextVer = "{0}.{1}.{2}" -f ([int]$parts[0]), ([int]$parts[1]), ([int]$parts[2] + 1)

Clear-Host
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  BeamNG NoHesi Launcher - Publicar Atualizacao Automatica' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''
Write-Host "  Versao atual : v$curVer"
Write-Host "  Nova versao  : v$nextVer  (automatica)" -ForegroundColor Green
Write-Host ''

$confirm = Read-Host "Queres publicar a v$nextVer para o teu colega agora? [S/N] (Enter = Sim)"
if ([string]::IsNullOrWhiteSpace($confirm)) { $confirm = 'S' }

if ($confirm -notin @('S', 's', 'SIM', 'sim', 'Sim', 'Y', 'y', 'YES', 'yes')) {
    Write-Host ''
    Write-Host 'Cancelado. Nenhuma alteracao foi publicada.' -ForegroundColor Yellow
    exit 0
}

Write-Host ''
Write-Host "[1/4] A atualizar versao para v$nextVer..." -ForegroundColor Yellow
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
foreach ($f in @($launcherPkg, $rootPkg)) {
    if (Test-Path $f) {
        $txt = Get-Content -Raw -Encoding UTF8 $f
        $txt = [regex]::Replace($txt, '"version"\s*:\s*"[^"]+"', "`"version`": `"$nextVer`"", 1)
        [System.IO.File]::WriteAllText($f, $txt, $utf8NoBom)
    }
}

Write-Host '[2/4] A guardar alteracoes no Git...' -ForegroundColor Yellow
git add -A
git commit -m "Release v$nextVer"
if ($LASTEXITCODE -ne 0) {
    Write-Host '[ERRO] Falha ao criar commit Git.' -ForegroundColor Red
    exit 1
}

Write-Host "[3/4] A criar tag v$nextVer..." -ForegroundColor Yellow
git tag -f "v$nextVer"

Write-Host '[4/4] A enviar para o GitHub...' -ForegroundColor Yellow
git push origin main --tags
if ($LASTEXITCODE -ne 0) {
    Write-Host 'A sincronizar com o GitHub e tentar novamente...' -ForegroundColor Yellow
    git pull --rebase --autostash origin main
    git tag -f "v$nextVer"
    git push origin main --tags
    if ($LASTEXITCODE -ne 0) {
        Write-Host ''
        Write-Host '[ERRO] Nao foi possivel enviar para o GitHub.' -ForegroundColor Red
        Write-Host 'Verifica a tua ligacao a internet ou se tens sessao iniciada no GitHub.'
        exit 1
    }
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host "  PUBLICADO COM SUCESSO: v$nextVer" -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
Write-Host ''
Write-Host 'O GitHub esta agora a compilar o novo .exe automaticamente (~2 min).'
Write-Host 'Quando terminar, o Launcher do teu colega vai avisar sozinho para atualizar!'
Write-Host ''
Write-Host '  https://github.com/Hurrican133/beamng-nohesi-launcher/releases' -ForegroundColor Cyan
Write-Host ''
exit 0
