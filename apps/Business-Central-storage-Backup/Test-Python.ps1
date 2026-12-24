# Exercise discovery and optional real Python.org installation in a temporary local profile.
param([switch]$Download)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Ensure-Python.ps1')
$profileRoot = $env:LOCALAPPDATA
$initialPath = $env:Path
$trial = Join-Path $PSScriptRoot ('Python trial ' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $trial | Out-Null
try {
    $python = Resolve-CentralPython
    if (-not (Test-CentralPython $python)) { throw 'Could not validate Python with Tk.' }
    if ((Resolve-CentralPython -Preferred $python) -ne $python) { throw 'Working Python was not reused.' }
    $env:LOCALAPPDATA = $trial
    function Get-CentralPythonCandidates { return }
    function Invoke-WebRequest {
        param($Uri, [switch]$UseBasicParsing, $OutFile, $TimeoutSec, $ErrorAction)
        [IO.File]::WriteAllText($OutFile, 'not a valid Python package')
    }
    try {
        Resolve-CentralPython | Out-Null
        throw 'A corrupted Python package was accepted.'
    } catch {
        if ($_.Exception.Message -notlike '*checksum mismatch*') { throw }
    }
    Remove-Item -LiteralPath Function:Invoke-WebRequest
    if ($Download) {
        $fresh = Resolve-CentralPython
        if (-not $fresh.StartsWith($trial + '\') -or -not (Test-CentralPython $fresh)) {
            throw 'Private Python not installed.'
        }
        function Invoke-WebRequest { throw 'Unexpected second download.' }
        if ((Resolve-CentralPython) -ne $fresh) { throw 'Private Python not reused.' }
        & $fresh -I -B -c "import sys,sqlite3,tkinter; print(sys.version, 'Tk',tkinter.TkVersion,'SQLite',sqlite3.sqlite_version)"
        if ($LASTEXITCODE) { throw 'Private runtime check failed.' }
    }
    if ($env:Path -ne $initialPath) { throw 'Setup changed PATH.' }
    Write-Host 'Python setup checks passed.'
} finally {
    $env:LOCALAPPDATA = $profileRoot
    $actual = (Resolve-Path -LiteralPath $trial).Path
    if ((Split-Path -Parent $actual) -eq $PSScriptRoot -and (Split-Path -Leaf $actual) -match '^Python trial [a-f0-9-]{36}$' -and
        -not (Get-Item -LiteralPath $actual).LinkType) {
        Remove-Item -LiteralPath $actual -Recurse -Force
    }
}
