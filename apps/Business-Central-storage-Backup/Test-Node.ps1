# Windows PowerShell. -Download also checks the real Node.js archive in isolation.
param([switch]$Download)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Ensure-Node.ps1')
$oldLocal = $env:LOCALAPPDATA
$pathBefore = $env:Path
$id = [guid]::NewGuid()
$trial = Join-Path $PSScriptRoot "node-test-$id"
New-Item -ItemType Directory -Path $trial | Out-Null
try {
    $existing = Resolve-CentralNode
    if (-not (Test-CentralNode $existing)) { throw 'Failed to use Node.' }
    $env:LOCALAPPDATA = $trial
    $stub = Join-Path $trial 'old.cmd'
    '@echo v22.0.0' | Set-Content -Encoding ascii -LiteralPath $stub
    if (Test-CentralNode $stub) { throw 'Accepted Node 22.' }
    function Get-CentralNodeCandidates { $stub }
    & {
        function Get-CentralNodePackage($Url,$File) { [IO.File]::WriteAllText($File, 'damaged') }
        try {
            Resolve-CentralNode | Out-Null
            throw 'Invalid archive accepted.'
        } catch {
            if ($_.Exception.Message -notlike '*checksum mismatch*') { throw }
        }
    }
    if ($Download) {
        $fresh = Resolve-CentralNode
        if (-not $fresh.StartsWith($trial + '\') -or -not (Test-CentralNode $fresh)) {
            throw 'Expected a private copy of Node.js.'
        }
        function Get-CentralNodePackage { throw 'Unexpected second download.' }
        if ((Resolve-CentralNode) -ne $fresh) { throw 'Private Node.js not reused.' }
        & $fresh --version
        & $fresh (Join-Path (Split-Path -Parent $fresh) 'node_modules\npm\bin\npm-cli.js') --version
        if ($LASTEXITCODE) { throw 'npm failed.' }
    }
    if ($env:Path -ne $pathBefore) { throw 'Unexpected PATH change.' }
    Write-Host 'Node setup checks passed.'
} finally {
    $env:LOCALAPPDATA = $oldLocal
    $actual = (Resolve-Path -LiteralPath $trial).Path
    if ((Split-Path -Parent $actual) -eq $PSScriptRoot -and (Split-Path -Leaf $actual) -eq "node-test-$id" -and
        -not (Get-Item -LiteralPath $actual).LinkType) {
        Remove-Item -LiteralPath $actual -Recurse -Force
    }
}
