@echo off
setlocal
cd /d "%~dp0"
node scripts\check-site.mjs %*
set "result=%errorlevel%"
if "%~1"=="" pause
exit /b %result%
