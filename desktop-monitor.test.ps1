. "$PSScriptRoot\desktop-monitor.ps1" -FunctionsOnly
$central = [TimeZoneInfo]::FindSystemTimeZoneById('Central Standard Time')
foreach ($date in @('2026-03-08','2026-11-01')) {
    $duration = if ($date -eq '2026-03-08') {23} else {25}
    $query = Get-DeskDates ([datetime]$date) ([datetime]$date) $central
    if ($query -notmatch '^&from=(\d+)&until=(\d+)$' -or ([long]$Matches[2]-[long]$Matches[1]) -ne $duration*3600000) {throw 'Incorrect DST window'}
}
$now = [DateTimeOffset]::UtcNow
$beat = @{checked=$now.ToString('o');status='Monitoring';delivery='Ready'}
if ((Get-DeskHealth $beat $now) -ne 'Active') { throw 'Healthy monitor' }
if ((Get-DeskHealth $beat ($now.AddSeconds(61))) -ne 'Monitor overdue') { throw 'Missed stale heartbeat' }
$beat.delivery = 'Notification failed'
if ((Get-DeskHealth $beat $now) -ne 'Notification failed') { throw 'Missed delivery failure' }
if ((Get-DeskHealth $null) -eq 'Active') { throw 'Missing heartbeat' }
$idle = [pscustomobject]@{configured=$false;account='';connecting=$false;google=[pscustomobject]@{configured=$false;connected=$false}}
if (!(Test-DriveUnused $idle @())) { throw 'A desk without a drive is healthy' }
if (Test-DriveUnused $idle @([pscustomobject]@{outcome='offline'})) { throw 'Hid a disconnected drive' }
$idle.configured = $true
if (Test-DriveUnused $idle @()) { throw 'Hid a drive waiting to reconnect' }
$beat.delivery = 'Ready'
$beat.status = 'Running'
if ((Get-DeskHealth $beat $now) -ne 'Active') { throw 'Running desk is healthy' }
$script:sent = @()
function Show-DeskAlert([string]$Message) { $script:sent += $Message }
$failed = Send-BackupAlert @{error='disk full'} $false
$failed = Send-BackupAlert @{error='disk full'} $failed
if (!$failed -or $sent.Count -ne 1 -or $sent[0] -notmatch 'backup failed') { throw 'Expected one backup alert' }
if (Send-BackupAlert @{error=$null} $failed) { throw 'Backup warning did not clear' }
$script:sent = @()
$alerts = 1..10 | ForEach-Object { [pscustomobject]@{id=$_;outcome='shared';acknowledged=$null} }
$cursor = Send-DeskIncidents $alerts 0
if ($cursor -ne 10 -or $sent.Count -ne 1 -or $sent[0] -notmatch 'Sharing') { throw 'Batch failed' }
$cursor = Send-DeskIncidents $alerts $cursor
if ($sent.Count -ne 1) { throw 'Duplicate notification' }
$alerts += [pscustomobject]@{id=11;outcome='offline';acknowledged=123}
$cursor = Send-DeskIncidents $alerts $cursor
if ($sent.Count -ne 1) { throw 'Acknowledgment ignored' }
$alerts += [pscustomobject]@{id=12;outcome='offline';acknowledged=$null}
$alerts += [pscustomobject]@{id=13;outcome='unknown';acknowledged=$null}
$cursor = Send-DeskIncidents $alerts $cursor
if ($cursor -ne 13 -or $sent.Count -ne 2 -or $sent[1] -notmatch 'disconnected.*incomplete') { throw 'Missing issue' }
function New-TestEvent($id,$transition,$outcome,$profile='') {
    $scope = if ($profile) { 'test' } else { 'connection' }
    [pscustomobject]@{id=$id;transition=$transition;outcome=$outcome;profile=$profile;scope=$scope;desk='';supplier=''}
}
$snapshot = @{more=$true;history=@(
    (New-TestEvent 22 Recovered connected)
    (New-TestEvent 21 Recovered private crew)
    (New-TestEvent 20 Recovered private event)
    (New-TestEvent 19 Acknowledged shared event)
    (New-TestEvent 18 Alert shared event)
    (New-TestEvent 17 Alert shared crew)
    (New-TestEvent 16 Alert unknown crew)
    (New-TestEvent 15 Alert offline)
    (New-TestEvent 14 Alert unknown film)
)}
function Get-DeskData($path) {
    if ($path -ne '/api/permissions?changes=1&before=14') { throw 'Wrong cursor' }
    @{more=$false;history=@((New-TestEvent 13 Alert offline))}
}
$short = @(Get-DeskRecoveries $snapshot 13)
if (($short -join ',') -ne 'shared,offline') { throw "Recovery correlation failed $short" }
if (@(Get-DeskRecoveries $snapshot -1).Count -or @(Get-DeskRecoveries $snapshot 22).Count) { throw 'Replayed history' }
if (@(Get-DeskRecoveries $snapshot 17).Count) { throw 'Repeated previously delivered recovery' }
$cursor = Send-DeskIncidents @() $cursor $short
if ($cursor -ne 13 -or $sent.Count -ne 3 -or $sent[2] -notmatch 'resolved.*restored') {throw 'Recovered batch failed'}
$savedDb, $savedRoot = $env:DESK_DB, $env:DESK_DATA_ROOT
try {
    $env:DESK_DB = $null; $env:DESK_DATA_ROOT = $null
    if ((Get-DeskDatabase 'C:\desk') -ne 'C:\desk\desk.sqlite') { throw 'Default database path failed' }
    $env:DESK_DATA_ROOT = 'D:\data'
    if ((Get-DeskDatabase 'C:\desk') -ne 'D:\data\desk\desk.sqlite') { throw 'Data root database path failed' }
    $env:DESK_DB = 'E:\own.sqlite'
    if ((Get-DeskDatabase 'C:\desk') -ne 'E:\own.sqlite') { throw 'DESK_DB did not win over the data root' }
} finally { $env:DESK_DB = $savedDb; $env:DESK_DATA_ROOT = $savedRoot }
$googleAlerts = 1..10 | ForEach-Object { [pscustomobject]@{id=13+$_;outcome='shared';source='Google Drive';acknowledged=$null} }
$next = Send-DeskIncidents $googleAlerts $cursor
if ($next -ne 23 -or $sent.Count -ne 4 -or $sent[-1] -notmatch 'Google Drive sharing') {throw 'Google Drive batch failed'}
$events = @(New-TestEvent 28 'Recovered' 'private' 'film'; New-TestEvent 27 'Alert' 'shared' 'film')
$events[0] | Add-Member NoteProperty source 'Google Drive'
$mixed = @{history=$events;more=$false}
if (@(Get-DeskRecoveries $mixed 23).Count) {throw 'Cross-drive recovery'}
$events[1] | Add-Member NoteProperty source 'Google Drive'
$restored = @(Get-DeskRecoveries $mixed 23)
if ($restored.Count -ne 1 -or $restored[0] -ne 'Google:shared') {throw 'Missing Google recovery'}
[void](Send-DeskIncidents @() $next $restored)
if ($sent[-1] -notmatch 'Google Drive privacy restored') {throw 'Missing Google recovery notice'}
$auth = @([pscustomobject]@{id=30;source='Google Drive';outcome='reauthorize';acknowledged=$null})
$from = Send-DeskIncidents $auth 29
if ($from -ne 30 -or $sent[-1] -notmatch 'Connect Google Drive in Purchasing') {throw 'Missing sign-in instruction'}
$total = $sent.Count
[void](Send-DeskIncidents $auth $from)
if ($sent.Count -ne $total) {throw 'Duplicate sign-in warning'}
[void](Send-DeskIncidents @() $from @('Google:reauthorize'))
if ($sent[-1] -notmatch 'Google Drive authorization restored') {throw 'Missing renewal recovery'}
function Show-DeskAlert { throw 'Blocked' }
try { $cursor = Send-DeskIncidents $alerts 10 } catch { if ($_.Exception.Message -ne 'Blocked') { throw } }
if ($cursor -ne 13) { throw 'Delivery failed' }
Write-Output 'Desktop alert checks passed'

# A linked monitor uses the updated program without creating a second database.
$savePaths = $env:DESK_DB, $env:DESK_DATA_ROOT, $env:DESK_FEED_DIR, $env:DESK_BACKUP_DIR
$testHome = Join-Path ([IO.Path]::GetTempPath()) ('desk-link-' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($testHome)
$sample = Join-Path $testHome 'desk.sqlite'
try {
    $env:DESK_DB = $null; $env:DESK_DATA_ROOT = $null; $env:DESK_FEED_DIR = $null; $env:DESK_BACKUP_DIR = $null
    $linked = [pscustomobject]@{root=$testHome;appRoot=$PSScriptRoot}
    try { Set-DeskLaunchPaths $linked; throw 'Accepted a missing database' }
    catch { if ($_.Exception.Message -notmatch 'Missing linked desk database') { throw } }
    [IO.File]::WriteAllText($sample,'sample')
    if ((Set-DeskLaunchPaths $linked) -ne $PSScriptRoot -or $env:DESK_DB -ne $sample -or
        $env:DESK_FEED_DIR -ne (Join-Path $testHome 'feeds') -or
        $env:DESK_BACKUP_DIR -ne (Join-Path $testHome 'backups')) { throw 'Wrong linked paths' }
    $env:DESK_FEED_DIR = 'D:\custom'
    $env:DESK_BACKUP_DIR = 'E:\custom'
    $null = Set-DeskLaunchPaths $linked
    if ($env:DESK_FEED_DIR -ne 'D:\custom' -or $env:DESK_BACKUP_DIR -ne 'E:\custom') { throw 'Replaced a custom folder' }
} finally {
    $env:DESK_DB, $env:DESK_DATA_ROOT, $env:DESK_FEED_DIR, $env:DESK_BACKUP_DIR = $savePaths
    [IO.File]::Delete($sample)
    [IO.Directory]::Delete($testHome)
}
Write-Output 'Linked desk path checks passed'
