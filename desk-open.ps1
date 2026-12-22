# The Start menu shortcut runs this. It starts whatever is not running, then opens the desk.
param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\desktop-monitor.ps1" -FunctionsOnly
try {
    # A second monitor exits at once.
    Start-Process -FilePath "$PSHOME\powershell.exe" -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -ArgumentList (
        '-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $PSScriptRoot 'desktop-monitor.ps1') + '"')
    Open-Desk -NoBrowser:$NoBrowser
} catch {
    if ($NoBrowser) { throw }
    Add-Type -AssemblyName System.Windows.Forms
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Production Demand Desk')
}
