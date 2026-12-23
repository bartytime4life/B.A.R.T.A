@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or newer and run Launch.cmd again.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
