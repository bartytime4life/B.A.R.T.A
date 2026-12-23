@echo off
cd /d "%~dp0..\Workflow"
node server.mjs --open
if errorlevel 1 pause
