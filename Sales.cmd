@echo off
cd /d "%~dp0..\Sales"
node server.mjs --open
if errorlevel 1 pause
