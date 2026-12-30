@echo off
setlocal EnableExtensions EnableDelayedExpansion
title BeamNG NoHesi Launcher

cd /d "%~dp0"

REM 1. Prefer any Portable .exe in release\
for %%F in ("%~dp0release\*Portable*.exe") do (
    if exist "%%~fF" (
        start "" "%%~fF"
        exit /b 0
    )
)

REM 2. Check installed Windows version in %LOCALAPPDATA%\Programs
set "INSTALLED_EXE=%LOCALAPPDATA%\Programs\beamng-nohesi-launcher\BeamNG NoHesi Launcher.exe"
if exist "%INSTALLED_EXE%" (
    start "" "%INSTALLED_EXE%"
    exit /b 0
)

REM 3. Check if already built locally in launcher\ (developer checkout)
set "LAUNCHER_DIR=%~dp0launcher"
set "ELECTRON_EXE=%LAUNCHER_DIR%\node_modules\electron\dist\electron.exe"
if exist "%ELECTRON_EXE%" (
    if exist "%LAUNCHER_DIR%\dist-electron\electron\main.js" (
        if exist "%LAUNCHER_DIR%\dist\index.html" (
            start "" "%ELECTRON_EXE%" "%LAUNCHER_DIR%"
            exit /b 0
        )
    )
)

REM 4. Auto-download latest Portable .exe from GitHub Releases (works on any Windows PC without Node.js!)
echo ============================================================
echo   BeamNG NoHesi Launcher - Download Automatico
echo ============================================================
echo.
echo Nenhum executavel (.exe) foi encontrado nesta pasta.
echo A descarregar automaticamente a ultima versao do GitHub...
echo (Isto so acontece uma vez e nao precisa de Node.js!)
echo.

if not exist "%~dp0release" mkdir "%~dp0release"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$ProgressPreference = 'Continue';" ^
  "$headers = @{ 'User-Agent' = 'BeamNG-NoHesi-Launcher' };" ^
  "$rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/Hurrican133/beamng-nohesi-launcher/releases/latest' -Headers $headers;" ^
  "$asset = $rel.assets | Where-Object { $_.name -like '*Portable*.exe' } | Select-Object -First 1;" ^
  "if (-not $asset) { $asset = $rel.assets | Where-Object { $_.name -like '*.exe' } | Select-Object -First 1 };" ^
  "if (-not $asset) { throw 'Nenhum ficheiro .exe encontrado na ultima release.' };" ^
  "$out = Join-Path '%~dp0release' $asset.name;" ^
  "Write-Host ('A descarregar ' + $asset.name + ' (' + $rel.tag_name + ')...');" ^
  "Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $out -Headers $headers;" ^
  "Write-Host 'Download concluido! A abrir o Launcher...';" ^
  "Start-Process -FilePath $out"

if errorlevel 1 (
    echo.
    echo [ERRO] Nao foi possivel descarregar automaticamente.
    echo Descarrega diretamente o ficheiro .exe em:
    echo   https://github.com/Hurrican133/beamng-nohesi-launcher/releases/latest
    echo (Escolhe "BeamNG-NoHesi-Launcher-Portable.exe" ou "Setup.exe", NAO o Source code zip!)
    echo.
    pause
    exit /b 1
)

exit /b 0
