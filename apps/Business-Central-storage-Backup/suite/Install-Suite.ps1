# Runs from the verified, temporary payload. No system-wide PATH changes.
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'Programs\Business Suite'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Business Suite'
$store = Join-Path $env:USERPROFILE 'Central Storage Backups'
$taskName = 'Central Storage Backup'
$apps = @('Operations','Sales','Purchasing Manager','Accounting','Shipping & Receiving','Workflow','Production-demand-desk','Compliance & Safety','Continuing Education & Training','Maintenance','Payroll','Employee Portal','Product Support')
$frontDoor = 'B.A.R.T.A'  # One page that opens every app. Not every package has it.
$central = 'Central-storage-backup'
$repos = @{'Product Support'='product-line-customer-support-'; 'Employee Portal'='Employee-portal'; 'Continuing Education & Training'='Continuing-Education-Training'; 'Compliance & Safety'='compliance-safety'; 'Purchasing Manager'='purchasing-manager'; 'Shipping & Receiving'='bartytime4life-Shipping---Receiving'}
$shell = Join-Path $PSHOME 'powershell.exe'
$desk = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk\monitor-config.json'

function Get-SuiteFolder($name, $parent, $registered) {
    if ($registered.$name) { return [IO.Path]::GetFullPath($registered.$name) }
    $repo = if ($repos[$name]) { $repos[$name] } else { $name }
    $possible = @($name, $repo, "$repo-main") | Select-Object -Unique
    $found = @($possible | ForEach-Object { Join-Path $parent $_ } | Where-Object { Test-Path -LiteralPath $_ })
    # A folder of someone's own payroll or staff papers, or a copy without setup files, is not this app.
    if ($name -in 'Payroll','Employee Portal','Product Support') { $found = @($found | Where-Object { [IO.File]::Exists((Join-Path $_ 'server.mjs')) -and [IO.File]::Exists((Join-Path $_ 'Install.cmd')) }) }
    if ($found.Count -gt 1) { throw "Multiple folders found for $name in $parent. Resolve the duplicate before setup." }
    if ($found.Count) { return $found[0] }
    return Join-Path $root $name
}

function Test-SuiteFolder($name, $path) {
    $required = @('Install.cmd','Ensure-Node.ps1','Ensure-Python.ps1')
    if ($name -eq $central) { $required += 'Schedule.ps1','live.py','Central.pyw','Launch.cmd' }
    else {
        $required += 'Install-Backup.ps1'
        if ($name -eq 'Production-demand-desk') { $required += 'server.cjs','install-monitor.ps1','Ensure-Dependencies.ps1' }
        elseif ($name -eq 'Accounting') { $required += 'src\app.py','requirements.txt','Launch.cmd','Ensure-Dependencies.ps1' }
        else { $required += 'server.mjs','Launch.cmd' }
        if ($name -eq 'Maintenance') {
            $required += 'CentralStorage.zip','central-backup.cjs','index.html','model.mjs','report.mjs','bridge.mjs','qr.cjs','app.js','style.css'
        }
    }
    foreach ($file in $required) {
        if (![IO.File]::Exists((Join-Path $path $file))) {
            throw "Incomplete installation at $path (missing $file). Restore that folder before retrying. Setup will not replace business files."
        }
    }
}

function Add-SuiteShortcut($name, $path, $links) {
    $title = switch ($name) {
        'Production-demand-desk' { 'Production Demand Desk' }
        'Central-storage-backup' { 'Central Storage Backup' }
        default { $name }
    }
    $link = $links.CreateShortcut((Join-Path $menu "$title.lnk"))
    $link.WorkingDirectory = $path
    $ids = @{'Sales'='sales'; 'Production-demand-desk'='desk'; 'Purchasing Manager'='purchasing'; 'Shipping & Receiving'='shipping'; 'Accounting'='accounting'; 'Product Support'='support'; 'Workflow'='workflow'; 'Operations'='operations'; 'Maintenance'='maintenance'; 'Compliance & Safety'='safety'; 'Continuing Education & Training'='training'; 'Payroll'='payroll'; 'Employee Portal'='portal'}
    $dispatcher = if ($paths[$frontDoor]) { Join-Path $paths[$frontDoor] 'Open-App.ps1' } else { $null }
    if ($ids[$name] -and $dispatcher -and (Test-Path -LiteralPath $dispatcher)) {
        $link.TargetPath = $shell
        $link.Arguments = '-NoProfile -ExecutionPolicy RemoteSigned -File "' + $dispatcher + '" -App "' + $ids[$name] + '" -Legacy "' + $path + '"'
        if ($name -eq 'Production-demand-desk') { $link.Arguments += ' -Desk' }
    } elseif ($name -eq 'Production-demand-desk') {
        $link.TargetPath = $shell
        $link.Arguments = '-NoProfile -ExecutionPolicy RemoteSigned -File "' + (Join-Path $root 'Open-Desk.ps1') + '" -App "' + $path + '"'
    } else {
        $link.TargetPath = Join-Path $path 'Launch.cmd'
        $link.Arguments = ''
    }
    $link.Description = "Open $title"
    $link.Save()
}

$mutex = [Threading.Mutex]::new($false,'Local\BusinessSuiteSetup-' + [Security.Principal.WindowsIdentity]::GetCurrent().User.Value)
$held = $false
try {
    try { $held = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $held = $true }
    if (!$held) { throw 'Business Suite setup is already running.' }
    if ($env:CI -eq 'true' -or $env:CENTRAL_BACKUP_ON_START -eq '0') {
        throw 'Backup setup is disabled in this environment. Run setup outside CI with CENTRAL_BACKUP_ON_START enabled.'
    }
    $task = Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
    $backup = Join-Path $root $central
    if ($task) {
        $action = $task.Actions[0]
        $backup = $action.WorkingDirectory
        $owner = $task.Principal.UserId
        if ($owner -notlike 'S-1-*') { $owner = ([Security.Principal.NTAccount]::new($owner)).Translate([Security.Principal.SecurityIdentifier]).Value }
        if ($owner -ne [Security.Principal.WindowsIdentity]::GetCurrent().User.Value -or
            !$task.Settings.Enabled -or $task.Actions.Count -ne 1 -or !$backup -or
            [IO.Path]::GetFileName($action.Execute) -ne 'python.exe' -or
            $action.Arguments -ne ('"' + (Join-Path $backup 'live.py') + '" run')) {
            throw 'The existing backup task is disabled or belongs to a different installation. Nothing was changed.'
        }
        Test-SuiteFolder $central $backup
    }
    $registry = Join-Path $store 'apps.json'
    $registered = if (Test-Path -LiteralPath $registry) { Get-Content -LiteralPath $registry -Raw -Encoding UTF8 | ConvertFrom-Json } else { @{} }
    $paths = [ordered]@{}
    $paths[$central] = $backup
    foreach ($name in $apps) {
        $paths[$name] = Get-SuiteFolder $name (Split-Path -Parent $backup) $registered
    }
    foreach ($name in $paths.Keys) {
        $dest = $paths[$name]
        Test-SuiteFolder $name (Join-Path $PSScriptRoot $name)
        if (Test-Path -LiteralPath $dest) { Test-SuiteFolder $name $dest }
        elseif ($dest -ne (Join-Path $root $name)) { throw "Registered folder missing at $dest. Restore it before installing." }
    }
    [void][IO.Directory]::CreateDirectory($root)
    foreach ($name in $paths.Keys) {
        $dest = $paths[$name]
        if (Test-Path -LiteralPath $dest) { Write-Host "Reusing $dest"; continue }
        Write-Host "Installing $dest"
        $staging = Join-Path $root ('.new-' + [guid]::NewGuid().ToString('N'))
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $staging -Recurse -Force
        [IO.Directory]::Move($staging, $dest)
    }
    $count = 0
    foreach ($name in $paths.Keys) {
        $count++
        Write-Host "[$count/$($paths.Count)] Checking $name and its dependencies..."
        & (Join-Path $paths[$name] 'Install.cmd') /quiet
        if ($LASTEXITCODE) { throw "Setup failed for $name. Files already installed will be reused." }
    }
    $task = Get-ScheduledTask -TaskName $taskName -TaskPath '\'
    if (!$task.Settings.Enabled -or $task.Actions[0].WorkingDirectory -ne $backup) { throw 'Backup task verification failed.' }
    $check = & $task.Actions[0].Execute (Join-Path $backup 'live.py') check
    if ($LASTEXITCODE) { throw 'Backup source verification failed.' }
    foreach ($name in $apps) {
        if ($check -notcontains "projects/$name = $($paths[$name])") { throw "Backup folder verification failed for $name." }
    }
    $frontSource = Join-Path $PSScriptRoot $frontDoor
    $frontPath = Join-Path $root $frontDoor
    if (Test-Path -LiteralPath $frontSource) {
        # It keeps no records, so it needs no backup and no setup step of its own.
        if (!(Test-Path -LiteralPath $frontPath)) {
            Write-Host "Installing $frontPath"
            $staging = Join-Path $root ('.new-' + [guid]::NewGuid().ToString('N'))
            Copy-Item -LiteralPath $frontSource -Destination $staging -Recurse -Force
            [IO.Directory]::Move($staging, $frontPath)
        }
        foreach ($file in 'server.mjs','Launch.cmd','Ensure-Node.ps1') {
            if (![IO.File]::Exists((Join-Path $frontPath $file))) { throw "Incomplete installation at $frontPath (missing $file). Restore that folder before retrying." }
        }
        $paths[$frontDoor] = $frontPath
    }
    [void][IO.Directory]::CreateDirectory($menu)
    foreach ($file in 'Open-Desk.ps1','Connect-Apps.ps1') { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $root -Force }
    $links = New-Object -ComObject WScript.Shell
    foreach ($name in $paths.Keys) { Add-SuiteShortcut $name $paths[$name] $links }
    # Offer explicit enrollment; existing installations and individual shortcuts are preserved.
    if ($paths[$frontDoor] -and (Test-Path -LiteralPath (Join-Path $paths[$frontDoor] 'Setup-Network.cmd'))) {
        $networkLink = $links.CreateShortcut((Join-Path $menu 'Set up local addresses and ports.lnk'))
        $networkLink.WorkingDirectory = $paths[$frontDoor]
        $networkLink.TargetPath = Join-Path $paths[$frontDoor] 'Setup-Network.cmd'
        $networkLink.Description = 'Choose automatic or manual localhost ports; no router or firewall changes'
        $networkLink.Save()
    }
    $link = $links.CreateShortcut((Join-Path $menu 'Connect the apps.lnk'))
    $link.WorkingDirectory = $root
    $link.TargetPath = $shell
    $link.Arguments = '-NoProfile -ExecutionPolicy RemoteSigned -File "' + (Join-Path $root 'Connect-Apps.ps1') + '"'
    $link.Description = 'Share one folder between the business apps'
    $link.Save()
    if (Test-Path -LiteralPath $desk) {
        $savedDesk = Get-Content -LiteralPath $desk -Raw -Encoding UTF8 | ConvertFrom-Json
        $current = $savedDesk.root
        if ($current -ne $paths['Production-demand-desk']) {
            if ($savedDesk.appRoot -eq $paths['Production-demand-desk']) {
                Write-Host "Demand Desk uses updated code with existing data in $current."
            } else {
                Write-Host "Preserved your existing Demand Desk monitor at $current."
            }
            if ($check -contains "overrides/desk.sqlite = $current\desk.sqlite") {
                Write-Host 'The separate Demand Desk database is included in backup sources.'
            } elseif (!$env:DESK_DB -and !$env:DESK_DATA_ROOT) {
                Write-Warning 'Check backup coverage for that separate database. The existing backup app may need an update.'
            }
        }
    } else { Write-Host 'Open Production Demand Desk from Start to initialize its monitor.' }
    & (Join-Path $PSScriptRoot 'Register-Updates.ps1') -Root $root -Paths $paths -Python $task.Actions[0].Execute
    Write-Host 'All suite apps are ready. Open Start > Business Suite. To share records between them, choose Connect the apps first.'
    Write-Host "Next backup: $((Get-ScheduledTaskInfo -TaskName $taskName -TaskPath '\').NextRunTime)"
} finally {
    if ($held) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
