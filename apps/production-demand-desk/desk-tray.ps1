param([switch]$SmokeTest)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\desktop-monitor.ps1" -FunctionsOnly
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type 'using System; using System.Runtime.InteropServices; public static class DeskIcon { [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr h); }'
[Windows.Forms.Application]::EnableVisualStyles()
function New-CloudIcon($color) {
    $bmp = [Drawing.Bitmap]::new(32,32)
    $g = [Drawing.Graphics]::FromImage($bmp)
    $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
    $g.SmoothingMode = 'AntiAlias'
    $g.FillEllipse($brush,1,12,15,15)
    $g.FillEllipse($brush,7,5,18,19)
    $g.FillEllipse($brush,17,13,14,14)
    $g.FillRectangle($brush,8,16,16,11)
    $pen = [Drawing.Pen]::new([Drawing.Color]::White,3)
    if ($color -eq '#049D89') { $g.DrawLines($pen,[Drawing.Point[]]@(
        [Drawing.Point]::new(10,17),[Drawing.Point]::new(14,21),[Drawing.Point]::new(22,12))) }
    else { $g.DrawLine($pen,16,10,16,18); $g.DrawLine($pen,16,20,16,23) }
    $pen.Dispose()
    $handle = $bmp.GetHicon()
    try { ([Drawing.Icon]::FromHandle($handle)).Clone() }
    finally { [void][DeskIcon]::DestroyIcon($handle); $brush.Dispose(); $g.Dispose(); $bmp.Dispose() }
}
function Format-DeskTime($ms) {
    if (!$ms) {return 'No verified check'}
    [DateTimeOffset]::FromUnixTimeMilliseconds($ms).LocalDateTime.ToString('g')
}
function Set-DeskStatus($text,$icon) {
    $headline.Text = $text
    $notify.Icon = $icons[$icon]
    $notify.Text = "Demand Desk | $text"
    $window.Icon = $notify.Icon
    $window.Text = "Production Demand Desk  -  $text"
}
function Update-DeskTray {
    try {
        $beat = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk\monitor-status.json') | ConvertFrom-Json
        $health = Get-DeskHealth $beat
        $script:previousHealth = $health
        $script:readFailures = 0
    } catch {
        # A heartbeat write can overlap this read.
        $script:readFailures++
        $health = if ($script:previousHealth -and $script:readFailures -lt 3) { $script:previousHealth } else { 'Monitor unavailable' }
    }
    $desktop.Text = "Desktop alerts  /  $health"
    try {
        $cloud = Get-DeskData '/api/sharing'
        if ($profile.Items.Count -eq 1 -and $cloud.profileNames) {
            foreach ($entry in $cloud.profileNames.psobject.Properties) {
                [void]$profile.Items.Add($entry.Value)
                $script:profileIds += $entry.Name
            }
        }
        $key = $profileIds[$profile.SelectedIndex]
        $term = $supplierSearch.Text.Trim().Normalize()
        $url = '/api/permissions?changes=1'
        $range.Enabled = $history.Checked
        $firstDay.Enabled = $lastDay.Enabled = $history.Checked -and $range.Checked
        $script:dateQuery = ''
        if ($history.Checked) {
            if ($checks.Checked) { $url = '/api/permissions?changes=0' }
            if ($key) { $url += '&profile=' + [Uri]::EscapeDataString($key) }
            if ($term) { $url += '&supplier=' + [Uri]::EscapeDataString($term) }
            if ($range.Checked) {
                $script:dateQuery = Get-DeskDates $firstDay.Value $lastDay.Value
                $url += $dateQuery
            }
            if ($pages.Count) { $url += '&before=' + $pages.Peek() }
        }
        $report = Get-DeskData $url
        if ($history.Checked -and $term -and $report.supplier -cne $term) { throw 'Supplier filter unavailable' }
        if (!$cloud.privateOnly -or !$cloud.profileNames -or $null -eq $report.alerts) {throw 'Monitor unavailable'}
        $count = $report.alerts.Count
        $backups = Get-DeskData '/api/backups'
        $unused = Test-DriveUnused $cloud $report.alerts
        $review.Text = "Review alerts ($count)"
        $lastCheck.Text = 'OneDrive ' + (Format-DeskTime $cloud.lastProbe) + ' / Google Drive ' + (Format-DeskTime $cloud.google.lastProbe)
        $coverage.Text = "$(@($cloud.profileNames.psobject.Properties).Count) profiles  /  $($cloud.results.Count + $cloud.google.results.Count) supplier records"
        $toggle.Enabled = $true
        $cadence.Enabled = $null -ne $cloud.intervalMinutes
        $cadence.Text = "Check interval  /  $($cloud.intervalMinutes) min"
        foreach ($option in $cadence.DropDownItems) { $option.Checked = $option.Tag -eq $cloud.intervalMinutes }
        $toggle.Tag = if ($cloud.pausedUntil) {'resume'} else {'pause'}
        $toggle.Text = if ($cloud.pausedUntil) {'Resume monitoring'} else {'Pause monitoring for 30 minutes'}
        $probe.Enabled = !$cloud.pausedUntil -and !$cloud.checking -and !$cloud.connecting -and !$cloud.google.busy
        $probe.Text = if ($cloud.checking -or $cloud.connecting -or $cloud.google.busy) {'Checking...'} else {'Check now'}
        $googleState = if ($cloud.google.busy) {'Checking'} elseif ($cloud.google.needsSignIn) {'Sign in required'} elseif ($cloud.google.overdue) {'Overdue'} elseif ($cloud.google.connected) {'Connected'} elseif ($cloud.google.configured) {'Disconnected'} else {'Not connected'}
        $state = if ($cloud.connecting) {'Connecting'} elseif (!$cloud.account) {'Disconnected'} elseif ($cloud.overdue) {'Check overdue'} else {'Connected'}
        if ($health -ne 'Active') {
            Set-DeskStatus "Desktop alerts | $health" 'error'
        } elseif ($cloud.pausedUntil) {
            Set-DeskStatus ('Paused until ' + [DateTimeOffset]::FromUnixTimeMilliseconds($cloud.pausedUntil).LocalDateTime.ToString('t')) 'warning'
        } elseif ($cloud.google.overdue -or ($cloud.google.configured -and !$cloud.google.connected)) { Set-DeskStatus "Google Drive $googleState" 'error' }
        elseif ($state -ne 'Connected' -and !$cloud.google.connected -and !$unused) { Set-DeskStatus "OneDrive $state" 'error' }
        elseif ($backups.error) { Set-DeskStatus 'Backup failed | see Settings, Backups' 'warning' }
        elseif ($count) { Set-DeskStatus "$(if ($unused) {'Desk running'} else {'Connected'}) | $count open alerts" 'warning' }
        elseif ($unused) { Set-DeskStatus 'Desk running | no drive connected' 'ok' }
        else { Set-DeskStatus 'Drive monitoring active' 'ok' }
        $summary.Text = "OneDrive $state  |  Google Drive $googleState  |  $($coverage.Text)"
        $checks.Enabled = $history.Checked
        $export.Visible = $history.Checked
        $ack.Visible = !$history.Checked
        $export.Enabled = !$script:worker -and $report.history.Count -gt 0
        $export.Tag = $cloud.profileNames
        $newer.Enabled = $history.Checked -and $pages.Count -gt 0
        $older.Enabled = $history.Checked -and $report.more -and $report.history.Count -gt 0
        if ($older.Enabled) { $older.Tag = $report.history[-1].id }
        $rows = if ($history.Checked) { $report.history } else {
            $report.alerts | Where-Object {
                $_.scope -eq 'connection' -or (
                    (!$key -or !$_.profile -or $_.profile -eq $key) -and
                    (!$term -or ($_.scope -eq 'supplier' -and $_.supplier.Normalize().IndexOf($term,[StringComparison]::OrdinalIgnoreCase) -ge 0))
                )
            }
        }
        $pageInfo.Text = if ($history.Checked) { "Page $($pages.Count+1)   |   $count open across all profiles" }
            else { "$(@($rows | Where-Object { $_ }).Count) shown   |   $count open across all profiles" }
        $signature = "$($history.Checked) " + ($rows | ConvertTo-Json -Compress)
        if ($signature -eq $script:shown) { Update-Selection; return }
        $selected = if ($list.SelectedItems.Count) { $list.SelectedItems[0].Tag.id }
        $list.BeginUpdate()
        try {
            $list.Items.Clear()
            foreach ($row in $rows) {
                $item = [Windows.Forms.ListViewItem]::new((Format-DeskTime $row.at))
                $item.Tag = $row
                $label = if ($row.profile) { $cloud.profileNames.($row.profile) } else { 'All profiles' }
                $provider = if ($row.source -eq 'Google Drive') {'Google Drive'} else {'OneDrive'}
                $subject = switch ($row.scope) {
                    'connection' {$provider}
                    'test' {"$provider / Profile test"}
                    default {"$provider / $($row.business) / $($row.supplier)"}
                }
                $event = if ($history.Checked) { $row.transition } elseif ($row.acknowledged) {'Seen'} else {'Open'}
                [void]$item.SubItems.AddRange([string[]]@($label,$subject,"$event - $($row.outcome)"))
                [void]$list.Items.Add($item)
                if ($selected -eq $row.id) { $item.Selected = $true }
            }
            if ($list.Items.Count -and !$list.SelectedItems.Count) { $list.Items[0].Selected = $true }
        } finally { $list.EndUpdate() }
        $script:shown = $signature
        Update-Selection
    } catch {
        if ($SmokeTest) {throw}
        $script:shown = $null
        Set-DeskStatus 'Monitor unavailable' 'error'
        $summary.Text = 'Waiting for the local monitor. Retrying automatically.'
        $lastCheck.Text = 'Cloud status unavailable'
        $coverage.Text = 'All profiles'
        $review.Text = 'Review alerts'
        $older.Enabled = $newer.Enabled = $false
        $export.Enabled = $false
        $pageInfo.Text = ''
        $probe.Enabled = $toggle.Enabled = $ack.Enabled = $cadence.Enabled = $false
        $list.Items.Clear()
        $detail.Text = 'Alert data unavailable.'
    }
}
function Update-Selection {
    $ack.Enabled = $false
    if (!$list.SelectedItems.Count) {
        $detail.Text = if ($list.Items.Count) {'Select an entry for details.'} elseif ($history.Checked) {'No matching history.'} else {'No open alerts for this selection.'}
        return
    }
    $row = $list.SelectedItems[0].Tag
    $detail.Text = $row.message
    if (!$history.Checked) {
        $ack.Enabled = !$row.acknowledged
        if ($row.latestMessage -and $row.message -ne $row.latestMessage) { $detail.Text += " Latest check: $($row.latestMessage)" }
    }
}
function Invoke-DeskAction($path,$payload) {
    try { $null = Get-DeskData $path $payload }
    catch { $notify.ShowBalloonTip(4000,'Production Demand Desk','Action failed. Check the connection and try again.',[Windows.Forms.ToolTipIcon]::Warning) }
    Update-DeskTray
}
function Confirm-DeskAction($question) {
    [Windows.Forms.MessageBox]::Show($question,'Production Demand Desk','OKCancel','Question') -eq 'OK'
}
function Invoke-DeskCommand([scriptblock]$command,$done,$failed) {
    try {
        & $command
        if ($done) { $notify.ShowBalloonTip(4000,'Production Demand Desk',$done,[Windows.Forms.ToolTipIcon]::Info) }
    } catch { [void][Windows.Forms.MessageBox]::Show("$failed $($_.Exception.Message)",'Production Demand Desk') }
}
function Start-DeskBackup {
    try {
        $saved = Get-DeskData '/api/backups' @{command='create'}
        $message = if ($saved.name) { 'Backup saved.' } else { 'Nothing has changed since the last backup.' }
        $notify.ShowBalloonTip(4000,'Production Demand Desk',$message,[Windows.Forms.ToolTipIcon]::Info)
    } catch { $notify.ShowBalloonTip(4000,'Production Demand Desk','The backup failed. See Settings > Backups in the desk.',[Windows.Forms.ToolTipIcon]::Warning) }
}
function Show-DeskReview {
    if (!$window.Visible) {
        $supplierSearch.Clear()
        $history.Checked = $false
        $profile.SelectedIndex = 0
    }
    $window.Show()
    $window.WindowState = 'Normal'
    $window.Activate()
    Update-DeskTray
}
function Start-ExportWorker($target,$filter,$changes,$labels,$term='') {
    $script:worker = [PowerShell]::Create()
    [void]$worker.AddScript({
        param($source,$target,$key,$changesOnly,$labels,$dates,$search)
        . $source -FunctionsOnly
        Export-DeskAudit $target $key $changesOnly $labels $dates $search
    }).AddArgument((Join-Path $PSScriptRoot 'desktop-monitor.ps1')).AddArgument($target).AddArgument($filter).AddArgument($changes).AddArgument($labels).AddArgument($dateQuery).AddArgument($term)
    $script:job = $worker.BeginInvoke()
}
function Start-DeskExport {
    $filter = $profileIds[$profile.SelectedIndex]
    $changes = !$checks.Checked
    $mode = if ($changes) { 'changes' } else { 'history' }
    $name = if ($filter) { $filter } else { 'all' }
    if ($range.Checked) { $name += '-' + $firstDay.Value.ToString('yyyyMMdd') + '-' + $lastDay.Value.ToString('yyyyMMdd') }
    $save = New-Object Windows.Forms.SaveFileDialog
    $save.Filter = 'CSV files (*.csv)|*.csv'
    $save.Title = 'Save all matching history to a new file'
    $save.FileName = "DriveAlerts-$name-$mode-$(Get-Date -Format yyyyMMdd-HHmmss).csv"
    $save.OverwritePrompt = $false
    try {
        $save.InitialDirectory = [IO.Directory]::CreateDirectory((Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk\Exports')).FullName
        if ($save.ShowDialog($window) -ne 'OK') { return }
        if (Test-Path -LiteralPath $save.FileName) {
            [void][Windows.Forms.MessageBox]::Show($window,'Choose a new filename. Existing files are preserved.','Audit export')
            return
        }
        $export.Enabled = $false
        $export.Text = 'Exporting...'
        Start-ExportWorker $save.FileName $filter $changes $export.Tag $supplierSearch.Text.Trim().Normalize()
        $progressTimer.Start()
    } finally { $save.Dispose() }
}
function Complete-DeskExport {
    if (!$job.IsCompleted) {return}
    $progressTimer.Stop()
    try {
        $result = $worker.EndInvoke($job)
        if ($worker.HadErrors -or !$result.Count) {throw 'Export failed'}
        $message = if ($result[0]) { "Saved $($result[0]) audit entries." } else { 'No matching entries. No file created.' }
    } catch { $message = 'Could not save the audit. Check the folder and desk connection, then retry.' }
    finally {
        $worker.Dispose()
        $script:worker = $null
        $export.Text = 'Export history CSV'
        Update-DeskTray
    }
    if ($window.Visible) { [void][Windows.Forms.MessageBox]::Show($window,$message,'Audit export') }
    else { $notify.ShowBalloonTip(4000,'Audit export',$message,[Windows.Forms.ToolTipIcon]::Info) }
}
$lockTray = [Threading.Mutex]::new($false,"Local\ProductionDemandDeskTray$SmokeTest")
try { $owner = $lockTray.WaitOne(0) } catch [Threading.AbandonedMutexException] { $owner = $true }
if (!$owner) { return }
$icons = @{ok=New-CloudIcon '#049D89';warning=New-CloudIcon '#D98105';error=New-CloudIcon '#D83D4F'}
$notify = New-Object Windows.Forms.NotifyIcon
$menu = New-Object Windows.Forms.ContextMenuStrip
$notify.ContextMenuStrip = $menu
$openDesk = $menu.Items.Add('Open desk')
$openDesk.Add_Click({Invoke-DeskCommand { Open-Desk } '' 'Could not open the desk.'})
$backupNow = $menu.Items.Add('Back up now')
$backupNow.Add_Click({Start-DeskBackup})
[void]$menu.Items.Add('-')
$headline = $menu.Items.Add('Drive monitoring')
$openDesk.Font = $headline.Font = [Drawing.Font]::new($menu.Font,[Drawing.FontStyle]::Bold)
$lastCheck = $menu.Items.Add('Last check')
$coverage = $menu.Items.Add('Profiles')
$desktop = $menu.Items.Add('Desktop alerts')
[void]$menu.Items.Add('-')
$review = $menu.Items.Add('Review alerts')
$probe = $menu.Items.Add('Check now')
$cadence = $menu.Items.Add('Check interval')
foreach ($minutes in 1,2,5,10,15) {
    $choice = $cadence.DropDownItems.Add("Every $minutes min")
    $choice.Tag = $minutes
    $choice.Add_Click({param($sender,$eventArgs) Invoke-DeskAction '/api/sharing' @{command='interval';minutes=[int]$sender.Tag}})
}
$toggle = $menu.Items.Add('Pause monitoring')
$testButton = $menu.Items.Add('Test desktop notification')
$testButton.Add_Click({
    try { Show-DeskAlert 'Test from the Demand Desk tray. No action needed.' }
    catch { [void][Windows.Forms.MessageBox]::Show('Windows could not send the test. Check Settings > System > Notifications > Production Demand Desk.','Desktop alerts') }
})
[void]$menu.Items.Add('-')
$restart = $menu.Items.Add('Restart desk')
$restart.Add_Click({
    if (Confirm-DeskAction 'Restart the desk server? Save open edits first.') {
        Invoke-DeskCommand { Restart-DeskServer } 'The desk restarted.' 'Could not restart the desk.'
        Update-DeskTray
    }
})
$openLog = $menu.Items.Add('Open server log')
$openLog.Add_Click({
    $file = Join-Path $env:LOCALAPPDATA 'ProductionDemandDesk\server.log'
    Invoke-DeskCommand { Start-Process notepad.exe ('"' + $file + '"') } '' 'Could not open the log.'
})
$quit = $menu.Items.Add('Quit')
$quit.Add_Click({
    if (Confirm-DeskAction 'Quit the desk? The desk, its feeds, backups and privacy monitoring stop until you open it from the Start menu or sign in again. Save open edits first.') {
        try { Stop-Desk } catch {
            [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Production Demand Desk')
        }
        [Windows.Forms.Application]::Exit()
    }
})
$window = New-Object Windows.Forms.Form
$window.Font = [Drawing.Font]::new('Segoe UI',10)
$window.StartPosition = 'CenterScreen'
$window.ClientSize = [Drawing.Size]::new(850,518)
$window.MinimumSize = $window.Size
$summary = New-Object Windows.Forms.Label
$summary.SetBounds(16,16,820,28)
$history = New-Object Windows.Forms.CheckBox
$history.Text = 'History'
$history.SetBounds(262,44,95,26)
$profileIds = @('')
$profile = New-Object Windows.Forms.ComboBox
$profile.AccessibleName = 'Business profile'
$profile.DropDownStyle = 'DropDownList'
$profile.SetBounds(16,44,230,28)
[void]$profile.Items.Add('All profiles')
$profile.SelectedIndex = 0
$checks = New-Object Windows.Forms.CheckBox
$checks.Text = 'Include routine checks'
$checks.SetBounds(363,44,220,26)
$pages = [Collections.Generic.Stack[long]]::new()
$range = New-Object Windows.Forms.CheckBox
$range.Text = 'Limit history to local dates'
$range.SetBounds(16,82,230,28)
$firstDay = New-Object Windows.Forms.DateTimePicker
$lastDay = New-Object Windows.Forms.DateTimePicker
foreach ($picker in @($firstDay,$lastDay)) {
    $picker.Format = 'Custom'
    $picker.CustomFormat = 'MMM dd, yyyy'
    $picker.MaxDate = [datetime]'9998-12-30'
}
$firstDay.AccessibleName = 'First day'
$lastDay.AccessibleName = 'Last day inclusive'
$firstDay.Value = [DateTime]::Today.AddDays(-6)
$lastDay.Value = [DateTime]::Today
$firstDay.SetBounds(262,82,158,28)
$through = New-Object Windows.Forms.Label
$through.Text = 'through'
$through.SetBounds(432,85,68,28)
$lastDay.SetBounds(504,82,158,28)
$window.Controls.AddRange([Windows.Forms.Control[]]@($range,$firstDay,$through,$lastDay))
$newer = New-Object Windows.Forms.Button
$newer.Text = 'Newer'
$newer.SetBounds(640,41,94,32)
$older = New-Object Windows.Forms.Button
$older.Text = 'Older'
$older.SetBounds(740,41,94,32)
$pageInfo = New-Object Windows.Forms.Label
$pageInfo.SetBounds(235,474,590,28)
$pageInfo.Anchor = 'Bottom,Left'
$list = New-Object Windows.Forms.ListView
$list.View = 'Details'
$list.FullRowSelect = $true
$list.HideSelection = $false
$list.MultiSelect = $false
$list.SetBounds(16,160,818,232)
$list.Anchor = 'Top,Bottom,Left,Right'
[void]$list.Columns.Add('Local time',158)
[void]$list.Columns.Add('Profile',175)
[void]$list.Columns.Add('Desk / supplier',250)
[void]$list.Columns.Add('Status',206)
$detail = New-Object Windows.Forms.Label
$detail.SetBounds(16,404,816,54)
$detail.Anchor = 'Bottom,Left,Right'
$ack = New-Object Windows.Forms.Button
$ack.Text = 'Acknowledge selected'
$ack.SetBounds(16,466,200,36)
$ack.Anchor = 'Bottom,Left'
$export = New-Object Windows.Forms.Button
$export.Text = 'Export history CSV'
$export.Bounds = $ack.Bounds
$export.Anchor = 'Bottom,Left'
$export.Visible = $false
$window.Controls.Add($export)
$export.Add_Click({Start-DeskExport})
$progressTimer = New-Object Windows.Forms.Timer
$progressTimer.Interval = 400
$progressTimer.Add_Tick({Complete-DeskExport})
$window.Controls.AddRange([Windows.Forms.Control[]]@($summary,$history,$profile,$checks,$newer,$older,$pageInfo,$list,$detail,$ack))
$supplierLabel = New-Object Windows.Forms.Label
$supplierLabel.Text = 'Supplier name contains'
$supplierLabel.SetBounds(16,124,230,26)
$supplierSearch = New-Object Windows.Forms.TextBox
$supplierSearch.AccessibleName = 'Supplier name contains'
$supplierSearch.MaxLength = 200
$supplierSearch.SetBounds(262,120,400,28)
$clearSearch = New-Object Windows.Forms.Button
$clearSearch.Text = 'Clear search'
$clearSearch.SetBounds(680,117,154,32)
$window.Controls.AddRange([Windows.Forms.Control[]]@($supplierLabel,$supplierSearch,$clearSearch))
$searchTimer = New-Object Windows.Forms.Timer
$searchTimer.Interval = 300
$searchTimer.Add_Tick({ $searchTimer.Stop(); Update-DeskTray })
$supplierSearch.Add_TextChanged({
    $pages.Clear()
    $searchTimer.Stop()
    $older.Enabled = $newer.Enabled = $export.Enabled = $ack.Enabled = $false
    $searchTimer.Start()
})
$clearSearch.Add_Click({ $supplierSearch.Clear(); $supplierSearch.Focus() | Out-Null })
$window.Add_FormClosing({param($s,$e) if ($e.CloseReason -eq 'UserClosing') { $e.Cancel=$true; $s.Hide() }})
$list.Add_SelectedIndexChanged({Update-Selection})
$history.Add_CheckedChanged({$pages.Clear(); Update-DeskTray})
$range.Add_CheckedChanged({$pages.Clear(); Update-DeskTray})
$firstDay.Add_ValueChanged({
    if ($firstDay.Value.Date -gt $lastDay.Value.Date) { $lastDay.Value = $firstDay.Value; return }
    $pages.Clear(); Update-DeskTray
})
$lastDay.Add_ValueChanged({
    if ($lastDay.Value.Date -lt $firstDay.Value.Date) { $firstDay.Value = $lastDay.Value; return }
    $pages.Clear(); Update-DeskTray
})
$checks.Add_CheckedChanged({$pages.Clear(); Update-DeskTray})
$profile.Add_SelectedIndexChanged({$pages.Clear(); Update-DeskTray})
function Show-OlderPage { $pages.Push($older.Tag); Update-DeskTray }
function Show-NewerPage { if ($pages.Count) { [void]$pages.Pop(); Update-DeskTray } }
$older.Add_Click({Show-OlderPage})
$newer.Add_Click({Show-NewerPage})
$ack.Add_Click({if ($list.SelectedItems.Count) { Invoke-DeskAction '/api/permissions/ack' @{id=$list.SelectedItems[0].Tag.id} }})
$toggle.Add_Click({Invoke-DeskAction '/api/sharing' @{command=$toggle.Tag}})
$probe.Add_Click({Invoke-DeskAction '/api/sharing' @{command='probe'}})
$review.Add_Click({Show-DeskReview})
$notify.Add_MouseClick({param($s,$e) if ($e.Button -eq 'Left') {Show-DeskReview}})
$timer = New-Object Windows.Forms.Timer
$timer.Interval = 15000
$timer.Add_Tick({
    if ($env:SUITE_MONITOR_VERSION -and !$SmokeTest -and !$window.Visible -and !$menu.Visible -and
        !$script:worker -and ![Windows.Forms.Form]::ActiveForm) {
        $release = Get-DeskRelease
        if ($release -and $release.version -ne $env:SUITE_MONITOR_VERSION) {
            [Windows.Forms.Application]::Exit()
            return
        }
    }
    Update-DeskTray
})
try {
    Update-DeskTray
    if ($SmokeTest) {
        $window.CreateControl()
        $null = $list.Handle
        $history.Checked = $true
        $checks.Checked = $true
        $range.Checked = $true
        $firstDay.Value = [datetime]'2000-01-01'
        $lastDay.Value = $firstDay.Value
        if ($list.Items.Count -or !$dateQuery) {throw 'Date filter ignored'}
        $range.Checked = $false
        Start-ExportWorker '' 'no-such-test-profile' $true $export.Tag 'Sample & 10%_A'
        $emptyResult = $worker.EndInvoke($job)
        if ($worker.HadErrors -or !$emptyResult.Count -or $emptyResult[0] -ne 0) {throw 'Empty export worker failed'}
        $worker.Dispose()
        $script:worker = $null
        Write-Output 'Background export worker passed'
        if ($profile.Items.Count -ne 11) { throw 'Profile list incomplete' }
        $profile.SelectedIndex = 10
        foreach ($item in $list.Items) { if ($item.Tag.profile -ne $profileIds[10]) { throw 'Incorrect profile' } }
        $profile.SelectedIndex = 0
        $supplierSearch.Text = 'Sample & 10%_A'
        Update-DeskTray
        if ($list.Items.Count) {throw 'Unexpected supplier matches'}
        $supplierSearch.Clear()
        Update-DeskTray
        Write-Output "$($notify.Text) / $($desktop.Text) / $($coverage.Text) / $($review.Text) / $($list.Items.Count) recent events"
        function Show-DeskAlert($Message) { $script:testMessage = $Message }
        $testButton.PerformClick()
        if ($script:testMessage -notlike 'Test from*') { throw 'Missing test notification' }
        $realData = ${function:Get-DeskData}
        function Confirm-DeskAction { $script:asked++; return $false }
        function Restart-DeskServer { throw 'Restarted without confirmation' }
        function Stop-Desk { $script:stopped = $true }
        $script:asked = 0
        $restart.PerformClick()
        $quit.PerformClick()
        if ($script:asked -ne 2 -or $script:stopped) { throw 'Restart and Quit must ask first' }
        function Open-Desk { $script:opened = $true }
        $openDesk.PerformClick()
        if (!$script:opened) { throw 'Open desk did nothing' }
        & {
            function Get-DeskData($path) {
                switch -Wildcard ($path) {
                    '/api/backups' { return [pscustomobject]@{error='disk full'} }
                    '/api/sharing' { return $script:testCloud }
                    default { return [pscustomobject]@{alerts=@();history=@();more=$false} }
                }
            }
            $script:testCloud = & $realData '/api/sharing'
            $history.Checked = $false
            foreach ($case in @(@{set=$false;expect='*Backup failed*'},@{set=$true;expect='*OneDrive Disconnected'})) {
                $testCloud.configured = $case.set
                Update-DeskTray
                if ($notify.Text -notlike $case.expect) { throw "Wrong tray status with a failed backup: $($notify.Text)" }
            }
            $history.Checked = $true
        }
        Write-Output 'Backup and connection status priority passed'
        function Get-DeskHealth { return 'Monitor overdue' }
        Update-DeskTray
        if ($notify.Text -notlike '*Monitor overdue') { throw 'Stale monitor should override connected status' }
        $script:fixtureCloud = Get-DeskData '/api/sharing'
        $script:fixtureRows = @(foreach ($p in $fixtureCloud.profileNames.psobject.Properties) {
            [pscustomobject]@{id=$p.Name;profile=$p.Name;scope='supplier';source='Google Drive';business='Test';supplier='Sample';outcome='shared';message='Sharing detected';at=1797918620232}
        })
        function Get-DeskData($path,$body) {
            if ($path -eq '/api/backups') { $script:backup = $body.command; return @{name='test'} }
            if ($path -eq '/api/sharing') {
                if ($body.command -eq 'interval') { $fixtureCloud.intervalMinutes = $body.minutes }
                return $fixtureCloud
            }
            if ($script:expectedDates -and !$path.Contains($script:expectedDates)) {throw 'Missing export dates'}
            if ($path -eq '/api/permissions/ack') { $script:fixtureRows[0] | Add-Member acknowledged 123 }
            $cursor = if ($path -match 'before=(\d+)') { [int]$Matches[1] } else { 54 }
            $events = @(for ($i=$cursor-1; $i -gt 0 -and $i -ge ($cursor-50); $i--) {
                [pscustomobject]@{id=$i;profile='crew';scope='supplier';supplier='Sample & 10%_A';transition='Check';outcome='private';at=1797918620232}
            })
            $searched = if ($path.Contains('&supplier=Sample%20%26%2010%25_A')) { 'Sample & 10%_A' }
            return @{alerts=$fixtureRows;history=$events;more=($cursor -gt 51);supplier=$searched}
        }
        $backupNow.PerformClick()
        if ($script:backup -ne 'create') { throw 'Back up now did nothing' }
        $history.Checked = $false
        foreach ($choice in $cadence.DropDownItems) {
            $choice.PerformClick()
            if (!$choice.Checked -or $fixtureCloud.intervalMinutes -ne $choice.Tag) {throw 'Interval selection failed'}
        }
        Write-Output 'Tray interval selection passed'
        if ($list.Items.Count -ne 10 -or !$ack.Enabled) {throw 'Expected ten selectable alerts'}
        Invoke-DeskAction '/api/permissions/ack' @{id=$list.SelectedItems[0].Tag.id}
        if ($ack.Enabled -or $list.Items[0].SubItems[3].Text -notlike 'Seen*') {throw 'Acknowledgment failed'}
        $script:fixtureRows += [pscustomobject]@{id=100;profile='';scope='connection';outcome='offline';message='Offline';at=1797918620232}
        foreach ($index in 1..10) {
            $profile.SelectedIndex = $index
            if ($list.Items.Count -ne 2 -or $list.Items[1].Tag.scope -ne 'connection' -or $list.Items[0].Tag.profile -ne $profileIds[$index]) {throw 'Profile or global alert missing'}
        }
        $supplierSearch.Text = 'ampL'
        Update-DeskTray
        if ($list.Items.Count -ne 2) { throw 'Partial match failed' }
        $supplierSearch.Text = 'absent'
        Update-DeskTray
        if ($list.Items.Count -ne 1 -or $list.Items[0].Tag.scope -ne 'connection') {throw 'Lost global warning'}
        $supplierSearch.Clear()
        $history.Checked = $true
        if (!$older.Enabled -or $newer.Enabled -or $list.Items.Count -ne 50) { throw 'Incorrect first page' }
        Show-OlderPage
        if ($older.Enabled -or !$newer.Enabled -or $list.Items.Count -ne 3 -or $list.Items[0].Tag.id -ne 3) { throw 'Incorrect older page' }
        Show-NewerPage
        if ($list.Items[0].Tag.id -ne 53) { throw 'Incorrect newer page' }
        Show-OlderPage
        $profile.SelectedIndex = 0
        if ($pages.Count -ne 0) { throw 'Filter failed to reset history' }
        Write-Output 'History paging and profile reset passed'
        $testPath = Join-Path ([IO.Path]::GetTempPath()) ("desk-audit-" + [guid]::NewGuid() + '.csv')
        try {
            $script:expectedDates = Get-DeskDates ([datetime]'2026-12-20') ([datetime]'2026-12-23')
            $total = Export-DeskAudit $testPath 'crew' $false $fixtureCloud.profileNames $expectedDates 'Sample & 10%_A'
            $script:expectedDates = ''
            $savedRows = @(Import-Csv -LiteralPath $testPath)
            if ($savedRows[52].Supplier -ne 'Sample & 10%_A') {throw 'Supplier mismatch'}
            if ($total -ne 53 -or $savedRows.Count -ne 53 -or $savedRows[52].EventID -ne 1 -or $savedRows[0].Profile -ne $fixtureCloud.profileNames.crew) {throw 'Incomplete export'}
            $blocked = $false
            try { Export-DeskAudit $testPath 'crew' $false $fixtureCloud.profileNames } catch { $blocked = $true }
            if (!$blocked -or !(Test-Path -LiteralPath $testPath)) {throw 'Overwrite guard failed'}
            if ((ConvertTo-DeskCell ' =1+1') -ne "' =1+1") { throw 'Unsafe spreadsheet cell' }
            Write-Output 'Multi-page CSV export, formula escaping and overwrite checks passed'
        } finally { if (Test-Path -LiteralPath $testPath) { Remove-Item -LiteralPath $testPath } }
        Write-Output 'Simulated ten-profile review and acknowledgment passed'
        return
    }
    $notify.Visible = $true
    $timer.Start()
    [Windows.Forms.Application]::Run()
} finally {
    $searchTimer.Dispose()
    $progressTimer.Dispose()
    if ($script:worker) { $worker.Dispose() }
    $timer.Dispose()
    $notify.Dispose()
    $menu.Dispose()
    $window.Dispose()
    foreach ($icon in $icons.Values) { $icon.Dispose() }
    $lockTray.ReleaseMutex()
    $lockTray.Dispose()
}
