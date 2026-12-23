@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Ensure-Node.ps1" server.mjs --open
if errorlevel 1 pause
