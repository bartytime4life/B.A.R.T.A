@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Ensure-Node.ps1" scripts\check-site.mjs %*
set "result=%errorlevel%"
if "%~1"=="" pause
exit /b %result%
