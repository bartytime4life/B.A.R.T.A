param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'desktop-monitor.ps1') -FunctionsOnly
$folder = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk'
$shell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Production Demand Desk Monitor.lnk'
$monitor = Join-Path $folder 'desktop-monitor.ps1'
$tray = Join-Path $folder 'desk-tray.ps1'
$configFile = Join-Path $folder 'monitor-config.json'
$heartbeat = Join-Path $folder 'monitor-status.json'

function Wait-Desk([scriptblock]$Ready,[int]$Seconds) {
    $limit = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        try { if (& $Ready) { return $true } } catch {}
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $limit)
    return $false
}
function Get-DeskListener {
    Get-NetTCPConnection -LocalPort 4387 -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty OwningProcess
}
function Stop-DeskScript([string]$Path) {
    foreach ($process in Get-CimInstance Win32_Process -Filter "Name='powershell.exe'") {
        if ($process.CommandLine -and $process.CommandLine.IndexOf($Path,[StringComparison]::OrdinalIgnoreCase) -ge 0) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
        }
    }
}

# Check everything before stopping a desk that works.
$node = (Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (!$node) {
    $standard = Join-Path $env:ProgramFiles 'nodejs\node.exe'
    if (Test-Path -LiteralPath $standard) { $node = $standard }
}
$install = 'Install it with: winget install OpenJS.NodeJS.LTS   Then run setup again.'
if (!$node) { throw "Node 24 or newer is required and was not found. $install" }
$version = [string](& $node --version)
if ($version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 24) { throw "Node 24 or newer is required. Found $version. $install" }

$database = Join-Path $PSScriptRoot 'desk.sqlite'
if (Test-Path -LiteralPath $configFile) {
    $previous = (Get-Content -Raw -Encoding UTF8 -LiteralPath $configFile | ConvertFrom-Json).root
    if ($previous -and $previous -ne $PSScriptRoot -and !(Test-Path -LiteralPath $database) -and
        [IO.File]::Exists((Join-Path $previous 'desk.sqlite'))) {
        throw "Your desk data is in $previous, but this folder has none. Run setup there, or stop the desk and copy desk.sqlite here first. Nothing was changed."
    }
}
$listener = Get-DeskListener
if ($listener) {
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$listener"
    if ($owner.Name -ne 'node.exe' -or $owner.CommandLine -notmatch 'server\.cjs') {
        throw "Another program ($($owner.Name), process $listener) is using port 4387. Close it, then run setup again."
    }
}

Write-Host 'Stopping the running desk, if any...'
# The monitor goes first because it restarts the others.
Stop-DeskScript $monitor
Stop-DeskScript $tray
$listener = Get-DeskListener
if ($listener) {
    # Include connection helpers started by the server.
    & (Join-Path $env:SystemRoot 'System32\taskkill.exe') /PID $listener /T /F | Out-Null
    if (!(Wait-Desk { !(Get-DeskListener) } 15)) { throw 'The running desk server could not be stopped. Sign out of Windows, sign in and run setup again.' }
}

Write-Host 'Installing...'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desktop-monitor.ps1') -Destination $monitor -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desk-tray.ps1') -Destination $tray -Force
@{root=$PSScriptRoot;node=$node} | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath $configFile
$key = 'HKCU:\Software\Classes\AppUserModelId\ProductionDemandDesk.Monitor'
if (!(Test-Path $key)) { New-Item $key -Force | Out-Null }
New-ItemProperty $key -Name DisplayName -Value 'Production Demand Desk' -PropertyType String -Force | Out-Null
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath = $shell
$shortcut.Arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $monitor + '"'
$shortcut.WorkingDirectory = $folder
$shortcut.Description = 'Check OneDrive and Google Drive permissions and display local desktop alerts'
$shortcut.WindowStyle = 7
$shortcut.Save()

Write-Host 'Starting the desk...'
$env:PORT = '4387'
# The first start creates desk.sqlite.
Start-Process -FilePath $node -WorkingDirectory $PSScriptRoot -ArgumentList 'server.cjs' -WindowStyle Hidden
if (!(Wait-Desk { (Get-DeskData '/api/sharing').privateOnly } 30)) {
    throw "The desk server did not start. To see why, run this in $PSScriptRoot : node server.cjs"
}
$started = [DateTimeOffset]::UtcNow
Start-Process -FilePath $link -WindowStyle Hidden
$beating = Wait-Desk {
    $beat = Get-Content -Raw -Encoding UTF8 -LiteralPath $heartbeat | ConvertFrom-Json
    [DateTimeOffset]::Parse($beat.checked) -ge $started
} 45
if (!$beating) { throw 'The desk is running, but the background monitor did not start. Sign out of Windows and back in, then check for the Demand Desk tray icon.' }
Write-Host "Production Demand Desk is running at $base/operations.html"
Write-Host 'It starts automatically when you sign in to Windows.'
if (!$NoBrowser) { Start-Process "$base/operations.html" }
