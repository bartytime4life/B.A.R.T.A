param(
    [Parameter(Mandatory=$true)][string]$Message,
    [switch]$ValidateOnly,
    [switch]$Recovered
)
$ErrorActionPreference = 'Stop'
$appId = 'BusinessSuite.CentralStorageBackup'
$key = "HKCU:\Software\Classes\AppUserModelId\$appId"
if (!(Test-Path -LiteralPath $key)) {
    New-Item -Path $key -Force | Out-Null
}
New-ItemProperty -LiteralPath $key -Name DisplayName -Value 'Central Storage Backup' -PropertyType String -Force | Out-Null
[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime] | Out-Null
$sender = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
if ($sender.Setting -and $sender.Setting -ne 'Enabled') { throw 'Windows notifications are disabled.' }
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$title = 'Google Drive draft sync needs attention'
$detail = '<text>Open Central Storage Backup to review draft sync.</text>'
if ($Recovered) {
    $title = 'Google Drive draft sync restored'
    $detail = ''
}
$xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text>' + $title + '</text><text>' +
    [Security.SecurityElement]::Escape($Message) + '</text>' + $detail + '</binding></visual></toast>')
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
$toast.Group = 'DraftSync'
$toast.Tag = 'Pending'
if (!$ValidateOnly) { $sender.Show($toast) }
