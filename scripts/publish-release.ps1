param(
    [string]$RootDir = (Split-Path -Parent $PSScriptRoot),
    [ValidateSet('patch', 'minor', 'major')]
    [string]$Bump = 'patch',
    [string]$Version = '',
    [switch]$AllowDirty,
    [switch]$ForceTag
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

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host '[ERRO] npm nao esta instalado ou nao esta no PATH.' -ForegroundColor Red
    exit 1
}

# Guard 1: Verify git branch & clean working tree before touching version or tags
$currentBranch = (& git rev-parse --abbrev-ref HEAD 2>$null)
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($currentBranch) -or $currentBranch.Trim() -eq 'HEAD') {
    Write-Host '[ERRO] Repositorio em detached HEAD ou fora de um repositorio Git valido.' -ForegroundColor Red
    exit 1
}

$dirtyStatus = @(& git status --porcelain)
if ($LASTEXITCODE -ne 0) {
    Write-Host '[ERRO] Nao foi possivel verificar o estado do Git (git status).' -ForegroundColor Red
    exit 1
}
if ($dirtyStatus.Count -gt 0 -and -not $AllowDirty) {
    Write-Host '[ERRO] Existem alteracoes nao guardadas (dirty working tree):' -ForegroundColor Red
    foreach ($line in ($dirtyStatus | Select-Object -First 20)) {
        Write-Host "  $line" -ForegroundColor Yellow
    }
    if ($dirtyStatus.Count -gt 20) {
        Write-Host ("  ... e mais {0} ficheiro(s)." -f ($dirtyStatus.Count - 20)) -ForegroundColor Yellow
    }
    Write-Host ''
    Write-Host 'Faz commit ou stash das tuas alteracoes antes de publicar (ou usa -AllowDirty se for intencional).' -ForegroundColor Yellow
    exit 1
}

# Parse and validate semver cleanly (supports optional leading 'v' or prerelease/build metadata)
$curVerRaw = (Get-Content -Raw -Encoding UTF8 $launcherPkg | ConvertFrom-Json).version
if ([string]::IsNullOrWhiteSpace($curVerRaw)) { $curVerRaw = '1.0.0' }
$cleanCurVer = $curVerRaw.Trim() -replace '^[vV]', ''

if ($cleanCurVer -notmatch '^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$') {
    Write-Host "[ERRO] Versao semver invalida em launcher\package.json: '$curVerRaw'" -ForegroundColor Red
    exit 1
}

$major = [int]$Matches[1]
$minor = [int]$Matches[2]
$patch = [int]$Matches[3]

if (-not [string]::IsNullOrWhiteSpace($Version)) {
    $cleanTarget = $Version.Trim() -replace '^[vV]', ''
    if ($cleanTarget -notmatch '^\d+\.\d+\.\d+$') {
        Write-Host "[ERRO] Parametro -Version invalido ('$Version'). Usa formato semver X.Y.Z (ex: 6.0.0)." -ForegroundColor Red
        exit 1
    }
    $nextVer = $cleanTarget
} else {
    switch ($Bump) {
        'major' { $nextVer = "{0}.0.0" -f ($major + 1) }
        'minor' { $nextVer = "{0}.{1}.0" -f $major, ($minor + 1) }
        default { $nextVer = "{0}.{1}.{2}" -f $major, $minor, ($patch + 1) }
    }
}

$tagName = "v$nextVer"
$existingTag = (& git tag -l $tagName)
if ($existingTag -and -not $ForceTag) {
    Write-Host "[ERRO] A tag $tagName ja existe localmente. Escolhe outra versao (-Version) ou usa -ForceTag." -ForegroundColor Red
    exit 1
}

# Guard 2: Run full project checks BEFORE bumping, committing, or tagging
Write-Host ''
Write-Host '[0/4] A executar verificacao do projeto (npm run check)...' -ForegroundColor Yellow
& npm run check
if ($LASTEXITCODE -ne 0) {
    Write-Host '[ERRO] npm run check falhou! Corrige os erros antes de publicar a release.' -ForegroundColor Red
    exit 1
}

Clear-Host
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  BeamNG NoHesi Launcher - Publicar Atualizacao Automatica' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''
Write-Host "  Branch       : $($currentBranch.Trim())"
Write-Host "  Versao atual : v$cleanCurVer"
Write-Host "  Nova versao  : $tagName  ($Bump)" -ForegroundColor Green
Write-Host ''

$confirm = Read-Host "Queres publicar a $tagName para o teu colega agora? [S/N] (Enter = Sim)"
if ([string]::IsNullOrWhiteSpace($confirm)) { $confirm = 'S' }

if ($confirm -notin @('S', 's', 'SIM', 'sim', 'Sim', 'Y', 'y', 'YES', 'yes')) {
    Write-Host ''
    Write-Host 'Cancelado. Nenhuma alteracao foi publicada.' -ForegroundColor Yellow
    exit 0
}

Write-Host ''
Write-Host "[1/4] A atualizar versao para $tagName..." -ForegroundColor Yellow
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
foreach ($f in @($launcherPkg, $rootPkg)) {
    if (Test-Path $f) {
        $txt = Get-Content -Raw -Encoding UTF8 $f
        $txt = [regex]::Replace($txt, '"version"\s*:\s*"[^"]+"', "`"version`": `"$nextVer`"", 1)
        [System.IO.File]::WriteAllText($f, $txt, $utf8NoBom)
    }
}

Write-Host '[1.5/4] A validar sincronizacao de versao (npm run check)...' -ForegroundColor Yellow
& npm run check
if ($LASTEXITCODE -ne 0) {
    Write-Host '[ERRO] npm run check falhou apos atualizar package.json.' -ForegroundColor Red
    exit 1
}

Write-Host '[2/4] A guardar alteracoes no Git...' -ForegroundColor Yellow
if ($AllowDirty) {
    git add -A
} else {
    git add -- launcher/package.json package.json
}
git commit -m "Release $tagName"
if ($LASTEXITCODE -ne 0) {
    Write-Host '[ERRO] Falha ao criar commit Git.' -ForegroundColor Red
    exit 1
}

Write-Host "[3/4] A criar tag $tagName..." -ForegroundColor Yellow
if ($ForceTag) {
    git tag -f $tagName
} else {
    git tag $tagName
}
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERRO] Falha ao criar tag $tagName." -ForegroundColor Red
    exit 1
}

Write-Host '[4/4] A enviar para o GitHub...' -ForegroundColor Yellow
$branchTrimmed = $currentBranch.Trim()
git push origin $branchTrimmed $tagName
if ($LASTEXITCODE -ne 0) {
    Write-Host 'A sincronizar com o GitHub e tentar novamente...' -ForegroundColor Yellow
    git pull --rebase --autostash origin $branchTrimmed
    if ($LASTEXITCODE -ne 0) {
        Write-Host '[ERRO] Conflito ao sincronizar com origin. Resolve manualmente antes de enviar.' -ForegroundColor Red
        exit 1
    }
    git tag -f $tagName
    git push origin $branchTrimmed $tagName
    if ($LASTEXITCODE -ne 0) {
        Write-Host ''
        Write-Host '[ERRO] Nao foi possivel enviar para o GitHub.' -ForegroundColor Red
        Write-Host 'Verifica a tua ligacao a internet ou se tens sessao iniciada no GitHub.'
        exit 1
    }
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host "  PUBLICADO COM SUCESSO: $tagName" -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
Write-Host ''
Write-Host 'O GitHub esta agora a compilar o novo .exe automaticamente (~2 min).'
Write-Host 'Quando terminar, o Launcher do teu colega vai avisar sozinho para atualizar!'
Write-Host ''
Write-Host '  https://github.com/Hurrican133/beamng-nohesi-launcher/releases' -ForegroundColor Cyan
Write-Host ''
exit 0
