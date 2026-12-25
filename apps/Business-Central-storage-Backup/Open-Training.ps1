# Opens Training with its link to Workflow, starting either one if it is closed.
param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'Start-Suite.ps1') -TrainingOnly
if (!$NoBrowser) { Start-Process 'http://127.0.0.1:4400/' }
