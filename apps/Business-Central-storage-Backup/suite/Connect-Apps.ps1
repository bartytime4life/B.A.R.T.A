# Points the eight apps that share or read records at one folder. Checks everything first, so a refusal changes nothing.
param([string]$Folder, [string]$Name, [string]$TimeZone, [string]$DeskId, [switch]$Quiet)
$ErrorActionPreference = 'Stop'
$apps = 'SALES','DESK','PURCHASING','SHIPPING','OPERATIONS','WORKFLOW','LEDGER','SUPPORT'

function Get-Saved($variable) {
    foreach ($scope in 'User','Machine') {
        $value = [Environment]::GetEnvironmentVariable($variable, $scope)
        if ($value) { return $value }
    }
}
function Save($variable, $value) { [Environment]::SetEnvironmentVariable($variable, $value, 'User') }
function Read-Answer($question, $default) {
    if ($Quiet) { return $default }
    $answer = Read-Host $(if ($default) { "$question [$default]" } else { $question })
    if ($answer.Trim()) { return $answer.Trim() }
    return $default
}

try {
    $used = @($apps | ForEach-Object { Get-Saved ($_ + '_DATA_ROOT') } | Where-Object { $_ } | Select-Object -Unique)
    if ($used.Count -gt 1) { throw "The apps already use different folders: $($used -join ', '). Nothing was changed." }
    if (!$Folder) { $Folder = Read-Answer 'Shared folder on this PC' $(if ($used.Count) { $used[0] } else { 'C:\SiteData' }) }

    # The same rules the apps check when they start.
    if (![IO.Path]::IsPathRooted($Folder) -or $Folder -match '^[\\/]{2}' -or $Folder -match '^[A-Za-z]:(?![\\/])') {
        throw 'Use a full path on this PC, such as C:\SiteData.'
    }
    $Folder = [IO.Path]::GetFullPath($Folder)
    if ($Folder -eq [IO.Path]::GetPathRoot($Folder)) { throw 'Use a folder, not a whole drive.' }
    foreach ($part in ($Folder -split '[\\/]')) {
        if ($part -match '^(dropbox|google drive|googledrive|my drive|dropbox \(.*|onedrive.*|googledrive-.*)$') {
            throw "Choose a folder that Dropbox, OneDrive and Google Drive don't sync. '$part' is synced."
        }
    }
    if (([IO.DriveInfo][IO.Path]::GetPathRoot($Folder)).DriveType -eq 'Network') { throw "Use a folder on this PC's own disk." }
    if ($used.Count -and [IO.Path]::GetFullPath($used[0]).TrimEnd('\') -ne $Folder.TrimEnd('\')) {
        throw "The apps already use $($used[0]). Nothing was changed."
    }

    # An app won't start with an empty folder while its earlier records are somewhere else.
    $roots = @{}
    $installed = Join-Path $PSScriptRoot 'Updates\installed.json'
    if (Test-Path -LiteralPath $installed) {
        $state = Get-Content -LiteralPath $installed -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($app in $state.apps.PSObject.Properties) { $roots[$app.Name] = $app.Value.root }
    }
    $desks = @($roots['Production-demand-desk'])
    $monitor = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk\monitor-config.json'
    if (Test-Path -LiteralPath $monitor) { $desks += (Get-Content -LiteralPath $monitor -Raw -Encoding UTF8 | ConvertFrom-Json).root }
    $records = @(
        @{ App = 'Ledger'; Setting = 'LEDGER_DATA'; From = @($roots['Accounting']); Old = 'data\online\directory.sqlite3'; New = 'ledger\directory.sqlite3' },
        @{ App = 'Purchasing Manager'; Setting = 'PURCHASING_DB'; From = @($roots['Purchasing Manager']); Old = 'purchasing.sqlite'; New = 'purchasing\purchasing.sqlite' },
        @{ App = 'Shipping & Receiving'; Setting = 'SHIPPING_DB'; From = @($roots['Shipping & Receiving']); Old = 'shipping.sqlite'; New = 'shipping\shipping.sqlite' },
        @{ App = 'Production Demand Desk'; Setting = 'DESK_DB'; From = $desks; Old = 'desk.sqlite'; New = 'desk\desk.sqlite' }
    )
    $move = foreach ($record in $records) {
        $new = Join-Path $Folder $record.New
        if ((Get-Saved $record.Setting) -or (Test-Path -LiteralPath $new)) { continue }
        foreach ($from in ($record.From | Where-Object { $_ } | Select-Object -Unique)) {
            $old = Join-Path $from $record.Old
            if (Test-Path -LiteralPath $old) {
                # Ledger keeps several files, the others one database each.
                if ($record.App -eq 'Ledger') { "  Ledger: everything in $(Split-Path -Parent $old) goes into $(Split-Path -Parent $new)" }
                else { "  $($record.App): $old goes to $new" }
            }
        }
    }
    if ($move) {
        throw "These apps already have records. Close them, back up, move the files below, then run this again. Nothing was changed.`n$($move -join "`n")"
    }

    $site = Join-Path $Folder 'site.json'
    $text = $null
    if (Test-Path -LiteralPath $site) {
        $about = Get-Content -LiteralPath $site -Raw -Encoding UTF8 | ConvertFrom-Json
        Write-Host "Using the existing site, $($about.name)."
    } else {
        if (!$Name) { $Name = Read-Answer 'Business name' }
        if (!$Name -or $Name.Length -gt 80) { throw 'Enter a business name of up to 80 characters.' }
        if (!$TimeZone) {
            $zones = @{ 'Eastern Standard Time' = 'America/New_York'; 'Central Standard Time' = 'America/Chicago'
                'Mountain Standard Time' = 'America/Denver'; 'US Mountain Standard Time' = 'America/Phoenix'
                'Pacific Standard Time' = 'America/Los_Angeles'; 'Alaskan Standard Time' = 'America/Anchorage'
                'Hawaiian Standard Time' = 'Pacific/Honolulu'; 'UTC' = 'UTC' }
            $TimeZone = Read-Answer 'Time zone, such as America/Chicago' $zones[[TimeZoneInfo]::Local.Id]
        }
        if ($TimeZone -cnotmatch '^(UTC|[A-Z][A-Za-z_]+(/[A-Za-z0-9_+-]+)+)$') { throw 'Enter a time zone such as America/Chicago.' }
        $id = ($Name.ToLowerInvariant() -replace '[^a-z0-9]+', '-').Trim('-')
        if ($id.Length -gt 40) { $id = $id.Substring(0, 40).Trim('-') }
        if (!$id) { $id = 'site' }
        $text = [ordered]@{
            spec = '0.2.3'; site = $id; name = $Name; currency = 'USD'; time_zone = $TimeZone; level = 1; suite = $null
            dropbox = [ordered]@{ intake = $false; exports = $false; backup = $false; bridge = $false }
        } | ConvertTo-Json
    }
    if (!$DeskId -and (Test-Path -LiteralPath (Join-Path $Folder 'desk\desk.sqlite'))) {
        $DeskId = Read-Answer "Demand Desk ID, shown after the desk's name (leave empty to skip)" (Get-Saved 'SALES_DESK_ID')
    }
    if ($DeskId -and $DeskId -cnotmatch '^[-a-z0-9_]{1,60}$') { throw 'A desk ID has only small letters, digits, hyphens and underscores.' }

    if (!(Test-Path -LiteralPath $Folder)) {
        [void][IO.Directory]::CreateDirectory($Folder)
        # A new folder on C: is readable by everyone who uses the PC. Keep this one to this account and Windows.
        $me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
        & icacls.exe $Folder /inheritance:r /grant:r "*${me}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
        if ($LASTEXITCODE) { throw "Could not make $Folder private." }
    }
    # The apps can't read a byte order mark, which Set-Content would add.
    if ($text) { [IO.File]::WriteAllText($site, $text, (New-Object Text.UTF8Encoding $false)) }
    foreach ($app in $apps) { Save ($app + '_DATA_ROOT') $Folder }
    if (!(Get-Saved 'DESK_POS_TOKEN')) {
        $bytes = New-Object byte[] 32
        $random = [Security.Cryptography.RandomNumberGenerator]::Create()
        $random.GetBytes($bytes)
        $random.Dispose()
        Save 'DESK_POS_TOKEN' (-join ($bytes | ForEach-Object { $_.ToString('x2') }))
    }
    if ($DeskId) { Save 'SALES_DESK_ID' $DeskId }

    Write-Host "Operations, Sales, Purchasing Manager, Accounting, Shipping & Receiving, Workflow, Demand Desk and Product Support will share $Folder. Close any that are open and start them again. In Demand Desk, use Restart desk in the tray menu."
    if ($roots['Accounting'] -and (Test-Path -LiteralPath (Join-Path $roots['Accounting'] 'data\ledger.sqlite3'))) {
        Write-Host "Accounting now opens the edition that connects. Books from the single-user app open with 'Launch.cmd single' in $($roots['Accounting'])."
    }
    if (!(Get-Saved 'SALES_DESK_ID')) { Write-Host 'After you create your desk, run this again and enter its ID so Sales can send it orders.' }
    Write-Host 'Then turn on sharing in Demand Desk and Accounting: https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#enable-the-feeds'
    $code = 0
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    $code = 1
}
if (!$Quiet) { [void](Read-Host 'Press Enter to close') }
exit $code
