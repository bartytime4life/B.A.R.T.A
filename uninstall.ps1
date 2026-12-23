# Takes the desk off this Windows account. Business records, backups and supplier folders always stay.
# -RemoveSettings also deletes the logs, drive sign-ins and downloaded rclone. -Yes skips the question.
param([switch]$RemoveSettings,[switch]$Yes)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'desktop-monitor.ps1') -FunctionsOnly
$programs = [Environment]::GetFolderPath('Programs')
$shortcuts = @(
    (Join-Path ([Environment]::GetFolderPath('Startup')) 'Production Demand Desk Monitor.lnk'),
    (Join-Path $programs 'Production Demand Desk.lnk'),
    (Join-Path $programs 'Business Suite\Production Demand Desk.lnk')
)
Update-DeskSettings
$root = $program = $PSScriptRoot
$linked = $false
$scripts = @($deskState,$PSScriptRoot)
$configFile = Join-Path $deskState 'monitor-config.json'
if (Test-Path -LiteralPath $configFile) {
    $config = Get-Content -Raw -Encoding UTF8 -LiteralPath $configFile | ConvertFrom-Json
    if ($config.root) { $root = $program = $config.root; $scripts += $root }
    # The records can be in one folder and the program in another. See install-monitor.ps1 -LinkExisting.
    if ($config.appRoot) { $linked = $true; $program = $config.appRoot; $scripts += $program }
}
$database = Get-DeskDatabase $root
$backups = if ($env:DESK_BACKUP_DIR) { $env:DESK_BACKUP_DIR }
    elseif ($env:DESK_DATA_ROOT -and !$env:DESK_DB) { [IO.Path]::Combine($env:DESK_DATA_ROOT,'snapshots','desk') }
    else { Join-Path $root 'backups' }

Write-Host 'This stops Production Demand Desk and removes its shortcuts and background monitor.'
Write-Host "Your records stay in $database"
Write-Host "Your backups stay in $backups"
if ($RemoveSettings) { Write-Host "Drive sign-ins, logs and settings in $deskState will be deleted. Exported files there stay." }
if (!$Yes -and (Read-Host 'Save open edits first. Remove the desk? (y/n)') -notmatch '^\s*y(es)?\s*$') {
    Write-Host 'Nothing was changed.'
    exit 0
}

# Fails before anything changes if another program uses the port.
if (Get-VerifiedDeskListener) {
    try {
        $null = Get-DeskData '/api/backups' @{command='create'}
        Write-Host 'The latest changes are backed up.'
    } catch { Write-Warning "A last backup could not be made. Your records are not affected. $($_.Exception.Message)" }
}
# The monitor goes first because it restarts the others.
foreach ($name in 'desktop-monitor.ps1','desk-tray.ps1') {
    foreach ($folder in $scripts | Select-Object -Unique) { Stop-DeskScript (Join-Path $folder $name) }
}
Stop-DeskServer

foreach ($link in $shortcuts) { if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link } }
$key = 'HKCU:\Software\Classes\AppUserModelId\ProductionDemandDesk.Monitor'
if (Test-Path -LiteralPath $key) { Remove-Item -LiteralPath $key -Recurse }
if (Test-Path -LiteralPath $deskState) {
    # monitor-config.json tells setup and Central Storage Backup where the records are, so it stays unless asked,
    # and always when the records are in a separate folder.
    $gone = if ($RemoveSettings) { Get-ChildItem -LiteralPath $deskState -Force |
        Where-Object { $_.Name -ne 'Exports' -and !($linked -and $_.Name -eq 'monitor-config.json') } }
        else { Get-ChildItem -LiteralPath $deskState -Force | Where-Object { $_.Name -in 'desktop-monitor.ps1','desk-tray.ps1','desk-open.ps1','monitor-status.json','desk.key' } }
    foreach ($item in $gone) { Remove-Item -LiteralPath $item.FullName -Recurse -Force }
    if ($RemoveSettings -and !(Get-ChildItem -LiteralPath $deskState -Force)) { Remove-Item -LiteralPath $deskState }
}

Write-Host 'Production Demand Desk is removed from this Windows account.'
Write-Host "To bring it back with the same records, run setup.cmd in $program"
$saved = @([Environment]::GetEnvironmentVariables('User').Keys | Where-Object { $_ -like 'DESK_*' } | Sort-Object)
if ($saved.Count) { Write-Host "Windows still has these desk settings: $($saved -join ', '). Setup would use them again." }
if (Get-ScheduledTask -TaskName 'Central Storage Backup' -TaskPath '\' -ErrorAction SilentlyContinue) {
    Write-Host 'Keep the desk folder while Central Storage Backup runs. Backups and updates of your other apps stop if it disappears.'
}
