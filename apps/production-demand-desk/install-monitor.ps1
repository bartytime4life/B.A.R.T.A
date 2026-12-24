param([switch]$NoBrowser, [switch]$LinkExisting)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'desktop-monitor.ps1') -FunctionsOnly
$folder = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk'
$shell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Production Demand Desk Monitor.lnk'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Production Demand Desk.lnk'
$monitor = Join-Path $folder 'desktop-monitor.ps1'
$tray = Join-Path $folder 'desk-tray.ps1'
$open = Join-Path $folder 'desk-open.ps1'
$configFile = Join-Path $folder 'monitor-config.json'
$heartbeat = Join-Path $folder 'monitor-status.json'

# Check everything before stopping a desk that works.
. (Join-Path $PSScriptRoot 'Ensure-Node.ps1')
$node = Resolve-CentralNode

# A saved DESK_DATA_ROOT or DESK_DB decides where the database is, so read saved settings first.
Update-DeskSettings
$database = Get-DeskDatabase $PSScriptRoot
$config = $null
if (Test-Path -LiteralPath $configFile) {
    $config = Get-Content -Raw -Encoding UTF8 -LiteralPath $configFile | ConvertFrom-Json
    $previous = $config.root
}
$linked = $LinkExisting -or ($config -and $config.appRoot -eq $PSScriptRoot)
if ($linked) {
    if (!$config -or !$previous -or $previous -eq $PSScriptRoot -or ![IO.Path]::IsPathRooted($previous)) {
        throw 'Linking requires an existing desk in a separate folder.'
    }
    if ([IO.File]::Exists((Join-Path $PSScriptRoot 'desk.sqlite'))) {
        throw 'The program folder already has a database. Resolve the two desk locations before linking.'
    }
    $config | Add-Member -NotePropertyName appRoot -NotePropertyValue $PSScriptRoot -Force
    if (!(Test-CentralNode $config.node)) { $config.node = $node }
    $node = $config.node
    $null = Set-DeskLaunchPaths $config
    $monitor = Join-Path $PSScriptRoot 'desktop-monitor.ps1'
    $tray = Join-Path $PSScriptRoot 'desk-tray.ps1'
    $open = Join-Path $PSScriptRoot 'desk-open.ps1'
} elseif ($config) {
    if ($previous -and $previous -ne $PSScriptRoot -and !(Test-Path -LiteralPath $database) -and
        [IO.File]::Exists((Join-Path $previous 'desk.sqlite'))) {
        throw "Your desk data is in $previous, but this folder has none. Run setup there, or stop the desk and copy desk.sqlite here first. Nothing was changed."
    }
}
# Link without interrupting the running server, tray or monitor.
if (!$LinkExisting) {
    # Fails if another program uses the port.
    $null = Get-VerifiedDeskListener

    Write-Host 'Stopping the running desk, if any...'
    # The monitor goes first because it restarts the others.
    Stop-DeskScript $monitor
    Stop-DeskScript $tray
    Stop-DeskServer
}

Write-Host 'Installing...'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
if ($linked) {
    $tmp = Join-Path $folder ('monitor-' + [guid]::NewGuid().ToString('N') + '.tmp')
    $config | ConvertTo-Json -Depth 32 | Set-Content -Encoding UTF8 -LiteralPath $tmp
    [IO.File]::Replace($tmp, $configFile, (Join-Path $folder ('monitor-before-' + [guid]::NewGuid().ToString('N') + '.json')))
} else {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desktop-monitor.ps1') -Destination $monitor -Force
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desk-tray.ps1') -Destination $tray -Force
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desk-open.ps1') -Destination $open -Force
    @{root=$PSScriptRoot;node=$node} | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath $configFile
}
$key = 'HKCU:\Software\Classes\AppUserModelId\ProductionDemandDesk.Monitor'
if (!$LinkExisting) {
    if (!(Test-Path $key)) { New-Item $key -Force | Out-Null }
    New-ItemProperty $key -Name DisplayName -Value 'Production Demand Desk' -PropertyType String -Force | Out-Null
}
$shortcuts = New-Object -ComObject WScript.Shell
foreach ($entry in @(
    @{link=$link;script=$monitor;about='Check OneDrive and Google Drive permissions and display local desktop alerts'},
    @{link=$menu;script=$open;about='Start the desk if needed and open it in your browser'}
)) {
    $shortcut = $shortcuts.CreateShortcut($entry.link)
    $shortcut.TargetPath = $shell
    $shortcut.Arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $entry.script + '"'
    $shortcut.WorkingDirectory = $folder
    $shortcut.Description = $entry.about
    $shortcut.WindowStyle = 7
    $shortcut.Save()
}

if ($LinkExisting) {
    Write-Host "Linked $PSScriptRoot to existing data at $previous. The change takes effect at next sign-in."
    return
}

Write-Host 'Starting the desk...'
$env:PORT = '4387'
$env:DESK_LOG = Join-Path $folder 'server.log'
# The first start creates desk.sqlite.
Start-Process -FilePath $node -WorkingDirectory $PSScriptRoot -ArgumentList 'server.cjs' -WindowStyle Hidden
if (!(Wait-Desk { Test-DeskServer } 30)) {
    throw "The desk server did not start. See $env:DESK_LOG for the reason."
}
$started = [DateTimeOffset]::UtcNow
Start-Process -FilePath $link -WindowStyle Hidden
$beating = Wait-Desk {
    $beat = Get-Content -Raw -Encoding UTF8 -LiteralPath $heartbeat | ConvertFrom-Json
    [DateTimeOffset]::Parse($beat.checked) -ge $started
} 45
if (!$beating) { throw 'The desk is running, but the background monitor did not start. Sign out of Windows and back in, then check for the Demand Desk tray icon.' }
Write-Host "Production Demand Desk is running at $base/operations.html"
Write-Host 'It starts automatically when you sign in to Windows. You can also open it from the Start menu.'
if (!$NoBrowser) { Start-Process "$base/operations.html" }
