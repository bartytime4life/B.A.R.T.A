param([switch]$Snapshots, [switch]$OpenPanel)

$ErrorActionPreference = 'Stop'

function Install-CentralStorageTask {
    param([switch]$UseSnapshots, [guid]$TestId = [guid]::Empty)

    $name = 'Central Storage Backup'
    if ($TestId -ne [guid]::Empty) { $name += " Install Test $TestId" }
    $description = 'Business Central Storage Backup - daily and app startup backups'
    $account = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($account)
    if ($UseSnapshots -and -not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Run this installer as administrator for Windows volume snapshots.'
    }

    foreach ($file in 'live.py', 'backup.py', 'Central.pyw', 'Launch.cmd') {
        if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $file) -PathType Leaf)) {
            throw "Missing $file. Extract the complete app before installing."
        }
    }
    $pythonCommand = Get-Command python.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $pythonCommand) { throw 'Install Python 3.13 or newer with Tk and add python.exe to PATH.' }
    # Resolve the real executable even when python.exe is a Windows launcher alias.
    $python = & $pythonCommand.Source -I -c 'import sys, tkinter, sqlite3; print(sys.executable) if sys.version_info >= (3,13) else sys.exit(1)'
    if ($LASTEXITCODE -ne 0 -or -not $python) { throw 'Python 3.13 or newer with Tk and SQLite is required.' }
    $pythonw = Join-Path (Split-Path -Parent $python) 'pythonw.exe'
    if (-not (Test-Path -LiteralPath $pythonw -PathType Leaf)) { throw 'Install Python with pythonw.exe and Tk.' }
    $script = Join-Path $PSScriptRoot 'live.py'
    $action = New-ScheduledTaskAction -Execute $python -Argument ('"' + $script + '" run') -WorkingDirectory $PSScriptRoot
    $existing = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
    $ready = $true
    if ($TestId -eq [guid]::Empty) {
        & $python $script check | Out-Host
        $ready = $LASTEXITCODE -eq 0
        if (-not $ready -and ($LASTEXITCODE -ne 2 -or ($existing -and $existing.Actions.WorkingDirectory -ne $PSScriptRoot))) {
            throw 'Check the app files and source folders. The existing schedule was left unchanged.'
        }
    }

    if ($existing) {
        $old = $existing.Actions[0]
        $owner = $existing.Principal.UserId
        if ($owner -ne $account.User.Value) {
            $owner = ([Security.Principal.NTAccount]::new($owner)).Translate([Security.Principal.SecurityIdentifier]).Value
        }
        $ours = $existing.Description -eq $description
        $legacy = $old.Arguments -eq $action.Arguments -and $old.WorkingDirectory -eq $PSScriptRoot
        if ($owner -ne $account.User.Value -or $existing.Actions.Count -ne 1 -or
            -not ($ours -or $legacy) -or [IO.Path]::GetFileName($old.Execute) -ne 'python.exe' -or
            $old.Arguments -ne ('"' + [IO.Path]::Combine($old.WorkingDirectory, 'live.py') + '" run')) {
            throw "A different task already uses the name $name. It was left unchanged."
        }
        if ($existing.Principal.RunLevel -eq 'Highest' -and -not $UseSnapshots -and
            ($old.Arguments -ne $action.Arguments -or $old.Execute -ne $python)) {
            throw 'Use Schedule.ps1 -Snapshots as administrator to move an elevated installation.'
        }
        if (-not $ours -or $old.Execute -ne $python -or $old.Arguments -ne $action.Arguments) {
            $existing.Description = $description
            $existing.Actions = @($action)
            Set-ScheduledTask -InputObject $existing | Out-Null
        }
        if ($UseSnapshots -and $existing.Principal.RunLevel -ne 'Highest') {
            $user = New-ScheduledTaskPrincipal -UserId $account.Name -LogonType Interactive -RunLevel Highest
            Set-ScheduledTask -TaskName $name -TaskPath '\' -Principal $user | Out-Null
        }
    } else {
        $trigger = New-ScheduledTaskTrigger -Daily -At '9:00AM'
        $level = if ($UseSnapshots) { 'Highest' } else { 'Limited' }
        $user = New-ScheduledTaskPrincipal -UserId $account.Name -LogonType Interactive -RunLevel $level
        $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances Queue -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 15)
        Register-ScheduledTask -TaskName $name -TaskPath '\' -Description $description -Action $action -Trigger $trigger -Principal $user -Settings $settings | Out-Null
    }
    $task = Get-ScheduledTask -TaskName $name -TaskPath '\'
    if ($task.Actions.Execute -ne $python -or $task.Actions.Arguments -ne $action.Arguments -or
        $task.Actions.WorkingDirectory -ne $PSScriptRoot -or -not $task.Triggers) {
        throw 'Could not verify the installed task. Inspect Central Storage Backup in Task Scheduler.'
    }
    if (-not $task.Settings.Enabled) {
        throw 'The existing task is disabled. Enable it in Task Scheduler to resume automatic backups.'
    }
    $info = Get-ScheduledTaskInfo -TaskName $name -TaskPath '\'
    Write-Host "Verified $name for $($account.Name). Next scheduled run $($info.NextRunTime)."
    if (-not $ready) {
        Write-Warning 'The task is installed. Check the seven sibling folders and data paths, then run Install.cmd again.'
        exit 2
    }
    return $pythonw
}

if ($MyInvocation.InvocationName -ne '.') {
    $gui = Install-CentralStorageTask -UseSnapshots:$Snapshots
    if ($OpenPanel) {
        Start-Process -FilePath $gui -WorkingDirectory $PSScriptRoot -ArgumentList ('"' + (Join-Path $PSScriptRoot 'Central.pyw') + '"')
    }
}
