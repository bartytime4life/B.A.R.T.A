@echo off
setlocal
cd /d "%~dp0"
if not defined WORKFLOW_DATA_ROOT set /p "WORKFLOW_DATA_ROOT=Existing shared site folder (for sample data use Demo.cmd): "
if not defined WORKFLOW_OPERATIONS if not exist "..\Operations\src\reader.mjs" set /p "WORKFLOW_OPERATIONS=Trusted Operations app folder: "
node server.mjs --open
if errorlevel 1 pause
