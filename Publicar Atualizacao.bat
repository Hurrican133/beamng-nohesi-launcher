@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Publicar Atualizacao - BeamNG NoHesi Launcher

cd /d "%~dp0"

set "LAUNCHER_PKG=%~dp0launcher\package.json"
set "ROOT_PKG=%~dp0package.json"

if not exist "%LAUNCHER_PKG%" (
    echo [ERRO] Nao encontrei launcher\package.json nesta pasta.
    pause
    exit /b 1
)

where git >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Git nao esta instalado neste PC.
    echo Instala em https://git-scm.com/download/win e tenta novamente.
    pause
    exit /b 1
)

REM Calcula versao atual e proxima versao automaticamente (ex: 1.0.1 -> 1.0.2)
for /f "usebackq delims=" %%V in (`powershell -NoProfile -Command "(Get-Content -Raw '%LAUNCHER_PKG%' | ConvertFrom-Json).version"`) do set "CUR_VER=%%V"
if not defined CUR_VER set "CUR_VER=1.0.0"

for /f "usebackq delims=" %%N in (`powershell -NoProfile -Command "$p = '%CUR_VER%'.Split('.'); $maj=[int]$p[0]; $min=[int]$p[1]; $pat=[int]$p[2] + 1; Write-Output \"$maj.$min.$pat\""`) do set "NEXT_VER=%%N"
if not defined NEXT_VER set "NEXT_VER=1.0.1"

cls
echo ============================================================
echo   BeamNG NoHesi Launcher - Publicar Atualizacao Automatica
echo ============================================================
echo.
echo   Versao atual : v%CUR_VER%
echo   Nova versao  : v%NEXT_VER%  (automatica)
echo.
set "CONFIRM="
set /p "CONFIRM=Queres publicar a v%NEXT_VER% para o teu colega agora? [S/N] (Enter = Sim): "
if not defined CONFIRM set "CONFIRM=S"

if /i not "%CONFIRM%"=="S" if /i not "%CONFIRM%"=="SIM" if /i not "%CONFIRM%"=="Y" if /i not "%CONFIRM%"=="YES" (
    echo.
    echo Cancelado. Nenhuma alteracao foi publicada.
    echo.
    pause
    exit /b 0
)

echo.
echo [1/4] A atualizar versao para v%NEXT_VER%...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "foreach ($f in @('%LAUNCHER_PKG%', '%ROOT_PKG%')) {" ^
  "  if (Test-Path $f) {" ^
  "    $txt = Get-Content -Raw -Encoding UTF8 $f;" ^
  "    $txt = [regex]::Replace($txt, '\"version\"\s*:\s*\"[^\"]+\"', '\"version\": \"%NEXT_VER%\"', 1);" ^
  "    [System.IO.File]::WriteAllText($f, $txt, (New-Object System.Text.UTF8Encoding($false)));" ^
  "  }" ^
  "}"
if errorlevel 1 (
    echo [ERRO] Falha ao atualizar o numero da versao.
    pause
    exit /b 1
)

echo [2/4] A guardar alteracoes no Git...
git add -A
git commit -m "Release v%NEXT_VER%"
if errorlevel 1 (
    echo [ERRO] Falha ao criar commit Git.
    pause
    exit /b 1
)

echo [3/4] A criar tag v%NEXT_VER%...
git tag -f "v%NEXT_VER%"

echo [4/4] A enviar para o GitHub...
git push origin main --tags
if errorlevel 1 (
    echo.
    echo A sincronizar com o GitHub e tentar novamente...
    git pull --rebase --autostash origin main
    git tag -f "v%NEXT_VER%"
    git push origin main --tags
    if errorlevel 1 (
        echo.
        echo [ERRO] Nao foi possivel enviar para o GitHub.
        echo Verifica a tua ligacao a internet ou se tens sessao iniciada no GitHub.
        echo.
        pause
        exit /b 1
    )
)

echo.
echo ============================================================
echo   PUBLICADO COM SUCESSO: v%NEXT_VER%
echo ============================================================
echo.
echo   O GitHub esta agora a compilar o novo .exe automaticamente (~2 min).
echo   Quando terminar, o Launcher do teu colega vai avisar sozinho
echo   para atualizar em 1 clique!
echo.
echo   Acompanha aqui:
echo   https://github.com/Hurrican133/beamng-nohesi-launcher/releases
echo.
pause
exit /b 0
