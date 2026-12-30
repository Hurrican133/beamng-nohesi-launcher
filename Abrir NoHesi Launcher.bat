@echo off
title BeamNG NoHesi Launcher
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launch-or-download.ps1"
if errorlevel 1 pause
exit /b %errorlevel%
