# Business Suite setup for the signed-in Windows account. No administrator rights needed.
# Downloads the latest release from GitHub, checks it, then runs its Install-Suite.ps1.
#   -Package  Use a BusinessSuiteUpdate.zip you already have instead of downloading it.
#   -Quiet    Skip the closing prompt.
param([string]$Package, [switch]$Quiet)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'  # The progress bar makes large downloads very slow.
$project = 'bartytime4life/Business-Central-storage-Backup'
$asset = 'BusinessSuiteUpdate.zip'
$stage = Join-Path ([IO.Path]::GetTempPath()) ('Business-' + [guid]::NewGuid().ToString('N'))
$result = 1

function Save-Release($file) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $release = Invoke-RestMethod "https://api.github.com/repos/$project/releases/latest" -UseBasicParsing
    # The same checks as updater.py.
    if ($release.tag_name -notmatch '^suite-\d+-\d+-[a-f0-9]{10}$' -or $release.draft -or $release.prerelease -or
        $release.author.login -ne 'github-actions[bot]') { throw 'Unexpected release publisher or tag.' }
    $url = "https://github.com/$project/releases/download/$($release.tag_name)/$asset"
    $found = @($release.assets | Where-Object { $_.name -eq $asset -and $_.state -eq 'uploaded' })
    if ($found.Count -ne 1 -or $found[0].browser_download_url -ne $url -or $found[0].digest -notmatch '^sha256:[0-9a-f]{64}$') {
        throw 'The release has no verifiable package.'
    }
    Write-Host "Downloading $($release.tag_name) ($([math]::Round($found[0].size / 1MB)) MB)..."
    Invoke-WebRequest $url -OutFile $file -UseBasicParsing
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $found[0].digest.Substring(7)) {
        throw 'The download is damaged. Run setup again.'
    }
}

try {
    Write-Host 'Business Suite | Windows setup for this account'
    [void][IO.Directory]::CreateDirectory($stage)
    if ($Package) { $Package = (Resolve-Path -LiteralPath $Package).ProviderPath }
    else {
        $Package = Join-Path $stage $asset
        Save-Release $Package
    }
    $files = Join-Path $stage 'files'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($Package, $files)
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
    $info.WorkingDirectory = $files
    $info.UseShellExecute = $false
    $info.Arguments = '-NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "' + (Join-Path $files 'Install-Suite.ps1') + '"'
    $process = [Diagnostics.Process]::Start($info)
    $process.WaitForExit()
    $result = $process.ExitCode
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
} finally {
    try { if (Test-Path -LiteralPath $stage) { [IO.Directory]::Delete($stage, $true) } }
    catch { [Console]::Error.WriteLine('Temporary file cleanup: ' + $_.Exception.Message) }
}
if ($result) { [Console]::Error.WriteLine('Setup incomplete. Correct the error above and run setup again.') }
if (!$Quiet -and ![Console]::IsInputRedirected) { [void](Read-Host 'Press Enter to close') }
exit $result
