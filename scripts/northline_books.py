"""Ledger side of the isolated Northline seven-app exercise."""
import json
import sys
from pathlib import Path
from datetime import date, timedelta
from contextlib import closing

root = Path.cwd()
site = "northline-test"
if (not root.parent.name.startswith("Northline-TEST-") or root.name != "site"
        or json.loads((root / "site.json").read_text())["site"] != site):
    raise SystemExit("Expected a Northline test site")
sys.path.insert(0, sys.argv[1])
import app, contacts, outbox, publishing, sharing, shipping, starters

books = root / "ledger" / "ledger.sqlite3"
if sys.argv[2] == "open":
    books.parent.mkdir()
    books.touch(exist_ok=False)
elif sys.argv[2] != "post" or not books.exists():
    raise SystemExit("Run northline.mjs")
publisher = publishing.Publisher(root / "outbox" / "ledger", site)
with closing(app.connect(books)) as db:
    if sys.argv[2] == "open":
        app.initialize(db, *starters.build("corporation", "both"))
        with db:
            contacts.save(db, dict(kind="customer", name="Birch River Outfitters",
                                   address="42 Sample Way", terms=30), app.field)
        publisher.publish("customer", lambda last: sharing.customers(db, last), "u-1")
        print("{}")
        sys.exit()
    shared = outbox.Outbox(root / "outbox" / "purchasing", site).read()
    for module in ("desk", "shipping"):
        source = outbox.Outbox(root / "outbox" / module, site, module).read()
        shared["records"].update(source["records"])
        assert not source["problems"]
    assert not shared["problems"]
    def send(path, **body):
        result = app.act(db, path, body, shared)
        if result[1] != 201:
            raise ValueError(result[0])
    po, = shared["records"]["purchase_order"]
    today = date.today()
    dates = dict(date=str(today), due=str(today + timedelta(days=30)))
    send("/documents", kind="bill", order=po, number="FC-7184", party="Flint Creek Metals",
         request_id="bill-7184", items=[dict(line=1, description="Rail", code="5000",
         quantity="30", price="18.50")], **dates)
    def publish():
        publisher.share(publishing.bills(db, site, shared), publishing.payments(db, site), "u-1")
        assert not any(publisher.errors.values()), publisher.errors
    publish()
    approval = json.loads((books.parent / "test-approval.json").read_text())
    assert approval["order"] == po and approval["amount"] == 27750
    with db:
        app.post(db, str(today), "Startup capital", "capital", {"1000": 1000000, "3000": -1000000})
        app.post(db, str(today), "Six spare rails at cost", "stock", {"1200": 11100, "5000": -11100})
    send("/payments", document=1, amount="277.50", code="1000", date=str(today), request_id=approval["reference"])
    publish()
    for i, row in enumerate(shipping.shipments(db, shared)["shipments"], 1):
        send("/documents", kind="invoice", shipment=row["id"], number=f"NF-804{i}", party=row["party"],
             request_id=f"invoice-{i}", items=[dict(line=1, description="Modular display rack",
             code="4000", quantity=str(row["to_invoice"]), price="349")], **dates)
    def balance(code):
        return db.execute("SELECT coalesce(sum(cents),0) FROM lines WHERE code=?", (code,)).fetchone()[0]
    assert balance("1100") == 418800
    invoiced = {s["id"]: s["to_invoice"] == 0 for s in shipping.shipments(db, shared)["shipments"]}
    assert len(invoiced) == 2 and all(invoiced.values())
    print(json.dumps(dict(invoiced=invoiced, payable=-balance("2000"), inventory=balance("1200"))))
