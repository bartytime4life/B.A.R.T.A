@echo off
cd /d "%~dp0"
if defined CMMS_USERS (
  powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Ensure-Node.ps1" server.mjs
) else (
  powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -Command "$c=Get-Credential -Message 'Set credentials for this session. Use 14 or more password characters.'; if (!$c) {exit 1}; $u=@{}; $u[$c.UserName]=$c.GetNetworkCredential().Password; $env:CMMS_USERS=ConvertTo-Json -InputObject $u -Compress; & .\Ensure-Node.ps1 server.mjs; exit $LASTEXITCODE"
)
if errorlevel 1 pause
