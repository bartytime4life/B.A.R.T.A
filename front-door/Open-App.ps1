# Existing app shortcuts join the enrolled localhost launcher; otherwise keep the old start step.
param([Parameter(Mandatory=$true)][string]$App,
      [Parameter(Mandatory=$true)][string]$Legacy,
      [switch]$Desk)
$ErrorActionPreference = 'Stop'
$directory = if ($env:BARTA_INSTALLATION) { $env:BARTA_INSTALLATION } else { Join-Path $env:LOCALAPPDATA 'Business Suite\Network' }
if (Test-Path -LiteralPath (Join-Path $directory 'live\network.json')) {
    & (Join-Path $PSScriptRoot 'Ensure-Node.ps1') server.mjs --installation $directory --app $App --open
    if ($LASTEXITCODE) { throw 'The app did not start. Check the Business Suite message.' }
} elseif ($Desk) {
    & (Join-Path (Split-Path $PSScriptRoot -Parent) 'Open-Desk.ps1') -App $Legacy
} else {
    & (Join-Path $Legacy 'Launch.cmd')
}
