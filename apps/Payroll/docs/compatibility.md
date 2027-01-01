# Work with other systems

Payroll exchanges files. It does not sign in to any payroll service, and no service needs access to your computer.

**None of these files has been uploaded to a real ADP, Paychex, Gusto, QuickBooks or Xero account yet.** The columns come from the sources below. Try the first file with your provider's preview or test company, and check the totals before you accept it.

## Files Payroll makes

| System | File | How sure the layout is | Before the first upload |
| --- | --- | --- | --- |
| Paychex Flex | Hours, Standard Payroll Import columns A to L | From [Paychex's own specification](https://myapps.paychex.com/pngHelp_static/helpHtml/SPI_Specification_Sheet.htm) | Set the import up as [comma separated with one header record](https://myapps.paychex.com/pngHelp_static/helpHtml/Import_File_Setup.htm). Enter the client ID, worker IDs and pay components |
| ADP Workforce Now | Hours, `PRcccEPI.csv` paydata batch | From guides by companies that export to ADP ([7shifts](https://kb.7shifts.com/hc/en-us/articles/4417520074387), [Connecteam](https://help.connecteam.com/en/articles/9296467-exporting-to-adp-workforce-now)), not from ADP | Enter the company code and file numbers. Ask ADP for your hours and earnings codes. Other ADP products, such as RUN, are not covered |
| Gusto | Hours, one row per person | [Gusto's CSV import](https://support.gusto.com/article/999914471000000/Run-payroll-with-CSV-upload) accepts any CSV and lets you match the columns | Match each column on the first upload |
| Any other service | The same hours file as Gusto | Works where the service lets you match columns | Check that it imports hours at all |
| QuickBooks Online | Journal | From [Intuit's import guide](https://quickbooks.intuit.com/learn-support/en-us/help-article/import-export-data-files/import-journal-entries-quickbooks-online/L4tQBwbs7_US_en_US) | The five account names must exist in QuickBooks exactly as written in the file |
| Xero | Manual journal | **Not confirmed.** No official page was found that lists the headings, the date order or the plus and minus rule | Download Xero's own template and compare the headings first |
| Ledger, the suite's accounting app | Journal file | Tested in Ledger. Matches its starter accounts | **Journal**, **New entry**, **Fill in from Payroll**. Choose the file, check the entry and post it. Ledger refuses to post the same payroll twice. Each recorded tax payment has a file of its own, under **Taxes**, **Paid** |
| Your bank | Payment list with names and amounts | A plain list | Use it to enter payments. It is not a bank upload file |

No confirmed CSV import was found for hours in QuickBooks Online Payroll in the United States, so Payroll makes no such file.

## Files Payroll reads

- Hours from a time clock, spreadsheet or portal
- The payroll register from a service, to compare with Payroll's own figures

[Columns for both](files.md)

## The Business Suite

| App | Connection now |
| --- | --- |
| Workflow | Optional. Sends a task with a payroll number and due date, never a name or amount |
| Accounting (Ledger) | Journal file for each payday and each tax payment, which fills in an entry for somebody to check and post |
| Maintenance, Compliance & Safety, Training, Operations | None. None of them records employee hours |
| Employee Portal | Its **Time sheets** section makes the [hours file](files.md#from-employee-portal) from approved weeks. Tested from the time sheet to the pay |
| Central Storage Backup | An up-to-date copy includes Payroll's records in the daily backup. The suite's setup also installs and updates Payroll. [Check it before you rely on it](install.md#back-up) |

To connect Workflow, set `WF_URL`, `WF_LOGIN`, `WF_PASSWORD` and `WF_SITE` before you start Payroll. `WF_DUTY` chooses who gets the task and is `site_admin` if you leave it out. Give Payroll its own Workflow login.

## Internal job review v1

Payroll adds an append-only job_costs table at startup. Back up the closed test company before upgrading. Restore and compare the source fingerprint and version history. Keep the table on rollback. Older clients cannot display these reviews. The owner review uses the local workspace, approval time, run ID and approved results for source identity. The CSV editor accepts only the displayed component keys. Do not share the sheet. There is no new external feed or accounting import. Live companies, external job validation and physical-device recovery remain unqualified.
