# Troubleshooting

[Field guide](Home.md) / Help · [Connection checklist](Connect-the-suite.md)

**Start with the site name and the latest change.** Open **Checks & feeds**, select each source and record the state, current record count and latest change. Compare with the last known business event. A verified manifest can represent an empty feed.

![Checks and source coverage in the fictional demo](../images/coverage.png)

## Symptoms and first actions

| Symptom | Check first | How to confirm recovery |
| --- | --- | --- |
| Browser cannot connect | Is the correct local process still running? Read its printed address. Another app may own the default port | Open the printed loopback URL on the host. Try `--port 4352` for a separate test |
| Sample data appears | Check `--demo`, then the active process's root, environment and local path file | Restart and verify the actual business name |
| Site rejected at startup | Absolute local directory, valid `site.json`, supported 0.2.x definition, USD and valid time zone | Open a read-only report. Never relabel a different business |
| **No feed** | A publisher may have no manifest. Check its app, active database, company selection and export settings | The publisher creates its own manifest. Refresh and compare a record |
| **Rejected** | Select the card. Look for a missing batch, hash or byte mismatch, unlisted file, incompatible version or wrong site | Let publication finish, then retry. If it persists, preserve evidence and republish from the owning app |
| **Verified** with zero records | First-time setup may be incomplete, the publisher may be empty, or the selected business may be wrong | Match a known published ID or explicitly record that transaction coverage is untested |
| **Partial** or **Unavailable** | Look at each check's evidence requirements | Confirm the required fields and source versions. Some checks cannot run even with four green cards |
| Search misses a Sales order | Was the order confirmed, accepted and published by Desk? | Search by Sales number after publication. Hand-entered references may be excluded |
| Quantity shows a dash | Inconsistent pack, cancelled shipment, missing acknowledgment or unsupported input | Check the exact item, movement, revision and replacement decision |
| Backup reports duplicate folders | Check Central's discovery paths and app registration for multiple clones | Identify the active database and verify a backup. Keep both copies until ownership is known |
| Nightly review absent | Check the host process, site clock, `--watch` flag, permissions and hard-link support | Check the next saved summary date and digest. A manual `--watch --report` writes immediately |
| Drive connected, draft absent | Compare workspace, browser profile, site, operator status and online check time | Verify the matching saved entry or deletion in Central. Keep the original browser open until saved |

## First setup keeps returning

A successful browser connection only confirms the server is listening. Opening a form or filling a password does not create a workspace.

1. In **Purchasing**, finish **Create workspace** using real company settings. Confirm the app opens its overview. Demo mode does not publish.
2. In **Shipping**, complete **Create account** and check that the normal receiving screen opens.
3. In **online Ledger** on port 8766, create the account **and** the company. Confirm the company is listed and **Read orders** is active for it. Port 8765 serves the separate single-user app.
4. If the form reappears, record any validation message, confirm you used the same host and port, then check the active data path and process account. Avoid creating a duplicate company to work around a path mismatch.

## Safe diagnostics

These commands check the sample and a real site separately. Run them in the Operations folder. Replace the example path. The second command prints only aggregate feed status in PowerShell.

```powershell
node server.mjs --demo --report | ConvertFrom-Json | Select-Object demo, today
$review = node server.mjs --root "C:\SiteData" --report | ConvertFrom-Json
if ($review) {
  $review.feeds.PSObject.Properties | ForEach-Object {
    [pscustomobject]@{ Source = $_.Name; State = $_.Value.state; Records = $_.Value.records; Latest = $_.Value.latestAt }
  }
}
```

If escalation is needed, provide the app revision, operating system, Node version, affected module, exact redacted error, time zone and steps using fictional data. Never attach databases, full reports, manifests with business identifiers, passwords, browser storage or backup archives to a public issue.

[Report a reproducible problem](https://github.com/bartytime4life/Operations/issues/new) · [Recovery drill](Backups-and-drafts.md)
