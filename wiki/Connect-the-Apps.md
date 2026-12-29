# Connect the apps

Four apps put copies of their records in one shared folder, and the others read them. Setting it up takes a few answers, once.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../docs/images/graphics/data-flow-dark.svg">
  <img alt="Which app publishes what, and who reads it. Demand Desk, Purchasing, Shipping and Accounting each publish their own records to the shared folder. Sales, Operations, Workflow and Product Support read them." src="../docs/images/graphics/data-flow-light.svg" width="100%">
</picture>

## 1. Choose the shared folder

Open **Start > Business Suite > Connect the apps**. It asks for:

| Question | Advice |
| --- | --- |
| Folder | `C:\SiteData` is offered. Use the computer's own disk, **not** Dropbox, OneDrive or Google Drive |
| Business name | As it should appear in the apps |
| Time zone | Where the work happens. It decides what "today" and "late" mean |

Close the B.A.R.T.A page and open it again, so that the apps see the folder.

## 2. Turn on each link

| In this app | Do this |
| --- | --- |
| Production Demand Desk | **Settings → Export files → Turn on**. Choose the right desk: one desk can share, and it can't be changed later |
| Accounting | **Settings → Shipping & Receiving → Share customers and read shipments** |
| Accounting | **Settings → Purchasing Manager → Read orders** |
| Sales | Run **Connect the apps** once more and enter the desk's ID. Then **Send to Desk** appears |

Employee Portal, Payroll, Product Support, Maintenance and Compliance & Safety have their own links. Their [app pages](Home.md#find-your-app) say what they share.

## 3. See that it works

Open **Operations → Checks & feeds**. Each app that shares should be listed as read. Then follow one small order with [this guide](Follow-an-Order.md).

> [!IMPORTANT]
> Anyone who can open the shared folder can read it, and it includes customer addresses. Never edit or delete a file there.
