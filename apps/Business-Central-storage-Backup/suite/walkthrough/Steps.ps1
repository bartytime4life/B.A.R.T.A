# One step of the published guides, done by the signed-in user. Run.ps1 starts it.
param([string]$Step, [string]$Release)
$ErrorActionPreference = 'Stop'
$env:PSExecutionPolicyPreference = $null  # Programs started from here must meet the PC's own script policy.
$walk = 'C:\Walk'
$log = "$walk\$Step.log"
$root = "$env:LOCALAPPDATA\Programs\Business Suite"
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Business Suite'
$store = "$env:USERPROFILE\Central Storage Backups"
$purchasing = 'http://127.0.0.1:4320'
$login = @{ login = 'pat'; password = 'practice only 2026' }  # Made-up company on a machine that is thrown away.
$central = 'https://github.com/bartytime4life/B.A.R.T.A/releases'

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Desktop {
    delegate bool Each(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr a, IntPtr b);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, IntPtr extra);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int x, int y, uint data, IntPtr extra);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr window, ref Spot spot);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window, out Area area);
    [StructLayout(LayoutKind.Sequential)] public struct Spot { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] public struct Area { public int Left, Top, Right, Bottom; }
    public static Dictionary<IntPtr, string> Windows() {
        var found = new Dictionary<IntPtr, string>();
        EnumWindows((window, data) => {
            var text = new StringBuilder(300);
            if (IsWindowVisible(window) && GetWindowText(window, text, 300) > 0) found[window] = text.ToString();
            return true;
        }, IntPtr.Zero);
        return found;
    }
}
'@

function Say($text) { Add-Content -LiteralPath $log -Value $text -Encoding UTF8 }
function Check($what, [scriptblock]$test) {
    try { $answer = & $test; $error1 = '' } catch { $answer = $false; $error1 = "  ($($_.Exception.Message))" }
    Say ($(if ($answer) { 'ok    ' } else { 'FAIL  ' }) + $what + $error1)
}
function Wait-For([scriptblock]$test, $seconds = 60) {
    $until = (Get-Date).AddSeconds($seconds)
    do {
        try { if (& $test) { return $true } } catch { }
        Start-Sleep 1
    } while ((Get-Date) -lt $until)
    $false
}
function Save-Picture($name) {
    try {
        $size = [Windows.Forms.SystemInformation]::VirtualScreen
        $picture = [Drawing.Bitmap]::new($size.Width, $size.Height)
        $canvas = [Drawing.Graphics]::FromImage($picture)
        $canvas.CopyFromScreen($size.Location, [Drawing.Point]::Empty, $size.Size)
        $picture.Save("$walk\$name.png")
    } catch { Say "No picture of $name : $($_.Exception.Message)" }
}
function Find-Window($title) {
    foreach ($item in [Desktop]::Windows().GetEnumerator()) { if ($item.Value -like $title) { return $item.Key } }
}
function Close-It($window) {
    if (!$window) { return $false }
    [void][Desktop]::PostMessage($window, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
    Wait-For { ![Desktop]::Windows().ContainsKey($window) } 20
}
function Close-Window($title) { Close-It (Find-Window $title) }
function Open-It($file) {
    # Black windows started from a file all have the same title, so remember which one is new.
    $old = [Desktop]::Windows()
    explorer.exe $file
    $script:opened = $null
    [void](Wait-For { $script:opened = [Desktop]::Windows().GetEnumerator() | Where-Object { !$old.ContainsKey($_.Key) -and $_.Value -match 'cmd|powershell' } | Select-Object -First 1 -ExpandProperty Key; $script:opened } 20)
    $script:opened
}
function Show-It($window) {
    # Windows lets a program bring another window forward only right after a key press.
    [Desktop]::keybd_event(0x12, 0, 0, [IntPtr]::Zero); [Desktop]::keybd_event(0x12, 0, 2, [IntPtr]::Zero)
    [void][Desktop]::SetForegroundWindow($window)
    Start-Sleep 1
}
function Show-Window($title) { Show-It (Find-Window $title) }
function Open-Shortcut($name) { explorer.exe "$menu\$name.lnk" }
function Test-Port($port) { [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }
function Get-AppPorts {
    $programs = @(Get-Process node, python -ErrorAction SilentlyContinue).Id
    @(Get-NetTCPConnection -State Listen | Where-Object OwningProcess -in $programs | ForEach-Object LocalPort | Sort-Object -Unique)
}
function Get-Status { Get-Content "$store\status.json" -Raw -Encoding UTF8 | ConvertFrom-Json }
function Get-Archives { @(Get-ChildItem "$store\Central-*.zip" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime) }
function Say-State {
    Say ('Windows: ' + ([Desktop]::Windows().Values -join ' | '))
    Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'Business Suite|ProductionDemandDesk|CentralStorage|Business Central' -and $_.ProcessId -ne $PID } |
        ForEach-Object { Say "Running: $($_.ProcessId) $($_.CommandLine)" }
    Get-ScheduledTask -TaskPath '\' -ErrorAction SilentlyContinue | Where-Object TaskName -match 'Central|Suite' |
        ForEach-Object { $i = $_ | Get-ScheduledTaskInfo; Say "Task: $($_.TaskName) $($_.State), last $($i.LastRunTime) result $($i.LastTaskResult)" }
    if (Test-Path "$store\status.json") { Say ('Backup: ' + (Get-Status | ConvertTo-Json -Depth 4 -Compress)) }
    if (Test-Path "$root\Updates\status.txt") { Say ("Updates:`r`n" + (Get-Content "$root\Updates\status.txt" -Raw)) }
}
function Show-Profile($name) {
    # Two levels are enough to see what a program leaves behind.
    $list = foreach ($folder in $env:USERPROFILE, $env:LOCALAPPDATA, $env:APPDATA, "$env:LOCALAPPDATA\Programs", [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Startup')) {
        Get-ChildItem $folder -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
    }
    $list += [Environment]::GetEnvironmentVariables('User').Keys | ForEach-Object { "Setting $_" }
    $list += Get-ChildItem HKCU:\Software, HKCU:\Software\Classes\AppUserModelId -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }
    $list += Get-ScheduledTask -TaskPath '\' -ErrorAction SilentlyContinue | Where-Object TaskName -notlike 'Walk*' | ForEach-Object { "Task $($_.TaskName)" }
    $list | Sort-Object -Unique | Set-Content "$walk\profile-$name.txt" -Encoding UTF8
}

function Show-Left {
    Show-Profile 'after'
    Say 'Left behind:'
    Compare-Object (Get-Content "$walk\profile-before.txt") (Get-Content "$walk\profile-after.txt") |
        Where-Object SideIndicator -eq '=>' | ForEach-Object { Say "  $($_.InputObject)" }
}
function Get-Python { (Get-ScheduledTask 'Central Storage Backup').Actions[0].Execute }

function Invoke-Backup {
    # The button in the panel, pressed with the mouse as a person would.
    # Every app that starts asks for a backup too. Let those finish first.
    [void](Wait-For { (Get-ScheduledTask 'Central Storage Backup').State -eq 'Ready' } 240)
    $before = (Get-Archives).Count
    Open-Shortcut 'Central Storage Backup'
    Check 'Central Storage Backup opens from the Start menu' { Wait-For { Find-Window 'Central Storage Backup' } 90 }
    # The console that starts it has the same title for a moment.
    Start-Sleep 12
    $window = Find-Window 'Central Storage Backup'
    Show-Window 'Central Storage Backup'
    $area = New-Object Desktop+Area
    [void][Desktop]::GetClientRect($window, [ref]$area)
    $spot = New-Object Desktop+Spot
    $spot.X = $area.Right - 80; $spot.Y = 75
    [void][Desktop]::ClientToScreen($window, [ref]$spot)
    Save-Picture "$Step-panel"
    [void][Desktop]::SetCursorPos($spot.X, $spot.Y)
    [Desktop]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero)
    [Desktop]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero)
    Check 'Back up now makes a new archive' { Wait-For { (Get-Archives).Count -gt $before -and (Get-Status).result -ne 'Running' } 240 }
    Start-Sleep 4
    Save-Picture "$Step-backed-up"
    Check 'The panel says Local backup verified' { Wait-For { (Get-Status).result -eq 'Local backup verified' } 30 }
    Say ('Result: ' + (Get-Status).result)
    Check 'The panel closes' { Close-Window 'Central Storage Backup' }
}

function Read-Window($window) {
    # The text of a black window, as a screen reader gets it.
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    if (!$window) { return '' }
    $has = [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::IsTextPatternAvailableProperty, $true)
    $parts = [Windows.Automation.AutomationElement]::FromHandle($window).FindAll('Subtree', $has)
    ($parts | ForEach-Object { $_.GetCurrentPattern([Windows.Automation.TextPattern]::Pattern).DocumentRange.GetText(-1) }) -join "`n"
}

function Send-Setup($folder, [switch]$fromDraft) {
    $before = @([Desktop]::Windows().Keys)
    if ($fromDraft) {
        # The commands from "Publish a release" in suite/README.md, typed in the folder with both files.
        foreach ($file in Get-ChildItem $folder -File) { Set-Content $file.FullName -Stream Zone.Identifier "[ZoneTransfer]`r`nZoneId=3" }
        $command = 'Unblock-File .\BusinessSuiteSetup.ps1; powershell -ExecutionPolicy RemoteSigned -File .\BusinessSuiteSetup.ps1 -Package .\BusinessSuiteUpdate.zip'
        Start-Process conhost.exe -WorkingDirectory $folder "powershell.exe -NoProfile -Command `"$command`""
    } elseif (Test-Path "$folder\BusinessSuiteSetup.exe") {
        # Releases before 24 December 2026 had a program instead of a script.
        Set-Content "$walk\setup.cmd" "@title Setup window`r`n@`"$folder\BusinessSuiteSetup.exe`""
        explorer.exe "$walk\setup.cmd"
    } else {
        # Mark it as a browser would, then use the right-click menu.
        Set-Content "$folder\BusinessSuiteSetup.ps1" -Stream Zone.Identifier "[ZoneTransfer]`r`nZoneId=3"
        # The menu waits until the script has started, so choose it from a program of its own.
        Set-Content "$walk\menu.ps1" @'
param($folder)
$file = (New-Object -ComObject Shell.Application).Namespace($folder).ParseName('BusinessSuiteSetup.ps1')
($file.Verbs() | Where-Object { $_.Name -replace '&' -eq 'Run with PowerShell' }).DoIt()
Start-Sleep 30
'@
        # Its own window has to be visible, or the question from Windows is hidden too.
        Start-Process conhost.exe "powershell.exe -NoProfile -ExecutionPolicy Bypass -File $walk\menu.ps1 `"$folder`""
        Check 'Run with PowerShell in the right-click menu opens something' {
            Wait-For { $script:fresh = @([Desktop]::Windows().GetEnumerator() | Where-Object { $_.Key -notin $before }); $script:fresh.Count } 60 }
        # Windows asks before it runs a downloaded file. Press Open, as the guide says.
        $asked = Wait-For { $script:warning = Find-Window 'Open File - Security Warning'; $script:warning } 90
        Check 'Windows asks whether to open the file' { $asked }
        if ($asked) {
            Save-Picture "$Step-asks"
            Show-It $script:warning
            [Windows.Forms.SendKeys]::SendWait('%o')
            Check 'Open closes the question' { Wait-For { ![Desktop]::Windows().ContainsKey($script:warning) } 20 }
        }
    }
    $script:done = $null
    $ended = Wait-For {
        $script:done = [Desktop]::Windows().Keys | Where-Object { $_ -notin $before -and (Read-Window $_) -match 'Press Enter to close' } | Select-Object -First 1
        $script:done } 420
    Check 'The installer finishes and waits for Enter' { $ended }
    Save-Picture "$Step-setup"
    if (!$ended) { [Desktop]::Windows().GetEnumerator() | ForEach-Object { Say "[$($_.Value)]`r`n$(Read-Window $_.Key)" }; Say-State; throw 'The installer did not finish.' }
    $text = Read-Window $script:done
    Say $text
    Show-It $script:done
    [Windows.Forms.SendKeys]::SendWait('{ENTER}')
    Check 'Enter closes its window' { Wait-For { ![Desktop]::Windows().ContainsKey($script:done) } 20 }
    if ($text -notmatch 'are ready') { throw 'Nothing was installed.' }
}

function Get-File($from, $to) {
    curl.exe --silent --show-error --fail --location --retry 4 --retry-all-errors --output $to $from
    if ($LASTEXITCODE) { throw "$from could not be downloaded." }
}

function Get-Suite($folder, $which) {
    [void](New-Item -ItemType Directory $folder -Force)
    $from = if ($which -in 'latest','upgrade') { "$central/latest/download" } else { "$central/download/$which" }
    Get-File "$from/SHA256SUMS.txt" "$folder\SHA256SUMS.txt"
    $setup = [regex]::Match((Get-Content "$folder\SHA256SUMS.txt" -Raw), 'BusinessSuiteSetup\.\w+').Value
    Remove-Item "$folder\BusinessSuiteSetup.*"
    Get-File "$from/$setup" "$folder\$setup"
    Check 'The checksum matches the release page' {
        $hash = (Get-FileHash "$folder\$setup").Hash
        [bool](Select-String "$folder\SHA256SUMS.txt" -Pattern "$hash\s+\*?$setup")
    }
}

function Connect-Purchasing {
    $script:web = $null
    $null = Invoke-RestMethod "$purchasing/api/login" -Method Post -Body ($login | ConvertTo-Json) -ContentType 'application/json' -Headers @{ Origin = $purchasing } -SessionVariable web
    $script:web = $web
}

function Step-Before {
    Say "User: $(whoami), administrator: $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators'))"
    Say "Windows: $((Get-CimInstance Win32_OperatingSystem).Caption) $env:PROCESSOR_ARCHITECTURE"
    Say "Script policy: $(powershell.exe -NoProfile -Command 'Get-ExecutionPolicy')"
    Check 'Node.js is not installed' { !(Get-Command node -ErrorAction SilentlyContinue) }
    Check 'Python is not installed' { !(Get-Command python -ErrorAction SilentlyContinue | Where-Object Source -notlike '*WindowsApps*') }
    Say "Account control: $((Get-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System).EnableLUA)"
    Show-Profile 'before'
    Save-Picture 'Before'
}

function Step-Install {
    Get-Suite "$env:USERPROFILE\Downloads" $Release
    Send-Setup "$env:USERPROFILE\Downloads"
    Check 'The programs are in the described folder' { Test-Path "$root\Purchasing Manager\server.mjs" }
    Say ('Start menu: ' + ((Get-ChildItem $menu).BaseName -join ', '))
    Check 'Node.js and Python are private copies' {
        (Get-ChildItem "$env:LOCALAPPDATA\CentralStorage\Node\node-*\node.exe") -and (Get-ChildItem "$env:LOCALAPPDATA\Business Central Storage Backup\Runtime\python-*\python.exe") }
    Check 'Two scheduled tasks' { @(Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -match '^(Central Storage Backup$|Business Suite Updates)').Count -eq 2 }
    Check 'A folder for the backups' { Test-Path $store }
    Say-State
}

function Step-BackupBeforeOpening {
    Check 'No app has been opened' { !(Test-Path "$root\Purchasing Manager\purchasing.sqlite") }
    Invoke-Backup
    Say-State
}

function Step-OpenPurchasing {
    $before = (Get-Archives).Count
    Open-Shortcut 'Purchasing Manager'
    Check 'Purchasing Manager answers at 127.0.0.1:4320' { Wait-For { (Invoke-RestMethod "$purchasing/api/session").setup } 60 }
    Start-Sleep 20
    Save-Picture 'OpenPurchasing'
    Check 'Its black window is open' { Find-Window '*Purchasing Manager*' }
    Check 'The browser opened' { Get-Process msedge, chrome, firefox, iexplore -ErrorAction SilentlyContinue }
    Check 'Only this PC can reach it' { !(Get-NetTCPConnection -LocalPort 4320 -State Listen | Where-Object LocalAddress -ne '127.0.0.1') }
    Check 'Starting it made a backup' { Wait-For { (Get-Archives).Count -gt $before } 180 }
    $setup = @{ name = 'Pat Moore'; company = 'Practice Cycles'; mode = 'empty'; solo = $true } + $login
    Say ('Setup: ' + (Invoke-RestMethod "$purchasing/api/setup" -Method Post -Body ($setup | ConvertTo-Json) -ContentType 'application/json' -Headers @{ Origin = $purchasing } | ConvertTo-Json -Depth 3 -Compress))
    Check 'Closing the black window stops the app' { (Close-Window '*Purchasing Manager') -and (Wait-For { !(Test-Port 4320) } 20) }
    Open-Shortcut 'Purchasing Manager'
    Check 'It starts again and the records stayed' { Wait-For { !(Invoke-RestMethod "$purchasing/api/session").setup } 60 }
    Check 'The login still works' { Connect-Purchasing; $true }
    Say-State
}

function Step-Update {
    Check 'The PC updates by itself' { Wait-For { (Get-Content "$root\Updates\status.txt" -Raw) -match 'updated [a-f0-9]{10}|All enrolled apps current' } 1200 }
    Start-Sleep 45
    Save-Picture 'Update'
    Check 'Nothing was deferred' { (Get-Content "$root\Updates\status.txt" -Raw) -notmatch 'deferred' }
    Check 'The open app runs on after the update' { Wait-For { !(Invoke-RestMethod "$purchasing/api/session").setup } 60 }
    Check 'The records stayed' { Connect-Purchasing; $true }
    Say "Purchasing window: $(Find-Window '*Purchasing Manager')"
    Say-State
}

function Step-OpenEverything($skip) {
    foreach ($link in Get-ChildItem $menu -Filter *.lnk) {
        if ($link.BaseName -in 'Central Storage Backup','Connect the apps') { continue }
        if ($link.BaseName -eq 'Purchasing Manager' -and (Test-Port 4320)) { continue }
        if ($link.BaseName -eq $skip) { continue }
        $before = Get-AppPorts
        Open-Shortcut $link.BaseName
        if ($link.BaseName -eq 'Maintenance') {
            # It asks for a name and a password in its window.
            [void](Wait-For { (Read-Window (Find-Window '*Maintenance')) -match 'User name' } 40)
            Save-Picture 'Maintenance-asks'
            Show-Window '*Maintenance'
            [Windows.Forms.SendKeys]::SendWait('pat{ENTER}')
            Start-Sleep 2
            [Windows.Forms.SendKeys]::SendWait("$($login.password){ENTER}")
        }
        [void](Wait-For { Get-AppPorts | Where-Object { $_ -notin $before } } 45)
        Start-Sleep 8
        $new = Get-AppPorts | Where-Object { $_ -notin $before }
        if (Find-Window "*$($link.BaseName)") { Show-Window "*$($link.BaseName)" }
        Save-Picture "Open-$($link.BaseName -replace '\W','')"
        Check "$($link.BaseName) opens, at port $($new -join ', ')" { $new }
    }
    Check 'The backups that the apps asked for are finished' { Wait-For { (Get-ScheduledTask 'Central Storage Backup').State -eq 'Ready' } 400 }
    Say-State
}

function Step-RemoveOne {
    # "Remove only Purchasing Manager", then the installer again to bring it back.
    $program = "$root\Purchasing Manager"
    Invoke-Backup
    $all = (Get-Status).projects.Count
    [void](Close-Window '*Purchasing Manager')
    Check 'Purchasing Manager is closed' { Wait-For { !(Test-Port 4320) } 20 }
    [void](New-Item -ItemType Directory "$walk\one" -Force)
    Copy-Item "$program\purchasing.sqlite*" "$walk\one"
    Remove-Item "$menu\Purchasing Manager.lnk"
    Check 'Its folder can be deleted' { Remove-Item $program -Recurse -Force; !(Test-Path $program) }
    Start-Process (Get-Python) -ArgumentList "`"$root\Central-storage-backup\live.py`" run" -Wait -WindowStyle Hidden
    Check 'Without telling the backup, it stops and names the app' { (Get-Status).result -match 'missing.*Purchasing' }
    Say "apps.json: $(Get-Content "$store\apps.json" -Raw -ErrorAction SilentlyContinue)"
    Rename-Item "$store\status.json" 'status-old.json'
    Invoke-Backup
    Check 'The other apps are still backed up' { (Get-Status).projects.Count -eq $all - 1 }
    Start-ScheduledTask -TaskName (Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -like 'Business Suite Updates*').TaskName
    Start-Sleep 40
    Say-State
    Send-Setup "$env:USERPROFILE\Downloads"
    Check 'The installer brings the app back' { (Test-Path "$program\server.mjs") -and (Test-Path "$menu\Purchasing Manager.lnk") }
    Copy-Item "$walk\one\purchasing.sqlite*" $program
    Open-Shortcut 'Purchasing Manager'
    Check 'With its records it opens as before' { Wait-For { !(Invoke-RestMethod "$purchasing/api/session").setup } 60 }
}

function Step-SingleApp {
    # "Install just this app", the sample company, and "Remove a single-app installation".
    $zip = "$env:USERPROFILE\Downloads\B.A.R.T.A-main.zip"
    Get-File 'https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip' $zip
    $parent = 'C:\Purchasing Manager'
    Expand-Archive $zip 'C:\Walk\source'
    $folder = "$parent\purchasing-manager-main"
    [void](New-Item -ItemType Directory $parent -Force)
    Move-Item 'C:\Walk\source\B.A.R.T.A-main\apps\purchasing-manager' $folder
    Show-Profile 'before'
    $window = Open-It "$folder\Demo.cmd"
    Check 'The sample company opens at 127.0.0.1:4321' { Wait-For { (Invoke-RestMethod 'http://127.0.0.1:4321/api/session').tour } 180 }
    Start-Sleep 10
    Save-Picture 'SingleApp-sample'
    Say-State
    Check 'Closing its window ends it' { (Close-It $window) -and (Wait-For { !(Test-Port 4321) } 20) }
    explorer.exe "$folder\Install.cmd"
    Check 'Install.cmd sets up the daily backup' { Wait-For { Get-ScheduledTask 'Central Storage Backup' -ErrorAction Stop } 400 }
    Check 'Central Storage Backup is in the folder beside it' { Test-Path "$parent\Business-Central-storage-Backup\live.py" }
    Save-Picture 'SingleApp-install'
    Start-Sleep 20
    $window = Open-It "$folder\Launch.cmd"
    Check 'Launch.cmd opens the app' { Wait-For { (Invoke-RestMethod "$purchasing/api/session").setup } 60 }
    Check 'Starting it made a backup' { Wait-For { (Get-Archives).Count -and (Get-Status).result -eq 'Local backup verified' } 240 }
    Check 'The records are in its folder' { Test-Path "$folder\purchasing.sqlite" }
    Say-State
    Check 'Closing its window ends it' { (Close-It $window) -and (Wait-For { !(Test-Port 4320) } 20) }
    Check 'Everything it added can be deleted' {
        Remove-Item $folder, "$parent\Business-Central-storage-Backup", "$env:LOCALAPPDATA\CentralStorage", "$env:LOCALAPPDATA\Business Central Storage Backup" -Recurse -Force
        Get-ScheduledTask 'Central Storage Backup' | Unregister-ScheduledTask -Confirm:$false; $true }
    Show-Left
}

function Step-UninstallFirstHalf {
    Invoke-Backup
    [void](New-Item -ItemType Directory 'C:\Walk\usb' -Force)
    Copy-Item (Get-Archives)[-1].FullName 'C:\Walk\usb'
    # 1. Close everything.
    foreach ($name in (Get-ChildItem $menu -Filter *.lnk).BaseName) { if (Find-Window "*$name") { Say "Closing $name : $(Close-Window "*$name")" } }
    Say-State
    Save-Picture 'Uninstall-closed'
    # 2. The desk's own uninstaller, answering y.
    $output = "$walk\desk-uninstall.txt"
    Start-Process cmd.exe -WorkingDirectory "$root\Production-demand-desk" -ArgumentList "/c (echo y& echo.) | uninstall.cmd > `"$output`" 2>&1" -Wait -WindowStyle Minimized
    Say (Get-Content $output -Raw)
    Check 'The desk uninstaller finished' { (Get-Content $output -Raw) -match 'is removed from this Windows account' }
    # 3. The tasks.
    Get-ScheduledTask -TaskPath '\' | Where-Object { $_.TaskName -eq 'Central Storage Backup' -or $_.TaskName -like 'Business Suite Updates*' } | Unregister-ScheduledTask -Confirm:$false
    Check 'An ordinary user can delete both tasks' { !(Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -match 'Central Storage|Business Suite') }
    Say-State
}

function Step-UninstallSecondHalf {
    Say-State
    Check 'Nothing of the suite runs after signing in again' {
        !(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'Business Suite|ProductionDemandDesk' -and $_.ProcessId -ne $PID }) }
    Check '5. The shortcuts can be deleted' { Remove-Item $menu -Recurse -Force; $true }
    Check '6. The programs can be deleted' { Remove-Item $root -Recurse -Force; !(Test-Path $root) }
    foreach ($name in 'ProductionDemandDesk','CentralStorage','Business Central Storage Backup') {
        Say "$name has: $((Get-ChildItem "$env:LOCALAPPDATA\$name" -ErrorAction SilentlyContinue).Name -join ', ')"
        Check "7. $name can be deleted" { Remove-Item "$env:LOCALAPPDATA\$name" -Recurse -Force; $true }
    }
    foreach ($name in 'ProductionDemandDesk.Monitor','BusinessSuite.CentralStorageBackup') { Remove-Item "HKCU:\Software\Classes\AppUserModelId\$name" -ErrorAction SilentlyContinue }
    Show-Left
    Check 'The backups are still there' { (Get-Archives).Count -gt 0 }
}

function Step-ComeBack {
    Get-Suite "$env:USERPROFILE\Downloads" 'latest'
    Send-Setup "$env:USERPROFILE\Downloads"
    $archive = Get-ChildItem C:\Walk\usb\Central-*.zip
    Expand-Archive $archive.FullName C:\Walk\opened
    $projects = 'C:\Walk\opened\data\projects'
    $records = "$projects\Purchasing Manager\purchasing.sqlite"
    Check 'The archive holds the records where the guide says' { Test-Path $records }
    # The backup insists on the records of every app, so all of them go back.
    Copy-Item $records "$root\Purchasing Manager"
    Copy-Item "$projects\Production-demand-desk\desk.sqlite" "$root\Production-demand-desk"
    Copy-Item "$projects\Shipping & Receiving\shipping.sqlite" "$root\Shipping & Receiving"
    Copy-Item "$projects\Accounting\data" "$root\Accounting" -Recurse -Force
    # The published release can be older than the backup program in this checkout.
    Copy-Item "$walk\live.py" "$root\Central-storage-backup"
    Open-Shortcut 'Purchasing Manager'
    Check 'The app opens with the restored company' { Wait-For { !(Invoke-RestMethod "$purchasing/api/session").setup } 60 }
    Check 'The old login works' { Connect-Purchasing; $true }
    Invoke-Backup
    Say-State
}

# The steps below try a release that isn't published yet. Run.ps1 has put its files in C:\Walk\draft.

function Stop-Updates {
    $task = Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -like 'Business Suite Updates*'
    [void](Wait-For { ($task | Get-ScheduledTask).State -eq 'Ready' } 300)
    Check 'An ordinary user can disable the updates' { ($task | Disable-ScheduledTask).State -eq 'Disabled' }
}

function Use-Records {
    & (Get-Python) -E -s "$walk\records.py" @args 2>&1 | ForEach-Object { Say "$_" }
}

function Step-InstallDraft {
    Send-Setup "$walk\draft" -fromDraft
    Stop-Updates
    Check 'The updater has not put the published release back' { (Get-Content "$root\Updates\status.txt" -Raw) -match 'Waiting for first' }
    Say ('Start menu: ' + ((Get-ChildItem $menu).BaseName -join ', '))
    Say-State
}

function Step-OpenPublished {
    # Up to Build 50, Maintenance asks for a password in a way that fails in Windows Terminal: "Get-Credential : Access is denied".
    Step-OpenEverything 'Maintenance'
    $env:CMMS_USERS = $login.login | ForEach-Object { @{ $_ = $login.password } | ConvertTo-Json -Compress }
    Start-Process "$root\Maintenance\Launch.cmd" -WorkingDirectory "$root\Maintenance"
    $env:CMMS_USERS = $null
    Check 'Maintenance opens with an account from its setting' { Wait-For { Test-Port 4388 } 60 }
}

function Step-AddRecords { Use-Records add; Say-State }
function Step-AddOldRecords {
    # Build 50 doesn't have the last three apps.
    Use-Records add 'Sales' 'Purchasing Manager' 'Shipping & Receiving' 'Workflow' 'Accounting' 'Production Demand Desk' 'Maintenance' 'Compliance & Safety' 'Continuing Education & Training'
    Say-State
}
function Step-CheckOldRecords {
    Use-Records check 'Sales' 'Purchasing Manager' 'Shipping & Receiving' 'Workflow' 'Accounting' 'Production Demand Desk' 'Maintenance' 'Compliance & Safety' 'Continuing Education & Training'
}
function Step-AddNewRecords { Use-Records add 'Payroll' 'Employee Portal' 'Product Support' }
function Step-CheckRecovered { Use-Records check; Invoke-Backup; Say-State }

function Step-ApplyDraft {
    # What a PC does after the draft is published: its own updater, given the draft instead of the latest release.
    Stop-Updates
    $release = Get-Content "$walk\draft\release.json" -Raw | ConvertFrom-Json
    & (Get-Python) -E -s "$walk\apply_draft.py" "$root\Updates" "$walk\draft\BusinessSuiteUpdate.zip" $release.id $release.tag 2>&1 | ForEach-Object { Say "$_" }
    $status = Get-Content "$root\Updates\status.txt" -Raw
    Check 'Every installed app was updated' { ([regex]::Matches($status, ': updated [a-f0-9]{10}')).Count -eq 11 }
    Check 'Nothing was deferred' { $status -notmatch 'deferred' }
    Say-State
}

function Step-AddNewApps {
    # A launcher that was open during the update can go on at the wrong line of its new version and open Notepad.
    if (Get-Process notepad -ErrorAction SilentlyContinue) { Say 'Notepad was open after the update.'; Stop-Process -Name notepad -Force }
    # Setup refuses to go on while the updates are disabled.
    Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -like 'Business Suite Updates*' | Enable-ScheduledTask | Out-Null
    Send-Setup "$walk\draft" -fromDraft
    foreach ($name in 'Payroll','Employee Portal','Product Support') { Check "$name is in the Start menu" { Test-Path "$menu\$name.lnk" } }
    Stop-Updates
    Say-State
}

function Close-Everything {
    foreach ($name in (Get-ChildItem $menu -Filter *.lnk).BaseName) { if (Find-Window "*$name") { Say "Closing $name : $(Close-Window "*$name")" } }
    # Quit in the desk's tray menu asks a question, so stop its programs instead.
    Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'desktop-monitor\.ps1|desk-tray\.ps1|desk-open\.ps1' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    # An app that restarted itself for an update runs without a window, as docs/updates.md says.
    Start-Sleep 3
    foreach ($port in Get-AppPorts) {
        Say "Stopping what runs without a window at port $port"
        Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
    }
    Check 'Every app is closed' { Wait-For { !(Get-AppPorts) } 40 }
    if (Get-AppPorts) { Say "Still open: $(Get-AppPorts)" }
}
function Step-CloseAll { Close-Everything; Say-State }
function Step-OpenAgain { Step-OpenEverything }
function Step-OpenRecovered { Step-OpenEverything }

function Step-Recover {
    # "Recover to a new folder" and "Put records back in service" in docs/recovery.md.
    Invoke-Backup
    $zip = (Get-Archives)[-1].FullName
    Say "Archive: $(Split-Path -Leaf $zip) $((Get-FileHash $zip).Hash)"
    Close-Everything
    $live = "$root\Central-storage-backup\live.py"
    $trial = "$env:USERPROFILE\Central Recovery Trial"
    $sources = & (Get-Python) $live check
    $sources | Set-Content "$walk\sources.txt" -Encoding UTF8
    $sources | ForEach-Object { Say "Source: $_" }
    foreach ($name in 'sales','workflow') { Check "$name has records in the backup" { $sources -match "^$name = " } }
    foreach ($name in 'maintenance','safety','training','payroll','support','portal') { Check "$name has records in the backup" { $sources -match "^$name\b" } }
    Check 'verify accepts the archive' { (& (Get-Python) $live verify $zip) -match '^Verified' }
    Check 'restore recovers to a new folder' { (& (Get-Python) $live restore $zip $trial) -match '^Recovered to' }
    Use-Records swap "$walk\sources.txt" $trial
}

try { & "Step-$Step" } catch { Say "FAIL  $Step stopped: $($_.Exception.Message) $($_.InvocationInfo.PositionMessage)"; Save-Picture "$Step-stopped" }
finally { Set-Content "$walk\$Step.done" 'done' }
