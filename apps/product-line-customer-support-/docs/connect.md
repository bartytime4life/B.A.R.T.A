# Connect the other apps

Product Support works alone. Connected, it shows the order, delivery and return behind a case, and can put reminders in Workflow.

## Read orders, shipments and customers

The suite's apps share records in one folder, such as `C:\SiteData`. If yours do already, set the same folder for Product Support as a Windows user variable and start it again:

```powershell
[Environment]::SetEnvironmentVariable('SUPPORT_DATA_ROOT','C:\SiteData','User')
```

If they don't yet, start with [Start > Business Suite > Connect the apps](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Business-Central-storage-Backup/suite/README.md#connect-the-apps).

| From | What it gives |
| --- | --- |
| Production Demand Desk | Orders, also the ones that came from Sales |
| Shipping & Receiving | Shipments, tracking numbers and customer returns |
| Ledger | Customer names |
| Purchasing Manager | Product names |

**Settings > Shared records** shows whether each one can be read. If a file is damaged, nothing from that app is shown until it is right again. Product Support never writes to this folder. Its own records stay in `Business Suite Data/Support`.

## Put reminders in Workflow

Create an account for Product Support in Workflow, then set these user variables and start again:

| Name | Value |
| --- | --- |
| `WF_URL` | `http://127.0.0.1:4370`, or Workflow's HTTPS address |
| `WF_LOGIN`, `WF_PASSWORD` | The account you made |
| `WF_SITE` | The site ID in `site.json` |
| `WF_DUTY` | Who gets the tasks. `requester` (Sales / requester) unless you choose another |

Other suite apps use the same names. If one of them has these set already, tasks from both are added under that account.

A task has the case number and a date, not the customer's name or what they wrote. Sending the same reminder twice makes one task.

## Links to the apps

**Settings > Other apps** links to each app and shows whether it is running on this computer. If an app has another address, set it with a name such as `SUPPORT_SALES_URL`.
