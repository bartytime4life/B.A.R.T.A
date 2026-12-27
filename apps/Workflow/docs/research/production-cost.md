# Production cost review

This extends the [manager job review](order-economics.md). It covers a single complete production run per Ledger job and demand. The objective is to explain the booked expense once, including quality losses. No payroll or inventory writes, automatic postings, background transfer, bank certification or persistent run records.

## Walkthrough

In the disconnected Executive exercise choose Integration → Production cost review. The independent fictional job has 10 good units including one reworked unit, plus one scrapped unit. FIFO costs total $1,420, yielding $142 per good unit and $430 on $1,850 revenue. Scrap of $50 and rework of $20 are already included. The open customer balance affects cash, not cost. Switch to average valuation to see a $13 discrepancy or remove energy to see missing coverage. Neither case displays reconciled profit.

For a configured manager, first complete the matching Ledger v2 checkpoint and choose Review job snapshot. Select a separate production JSON inside the job panel. Only that panel reads the run file, locally in the browser. The previous Ledger review still uses its normal manager route. Refresh to clear the run review. Never attach a raw private mapping or source snapshot to the application.

## Prepare a reviewed extract

Work in a private directory with consistent authorized copies for one USD company and cutoff. Use Node 24 from Workflow. The example filenames refer to local operator files.

```sh
node scripts/production-evidence.mjs --sample
node scripts/production-evidence.mjs private-map.json payroll.sqlite3 movements.json jobs.json run-review.json
```

The first command prints fictional output showing the contract. For the private map use the same structure, replacing the data objects as below. Stock and service inputs are JSON arrays of selected Purchasing movements and Maintenance jobs. Payroll is a consistent read-only SQLite snapshot. Use a new output path. The tool never includes employee IDs, names or technician notes automatically. Use opaque references without personal information. Amounts and small groups can reveal pay. Protect the output like financial records and restrict it to authorized managers.

| Category | Private mapping data and authoritative evidence |
|---|---|
| material | sku, time, bin and boolean estimated. Select one unique negative Purchasing Issue at the exact timestamp. The UTC date must be within cutoff. Exclude transfers and mark uncertain layer values estimated. Use one valuation method across the file. |
| labor | run, employees (array of numeric IDs), benefits (additional approved employer cents). Select only whole hourly employee runs exclusively attributable to the job. Gross includes recorded overtime. Employer SS, Medicare, FUTA and SUTA are added once. Hours are hundredths. Draft, reversed or reused pay is blocked. |
| equipment | asset, minutes and hourCents. Use an approved operating rate excluding separately listed labor, maintenance and power. |
| energy | wh and kwhCents. Match a metered interval and whole-cent tariff. |
| maintenance | id of one completed work order. Use only directly attributable labor and parts outside other listed issues or payroll. Downtime minutes are descriptive. |
| overhead | cents from an approved allocation outside the direct categories. |

Every run needs id, numeric job, demand, good, scrap, reworked and rows. A row requires a unique ref, kind, activity (normal, scrap or rework), posting and data. Posting is the Ledger journal ID and account code joined by a slash, such as 74/5000. Multiple components may exhaust one posting. Null indicates unposted cost and prevents a match. Different postings cannot offset each other's discrepancies.

## Limits and controls

The mapping is a human assertion. Verify company, dates, physical output, actual time cards, source uniqueness, approved rates and valuation basis independently. The apps have no common production-run key. Raw adapters cannot establish exclusive use or detect the same cost under different aliases across systems or files. Do not use mixed-job pay runs, shared maintenance jobs or partial inventory issues. Resolve them at source before using this pilot. Rates, benefits, scrap counts, rework counts and overhead require operator evidence. No zero-cost category exemption is assumed.

All six categories need positive evidence. Round equipment and power per row to nearest cent, half up. Compare each expense line separately in cents. Missing evidence, returns, estimates, overages or inconsistent output withhold results. The unit amount rounds only for display. Gross profit calculations stay on unrounded totals. No probability or completeness claim follows from an arithmetic match. At most 100 runs with 100 rows each and a 900,000-byte browser input.

## Verification and rollback

Run node --test, node scripts/economics-smoke.mjs, node scripts/network-smoke.mjs with trusted siblings and node scripts/layouts.mjs. The economics test uses aligned synthetic Sales and Desk keys, Accounting test API and sample run lines. The source extraction test uses isolated payroll and inventory fixtures. Neither verifies a live installation. Revert Workflow assets, server allowlist, generator and scripts together. There is no database migration or financial state to undo.
