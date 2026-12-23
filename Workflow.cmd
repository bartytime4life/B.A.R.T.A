@echo off
cd /d "%~dp0..\Workflow"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Ensure-Node.ps1" server.mjs --open
if errorlevel 1 pause
