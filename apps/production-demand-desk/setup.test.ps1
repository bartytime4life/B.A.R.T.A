# Installs the desk for the current Windows account, so it only runs on a disposable CI machine.
$ErrorActionPreference = 'Stop'
if (!$env:CI) { throw 'This test replaces the installed desk. It only runs in CI.' }
$url = 'http://127.0.0.1:4387'
$work = Join-Path ([IO.Path]::GetTempPath()) ('desk setup ' + [guid]::NewGuid())
$source = Join-Path $work 'source'
$desk = Join-Path $work 'my desk'
$other = Join-Path $work 'other copy'
$local = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk'
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Production Demand Desk Monitor.lnk'
$menuLink = Join-Path ([Environment]::GetFolderPath('Programs')) 'Production Demand Desk.lnk'
$shell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

function Assert($Condition,[string]$Message) { if (!$Condition) { throw $Message } }
function Invoke-Git { & git -c user.name=test -c user.email=test@example.invalid -c core.autocrlf=false @args; Assert (!$LASTEXITCODE) "git $args" }
function Get-Listener { (Get-NetTCPConnection -LocalPort 4387 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess }
function Get-Scripts($Name) {
    @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like "*ProductionDemandDesk*$Name*" })
}
function Invoke-Setup {
    # An empty line answers the final pause.
    '' | & (Join-Path $desk 'setup.cmd') -NoBrowser | Out-Host
    Assert (Get-Listener) 'Server is not running after setup'
    # Windows PowerShell gives a single CIM object no Count, so keep the array.
    $monitors = @(Get-Scripts 'desktop-monitor.ps1')
    Assert ($monitors.Count -eq 1) "Expected one monitor, found $($monitors.Count)"
}
# Exercise only the optional connector helpers, without a download or a real executable.
& {
    $stagePath = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString('N'))
    $previous = $env:DESK_RCLONE
    $lock = $null
    try {
        $env:DESK_RCLONE = Join-Path $stagePath 'missing.exe'
        . (Join-Path $PSScriptRoot 'Ensure-Dependencies.ps1') 3>$null
        $tries = @{ count = 0 }
        Invoke-DeskFileOperation {
            $tries.count++
            if ($tries.count -eq 1) { throw [IO.IOException]::new('Sharing violation', -2147024864) }
        }
        Assert ($tries.count -eq 2) 'A transient sharing violation should retry once'
        [void][IO.Directory]::CreateDirectory($stagePath)
        $candidate = Join-Path $stagePath 'rclone.exe'
        $lock = [IO.File]::Open($candidate, 'CreateNew', 'Write', 'None')
        $warning = Clear-DeskStage $stagePath 3>&1
        Assert ("$warning" -like '*left temporary files*') 'Persistent locks should warn and allow setup to continue'
        $lock.Dispose()
        Clear-DeskStage $stagePath
        Assert (!(Test-Path -LiteralPath $stagePath)) 'An unlocked staging folder should be removed'
    } finally {
        $env:DESK_RCLONE = $previous
        if ($lock) { $lock.Dispose() }
        if (Test-Path -LiteralPath $stagePath) { Clear-DeskStage $stagePath }
    }
}

try {
    # Behave like a Windows PC that blocks scripts.
    try { Set-ExecutionPolicy Restricted -Scope CurrentUser -Force } catch {}
    Remove-Item Env:PSExecutionPolicyPreference -ErrorAction SilentlyContinue

    New-Item -ItemType Directory $source | Out-Null
    foreach ($file in & git -C $PSScriptRoot ls-files) {
        $target = Join-Path $source $file
        New-Item -ItemType Directory (Split-Path $target) -Force | Out-Null
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) $target
    }
    Invoke-Git -C $source init -q -b main
    Invoke-Git -C $source add -A
    Invoke-Git -C $source commit -q -m first
    Invoke-Git clone -q $source $desk
    Copy-Item $source $other -Recurse

    Invoke-Setup
    Assert (Test-Path -LiteralPath (Join-Path $desk 'desk.sqlite')) 'First install created no database'
    $arguments = (New-Object -ComObject WScript.Shell).CreateShortcut($link).Arguments
    Assert ($arguments -like '*-ExecutionPolicy Bypass*') 'Startup shortcut would be blocked by Windows'
    $config = @{name='Kept';unit='unit';profile='manufacture';stocked=$true;currency='USD';observed=4;threshold=1.5
        strategy='MTO';approved=$false;budget=1000000;rate=6000;forecast=@(0,0,0,0);capacity=@{Shop=1000}
        items=@(@{name='Kit';lead=0;minutes=10;center='Shop';parts=@{}})}
    $body = @{id='kept';version=0;action=@{type='create';config=$config}} | ConvertTo-Json -Depth 8
    $null = Invoke-RestMethod "$url/api/desks" -Method Post -Headers @{Origin=$url} -ContentType 'application/json' -Body $body
    $server = Get-Listener
    $monitor = (Get-Scripts 'desktop-monitor.ps1').ProcessId
    Assert ((Get-Content -Raw -LiteralPath (Join-Path $local 'server.log')) -match 'INFO Production Demand Desk http') 'Server log is missing'
    $beat = Get-Content -Raw -Encoding UTF8 (Join-Path $local 'monitor-status.json') | ConvertFrom-Json
    Assert ($beat.status -eq 'Running') "A desk without a drive reported $($beat.status)"
    Write-Output 'First install passed'

    Set-Content -LiteralPath (Join-Path $source 'update-marker.txt') 'new version'
    Invoke-Git -C $source add -A
    Invoke-Git -C $source commit -q -m second
    Invoke-Setup
    Assert (Test-Path -LiteralPath (Join-Path $desk 'update-marker.txt')) 'Update was not downloaded'
    Assert ((Get-Listener) -ne $server) 'Server was not restarted'
    Assert ((Get-Scripts 'desktop-monitor.ps1').ProcessId -ne $monitor) 'Monitor was not restarted'
    $desks = Invoke-RestMethod "$url/api/desks"
    Assert ($desks.id -contains 'kept') 'Desk data was lost'
    Assert (@(Get-ChildItem (Join-Path $desk 'backups') -Filter '*.sqlite').Count) 'No backup after the update'
    Write-Output 'Update without signing out passed'

    & $shell -NoProfile -STA -ExecutionPolicy Bypass -File (Join-Path $local 'desk-tray.ps1') -SmokeTest | Tee-Object -Variable tray | Out-Host
    Assert (!$LASTEXITCODE) 'Tray window check failed'
    Assert (($tray -join ' ') -match 'Desk running \| no drive connected') 'Tray is red without a drive'
    Write-Output 'Tray window passed'

    . (Join-Path $local 'desktop-monitor.ps1') -FunctionsOnly
    $server = Get-Listener
    $saved = Join-Path $work 'saved backups'
    [Environment]::SetEnvironmentVariable('DESK_BACKUP_DIR',$saved,'User')
    Restart-DeskServer
    Assert ((Get-Listener) -and (Get-Listener) -ne $server) 'Restart kept the old server'
    Assert ((Invoke-RestMethod "$url/api/backups").directory -eq $saved) 'Restart ignored a saved Windows setting'
    Stop-Desk
    Start-Sleep -Seconds 2
    Assert (!(Get-Listener)) 'Quit left the server running'
    Assert (!(Get-Scripts 'desktop-monitor.ps1')) 'Quit left the monitor running'

    $foreign = Join-Path $work 'server.cjs'
    Set-Content -LiteralPath $foreign "require('node:http').createServer((q,r)=>r.end('other')).listen(4387,'127.0.0.1')"
    $program = Start-Process node.exe -WorkingDirectory $work -ArgumentList 'server.cjs' -WindowStyle Hidden -PassThru
    Assert (Wait-Desk { Get-Listener } 15) 'Other program did not start'
    $ErrorActionPreference = 'Continue'
    $message = & $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $desk 'setup.ps1') -NoUpdate -NoBrowser 2>&1 | Out-String
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    Assert ($code -ne 0 -and !$program.HasExited) "Setup stopped another program: $message"
    Stop-Process -Id $program.Id -Force
    Assert (Wait-Desk { !(Get-Listener) } 15) 'Other program did not stop'
    Write-Output 'Other server.cjs left running'

    Assert ((New-Object -ComObject WScript.Shell).CreateShortcut($menuLink).Arguments -like '*desk-open.ps1*') 'Start menu shortcut is missing'
    & $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $local 'desk-open.ps1') -NoBrowser
    Assert (!$LASTEXITCODE -and (Test-DeskServer)) 'Start menu shortcut did not start the server'
    Assert (Wait-Desk { @(Get-Scripts 'desktop-monitor.ps1').Count -eq 1 } 15) 'Start menu shortcut did not start the monitor'
    $desks = Invoke-RestMethod "$url/api/desks"
    Assert ($desks.id -contains 'kept') 'Desk data was lost after quitting'
    Write-Output 'Restart, quit and reopen passed'

    $body = @{command='create';name='Pat';password='correct horse battery'} | ConvertTo-Json
    $null = Invoke-RestMethod "$url/api/accounts" -Method Post -Headers @{Origin=$url} -ContentType 'application/json' -Body $body
    $blocked = $false
    try { $null = Get-DeskData '/api/desks' } catch { $blocked = $true }
    Assert $blocked 'The desk opened without signing in'
    Assert ((Get-DeskData '/api/sharing').privateOnly) 'The monitor lost access after sign-in was turned on'
    Restart-DeskServer
    Assert (Test-DeskServer) 'The desk was not recognized after a restart with sign-in on'
    Assert ($null -ne (Get-DeskData '/api/backups').enabled) 'The monitor did not pick up the new key'
    # The monitor checks every 15 seconds. Its own check must pass with sign-in on before the tray can show it.
    $since = [DateTimeOffset]::UtcNow
    $checked = Wait-Desk {
        $script:beat = Get-Content -Raw -Encoding UTF8 -LiteralPath $stateFile | ConvertFrom-Json
        $beat.status -eq 'Running' -and [DateTimeOffset]::Parse($beat.checked) -gt $since
    } 45
    Assert $checked "The monitor did not pass a check with sign-in on: $($beat.status)"
    & $shell -NoProfile -STA -ExecutionPolicy Bypass -File (Join-Path $local 'desk-tray.ps1') -SmokeTest | Tee-Object -Variable tray | Out-Host
    Assert (!$LASTEXITCODE) 'Tray window check failed with sign-in on'
    Assert (($tray -join ' ') -match 'Desk running \| no drive connected') 'Tray is red with sign-in on'
    Write-Output 'Tray and monitor with sign-in on passed'

    $server = Get-Listener
    $ErrorActionPreference = 'Continue'
    $message = & $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $other 'setup.ps1') -NoUpdate -NoBrowser 2>&1 | Out-String
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    Assert ($code -ne 0 -and ($message -replace '\s+',' ') -match 'Your desk data is in') "Empty copy replaced a desk with data: $message"
    Assert ((Get-Listener) -eq $server) 'Refused setup still stopped the desk'
    Write-Output 'Empty copy refused, running desk untouched'

    # Uninstalling keeps the records, and setup brings them back.
    function Get-Kept {
        $null = Invoke-RestMethod "$url/api/session" -Method Post -Headers @{Origin=$url} -ContentType 'application/json' -Body (
            @{name='Pat';password='correct horse battery'} | ConvertTo-Json) -SessionVariable signedIn
        @(Invoke-RestMethod "$url/api/desks" -WebSession $signedIn).id -contains 'kept'
    }
    $toastKey = 'HKCU:\Software\Classes\AppUserModelId\ProductionDemandDesk.Monitor'
    $answer = 'n','' | & (Join-Path $desk 'uninstall.cmd') | Out-String
    Assert ($answer -match 'Nothing was changed' -and (Get-Listener) -eq $server) "Declining still removed the desk: $answer"
    $answer = '' | & (Join-Path $desk 'uninstall.cmd') -Yes | Out-String
    Write-Output $answer
    Assert (($answer -replace '\s+',' ') -match 'removed from this Windows account') 'Uninstall did not finish'
    Start-Sleep -Seconds 2
    Assert (!(Get-Listener)) 'Uninstall left the server running'
    Assert (!(Get-Scripts 'desktop-monitor.ps1') -and !(Get-Scripts 'desk-tray.ps1')) 'Uninstall left the monitor running'
    Assert (!(Test-Path -LiteralPath $link) -and !(Test-Path -LiteralPath $menuLink) -and !(Test-Path $toastKey)) 'Uninstall left a shortcut or its notification name'
    Assert (!(Test-Path -LiteralPath (Join-Path $local 'desktop-monitor.ps1')) -and !(Test-Path -LiteralPath (Join-Path $local 'desk.key'))) 'Uninstall left the monitor files'
    Assert (Test-Path -LiteralPath (Join-Path $desk 'desk.sqlite')) 'Uninstall removed the records'
    Assert (@(Get-ChildItem $saved -Filter '*.sqlite').Count) 'Uninstall removed the backups'
    Invoke-Setup
    Assert (Get-Kept) 'Setup after an uninstall lost the records'
    New-Item -ItemType Directory (Join-Path $local 'Exports') -Force | Out-Null
    Set-Content -LiteralPath (Join-Path $local 'Exports\history.csv') 'kept'
    '' | & (Join-Path $desk 'uninstall.cmd') -Yes -RemoveSettings | Out-Host
    Assert ((@(Get-ChildItem -LiteralPath $local -Force).Name -join ',') -eq 'Exports') 'Removing settings left files, or deleted an export'
    Assert (Test-Path -LiteralPath (Join-Path $desk 'desk.sqlite')) 'Removing settings removed the records'
    Write-Output 'Uninstall kept the records, and setup restored the desk'
} finally {
    [Environment]::SetEnvironmentVariable('DESK_BACKUP_DIR',$null,'User')
    Get-Scripts 'desktop-monitor.ps1' | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
    Get-Scripts 'desk-tray.ps1' | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
    $listener = Get-Listener
    if ($listener) { Stop-Process -Id $listener -Force }
    Remove-Item -LiteralPath $link,$menuLink -ErrorAction SilentlyContinue
    try { Set-ExecutionPolicy Undefined -Scope CurrentUser -Force } catch {}
}
