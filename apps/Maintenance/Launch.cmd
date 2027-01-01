@echo off
cd /d "%~dp0"
rem The first person to open the page creates the owner account, unless CMMS_USERS already names people.
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Ensure-Node.ps1" server.mjs
if errorlevel 1 pause
