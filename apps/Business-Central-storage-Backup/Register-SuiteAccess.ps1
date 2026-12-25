# Sets up one part of the suite's sign-in start on a new PC. Run it as the Windows user who uses the apps.
# Credential files can be opened only by this account on this PC. An existing one is never replaced.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('Maintenance','Maintenance-Link','Safety-Link','TrainingLink','Sales-Export','Startup')][string]$Name,
    [PSCredential]$Credential
)
$ErrorActionPreference = 'Stop'
$private = Join-Path $env:LOCALAPPDATA 'Business Suite\Private'
$dir = if ($Name -eq 'TrainingLink') { Join-Path $env:LOCALAPPDATA 'Barta Training' } else { $private }
[void][IO.Directory]::CreateDirectory($dir)
if ($Name -eq 'Startup') {
    $task = 'Business Suite - Startup and Sales sync'
    if (Get-ScheduledTask -TaskName $task -TaskPath '\' -ErrorAction SilentlyContinue) { throw "The task '$task' already exists. Nothing was changed." }
    $source = Join-Path $PSScriptRoot 'Start-Suite.ps1'
    $target = Join-Path $dir 'Start-Suite.ps1'
    if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath $source).Hash) {
        # Move fails rather than replace an earlier saved copy.
        [IO.File]::Move($target, "$target.previous")
        Write-Host "Kept the earlier script as $target.previous"
    }
    if (!(Test-Path -LiteralPath $target)) { [IO.File]::Copy($source, $target) }
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    # Central-Tasks.ps1 checks this exact command when it backs the task up.
    $command = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "' + $target + '"'
    $action = New-ScheduledTaskAction -Execute (Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe') -Argument $command -WorkingDirectory $dir
    # The second one brings it back within five minutes if it stops. A running copy is left alone.
    $triggers = (New-ScheduledTaskTrigger -AtLogOn -User $sid), (New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 5))
    $principal = New-ScheduledTaskPrincipal -UserId $sid -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -Disable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
    [void](Register-ScheduledTask -TaskName $task -Action $action -Trigger $triggers -Principal $principal -Settings $settings)
    Write-Host "Made the task '$task', turned off. Try Start-Suite.ps1 -Once first, then turn it on in Task Scheduler."
    return
}
$file = Join-Path $dir "$Name.xml"
if (Test-Path -LiteralPath $file) { throw "$file already exists. Nothing was changed." }
if (!$Credential) { $Credential = Get-Credential -Message "User name and password for $Name on this PC" }
if (!$Credential -or !$Credential.UserName -or !$Credential.Password.Length) { throw 'A user name and password are needed.' }
if ($Name -eq 'Maintenance' -and ($Credential.UserName -cnotmatch '^[a-zA-Z0-9_.-]{2,36}$' -or $Credential.Password.Length -lt 14)) {
    throw 'Maintenance needs a user name of 2 to 36 letters, digits, dots, dashes or underscores, and a password of at least 14 characters.'
}
$Credential | Export-Clixml -LiteralPath $file -NoClobber
Write-Host "Saved $file for this Windows account."
