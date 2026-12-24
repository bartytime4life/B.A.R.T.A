@echo off
cd /d "%~dp0"
if defined CMMS_USERS (
  powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Ensure-Node.ps1" server.mjs
) else (
  rem Asks in this window. Get-Credential can't open its own window from Windows Terminal, the default on Windows 11.
  powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -Command "Write-Host 'Choose a user name and password for this session.'; do {$n=Read-Host 'User name (2 to 36 letters, digits, dots, - or _)'} until ($n -match '^[A-Za-z0-9_.-]{2,36}$'); do {$s=Read-Host 'Password (14 characters or more)' -AsSecureString} until ($s.Length -ge 14); $u=@{}; $u[$n]=[Net.NetworkCredential]::new('',$s).Password; $env:CMMS_USERS=ConvertTo-Json -InputObject $u -Compress; & .\Ensure-Node.ps1 server.mjs; exit $LASTEXITCODE"
)
if errorlevel 1 pause
