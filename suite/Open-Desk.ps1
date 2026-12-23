param([Parameter(Mandatory=$true)][string]$App)
$ErrorActionPreference = 'Stop'
$monitor = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk'
$config = Join-Path $monitor 'monitor-config.json'
if (Test-Path -LiteralPath $config) {
    # Older monitors have only the original login task and browser endpoint.
    $open = Join-Path $monitor 'desk-open.ps1'
    $saved = Get-Content -Raw -Encoding UTF8 -LiteralPath $config | ConvertFrom-Json
    if ($saved.appRoot -eq $App -or (!$saved.appRoot -and $saved.root -eq $App)) {
        $open = Join-Path $App 'desk-open.ps1'
    }
    if (Test-Path -LiteralPath $open) { & $open }
    else { Start-Process 'http://127.0.0.1:4387/operations.html' }
} else {
    & (Join-Path $App 'install-monitor.ps1')
}
