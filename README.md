# B.A.R.T.A

Business Automation, Reporting & Transformation Architecture

Every Business Suite app in one repository.

## Install the full suite

Download **BusinessSuiteSetup.ps1** from the [latest B.A.R.T.A release](https://github.com/bartytime4life/B.A.R.T.A/releases/latest) for Windows. Open **Start → Business Suite → B.A.R.T.A** for your installed apps. The demo kit contains fictional exercises only.

The [launcher guide](front-door/README.md) covers normal and sample mode, IT Helpdesk and Marketing & Advertising. Check Central Storage's verified database inventory for the local helpdesk and marketing records; stop the launcher before putting recovered databases back. For an existing standalone Ledger server, [move the server](docs/move-ledger-server.md) before changing your update procedure.

## Source and maintenance

Use this repository for issues, fixes, installers, guides and release checks. Each app lives under `apps/<name>`. For a source ZIP, extract the whole repository and open the relevant folder before following an app guide. Older app instructions may still point to a standalone repository. Use the directories below and this repository’s releases instead.

[Repository retirement review](docs/retirement.md)

**This is the real repository.** Change the apps here. Since December 25, 2026, PCs get their updates from
[this repository's releases](https://github.com/bartytime4life/B.A.R.T.A/releases/latest), and the separate
repositories no longer reach them.

[How the move went, and what is left of it](docs/switch-over.md)

Each app keeps its own guide and its full history. To see an app's older history, open the commit listed for it
in [suite.json](suite.json).

- [Sales](apps/Sales/README.md)
- [production-demand-desk](apps/production-demand-desk/README.md)
- [purchasing-manager](apps/purchasing-manager/README.md)
- [bartytime4life-Shipping---Receiving](apps/bartytime4life-Shipping---Receiving/README.md)
- [Accounting](apps/Accounting/README.md)
- [Operations](apps/Operations/README.md)
- [Workflow](apps/Workflow/README.md)
- [Employee-portal](apps/Employee-portal/README.md)
- [Maintenance](apps/Maintenance/README.md)
- [compliance-safety](apps/compliance-safety/README.md)
- [Continuing-Education-Training](apps/Continuing-Education-Training/README.md)
- [Business-Central-storage-Backup](apps/Business-Central-storage-Backup/README.md)
- [Payroll](apps/Payroll/README.md)
- [product-line-customer-support-](apps/product-line-customer-support-/README.md) (Product Support)
