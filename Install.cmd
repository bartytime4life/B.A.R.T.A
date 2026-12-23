@echo off
setlocal
cd /d "%~dp0"
if /i "%~1"=="/quiet" (
    powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Schedule.ps1"
    exit /b
)
powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Schedule.ps1" -OpenPanel
if errorlevel 1 (
    echo Review the setup message above. See README.md for installation help.
    pause
    exit /b 1
)
