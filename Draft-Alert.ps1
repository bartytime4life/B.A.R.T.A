param(
    [Parameter(Mandatory=$true)][string]$Message,
    [switch]$ValidateOnly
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
$xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text>Google Drive draft sync needs attention</text><text>' +
    [Security.SecurityElement]::Escape($Message) + '</text><text>Open Central Storage Backup to review draft sync.</text></binding></visual></toast>')
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
$toast.Group = 'DraftSync'
$toast.Tag = 'Pending'
if (!$ValidateOnly) { $sender.Show($toast) }
