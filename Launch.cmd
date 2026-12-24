@echo off
cd /d "%~dp0"
if defined CMMS_USERS (
  node server.mjs
) else (
  powershell.exe -NoProfile -Command "$c=Get-Credential -Message 'Set credentials for this session. Use 14 or more password characters.'; if (!$c) {exit 1}; $u=@{}; $u[$c.UserName]=$c.GetNetworkCredential().Password; $env:CMMS_USERS=ConvertTo-Json -InputObject $u -Compress; node server.mjs; exit $LASTEXITCODE"
)
if errorlevel 1 pause
