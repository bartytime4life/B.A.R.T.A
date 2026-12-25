# Runs on a disposable GitHub Windows machine and nowhere else: it creates a user and removes Node.js and Python.
# Signs in as an ordinary user and has that user follow the published install and uninstall steps.
# draft installs a release that isn't published yet, and upgrade updates the published one to it. -Draft is the folder with its files.
param([string]$Release = 'latest', [string]$Draft)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Only for a GitHub-hosted machine.' }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$walk = 'C:\Walk'
$person = 'Pat Moore'  # The space is deliberate. Many real accounts have one.
$secret = 'Walk-' + [guid]::NewGuid().ToString('N') + '!'

function Clear-Runtimes {
    # A new PC has neither Node.js nor Python, and it doesn't run scripts.
    foreach ($key in 'HKLM:\Software\Node.js','HKLM:\Software\Python','HKLM:\Software\WOW6432Node\Python') {
        if (Test-Path $key) { Remove-Item $key -Recurse -Force }
    }
    $path = [Environment]::GetEnvironmentVariable('Path','Machine').Split(';') |
        Where-Object { $_ -and $_ -notmatch 'node|python|npm' }
    [Environment]::SetEnvironmentVariable('Path', ($path -join ';'), 'Machine')
    if (Test-Path "$env:ProgramFiles\nodejs") { Rename-Item "$env:ProgramFiles\nodejs" 'removed-node' }
    Set-ItemProperty 'HKLM:\SOFTWARE\Microsoft\PowerShell\1\ShellIds\Microsoft.PowerShell' ExecutionPolicy Restricted
}

function Get-PersonSession {
    foreach ($line in (quser 2>$null)) {
        if ($line -match [regex]::Escape($person) -and $line -match '\s(\d+)\s+Active') { return [int]$Matches[1] }
    }
}

function Save-Screen($name) {
    $size = [Windows.Forms.SystemInformation]::VirtualScreen
    $picture = [Drawing.Bitmap]::new($size.Width, $size.Height)
    [Drawing.Graphics]::FromImage($picture).CopyFromScreen($size.Location, [Drawing.Point]::Empty, $size.Size)
    $picture.Save("$walk\$name.png")
}

function Show-Pictures {
    # Pictures travel in the log as text, so that they can be read without the artifact store.
    $jpeg = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
    $quality = [Drawing.Imaging.EncoderParameters]::new(1)
    $quality.Param[0] = [Drawing.Imaging.EncoderParameter]::new([Drawing.Imaging.Encoder]::Quality, [long]45)
    foreach ($file in Get-ChildItem "$walk\*.png") {
        $full = [Drawing.Image]::FromFile($file.FullName)
        $small = [Drawing.Bitmap]::new($full, 1000, [int](1000 * $full.Height / $full.Width))
        $stream = [IO.MemoryStream]::new()
        $small.Save($stream, $jpeg, $quality)
        Write-Host "PICTURE $($file.BaseName)"
        [Convert]::ToBase64String($stream.ToArray()) -split '(.{4000})' | Where-Object { $_ } | Write-Host
        Write-Host 'PICTURE END'
        $full.Dispose()
    }
}

function Enter-Session([switch]$again) {
    Start-Process mstsc.exe -ArgumentList '/v:127.0.0.2','/w:1280','/h:900'
    # Windows doesn't use a saved password here, so answer its question.
    Start-Sleep 12
    $name = if ($again) { '' } else { "$env:COMPUTERNAME\$person{TAB}" }  # It remembers the name, not the password.
    [Windows.Forms.SendKeys]::SendWait("$name$secret{ENTER}")
    $until = (Get-Date).AddMinutes(2)
    while (!(Get-PersonSession)) {
        if ((Get-Date) -gt $until) { Save-Screen 'SignIn'; throw 'The user could not sign in.' }
        Start-Sleep 2
    }
    Start-Sleep 25  # The first sign-in prepares the desktop.
    Write-Host "$person signed in to session $(Get-PersonSession)."
}

function Exit-Session {
    logoff (Get-PersonSession)
    $until = (Get-Date).AddMinutes(2)
    while (quser 2>$null | Select-String -SimpleMatch $person) {
        if ((Get-Date) -gt $until) { throw 'The user could not sign out.' }
        Start-Sleep 2
    }
    Get-Process mstsc -ErrorAction SilentlyContinue | Stop-Process -Force
    Write-Host "$person signed out."
}

$failures = 0
function Step($name, $minutes = 10) {
    Write-Host "::group::$name"
    $log = "$walk\$name.log"
    $done = "$walk\$name.done"
    $arguments = "-NoLogo -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$walk\Steps.ps1`" -Step $name -Release $Release"
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument $arguments
    $principal = New-ScheduledTaskPrincipal -UserId "$env:COMPUTERNAME\$person" -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName "Walk $name" -Action $action -Principal $principal -Force | Out-Null
    Start-ScheduledTask "Walk $name"
    $until = (Get-Date).AddMinutes($minutes)
    while (!(Test-Path $done) -and (Get-Date) -lt $until) { Start-Sleep 2 }
    $finished = Test-Path $done
    Unregister-ScheduledTask "Walk $name" -Confirm:$false
    if (Test-Path $log) { Get-Content $log -Encoding UTF8 | Write-Host }
    Write-Host '::endgroup::'
    $bad = @(if (Test-Path $log) { Select-String -LiteralPath $log -Pattern '^FAIL' -Encoding UTF8 })
    if (!$finished) { $bad += "FAIL  $name did not finish in $minutes minutes" }
    $script:failures += $bad.Count
    Write-Host "$name : $(if ($bad.Count) { "$($bad.Count) failed" } else { 'as described' })"
    $bad | ForEach-Object { Write-Host "::error::$($name): $(if ($_.Line) { $_.Line } else { $_ })" }
    # Later steps mean nothing without these.
    if (!$finished -or ($bad -match 'stopped:')) { throw "$name could not go on." }
}

[void](New-Item -ItemType Directory $walk -Force)
Copy-Item "$PSScriptRoot\Steps.ps1", "$PSScriptRoot\records.py", "$PSScriptRoot\apply_draft.py", "$PSScriptRoot\..\..\live.py" $walk
if ($Release -in 'draft','upgrade') { Copy-Item $Draft "$walk\draft" -Recurse }
icacls $walk /grant 'Users:(OI)(CI)M' | Out-Null
Clear-Runtimes
New-LocalUser $person -Password (ConvertTo-SecureString $secret -AsPlainText -Force) -PasswordNeverExpires | Out-Null
Add-LocalGroupMember 'Users' $person -ErrorAction SilentlyContinue
Add-LocalGroupMember 'Remote Desktop Users' $person
Set-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server' fDenyTSConnections 0
Set-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp' UserAuthentication 0
[void](New-Item 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\OOBE' -Force)
Set-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\OOBE' DisablePrivacyExperience 1
[void](New-Item 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' -Force)
Set-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' HideFirstRunExperience 1
[void](New-Item 'HKCU:\Software\Microsoft\Terminal Server Client' -Force)
Set-ItemProperty 'HKCU:\Software\Microsoft\Terminal Server Client' AuthenticationLevelOverride 0
Get-Service TermService | Start-Service

try {
Enter-Session
Step Before
if ($Release -eq 'single-app') { Step SingleApp 25 }
elseif ($Release -eq 'draft') {
    Step InstallDraft 25
    Step BackupBeforeOpening
    Step OpenPurchasing
    Step OpenEverything 20
    Step AddRecords
    Step Recover 15
    Step OpenRecovered 20
    Step CheckRecovered
}
elseif ($Release -eq 'upgrade') {
    Step Install 25
    Step OpenPurchasing
    Step OpenPublished 20
    Step AddOldRecords
    Step ApplyDraft 20
    Step AddNewApps 25
    Step CloseAll
    Step OpenAgain 20
    Step CheckOldRecords
    Step AddNewRecords
    Step Recover 15
    Step OpenRecovered 20
    Step CheckRecovered
}
else {
    Step Install 25
    Step BackupBeforeOpening
    Step OpenPurchasing
    if ($Release -ne 'latest') { Step Update 25 }
    Step OpenEverything 15
    if ($Release -eq 'latest') { Step RemoveOne 20 }
    Step UninstallFirstHalf
    Exit-Session
    Enter-Session -again
    Step UninstallSecondHalf
    Step ComeBack 25
}
} finally {
    Get-ChildItem "$walk\*.log" | Where-Object { !(Test-Path ($_.FullName -replace 'log$','done')) } | ForEach-Object { Write-Host "Unfinished: $($_.Name)"; Get-Content $_ -Encoding UTF8 | Write-Host }
    Write-Host '::group::Pictures'; Show-Pictures; Write-Host '::endgroup::' }
Write-Host "Steps that differ from the guides: $failures"
exit [int]($failures -gt 0)
