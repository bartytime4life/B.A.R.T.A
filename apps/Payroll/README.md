# Payroll

**Who gets paid what on Friday, who approved it, and which taxes are due because of it?**

Payroll is the Business Suite app for paying employees. It turns hours and salaries into gross pay, federal taxes, deductions and take-home pay, keeps time off balances, asks a second person to approve, and makes the files that payroll services and accounting programs take. It runs on your own computer with Node.js 24 and nothing else to install.

![A payroll waiting for approval, with one changed pay rate shown above the totals](docs/images/payroll.png)

*Fictional people from the built-in sample.*

> **Version 0.1. Check it before you pay anyone from it.** It does not move money, file tax forms or hold state tax tables. Run it beside your current payroll for at least two paydays and compare every amount. [What it does not do](docs/limits.md)

## Two ways to use it

| | Payroll works it out | A payroll service pays |
| --- | --- | --- |
| Who calculates the final amounts | This app | ADP, Paychex, Gusto or another service |
| Who pays people and files taxes | You | The service |
| What you do here | Enter hours, approve, pay, record the tax payments | Enter hours, send the hours file, upload the service's register, check the differences, approve |
| What goes to Accounting | One balanced journal | One balanced journal, from the service's amounts |

The second way is the safer start, because the service stays responsible for payments and filings.

## Try the sample

**Without installing anything:** download [docs/demo.html](docs/demo.html) (choose **Download raw file**) and open it. There is also a [one-page brief](docs/brief.pdf) to print.

**The app itself:**

Double-click `Demo.cmd` on Windows, or run:

```
node server.mjs --demo
```

Open http://127.0.0.1:4421. The sample is made up and is gone when you close it.

## Start for real

With the Business Suite, [run its setup](docs/install.md#install) and open **Start > Business Suite > Payroll**. On its own, double-click `Launch.cmd` or run `node server.mjs`, and open http://127.0.0.1:4420. Create the first owner account, then follow the [user guide](docs/user-guide.md).

## Guides

- [User guide](docs/user-guide.md): set up, run a payroll, fix a mistake
- [Work with other systems](docs/compatibility.md): ADP, Paychex, Gusto, QuickBooks, Xero and the suite
- [Hours and register files](docs/files.md): the columns Payroll reads
- [What it does not do](docs/limits.md)
- [Install, back up, move and remove](docs/install.md)
- [Why it is built this way](docs/design.md): the review of the suite and of leading payroll systems
- [Security](SECURITY.md)

## Check the code

```
node --test
```
