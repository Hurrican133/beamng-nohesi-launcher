@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Publicar Atualizacao - BeamNG NoHesi Launcher

cd /d "%~dp0"

echo ==============================================================
echo   BeamNG NoHesi Launcher - Publicar Nova Atualizacao (GitHub)
echo ==============================================================
echo.

REM Verificar Node.js
where node >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Node.js nao encontrado no PATH.
    echo Instala o Node.js 20+ em https://nodejs.org e tenta novamente.
    echo.
    pause
    exit /b 1
)

REM Verificar Git
where git >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Git nao encontrado no PATH.
    echo Instala o Git para Windows em https://git-scm.com/download/win e tenta novamente.
    echo.
    pause
    exit /b 1
)

if not exist "%~dp0launcher\package.json" (
    echo [ERRO] Ficheiro launcher\package.json nao encontrado.
    echo Executa este script na pasta raiz do projeto.
    echo.
    pause
    exit /b 1
)

for /f "usebackq delims=" %%V in (`node -p "require('./launcher/package.json').version"`) do set "CURRENT_VERSION=%%V"
echo Versao atual: v%CURRENT_VERSION%
echo.

:ask_version
set "NEW_VERSION="
set /p "NEW_VERSION=Nova versao (ex: 1.0.1): "
if "%NEW_VERSION%"=="" (
    echo [AVISO] Introduz um numero de versao valido ^(ex: 1.0.1^).
    goto ask_version
)

REM Remover 'v' inicial se o utilizador escreveu v1.0.1
if /i "%NEW_VERSION:~0,1%"=="v" set "NEW_VERSION=%NEW_VERSION:~1%"

REM Validar formato semver X.Y.Z
node -e "process.exit(/^\d+\.\d+\.\d+$/.test(process.argv[1]) ? 0 : 1)" "%NEW_VERSION%"
if errorlevel 1 (
    echo [ERRO] Formato invalido: "%NEW_VERSION%". Usa apenas numeros no formato X.Y.Z ^(ex: 1.0.1^).
    echo.
    goto ask_version
)

set "CHANGELOG="
set /p "CHANGELOG=Mensagem curta de novidades (opcional, Enter para saltar): "
if "%CHANGELOG%"=="" set "CHANGELOG=Atualizacao v%NEW_VERSION%"

echo.
echo A atualizar versao para %NEW_VERSION% em package.json e launcher\package.json...
node -e "const fs=require('fs'); const ver=process.argv[1]; for (const p of ['package.json','launcher/package.json']) { if (!fs.existsSync(p)) continue; const data=JSON.parse(fs.readFileSync(p,'utf8')); data.version=ver; fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8'); console.log('  Atualizado:', p, '->', ver); }" "%NEW_VERSION%"
if errorlevel 1 (
    echo [ERRO] Nao foi possivel atualizar os ficheiros package.json.
    echo.
    pause
    exit /b 1
)

echo.
REM Verificar se o repositorio Git esta inicializado
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
    echo [AVISO] Esta pasta ainda nao e um repositorio Git ligado ao GitHub!
    echo A versao ja foi atualizada para v%NEW_VERSION% nos ficheiros package.json.
    echo.
    echo Para ligar este projeto ao GitHub pela primeira vez:
    echo   1. Cria um repositorio novo no GitHub ^(ex: beamng-nohesi-launcher^).
    echo   2. Abre o Terminal nesta pasta e executa:
    echo        git init
    echo        git branch -M main
    echo        git remote add origin https://github.com/TEU-UTILIZADOR/TEU-REPOSITORIO.git
    echo   3. Depois volta a abrir "Publicar Atualizacao.bat"!
    echo.
    pause
    exit /b 1
)

REM Verificar se o remote 'origin' esta configurado
set "ORIGIN_URL="
for /f "usebackq delims=" %%R in (`git remote get-url origin 2^>nul`) do set "ORIGIN_URL=%%R"
if "%ORIGIN_URL%"=="" (
    echo [AVISO] O repositorio Git existe, mas ainda nao tem o remoto "origin" do GitHub!
    echo A versao ja foi atualizada para v%NEW_VERSION% nos ficheiros package.json.
    echo.
    echo Para ligar ao GitHub executa no Terminal:
    echo   git remote add origin https://github.com/TEU-UTILIZADOR/TEU-REPOSITORIO.git
    echo Depois volta a abrir "Publicar Atualizacao.bat"!
    echo.
    pause
    exit /b 1
)

REM Verificar se a tag ja existe localmente
git rev-parse "refs/tags/v%NEW_VERSION%" >nul 2>&1
if not errorlevel 1 (
    echo [ERRO] A tag v%NEW_VERSION% ja existe neste repositorio.
    echo Escolhe uma versao mais recente ^(ex: aumenta o ultimo numero^).
    echo.
    pause
    exit /b 1
)

echo Remoto GitHub detetado: %ORIGIN_URL%
echo.
echo A preparar commit e tag v%NEW_VERSION%...
git add -A
if errorlevel 1 (
    echo [ERRO] Falha em "git add -A".
    pause
    exit /b 1
)

git commit -m "v%NEW_VERSION%: %CHANGELOG%"
if errorlevel 1 (
    echo [AVISO] Nenhuma alteracao nova para commit ou erro no git commit.
    echo Verifica se o teu nome e email Git estao configurados:
    echo   git config --global user.name "O Teu Nome"
    echo   git config --global user.email "teu@email.com"
    echo.
    pause
    exit /b 1
)

git tag -a "v%NEW_VERSION%" -m "%CHANGELOG%"
if errorlevel 1 (
    echo [ERRO] Falha ao criar a tag v%NEW_VERSION%.
    pause
    exit /b 1
)

echo.
echo A enviar codigo e tag v%NEW_VERSION% para o GitHub...
git push -u origin HEAD --tags
if errorlevel 1 (
    echo.
    echo [ERRO] Falha ao fazer push para o GitHub.
    echo Verifica a tua autenticacao GitHub e ligacao a internet, depois tenta novamente.
    echo.
    pause
    exit /b 1
)

echo.
echo ==============================================================
echo   SUCESSO! Tag v%NEW_VERSION% publicada no GitHub!
echo ==============================================================
echo.
echo O GitHub Actions esta agora a compilar automaticamente:
echo   - Instalador Windows ^(Setup .exe^)
echo   - Executavel Portatil ^(Portable .exe^)
echo   - Mod NoHesi ^(NoHesi.zip^)
echo.
echo Assim que o workflow terminar ^(2-4 minutos^), todos os teus amigos
echo vao receber a notificacao de atualizacao dentro do Launcher!
echo.
pause
exit /b 0
