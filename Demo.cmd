@echo off
cd /d "%~dp0"
node server.mjs --open --demo
if errorlevel 1 pause
