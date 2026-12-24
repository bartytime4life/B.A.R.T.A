# Run with Windows PowerShell. Uses one uniquely named task and removes only that task.
$ErrorActionPreference = 'Stop'
$source = $PSScriptRoot
$id = [guid]::NewGuid()
$taskName = "Central Storage Backup Install Test $id"
$trial = Join-Path $source "Installer test $id"
if (Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue) { throw 'Test name taken.' }
New-Item -Path $trial -ItemType Directory -ErrorAction Stop | Out-Null
$files = 'Schedule.ps1','Ensure-Python.ps1','Ensure-Node.ps1','live.py','backup.py','suite_drafts.py','draft_verify.py','draft_history.py','Draft-Alert.ps1','Central.pyw','Launch.cmd'
try {
    foreach ($file in $files) { Copy-Item -LiteralPath (Join-Path $source $file) -Destination $trial }
    . (Join-Path $trial 'Schedule.ps1')
    Install-CentralStorageTask -TestId $id | Out-Null
    $initial = Get-ScheduledTask -TaskName $taskName -TaskPath '\'
    if ($initial.Settings.MultipleInstances -ne 'Queue' -or $initial.Triggers.DaysInterval -ne 1 -or
        ([datetimeoffset]$initial.Triggers.StartBoundary).Hour -ne 9 -or
        $initial.Settings.RestartCount -ne 2 -or $initial.Principal.RunLevel -ne 'Limited' -or
        $initial.Actions.WorkingDirectory -ne $trial) { throw 'Unexpected first-install settings.' }
    $custom = New-ScheduledTaskTrigger -Daily -At '2:35PM'
    Set-ScheduledTask -TaskName $taskName -TaskPath '\' -Trigger $custom | Out-Null
    Install-CentralStorageTask -TestId $id | Out-Null
    . (Join-Path $source 'Schedule.ps1')
    Install-CentralStorageTask -TestId $id | Out-Null
    $moved = Get-ScheduledTask -TaskName $taskName -TaskPath '\'
    if (([datetimeoffset]$moved.Triggers.StartBoundary).Hour -ne 14 -or
        $moved.Actions.WorkingDirectory -ne $source -or $moved.Actions.Count -ne 1) {
        throw 'Reinstall did not preserve the schedule or update the path.'
    }
    $other = New-ScheduledTaskAction -Execute $moved.Actions.Execute -Argument '--version'
    Set-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $other | Out-Null
    try {
        Install-CentralStorageTask -TestId $id | Out-Null
        throw 'An unrelated task was overwritten.'
    } catch {
        if ($_.Exception.Message -notlike 'A different task*') { throw }
    }
    Write-Host 'Fresh install, repeat install, relocation and collision checks passed.'
} finally {
    if (Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $taskName -TaskPath '\' -Confirm:$false
    }
    foreach ($file in $files) {
        $copy = Join-Path $trial $file
        if (Test-Path -LiteralPath $copy) { Remove-Item -LiteralPath $copy }
    }
    if (-not (Get-ChildItem -LiteralPath $trial -Force)) { Remove-Item -LiteralPath $trial }
}
