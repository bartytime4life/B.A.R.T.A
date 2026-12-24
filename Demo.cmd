@echo off
cd /d "%~dp0"
echo Open http://127.0.0.1:4389/ after the server starts.
node server.mjs --demo
pause
