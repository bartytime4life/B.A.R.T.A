"""Read-only job postings and treasury schedule for a selected USD Ledger snapshot."""
from datetime import date
import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3

if __package__:
    from . import billing, receivables
else:
    import billing
    import receivables


def evidence(db, site, documents, day):
    ar = receivables.export(db, site, documents)
    if db.execute("SELECT 1 FROM journal WHERE day>? LIMIT 1", (day.isoformat(),)).fetchone():
        raise ValueError("Use a snapshot without later postings.")
    # Mirror jobs.js. A correction follows the original posting.
    assigned = dict(db.execute("SELECT entry,job FROM entry_jobs"))
    for query in ("SELECT void_entry,id FROM documents WHERE void_entry IS NOT NULL",
                  "SELECT id,document FROM credits", "SELECT id,entry FROM reversals"):
        for correction, source in db.execute(query):
            if source in assigned:
                assigned[correction] = assigned[source]
    jobs = {}
    for key in sorted(documents):
        if key not in assigned:
            raise ValueError("Assign selected invoices to Ledger jobs first.")
        jobs.setdefault(assigned[key], []).append(f"INV-{key}")
    bills = []
    totals = {"bill": 0, "invoice": 0}
    for key, kind, due, amount in db.execute(f"""SELECT id,kind,due,total-{billing.PAID}-{billing.CREDITED}
            FROM documents d WHERE void_entry IS NULL ORDER BY id"""):
        totals[kind] += amount
        if amount < 0:
            raise ValueError("Resolve negative open balances.")
        if kind == "invoice" and assigned.get(key) in jobs and key not in documents:
            raise ValueError("Include all invoices for each selected job.")
        if kind == "bill" and amount:
            bills.append(dict(id=f"B-{key}", due=due, cents=amount))
    for code, expected in (("1100", totals["invoice"]), ("2000", -totals["bill"])):
        if db.execute("SELECT coalesce(sum(cents),0) FROM lines WHERE code=?", (code,)).fetchone()[0] != expected:
            raise ValueError("Reconcile document balances with control accounts.")
    _, cash = billing.accounts_and_cash(db)
    if not cash:
        raise ValueError("Check Ledger cash account roles.")
    if db.execute("SELECT 1 FROM lines GROUP BY entry HAVING sum(cents)<>0 LIMIT 1").fetchone():
        raise ValueError("Unbalanced journal.")
    opening = unassigned = 0
    postings = []
    for entry, code, amount, kind in db.execute("""SELECT entry,l.code,cents,a.kind FROM lines l
            JOIN accounts a ON l.code=a.code ORDER BY entry,l.code"""):
        if code in cash:
            opening += amount
        if kind not in ("Revenue", "Expense"):
            continue
        if entry not in assigned and kind == "Expense":
            unassigned += abs(amount)
        job = assigned.get(entry)
        if job in jobs:
            postings.append(dict(entry=entry, code=code, job=job, kind=kind, cents=amount))
    return dict(version=1, asOf=day.isoformat(), ar=ar, openAR=totals["invoice"], opening=opening, bills=bills,
                batches=[dict(job=j, invoices=ids) for j, ids in jobs.items()],
                postings=postings, unassignedMagnitude=unassigned)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("site")
    parser.add_argument("date", type=date.fromisoformat)
    parser.add_argument("output", type=Path)
    parser.add_argument("documents", nargs="+", type=int)
    args = parser.parse_args()
    with closing(sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN")
        payload = json.dumps(evidence(db, args.site, args.documents, args.date), separators=(",", ":"))
    if len(payload) > 900000:
        parser.error("Review capacity exceeded.")
    with args.output.open("x", encoding="utf-8") as target:
        target.write(payload)
