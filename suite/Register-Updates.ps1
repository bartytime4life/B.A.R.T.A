param([string]$Root, [System.Collections.IDictionary]$Paths, [string]$Python)
$ErrorActionPreference = 'Stop'
$user = [Security.Principal.WindowsIdentity]::GetCurrent()
$name = 'Business Suite Updates - ' + $user.User.Value
$dir = Join-Path $Root 'Updates'
$script = Join-Path $dir 'updater.py'
$pythonw = Join-Path (Split-Path -Parent $Python) 'pythonw.exe'
$argsLine = '-I "' + $script + '"'
$old = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($old) {
    if ($old.Actions.Count -ne 1 -or $old.Actions[0].Arguments -ne $argsLine -or
        $old.Principal.RunLevel -ne 'Limited' -or $old.Description -ne 'Business Suite automatic updates') {
        throw 'Another task has the updater name. It was left unchanged.'
    }
    if (!$old.Settings.Enabled) { throw 'The existing automatic update task is disabled. Enable it in Task Scheduler.' }
}
if (!(Test-Path -LiteralPath $pythonw -PathType Leaf)) { throw 'Missing pythonw.exe for automatic updates.' }
[void][IO.Directory]::CreateDirectory($dir)
$inputFile = Join-Path $PSScriptRoot 'install-paths.json'
$Paths | ConvertTo-Json | Set-Content -LiteralPath $inputFile -Encoding UTF8
& $Python -I (Join-Path $PSScriptRoot 'updater.py') --enroll $dir $inputFile
if ($LASTEXITCODE) { throw 'Could not record installed versions for automatic updates.' }
$action = New-ScheduledTaskAction -Execute $pythonw -Argument $argsLine -WorkingDirectory $dir
$interval = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 15)
$login = New-ScheduledTaskTrigger -AtLogOn -User $user.Name
$principal = New-ScheduledTaskPrincipal -UserId $user.Name -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName $name -TaskPath '\' -Action $action -Trigger @($login,$interval) -Principal $principal -Settings $settings -Description 'Business Suite automatic updates' -Force | Out-Null
Write-Host "Automatic updates enabled at sign-in and every 15 minutes. Status: $dir\status.txt"
