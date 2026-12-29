@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Ensure-Node.ps1" server.mjs --setup-network --demo --open
if errorlevel 1 pause
