# Opens every installed suite app at Windows sign-in and keeps the Sales list for Workflow fresh.
# Register-SuiteAccess.ps1 -Name Startup puts a copy in the private folder and makes its task.
# No password is written here. Each is read from a file that only this Windows account can open.
param([switch]$Once,[switch]$TrainingOnly)
$ErrorActionPreference = 'Stop'
$private = Join-Path $env:LOCALAPPDATA 'Business Suite\Private'
$training = 'Continuing Education & Training'
$ports = [ordered]@{'Workflow'=4370; 'Sales'=4360; 'Accounting'=8766; 'Purchasing Manager'=4320; 'Shipping & Receiving'=4340; 'Operations'=4350
    'Production-demand-desk'=4387; $training=4400; 'Maintenance'=4388; 'Compliance & Safety'=4410; 'Payroll'=4420; 'Employee Portal'=4430
    'Product Support'=4440; 'B.A.R.T.A'=4300}
# These keep records in a folder of their own, never in the shared one.
$homes = @{'Payroll'='PAYROLL_HOME'; 'Employee Portal'='PORTAL_HOME'; 'Product Support'='SUPPORT_HOME'}
$links = @{'Compliance & Safety'="$private\Safety-Link.xml"; 'Maintenance'="$private\Maintenance-Link.xml"; $training="$env:LOCALAPPDATA\Barta Training\TrainingLink.xml"}
$linkKeys = 'WF_URL','WF_LOGIN','WF_PASSWORD','WF_SITE','WF_DUTY'

function Set-Setting($key, $value) { [Environment]::SetEnvironmentVariable($key, $value, 'Process') }
function Clear-Private { foreach ($key in $linkKeys + 'CMMS_USERS','DESK_POS_TOKEN','PORT') { Remove-Item -LiteralPath "Env:$key" -ErrorAction SilentlyContinue } }

# Sign-in tasks can start with old settings, so read the saved ones.
function Read-Settings {
    foreach ($entry in [Environment]::GetEnvironmentVariables('User').GetEnumerator()) {
        if ($entry.Key -match '_(DATA_ROOT|HOME|DB|PORT|ORIGIN|URL)$|^(LEDGER_DATA|WORKFLOW_SALES_CSV|SALES_DESK_ID|SUITE_QWEN_MODEL)$') { Set-Setting $entry.Key $entry.Value }
    }
    Clear-Private
    $roots = @('WORKFLOW','SALES','PURCHASING','SHIPPING','DESK','LEDGER','OPERATIONS' | ForEach-Object { [Environment]::GetEnvironmentVariable($_ + '_DATA_ROOT') } | Where-Object { $_ })
    if (!$roots.Count) { return $null }
    if (@($roots | Select-Object -Unique).Count -ne 1) { throw 'The apps point at different shared folders. Run Start > Business Suite > Connect the apps.' }
    $file = Join-Path $roots[0] 'site.json'
    if (!(Test-Path -LiteralPath $file)) { throw "Restore the shared folder first. $file is missing." }
    $site = (Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json).site
    if (!$site) { throw "$file has no site." }
    return $site
}

function Test-Port($port) {
    $client = New-Object Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', $port); return $true } catch { return $false } finally { $client.Dispose() }
}

function Test-Online($port) {
    if (!(Test-Port $port)) { return $false }
    # Accounting sends its first page to a sign-in, so ask for its health instead.
    $path = if ($port -eq $ports['Accounting']) { 'healthz' } else { '' }
    try { return (Invoke-WebRequest "http://127.0.0.1:$port/$path" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { return $false }
}

function Start-SuiteApp($name) {
    $dir = $installed.$name.root
    $exe = $node
    $arguments = 'server.mjs'
    try {
        if ($name -eq 'Production-demand-desk') {
            # Its own monitor opens it at sign-in, so give that a turn first.
            if ($attempt -lt 2 -and !$Once) { return }
            & { . "$dir\desktop-monitor.ps1" -FunctionsOnly
                if (!(Test-DeskServer)) { Start-DeskServer } }
            return
        }
        if ($name -eq 'Accounting') { $exe = "$dir\.venv\Scripts\python.exe"; $arguments = 'src/online.py' }
        if ($name -eq 'Operations') { $arguments = 'server.mjs --watch' }
        if ($name -eq 'Sales') {
            $env:DESK_POS_TOKEN = [Environment]::GetEnvironmentVariable('DESK_POS_TOKEN','User')
        }
        if ($homes[$name]) {
            # Without its own folder the app would open an empty set of records.
            $folder = [Environment]::GetEnvironmentVariable($homes[$name])
            if (!$folder -or !(Test-Path -LiteralPath $folder -PathType Container)) { throw "Restore its records and set $($homes[$name]) first." }
        }
        if ($name -eq 'Maintenance') {
            $owner = Import-Clixml -LiteralPath "$private\Maintenance.xml"
            $env:CMMS_USERS = @{ $owner.UserName = $owner.GetNetworkCredential().Password } | ConvertTo-Json -Compress
        }
        if ($site -and $links[$name] -and (Test-Path -LiteralPath $links[$name])) {
            $link = Import-Clixml -LiteralPath $links[$name]
            $env:WF_URL = "http://127.0.0.1:$($ports['Workflow'])"
            $env:WF_SITE = $site
            $env:WF_LOGIN = $link.UserName
            $env:WF_PASSWORD = $link.GetNetworkCredential().Password
            if ($name -eq $training) { $env:WF_DUTY = 'site_admin' }
        }
        Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden
    } finally { Clear-Private }
}

$lock = New-Object Threading.Mutex($false, 'Local\BartaSuiteStartupSync')
$held = $false
try {
    # Opening Training by itself may happen while the sign-in task runs.
    if (!$TrainingOnly) {
        try { $held = $lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $held = $true }
        if (!$held) { return }
    }
    $installed = (Get-Content -LiteralPath "$env:LOCALAPPDATA\Programs\Business Suite\Updates\installed.json" -Raw -Encoding UTF8 | ConvertFrom-Json).apps
    . (Join-Path $installed.'Central-storage-backup'.root 'Ensure-Node.ps1')
    $node = Resolve-CentralNode
    $site = Read-Settings
    # Training's folder is also written down beside the backups.
    $saved = Join-Path $env:USERPROFILE 'Central Storage Backups\training-home.json'
    if (!$env:TRAINING_HOME -and (Test-Path -LiteralPath $saved)) {
        $env:TRAINING_HOME = (Get-Content -LiteralPath $saved -Raw -Encoding UTF8 | ConvertFrom-Json).home
    }
    $wanted = @($ports.Keys | Where-Object { $installed.$_ -and (!$TrainingOnly -or $_ -eq $training -or ($_ -eq 'Workflow' -and $site -and (Test-Path -LiteralPath $links[$training]))) })
    if ($TrainingOnly -and $training -notin $wanted) { throw 'Training is not installed.' }
    $started = (Get-Date).ToString('o')
    $lastOK = $null
    $attempt = 0
    do {
        $cycle = Get-Date
        $problems = [ordered]@{}
        # Only while Windows starts. An app someone closes later stays closed.
        if ($attempt -lt 4) {
            $attempt++
            foreach ($name in $wanted) {
                if (Test-Port $ports[$name]) { continue }
                try { Start-SuiteApp $name } catch { $problems[$name] = $_.Exception.Message }
            }
            $end = (Get-Date).AddSeconds(15)
            while ((Get-Date) -lt $end -and @($wanted | Where-Object { !$problems.Contains($_) -and !(Test-Port $ports[$_]) }).Count) { Start-Sleep -Milliseconds 400 }
        }
        $offline = @($wanted | Where-Object { !(Test-Online $ports[$_]) })
        if (!$offline.Count) { $attempt = 4 }
        if ($TrainingOnly) {
            if ($training -in $offline) { throw "Training did not open. $($problems[$training])" }
            return
        }
        $export = 'Not set up'
        if ((Test-Path -LiteralPath "$private\Sync.ps1") -and (Test-Path -LiteralPath "$private\Sales-Export.xml")) {
            try { $export = [string](& "$private\Sync.ps1" -Quiet); $lastOK = (Get-Date).ToString('o') } catch { $export = 'Failed' }
        }
        $unlinked = @($links.Keys | Where-Object { $_ -in $wanted -and !(Test-Path -LiteralPath $links[$_]) } | Sort-Object)
        $report = [ordered]@{started=$started; checked=(Get-Date).ToString('o'); online=$wanted.Count - $offline.Count; offline=$offline; problems=$problems; export=$export; lastSuccess=$lastOK; withoutWorkflow=$unlinked}
        [void][IO.Directory]::CreateDirectory($private)
        $report | ConvertTo-Json | Set-Content -LiteralPath "$private\Suite-status.json" -Encoding UTF8
        if ($Once) { $report; break }
        Start-Sleep -Seconds ([Math]::Max(5, 60 - [int]((Get-Date) - $cycle).TotalSeconds))
    } while ($true)
} finally {
    if ($held) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
