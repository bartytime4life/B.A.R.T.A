# Financial trace rehearsal · HOLD

Use a disposable checkout on a trusted local disk with Node 24, Python 3.12 and Ledger dependencies. Run from the suite root. Do not use real records. Keep Python assertions enabled. No service, installer, schema or production change. Remove this directory to roll back the rehearsal.

    export CENTRAL_BACKUP_ON_START=0
    python -B tools/cost-review/demo.py
    python -B tools/cost-review/stock.py
    (cd apps/Operations && node scripts/northline.mjs --trial)
    python -B tools/cost-review/order.py /path/printed/as/Synthetic/company

The payroll exercise creates a temporary demo, copies it, imports the real CSV format into temporary Ledger and reviews a correction. No job split is posted. The preview totals each expense account, job and class. The unassigned value stays at the full Ledger amount until an authorized posting exists. No automatic netting of reversals. Rejection requires separate review. The USD sample mapping assumes 6500 wages, 6550 employer taxes and 6600 reimbursements.

Company, approver flags, expected hours and expense evidence are fixture inputs, not authentication. The job directory pins numeric IDs, expected names, department and center. Review it again on rename. Source linkage relies on trusted snapshots and the local simulated reviewer. The history list models sequence checks, not durable idempotency. Never use this as an import endpoint. Totals for small jobs may reveal pay. Keep them private. Real timecards, receipts, recipient permissions and protected revision history require independent verification.

The stock fixture sorts effective dates and allocates equal freight cents with serial-order ties. Vendor value is a review bucket. The returns preserve landed cost. Physical stock excludes sold and vendor units. No costing policy is selected. The order exercise follows existing Operations references in both directions. Shared links cannot establish a unique cost allocation. There is no invoice margin without matched revenue and historical costs.

## Replay and margin checks

Run python -B tools/cost-review/margin.py from a temporary suite checkout. The serial example now checks 15 journal entries on a disposable Ledger job, with book-to-stock checks at year end and after one return. It uses journal summaries for the exercise, not customer invoices or a live subledger. The vendor credit assumes the full landed value for one returned unit. Labor and overhead are fixture inputs. Neither the allocation policy nor the illustrative $9.74 result can be transferred to another order.

demo.py writes HOLD previews to a separate temporary SQLite history and checks revision order after restoring a backup. History trusts only the lab's local preview caller. This is not an authentication mechanism, a durable external approval record or a protection against replacing a complete database. No private source documents are stored in the history.

## Northline and production cost checks

Run python -B tools/cost-review/northline.py with the fresh Northline-TEST directory printed by the Operations trial. This narrow exercise requires the six-posting sample and checks its current report, controls, bill, two invoices, two shipments, stock adjustment and payment against the copied Ledger. Mutations affect only an in-memory copy. The $3,744 remainder excludes labor, overhead, repairs and warranty. Do not treat it as net profit. The demo is not an importer or authority for arbitrary books.

Run python -B tools/cost-review/valuation.py for a separate two-lot example. It buys 20 rails including freight and issues 12 to three racks. Two finish and ship, one is returned. All three have equal conversion costs in this exercise. A half cent goes to the returned unit. FIFO, weighted average and a specified B-first pick are alternatives. No policy is selected.
