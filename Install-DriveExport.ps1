# Run once on the computer that owns the four production outboxes.
[CmdletBinding()]
param([Parameter(Mandatory)][ValidatePattern('^[a-z0-9]+(-[a-z0-9]+)*$')][string]$Site)
$ErrorActionPreference = 'Stop'
$source = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'operations-root.txt') -Raw).Trim()
$folder = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'operations-drive.txt') -Raw).Trim()
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$name = "Operations - Drive export - $Site"
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
    throw 'Existing export task. Remove that task before reinstalling.'
}
foreach ($path in $source, $folder) {
    if ($path -notmatch '^[A-Za-z]:\\' -or $path -match '["\r\n]' -or !(Test-Path -LiteralPath $path -PathType Container)) {
        throw 'Use existing absolute local and mounted Drive paths in the two settings files.'
    }
}
# Pin the validated reader and its contracts outside the Git checkout.
$install = Join-Path $env:LOCALAPPDATA "Operations\DriveExport\$Site\$([guid]::NewGuid())"
$files = @('scripts\publish-drive.mjs','src\reader.mjs','docs\alignment\conventions.json',
    'docs\alignment\ids.json','docs\alignment\ownership.json','docs\alignment\records.json','docs\alignment\statuses.json')
foreach ($file in $files) {
    $dest = Join-Path $install $file
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $dest
}
$scriptPath = Join-Path $install 'scripts\publish-drive.mjs'
& $node $scriptPath $source $folder $Site
if ($LASTEXITCODE -ne 0) { throw 'Check site identity, feeds and destination before scheduling.' }
$arguments = '"{0}" "{1}" "{2}" "{3}"' -f $scriptPath, $source.TrimEnd('\'), $folder.TrimEnd('\'), $Site
$action = New-ScheduledTaskAction -Execute $node -Argument $arguments -WorkingDirectory $install
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Mirror verified business outboxes to the configured private Google Drive folder while signed in.'
