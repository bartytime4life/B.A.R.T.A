param(
    [string]$Roster = "$PSScriptRoot\editors.csv",
    [switch]$Apply
)
$ErrorActionPreference = 'Stop'
$files = (Invoke-RestMethod 'http://127.0.0.1:4387/api/feeds').connectors.files
$rows = @(Import-Csv -LiteralPath $Roster -Encoding UTF8)
if (!$rows.Count) {
    Write-Output 'No authorized recipients supplied. No access changes.'
    return
}
$root = (Get-Item -LiteralPath $env:OneDrive).FullName.TrimEnd('\') + '\'
$base = (Get-Item -LiteralPath "$PSScriptRoot\suppliers").FullName
if (!$base.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)) { throw 'Outside OneDrive' }
$plan = foreach ($row in $rows) {
    $match = @($files | Where-Object { $_.desk -ceq $row.desk -and $_.supplier -ceq $row.supplier })
    if ($match.Count -ne 1 -or $match[0].state -ne 'Ready') { throw 'Unknown or unavailable supplier' }
    $email = $row.email.Trim()
    if (!$email -or ([mailaddress]$email).Address -ne $email) { throw 'Invalid recipient' }
    $csv = Get-Item -LiteralPath $match[0].file
    $folder = $csv.Directory
    if ($row.desk -cnotmatch '^[-a-z0-9_]{1,60}$' -or
        $folder.Parent.FullName -ne "$base\desk-$($row.desk)" -or
        $folder.Name -cnotmatch '^supplier-[a-z0-9-]*-[a-f0-9]{20}$' -or
        $csv.Name -ne 'shipments.csv') { throw 'Unexpected supplier path' }
    [pscustomobject]@{ Folder=$folder.FullName.Substring($root.Length).Replace('\','/'); Editor=$email }
}
if (!$Apply) { $plan; return }
Import-Module Microsoft.Graph.Authentication
Connect-MgGraph -Scopes Files.ReadWrite -ContextScope Process -NoWelcome
try {
    foreach ($group in ($plan | Group-Object Folder)) {
        $path = ($group.Name.Split('/') | ForEach-Object { [uri]::EscapeDataString($_) }) -join '/'
        $item = Invoke-MgGraphRequest -Method GET -Uri "https://graph.microsoft.com/v1.0/me/drive/root:/$path"
        if (!$item.id -or !$item.ContainsKey('folder') -or $item.remoteItem) { throw 'Check cloud folder ownership' }
        $uri = "https://graph.microsoft.com/v1.0/me/drive/items/$($item.id)"
        $children = Invoke-MgGraphRequest -Method GET -Uri "$uri/children"
        if ($children.'@odata.nextLink' -or $children.value.Count -ne 1 -or
            $children.value[0].name -ne 'shipments.csv' -or !$children.value[0].file) { throw 'Review folder contents before sharing' }
        $allowed = @($group.Group.Editor | Sort-Object -Unique)
        function Get-CurrentEditors {
            $result = Invoke-MgGraphRequest -Method GET -Uri "$uri/permissions"
            if ($result.'@odata.nextLink' -or !$result.value.Count) { throw 'Incomplete permission list' }
            foreach ($entry in $result.value) {
                if ($entry.roles -contains 'owner') { continue }
                $address = $entry.grantedToV2.user.email
                if (!$address) { $address = $entry.grantedTo.user.email }
                if ($entry.link -or !$address -or $address -notin $allowed -or $entry.roles -notcontains 'write') {
                    throw "Review existing access in OneDrive for $($group.Name)"
                }
                $address
            }
        }
        $current = @(Get-CurrentEditors)
        foreach ($email in $allowed) {
            if ($email -in $current) { continue }
            $body = @{ recipients=@(@{email=$email}); roles=@('write'); requireSignIn=$true; sendInvitation=$false } | ConvertTo-Json -Depth 4
            Invoke-MgGraphRequest -Method POST -Uri "$uri/invite" -Body $body -ContentType 'application/json' | Out-Null
            $current = @(Get-CurrentEditors)
            if ($email -notin $current) { throw 'Grant attempted but editor access could not be verified' }
        }
        Write-Output "Verified named editors for $($group.Name)"
    }
} finally {
    Disconnect-MgGraph | Out-Null
}
