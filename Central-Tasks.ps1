# Import only from a trusted, verified archive. Test registrations cannot run.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('Export','Test','RestoreDisabled')][string]$Mode,
    [Parameter(Mandatory)][string]$Directory
)
$ErrorActionPreference = 'Stop'
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$names = [ordered]@{
    backup = 'Central Storage Backup'
    updates = "Business Suite Updates - $sid"
    startup = 'Business Suite - Startup and Sales sync'
}
$service = New-Object -ComObject Schedule.Service
$service.Connect()
$folder = $service.GetFolder('\')
$existing = @{}
foreach ($item in $folder.GetTasks(1)) {
    if ($names.Values -contains $item.Name) { $existing[$item.Name] = $item }
}
$Directory = (Resolve-Path -LiteralPath $Directory).ProviderPath
function Assert-SuiteDefinition($key, $definition) {
    $principal = $definition.Principal
    $user = $principal.UserId
    if ($user -notlike 'S-1-*') {
        $user = ([Security.Principal.NTAccount]::new($user)).Translate([Security.Principal.SecurityIdentifier]).Value
    }
    if ($user -ne $sid -or $principal.LogonType -ne 3 -or $definition.Actions.Count -ne 1) {
        throw "Unexpected owner, logon type or action count for $key. Recreate the task with suite setup for another account."
    }
    $action = $definition.Actions.Item(1)
    if ($action.Type -ne 0 -or !$action.WorkingDirectory) { throw "Unexpected action for $key" }
    $wd = $action.WorkingDirectory
    $exe = [IO.Path]::GetFileName($action.Path)
    $script = switch ($key) {
        backup { 'live.py' }
        updates { 'updater.py' }
        startup { 'Start-Suite.ps1' }
    }
    $file = Join-Path $wd $script
    $ok = switch ($key) {
        backup { $exe -eq 'python.exe' -and $action.Arguments -eq ('"' + $file + '" run') }
        updates { $exe -eq 'pythonw.exe' -and $action.Arguments -eq ('-I "' + $file + '"') }
        startup { $exe -eq 'powershell.exe' -and $action.Arguments -eq ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "' + $file + '"') }
    }
    if (!$ok) { throw "Unexpected $key task command. Review its definition." }
    if ($Mode -eq 'RestoreDisabled' -and (!(Test-Path -LiteralPath $file -PathType Leaf) -or
        !(Test-Path -LiteralPath $action.Path -PathType Leaf))) { throw "Restore $key dependencies first." }
}
foreach ($key in $names.Keys) {
    $name = $names[$key]
    $path = Join-Path $Directory ($key + '.xml')
    if ($Mode -eq 'Export') {
        if (!$existing.ContainsKey($name)) { continue }
        $task = $existing[$name]
        Assert-SuiteDefinition $key $task.Definition
        if (Test-Path -LiteralPath $path) { throw "Task export already exists: $path" }
        [IO.File]::WriteAllText($path, $task.Xml, [Text.Encoding]::Unicode)
        continue
    }
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) { continue }
    if ($Mode -eq 'RestoreDisabled' -and $existing.ContainsKey($name)) {
        Write-Host "Preserved existing task: $name"
        continue
    }
    $definition = $service.NewTask(0)
    $definition.XmlText = [IO.File]::ReadAllText($path)
    Assert-SuiteDefinition $key $definition
    $target = if ($Mode -eq 'Test') { 'Central recovery drill ' + [guid]::NewGuid().ToString('N') } else { $name }
    $definition.RegistrationInfo.URI = '\' + $target
    $definition.Settings.Enabled = $false
    $created = $false
    try {
        # TASK_CREATE | TASK_DISABLE | TASK_IGNORE_REGISTRATION_TRIGGERS. Never update a live job.
        $job = $folder.RegisterTaskDefinition($target, $definition, 42, $sid, $null, 3)
        $created = $true
        $saved = $folder.GetTask($target)
        Assert-SuiteDefinition $key $saved.Definition
        $expected = [xml]$definition.XmlText
        $actual = [xml]$saved.Definition.XmlText
        if ($saved.Enabled -or $expected.Task.Triggers.OuterXml -ne $actual.Task.Triggers.OuterXml -or
            $expected.Task.Actions.OuterXml -ne $actual.Task.Actions.OuterXml -or
            $expected.Task.Settings.OuterXml -ne $actual.Task.Settings.OuterXml) {
            throw "Task did not round-trip: $name"
        }
        Write-Host "$Mode verified $key (disabled)"
    } finally {
        if ($created -and $Mode -eq 'Test') { $folder.DeleteTask($target, 0) }
    }
}
