# rclone is only used by the optional drive connectors. Never start an authorization flow here.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
# Windows can briefly retain a sharing lock after the version probe exits.
function Invoke-DeskFileOperation([scriptblock]$Operation) {
    for ($attempt = 0; ; $attempt++) {
        try { & $Operation; return }
        catch {
            $cause = $_.Exception.GetBaseException()
            if ($attempt -ge 4 -or $cause -isnot [IO.IOException] -or
                ($cause.HResult -band 65535) -notin 32,33) { throw }
            Start-Sleep -Milliseconds (100 * (1 -shl $attempt))
        }
    }
}

function Clear-DeskStage([string]$StagePath) {
    try {
        if ((Test-Path -LiteralPath $StagePath) -and !(Get-Item -LiteralPath $StagePath).LinkType) {
            foreach ($file in 'rclone.zip','rclone.exe') {
                Invoke-DeskFileOperation { [IO.File]::Delete((Join-Path $StagePath $file)) }
            }
            [IO.Directory]::Delete($StagePath)
        }
    } catch {
        Write-Warning "Optional drive setup left temporary files in $StagePath. $($_.Exception.Message)"
    }
}

$folder = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk'
$arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$arch = $arch.ToLowerInvariant()
$hashes = @{
    amd64 = 'dd427474e0cdb8bf1461c742340c893f153ec7bede92e5c1c80659248ec1dfa8'
    arm64 = '66b5f01604aa913284689a6b0c1111523c4d8317d47650232cf995a9fe50f805'
}
$package = "rclone-v1.76.1-windows-$arch"
$dest = Join-Path $folder $package
$exe = Join-Path $dest 'rclone.exe'
function Test-DeskRclone([string]$File) {
    try {
        $result = & $File version 2>$null
        return ($LASTEXITCODE -eq 0 -and $result[0] -match '^rclone v')
    } catch { return $false }
}
if ($env:DESK_RCLONE) {
    if (!(Test-DeskRclone $env:DESK_RCLONE)) { Write-Warning 'Check DESK_RCLONE before connecting a drive.' }
    return
}
if (Test-DeskRclone $exe) { return }
if (Test-Path -LiteralPath $exe) { Write-Warning "Check the existing rclone at $exe. It was left unchanged."; return }
$stage = Join-Path $folder ('setup-' + [guid]::NewGuid().ToString('N'))
try {
    if (!$hashes[$arch]) { throw "Unsupported architecture $arch" }
    [void][IO.Directory]::CreateDirectory($stage)
    $zip = Join-Path $stage 'rclone.zip'
    Write-Host 'Installing rclone for Demand Desk drive checks...'
    Invoke-WebRequest -UseBasicParsing -Uri "https://downloads.rclone.org/v1.76.1/$package.zip" -OutFile $zip -TimeoutSec 180
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $stream = [IO.File]::OpenRead($zip)
    try {
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $actual = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
        finally { $sha.Dispose() }
        if ($actual -ne $hashes[$arch]) { throw 'rclone checksum mismatch' }
        $stream.Position = 0
        $archive = [IO.Compression.ZipArchive]::new($stream)
        try {
            $candidate = Join-Path $stage 'rclone.exe'
            [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("$package/rclone.exe"), $candidate)
        } finally { $archive.Dispose() }
    } finally { $stream.Dispose() }
    if (!(Test-DeskRclone $candidate)) { throw 'rclone version check failed' }
    [void][IO.Directory]::CreateDirectory($dest)
    Invoke-DeskFileOperation { [IO.File]::Move($candidate, $exe) }
} catch {
    Write-Warning "Optional drive checks unavailable. Retry Install.cmd. $($_.Exception.Message)"
} finally {
    Clear-DeskStage $stage
}
