# Operations

[![Operations · A fictional order for 48 wheels with 36 received and 42 billed](docs/images/operations.svg)](docs/guide/Client-demo.md)

**A local review dashboard for production, purchasing, shipping and accounts payable.** Follow a sale to the parts it needs, the order that bought them, the delivery at the dock and the vendor bill in Ledger. Open a finding to see the evidence and who should check it.

**[Client brief · PDF](docs/Operations-brief.pdf)** &nbsp; · &nbsp; **[Five-minute demo](docs/guide/Client-demo.md)** &nbsp; · &nbsp; **[Field guide](https://github.com/bartytime4life/Operations/wiki)** &nbsp; · &nbsp; **[Windows suite](https://github.com/bartytime4life/Business-Central-storage-Backup/releases/latest)**

[![Operations checks](https://github.com/bartytime4life/Operations/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/bartytime4life/Operations/actions/workflows/test.yml) &nbsp; Node.js 24+ &nbsp; · &nbsp; Windows & Linux &nbsp; · &nbsp; Read-only review of business records

## Try one order

[Download the ZIP](https://github.com/bartytime4life/Operations/archive/refs/heads/main.zip), extract it and run this command from the project folder. The demo uses fictional data and needs no package installation, accounts or connected apps.

```sh
node server.mjs --demo
```

Open [Operations on this computer](http://127.0.0.1:4350/). Look for **Sample data**. Stop the server with Ctrl+C. For a portable demonstration, run `npm run preview` and open `dist/Operations-Demo.html` or `dist/Operations-Pickup-Review.html` offline.

### A bill can come in under budget and still need review

Open **Bill needs a three-way review**. The sample bill totals **$4,116**, which is $60 less than the full order. Compare the quantities and prices separately and two questions emerge.

| Evidence for PO-4002 | What the team sees | Who checks next |
| --- | --- | --- |
| Order and receipt | 48 ordered, 36 delivered and posted, 42 billed | Receiving checks for six more wheels |
| Agreed and billed prices | $87 ordered, $98 billed per wheel | Purchasing checks for an approved change |
| Revised need | The plan increased from 48 to 60 after ordering | Planning checks the extra requirement |

Payables can now ask for the missing evidence before deciding what to do in Ledger. Operations never approves a payment or changes a source record.

<details open>
<summary><strong>Explore the sample dashboard</strong> · Six findings across four feeds</summary>

![Smoky Hill Cycles sample dashboard with priority and role filters, inbound progress, returns and source counts](docs/images/overview.png)

</details>

### See what is still waiting at the dock

![Fictional outbound order with 10 shipped, 2 packed and 18 remaining](docs/images/dispatch.svg)

Search **Outbound** for `SO-1002`. Select `DS-2002` and follow its shipments. When a sale changes after packing, Operations can withhold an unsafe estimate. [Follow the complete shift](docs/guide/Review-a-shift.md) or [see how quantities and balances work](docs/guide/Metrics-and-reports.md).

## Connect the business suite

Four apps publish to a shared local folder. Operations verifies the manifests and batches, compares linked records and presents a review queue. Corrections stay with the source apps. A verified feed can be empty or out of date. Check the latest records before acting.

[![How four publishers feed the local review, exports and optional summaries](docs/images/suite.svg)](docs/guide/Connect-the-suite.md)

| Publisher | Shared root setting | Evidence |
| --- | --- | --- |
| [Production Demand Desk](https://github.com/bartytime4life/production-demand-desk) | `DESK_DATA_ROOT` | Sales, material requirements, fulfillment and return decisions |
| [Purchasing Manager](https://github.com/bartytime4life/purchasing-manager) | `PURCHASING_DATA_ROOT` | Suppliers, items, stock, orders and receipts |
| [Shipping & Receiving](https://github.com/bartytime4life/bartytime4life-Shipping---Receiving) | `SHIPPING_DATA_ROOT` | Arrivals, departures and supported return links |
| [Online Ledger](https://github.com/bartytime4life/Accounting) | `LEDGER_DATA_ROOT` | Order-linked vendor bills, payments and corrections |

[Sales](https://github.com/bartytime4life/Sales) sends confirmed lines through Desk. [Workflow](https://github.com/bartytime4life/Workflow) can turn saved findings into tasks. [Central Storage Backup](https://github.com/bartytime4life/Business-Central-storage-Backup) protects installations and supports optional draft recovery.

**Already have a site?** Put its absolute folder path on one line in `operations-root.txt` beside `server.mjs`. Start with `node server.mjs` or **Launch.cmd** on Windows. Explicit `--root` wins over `OPERATIONS_DATA_ROOT`, then the local path file. Without a setting, the dashboard shows a sample. Keep `site.json`, `outbox` and all business files outside the repo.

> [!IMPORTANT]
> Run on a trusted workstation. Operations has no sign-in and listens on loopback. A normal Windows launch can configure and request Central backups. Explicit `--demo` skips that request. Keep exports private. Never put a live database in a synchronized folder.

## Guides and support

| Get started | Run a shift | Manage the installation |
| --- | --- | --- |
| [Install and launch](docs/guide/Install-and-launch.md) | [Review a shift](docs/guide/Review-a-shift.md) | [Backups and drafts](docs/guide/Backups-and-drafts.md) |
| [Connect all four feeds](docs/guide/Connect-the-suite.md) | [Read and export reports](docs/guide/Metrics-and-reports.md) | [Move or uninstall](docs/guide/Move-or-uninstall.md) |
| [Pilot plan](docs/guide/Client-demo.md) | [Checks and limitations](docs/operating-guide.md) | [Troubleshoot](docs/guide/Troubleshooting.md) |

Use the **?** in the dashboard for help without leaving the review. The [local field guide](docs/guide/Home.md) is included with the source.

## Engineering and verification

```sh
npm test
npm ci --ignore-scripts
npm run preview
npm run test:browser
```

The Node suite uses synthetic outboxes. Chrome checks desktop, tablet and touch layouts at five widths. `npm run guide` refreshes the screenshots, data graphics and PDF. `npm run wiki` validates links and builds the wiki without publishing it. See [documentation maintenance](docs/maintaining.md).

[Project history](docs/guide/Project-history.md) · [Four-app and six-app exercises](docs/verification.md) · [File contract](docs/alignment/README.md) · [Reconciliation rules](docs/alignment/reconciliation.json)
