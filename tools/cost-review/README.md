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
