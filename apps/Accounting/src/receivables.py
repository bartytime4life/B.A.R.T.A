"""Export selected shipment-backed customer documents from an authorized USD Ledger snapshot."""
import argparse
from contextlib import closing
import json
from pathlib import Path
import re
import sqlite3


def export(db, site, documents):
    if not re.fullmatch(r"[a-zA-Z0-9_.-]{1,64}", site) or not 1 <= len(set(documents)) == len(documents) <= 500:
        raise ValueError("Check site and select up to 500 distinct journal IDs.")
    rows = []
    for key in sorted(documents):
        doc = db.execute("""SELECT d.total,d.due,d.void_entry,j.day FROM documents d
            JOIN journal j ON j.id=d.id WHERE d.id=? AND kind='invoice'""", (key,)).fetchone()
        if not doc:
            raise ValueError("Select customer invoices only.")
        links = []
        for shipment, line, qty, per in db.execute("""WITH items AS (
            SELECT quantity,per,row_number() OVER (ORDER BY rowid)-1 item
            FROM document_items WHERE document=?1)
            SELECT s.shipment,s.line,i.quantity,i.per FROM items i LEFT JOIN invoice_shipments s
            ON s.document=?1 AND s.item=i.item ORDER BY i.item""", (key,)):
            if not shipment or per != 1:
                raise ValueError("Every invoice item needs a shipment line and whole units.")
            links.append(dict(shipment=shipment, line=line, units=qty))
        if not links:
            raise ValueError("Missing invoice lines.")
        payments = [dict(id=f"P-{entry}-{key}", cents=value, reversal=undo)
                    for entry, value, undo in db.execute("""SELECT id,cents,NULL FROM payments WHERE document=?1
                    UNION ALL SELECT p.id,p.cents,r.id FROM undone_payments p JOIN reversals r
                    ON r.entry=p.id WHERE p.document=?1 ORDER BY 1""", (key,))]
        credits = [dict(id=f"C-{entry}", cents=value, refund=refund, refundEntry=ref)
                   for entry, value, refund, ref in db.execute(
                       "SELECT id,cents,refund,refund_entry FROM credits WHERE document=? ORDER BY id", (key,))]
        rows.append(dict(invoice=f"INV-{key}", issued=doc[3], due=doc[1], void=doc[2],
                         totalCents=doc[0], links=links, payments=payments, credits=credits))
    return dict(site=site, version=2, currency="USD", rows=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("site")
    parser.add_argument("output", type=Path)
    parser.add_argument("documents", nargs="+", type=int)
    args = parser.parse_args()
    with closing(sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True)) as connection:
        connection.execute("BEGIN")
        payload = json.dumps(export(connection, args.site, args.documents), separators=(",", ":"))
    if len(payload) > 900000:
        parser.error("Exceeds Workflow review capacity.")
    with args.output.open("x", encoding="utf-8") as target:
        target.write(payload)
