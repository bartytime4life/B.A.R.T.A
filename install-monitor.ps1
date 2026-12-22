$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk'
$node = (Get-Command node.exe).Source
$shell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$startup = [Environment]::GetFolderPath('Startup')
$link = Join-Path $startup 'Production Demand Desk Monitor.lnk'
$monitor = Join-Path $folder 'desktop-monitor.ps1'
if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'desk.sqlite'))) { throw 'Initialize the desk first.' }
New-Item -ItemType Directory -Path $folder -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desktop-monitor.ps1') -Destination $monitor
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desk-tray.ps1') -Destination $folder
@{root=$PSScriptRoot;node=$node} | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $folder 'monitor-config.json')
$key = 'HKCU:\Software\Classes\AppUserModelId\ProductionDemandDesk.Monitor'
if (!(Test-Path $key)) { New-Item $key -Force | Out-Null }
New-ItemProperty $key -Name DisplayName -Value 'Production Demand Desk' -PropertyType String -Force | Out-Null
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath = $shell
$shortcut.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $monitor + '"'
$shortcut.WorkingDirectory = $folder
$shortcut.Description = 'Check OneDrive and Google Drive permissions and display local desktop alerts'
$shortcut.WindowStyle = 7
$shortcut.Save()
Start-Process -FilePath $link -WindowStyle Hidden
Write-Output $link
