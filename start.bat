@echo off
setlocal
title Lado
cd /d "%~dp0"
set "PLAYER_PYTHON=python"
if exist ".venv\Scripts\python.exe" set "PLAYER_PYTHON=.venv\Scripts\python.exe"
"%PLAYER_PYTHON%" server.py --build --open --auto-port
if not errorlevel 1 exit /b 0
pause
exit /b 1
