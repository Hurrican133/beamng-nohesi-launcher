@echo off
setlocal EnableExtensions EnableDelayedExpansion
title BeamNG NoHesi Launcher

cd /d "%~dp0"

REM 1. Prefer Portable .exe in release\ (exact default name first, then any *Portable*.exe)
if exist "%~dp0release\BeamNG-NoHesi-Launcher-1.0.0-Portable.exe" (
    start "" "%~dp0release\BeamNG-NoHesi-Launcher-1.0.0-Portable.exe"
    exit /b 0
)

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

REM 3. Fallback to local Electron build in launcher\
set "LAUNCHER_DIR=%~dp0launcher"
set "ELECTRON_EXE=%LAUNCHER_DIR%\node_modules\electron\dist\electron.exe"

if not exist "%LAUNCHER_DIR%\package.json" (
    echo [ERRO] Pasta "launcher" nao encontrada em "%~dp0".
    echo Certifica-te de que este ficheiro esta na pasta raiz do projeto.
    echo.
    pause
    exit /b 1
)

if not exist "%LAUNCHER_DIR%\node_modules" (
    echo A instalar dependencias do BeamNG NoHesi Launcher (primeira execucao)...
    where npm >nul 2>&1
    if errorlevel 1 (
        echo.
        echo [ERRO] Node.js nao encontrado e nenhum .exe foi encontrado em "release\".
        echo Instala a versao .exe (Setup ou Portable) ou instala o Node.js 20+ em https://nodejs.org
        echo.
        pause
        exit /b 1
    )
    pushd "%LAUNCHER_DIR%"
    call npm install
    if errorlevel 1 (
        popd
        echo.
        echo [ERRO] Falha ao instalar dependencias do launcher.
        pause
        exit /b 1
    )
    popd
)

if not exist "%ELECTRON_EXE%" (
    if exist "%LAUNCHER_DIR%\node_modules\electron\install.js" (
        echo A preparar binario do Electron...
        where node >nul 2>&1
        if errorlevel 1 (
            echo [ERRO] Node.js nao encontrado no PATH.
            pause
            exit /b 1
        )
        pushd "%LAUNCHER_DIR%"
        node node_modules\electron\install.js
        if errorlevel 1 (
            popd
            echo [ERRO] Falha ao transferir o binario do Electron.
            pause
            exit /b 1
        )
        popd
    )
)

if not exist "%ELECTRON_EXE%" (
    echo [ERRO] Electron nao encontrado em "%ELECTRON_EXE%".
    echo Executa "npm run install:all" ou usa o ficheiro Portable/Instalador em "release\".
    echo.
    pause
    exit /b 1
)

if not exist "%LAUNCHER_DIR%\dist-electron\electron\main.js" (
    echo A compilar o launcher pela primeira vez...
    pushd "%LAUNCHER_DIR%"
    call npm run build
    if errorlevel 1 (
        popd
        echo [ERRO] Falha ao compilar o launcher.
        pause
        exit /b 1
    )
    popd
) else if not exist "%LAUNCHER_DIR%\dist\index.html" (
    echo A compilar a interface pela primeira vez...
    pushd "%LAUNCHER_DIR%"
    call npm run build
    if errorlevel 1 (
        popd
        echo [ERRO] Falha ao compilar a interface.
        pause
        exit /b 1
    )
    popd
)

start "" "%ELECTRON_EXE%" "%LAUNCHER_DIR%"
exit /b 0
