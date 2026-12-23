# Downloads the latest version when this folder is a Git checkout, then installs it.
param([switch]$NoUpdate,[switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$git = Get-Command git.exe -ErrorAction SilentlyContinue | Select-Object -First 1
if ($NoUpdate) { Write-Host 'Using the version in this folder.' }
elseif (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot '.git'))) {
    Write-Host 'This folder is not a Git checkout. Using the version already here.'
} elseif (!$git) { Write-Warning 'Git was not found. Using the version already here.' }
else {
    $branch = & $git.Source -C $PSScriptRoot rev-parse --abbrev-ref HEAD
    if ($LASTEXITCODE) { Write-Warning 'Git could not read this folder. Using the version already here.' }
    elseif ($branch -ne 'main') { Write-Warning "This folder is on branch '$branch', not main. Using the version already here." }
    else {
        Write-Host 'Downloading the latest version...'
        & $git.Source -C $PSScriptRoot pull --ff-only
        if ($LASTEXITCODE) { Write-Warning 'The update could not be downloaded (see above). Using the version already here.' }
    }
}
& (Join-Path $PSScriptRoot 'Install.cmd') /quiet
if ($LASTEXITCODE) { Write-Warning 'Central Storage Backup setup failed. Check Python 3.13+ with Tk and retry Install.cmd /quiet.' }
# A new process runs the installer that was just downloaded.
$arguments = @('-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $PSScriptRoot 'install-monitor.ps1'))
if ($NoBrowser) { $arguments += '-NoBrowser' }
& (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') @arguments
exit $LASTEXITCODE
