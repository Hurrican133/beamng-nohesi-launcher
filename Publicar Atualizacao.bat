@echo off
title Publicar Atualizacao - BeamNG NoHesi Launcher
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\publish-release.ps1"
pause
exit /b %errorlevel%
