@echo off
setlocal
title Lado
cd /d "%~dp0"
if not exist node_modules\.bin\vite.cmd (
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto failed
)
call npm run build
if errorlevel 1 goto failed
set "PLAYER_PYTHON=python"
if exist ".venv\Scripts\python.exe" set "PLAYER_PYTHON=.venv\Scripts\python.exe"
"%PLAYER_PYTHON%" server.py --open --auto-port
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
