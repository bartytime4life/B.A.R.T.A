param([switch]$TestAlert,[switch]$FunctionsOnly)
$ErrorActionPreference = 'Stop'
$appId = 'ProductionDemandDesk.Monitor'
$base = 'http://127.0.0.1:4387'
# Code may run from the auto-updated checkout. State always stays in this account's monitor folder.
$deskState = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk'
$stateFile = Join-Path $deskState 'monitor-status.json'
$keyFile = Join-Path $deskState 'desk.key'

function Get-DeskHealth($heartbeat, $now=[DateTimeOffset]::UtcNow) {
    if (!$heartbeat.checked) { return 'Waiting for monitor' }
    $age = ($now - [DateTimeOffset]::Parse($heartbeat.checked)).TotalSeconds
    if ($age -gt 60 -or $age -lt -60) { return 'Monitor overdue' }
    if ($heartbeat.delivery -ne 'Ready') { return 'Notification failed' }
    if ($heartbeat.status -notin 'Monitoring','Running','Disconnected','Paused') { return 'Monitor unavailable' }
    return 'Active'
}

function Show-DeskAlert([string]$Message) {
    [Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime] | Out-Null
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text>Production Demand Desk</text><text>' +
        [Security.SecurityElement]::Escape($Message) + '</text></binding></visual></toast>')
    $sender = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
    # Windows can create the settings entry only after the first toast.
    if ($sender.Setting -and $sender.Setting -ne 'Enabled') { throw "Notifications $($sender.Setting)" }
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $toast.Group = 'DriveAlerts'
    $sender.Show($toast)
}

function Get-DeskData([string]$Path, $Body=$null) {
    $request = [Net.WebRequest]::Create($base + $Path)
    $request.Proxy = $null
    $request.AllowAutoRedirect = $false
    $request.Timeout = 5000
    $request.ReadWriteTimeout = 5000
    # The server writes a new key at each start. It matters once the desk asks people to sign in.
    if ([IO.File]::Exists($keyFile)) { $request.Headers.Add('X-Desk-Key',[IO.File]::ReadAllText($keyFile).Trim()) }
    if ($null -ne $Body) {
        $request.Method = 'POST'
        $request.Headers.Add('Origin',$base)
        $request.ContentType = 'application/json'
        $bytes = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Compress))
        $request.ContentLength = $bytes.Length
        $stream = $request.GetRequestStream()
        try { $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
    }
    $response = $request.GetResponse()
    try {
        if ($response.StatusCode -ne 200) { throw 'Desk unavailable' }
        $reader = [IO.StreamReader]::new($response.GetResponseStream())
        try { $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
    } finally { $response.Dispose() }
}

function ConvertTo-DeskCell([string]$Text) {
    if ($Text -match '^[\s\p{Cf}]*[=+@\-]' -or $Text -match '^[\t\r\n]') { return "'" + $Text }
    return $Text
}

function Get-DeskDates($StartDay,$EndDay,$Zone=[TimeZoneInfo]::Local) {
    $start = [DateTime]::SpecifyKind($StartDay.Date,'Unspecified')
    $end = [DateTime]::SpecifyKind($EndDay.Date.AddDays(1),'Unspecified')
    if ($start -ge $end) {throw 'Invalid date range'}
    $bounds = foreach ($day in @($start,$end)) {
        while ($Zone.IsInvalidTime($day)) { $day = $day.AddMinutes(1) }
        $offset = if ($Zone.IsAmbiguousTime($day)) { ($Zone.GetAmbiguousTimeOffsets($day) | Sort-Object -Descending)[0] } else { $Zone.GetUtcOffset($day) }
        [DateTimeOffset]::new($day,$offset).ToUnixTimeMilliseconds()
    }
    return "&from=$($bounds[0])&until=$($bounds[1])"
}

function Export-DeskAudit($Filename,$ProfileId,$ChangesOnly,$Names,$Dates='',$SupplierFilter='') {
    $url = '/api/permissions?changes=' + [int]$ChangesOnly
    if ($ProfileId) { $url += '&profile=' + [Uri]::EscapeDataString($ProfileId) }
    $url += $Dates
    if ($SupplierFilter) { $url += '&supplier=' + [Uri]::EscapeDataString($SupplierFilter) }
    $cursor = [long]::MaxValue
    $count = 0
    $writer = $null
    $file = $null
    $complete = $false
    try {
        do {
            $requestPath = $url
            if ($count) { $requestPath += '&before=' + $cursor }
            $page = Get-DeskData $requestPath
            if ($SupplierFilter -and $page.supplier -cne $SupplierFilter) { throw 'Supplier filter unavailable' }
            if ($null -eq $page.history -or $null -eq $page.more -or (!$page.history.Count -and ($count -or $page.more))) {
                throw 'Incomplete audit response'
            }
            if (!$page.history.Count) { return 0 }
            if (!$writer) {
                $file = [IO.File]::Open($Filename,'CreateNew','Write','None')
                $writer = [IO.StreamWriter]::new($file,[Text.UTF8Encoding]::new($true))
            }
            $records = foreach ($e in $page.history) {
                if ($e.id -le 0 -or [long]$e.id -ge $cursor -or ($ProfileId -and $e.profile -ne $ProfileId)) {
                    throw 'Unexpected audit order or profile'
                }
                $cursor = [long]$e.id
                $label = if ($e.profile) { $Names.($e.profile) } else { 'All profiles' }
                [pscustomobject][ordered]@{
                    EventID=$cursor
                    TimeUTC=[DateTimeOffset]::FromUnixTimeMilliseconds($e.at).UtcDateTime.ToString('o')
                    Profile=ConvertTo-DeskCell $label
                    Scope=ConvertTo-DeskCell $e.scope
                    Business=ConvertTo-DeskCell $e.business
                    Desk=ConvertTo-DeskCell $e.desk
                    Supplier=ConvertTo-DeskCell $e.supplier
                    Source=ConvertTo-DeskCell $e.source
                    Event=ConvertTo-DeskCell $e.transition
                    Result=ConvertTo-DeskCell $e.outcome
                    Details=ConvertTo-DeskCell $e.message
                }
            }
            $lines = @($records | ConvertTo-Csv -NoTypeInformation)
            for ($i=[int]($count -gt 0); $i -lt $lines.Count; $i++) { $writer.WriteLine($lines[$i]) }
            $count += $page.history.Count
        } while ($page.more)
        $writer.Dispose()
        $complete = $true
        return $count
    } finally {
        if ($file) {
            $file.Dispose()
            if (!$complete) { [IO.File]::Delete($Filename) }
        }
    }
}

function Get-DeskRecoveries($Snapshot,[long]$After) {
    # Read newest first. An escalation starts another alert for the same subject.
    # Only a matching recovery can close an alert, never a later escalation.
    if ($After -lt 0) { return }
    $next = [Collections.Hashtable]::new([StringComparer]::Ordinal)
    $page = $Snapshot
    $cursor = [long]::MaxValue
    while ($true) {
        foreach ($entry in $page.history) {
            if ($entry.id -le $After) { return }
            if ($entry.id -ge $cursor) { throw 'Invalid audit order' }
            $cursor = [long]$entry.id
            $profileKey = if ($entry.scope -eq 'test') { $entry.profile } else { '' }
            $google = $entry.source -eq 'Google Drive'
            $subject = ConvertTo-Json -Compress -InputObject @($google,$entry.scope,$entry.desk,$entry.supplier,$profileKey)
            if ($entry.transition -eq 'Alert' -and $next[$subject] -eq 'Recovered') {
                if ($google) { "Google:$($entry.outcome)" } else { $entry.outcome }
            }
            $next[$subject] = $entry.transition
        }
        if (!$page.more) { return }
        if (!$page.history.Count) { throw 'Missing audit page' }
        $page = Get-DeskData "/api/permissions?changes=1&before=$cursor"
        if (!$page.history.Count) { throw 'Incomplete audit history' }
    }
}

function Send-DeskIncidents($Alerts, [long]$Last, $Recovered=@()) {
    $pending = @($Alerts | Where-Object { $_.id -gt $Last -and $null -eq $_.acknowledged })
    if ($pending.Count -or $Recovered.Count) {
        $messages = @()
        $g = @($pending | Where-Object { $_.source -eq 'Google Drive' })
        if ($g.outcome -contains 'reauthorize') { $messages += 'Google Drive cannot renew access. Choose Connect Google Drive in Purchasing.' }
        if ($Recovered -contains 'Google:reauthorize') { $messages += 'Google Drive authorization restored.' }
        if ($g.outcome -contains 'offline') { $messages += 'Google Drive disconnected.' }
        if ($g.outcome -contains 'shared') { $messages += 'Google Drive sharing detected.' }
        if ($g.outcome -contains 'unknown') { $messages += 'Google Drive privacy check incomplete.' }
        if ($Recovered -contains 'Google:offline') { $messages += 'Google Drive reconnected.' }
        if ($Recovered -contains 'Google:shared') { $messages += 'Google Drive privacy restored.' }
        if ($Recovered -contains 'Google:unknown') { $messages += 'Google Drive check passed.' }
        $allPending = $pending
        $pending = @($pending | Where-Object { $_.source -ne 'Google Drive' })
        if ($pending.outcome -contains 'offline') { $messages += 'OneDrive disconnected.' }
        if ($pending.outcome -contains 'shared') { $messages += 'Sharing detected on OneDrive.' }
        if ($pending.outcome -contains 'unknown') { $messages += 'OneDrive privacy check incomplete.' }
        if ($Recovered -contains 'offline') { $messages += 'A OneDrive disconnect was recorded and resolved.' }
        if ($Recovered -contains 'shared') { $messages += 'Sharing was detected and privacy was restored.' }
        if ($Recovered -contains 'unknown') { $messages += 'A previously incomplete check passed.' }
        Show-DeskAlert (($messages -join ' ') + ' See tray history for details.')
        if ($allPending.Count) { $Last = ($allPending | Measure-Object id -Maximum).Maximum }
    }
    return $Last
}

function Test-DriveUnused($Cloud,$Alerts) {
    # No drive was ever connected, or it was disconnected and nothing is waiting for it.
    return $false -eq $Cloud.configured -and !$Cloud.account -and !$Cloud.connecting -and
        !$Cloud.google.configured -and !$Cloud.google.connected -and @($Alerts.outcome) -notcontains 'offline'
}

function Send-BackupAlert($Backups,[bool]$Warned) {
    if ($Backups.error -and !$Warned) { Show-DeskAlert 'A desk backup failed. See Settings > Backups in the desk.' }
    return [bool]$Backups.error
}

function Wait-Desk([scriptblock]$Ready,[int]$Seconds) {
    $limit = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        try { if (& $Ready) { return $true } } catch {}
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $limit)
    return $false
}

function Test-DeskServer {
    try { if ((Get-DeskData '/api/session').desk) { return $true } } catch {}
    # A version from before sign-in, still running during an update.
    try { return [bool](Get-DeskData '/api/sharing').privateOnly } catch { return $false }
}

function Get-DeskListener {
    $listener = Get-NetTCPConnection -LocalPort 4387 -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty OwningProcess
    if (!$listener) { return }
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$listener"
    if ($owner -and ($owner.Name -ne 'node.exe' -or $owner.CommandLine -notmatch 'server\.cjs')) {
        throw "Another program ($($owner.Name), process $listener) is using port 4387. Close it, then try again."
    }
    return $listener
}

function Stop-DeskScript([string]$Path) {
    foreach ($process in Get-CimInstance Win32_Process -Filter "Name='powershell.exe'") {
        if ($process.CommandLine -and $process.CommandLine.IndexOf($Path,[StringComparison]::OrdinalIgnoreCase) -ge 0) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
        }
    }
}

function Get-VerifiedDeskListener {
    # Another project can also run server.cjs, so the desk must answer before it is stopped.
    $listener = Get-DeskListener
    if ($listener -and !(Wait-Desk { Test-DeskServer } 10)) {
        throw "Process $listener is using port 4387 but does not answer as the desk. Close it, or sign out of Windows if it is the desk, then try again."
    }
    return $listener
}

function Stop-DeskServer {
    $listener = Get-VerifiedDeskListener
    if (!$listener) { return }
    # Include connection helpers started by the server.
    & (Join-Path $env:SystemRoot 'System32\taskkill.exe') /PID $listener /T /F | Out-Null
    if (!(Wait-Desk { !(Get-DeskListener) } 15)) {
        throw 'The running desk server could not be stopped. Sign out of Windows, sign in and try again.'
    }
}

# Where the server keeps its database: DESK_DB, then a shared data root, then the desk folder.
function Get-DeskDatabase([string]$Root) {
    if ($env:DESK_DB) { return $env:DESK_DB }
    if ($env:DESK_DATA_ROOT) { return [IO.Path]::Combine($env:DESK_DATA_ROOT, 'desk', 'desk.sqlite') }
    Join-Path $Root 'desk.sqlite'
}

# Pick up settings saved in Windows since this script started.
function Update-DeskSettings {
    foreach ($scope in 'Machine','User') {
        foreach ($setting in [Environment]::GetEnvironmentVariables($scope).GetEnumerator()) {
            if ($setting.Key -like 'DESK_*') { Set-Item -LiteralPath "Env:$($setting.Key)" -Value $setting.Value }
        }
    }
}

# Keep the original data paths even when the program is in a separate checkout.
# Explicit Windows settings still take precedence. Never edit the user's environment.
function Set-DeskLaunchPaths($Config) {
    if (!$Config.appRoot) { return $Config.root }
    if (![IO.File]::Exists((Join-Path $Config.appRoot 'server.cjs'))) {
        throw "Missing linked desk program at $($Config.appRoot)."
    }
    $database = Get-DeskDatabase $Config.root
    if (![IO.File]::Exists($database)) { throw "Missing linked desk database at $database." }
    if (!$env:DESK_DATA_ROOT -and !$env:DESK_DB) { $env:DESK_DB = $database }
    if (!$env:DESK_FEED_DIR) { $env:DESK_FEED_DIR = Join-Path $Config.root 'feeds' }
    if (!$env:DESK_BACKUP_DIR -and (!$env:DESK_DATA_ROOT -or $env:DESK_DB)) {
        $env:DESK_BACKUP_DIR = Join-Path $Config.root 'backups'
    }
    return $Config.appRoot
}

function Start-DeskServer {
    $config = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $deskState 'monitor-config.json') | ConvertFrom-Json
    Update-DeskSettings
    $program = Set-DeskLaunchPaths $config
    # Starting without the database would create an empty desk.
    $data = Get-DeskDatabase $config.root
    if (![IO.File]::Exists($data)) {
        throw "No desk data was found at $data. If you moved the desk, run setup.cmd in its new folder. If you set DESK_DATA_ROOT or DESK_DB, stop the desk and move desk.sqlite there first."
    }
    $env:DESK_LOG = Join-Path $deskState 'server.log'
    $env:PORT = '4387'
    Start-Process -FilePath $config.node -WorkingDirectory $program -ArgumentList 'server.cjs' -WindowStyle Hidden
}

function Restart-DeskServer {
    Stop-DeskServer
    # The monitor may start the server first. A second one exits because the port is in use.
    if (!(Test-DeskServer)) { Start-DeskServer }
    if (!(Wait-Desk { Test-DeskServer } 30)) { throw 'The desk server did not start. See server.log in %LOCALAPPDATA%\ProductionDemandDesk.' }
}

function Open-Desk([switch]$NoBrowser) {
    if (!(Test-DeskServer)) {
        if (!(Get-DeskListener)) { Start-DeskServer }
        if (!(Wait-Desk { Test-DeskServer } 30)) { throw 'The desk server did not start. See server.log in %LOCALAPPDATA%\ProductionDemandDesk.' }
    }
    if (!$NoBrowser) { Start-Process "$base/operations.html" }
}

function Stop-Desk {
    # The monitor goes first because it restarts the others.
    Stop-DeskScript (Join-Path $PSScriptRoot 'desktop-monitor.ps1')
    Stop-DeskServer
}

function Get-DeskRelease {
    try {
        $updates = Join-Path $env:LOCALAPPDATA 'Programs\Business Suite\Updates'
        if (Test-Path -LiteralPath (Join-Path $updates 'pending.json')) { return }
        $state = Get-Content -LiteralPath (Join-Path $updates 'installed.json') -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
        $entry = $state.apps.'Production-demand-desk'
        $saved = Get-Content -LiteralPath (Join-Path $deskState 'monitor-config.json') -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
        $program = if ($saved.appRoot) { $saved.appRoot } else { $saved.root }
        if ($program -and $entry.root -eq $program -and $entry.version -match '^[a-f0-9]{40}$' -and
            [IO.File]::Exists((Join-Path $program 'desktop-monitor.ps1'))) { return $entry }
    } catch { return }
}

if ($FunctionsOnly) { return }
$initialRelease = Get-DeskRelease
if ($initialRelease -and $PSScriptRoot -ne $initialRelease.root -and !$TestAlert) {
    & (Join-Path $initialRelease.root 'desktop-monitor.ps1')
    return
}
if ($TestAlert) {
    Show-DeskAlert 'Test notification for OneDrive and Google Drive alerts. No action needed.'
    return
}
$lock = [Threading.Mutex]::new($false,'Local\ProductionDemandDeskMonitor')
try { $acquired = $lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $acquired = $true }
if (!$acquired) { $lock.Dispose(); return }
try {
    $last = 0L
    $lastChange = -1L
    $warned = $false
    $backupWarned = $false
    if (Test-Path -LiteralPath $stateFile) {
        try {
            $saved = Get-Content -Raw -Encoding UTF8 $stateFile | ConvertFrom-Json
            $last = [long]$saved.lastAlert
            if ($null -ne $saved.lastChange) { $lastChange = [long]$saved.lastChange }
            $warned = [bool]$saved.warned
            $backupWarned = [bool]$saved.backupWarned
        } catch {}
    }
    $failures = 0
    $tray = $null
    $relaunch = $null
    $env:SUITE_MONITOR_VERSION = $initialRelease.version
    while ($true) {
        if (!$tray -or $tray.HasExited) {
            # The tray exits voluntarily only after its window and export worker are idle.
            $release = Get-DeskRelease
            if ($initialRelease -and $release -and $release.version -ne $initialRelease.version) {
                $relaunch = Join-Path $release.root 'desktop-monitor.ps1'
                break
            }
            try {
                $tray = Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList ('-NoProfile -STA -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $PSScriptRoot 'desk-tray.ps1') + '"') -WindowStyle Hidden -PassThru
            } catch { $tray = $null }
        }
        $status = 'Unavailable'
        $delivery = 'Ready'
        try {
            $cloud = Get-DeskData '/api/sharing'
            if (!$cloud.privateOnly) { throw 'Private monitoring unavailable' }
            $data = Get-DeskData '/api/permissions?changes=1'
            if ($null -eq $data.alerts) { throw 'No incident data' }
            $status = 'Monitoring'
            $recovered = @(Get-DeskRecoveries $data $lastChange)
            try {
                $last = Send-DeskIncidents $data.alerts $last $recovered
                $lastChange = if ($data.history.Count) { [long]$data.history[0].id } else { 0L }
            } catch { $delivery = 'Notification failed' }
            try { $backups = Get-DeskData '/api/backups' } catch { $backups = $null }
            if ($backups) {
                try { $backupWarned = Send-BackupAlert $backups $backupWarned } catch { $delivery = 'Notification failed' }
            }
            if ($cloud.pausedUntil) { $status = 'Paused' }
            elseif (Test-DriveUnused $cloud $data.alerts) { $status = 'Running' }
            elseif ($cloud.overdue -or $cloud.google.overdue) {
                $status = 'Stale'
                throw 'Cloud check overdue'
            }
            elseif (!$cloud.account -and !$cloud.google.connected) {
                $status = 'Disconnected'
                if ($data.alerts.outcome -notcontains 'offline' -and $data.alerts.outcome -notcontains 'reauthorize') { throw 'No active connection' }
            }
            $failures = 0
            $warned = $false
        } catch {
            $failures++
            $cause = $_.Exception.GetBaseException()
            if ($cause -is [Net.Sockets.SocketException] -and $cause.SocketErrorCode -eq 'ConnectionRefused' -and
                ($failures % 4 -eq 1)) {
                try {
                    Start-DeskServer
                    $status = 'Starting'
                } catch {}
            }
            if ($failures -ge 5 -and !$warned) {
                try {
                    Show-DeskAlert 'Drive monitoring is unavailable or overdue. Check Production Demand Desk.'
                    $warned = $true
                } catch { $delivery = 'Notification failed' }
            }
        }
        try {
            @{pid=$PID;tray=$tray.Id;checked=[DateTime]::UtcNow.ToString('o');status=$status;lastAlert=$last;lastChange=$lastChange;warned=$warned;backupWarned=$backupWarned;delivery=$delivery} |
                ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath $stateFile
        } catch {}
        Start-Sleep -Seconds 15
    }
} finally { $lock.ReleaseMutex(); $lock.Dispose() }

# Release the single-instance lock before starting the new monitor. The server
# handles its own handoff after every browser tab has reported readiness.
if ($relaunch) {
    Start-Process -FilePath "$PSHOME\powershell.exe" -WindowStyle Hidden -ArgumentList (
        '-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -WindowStyle Hidden -File "' + $relaunch + '"')
}
