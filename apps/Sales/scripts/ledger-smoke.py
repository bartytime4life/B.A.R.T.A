"""Internal helper for suite-smoke.mjs. Never accept a live site or books path."""
import json
import sys
from contextlib import closing
from pathlib import Path

if sys.version_info < (3, 11):
    raise SystemExit("Set SALES_SMOKE_PYTHON to a Python 3.11+ executable.")
if len(sys.argv) != 3 or sys.argv[2] not in ("seed", "read"):
    raise SystemExit("Run node scripts/suite-smoke.mjs from Sales instead.")
root = Path.cwd()
if not root.name.startswith("sales-suite-"):
    raise SystemExit("Expected the temporary Sales test directory.")
site = json.loads((root / "site.json").read_text(encoding="utf-8"))["site"]
if site != "sales-smoke":
    raise SystemExit("Expected a synthetic Sales site.")

sys.path.insert(0, str(Path(sys.argv[1]).resolve() / "src"))
import app, contacts, outbox, publishing, sharing, shipping

books = root / "smoke.sqlite3"
if sys.argv[2] == "seed":
    books.touch(exist_ok=False)
elif not books.is_file():
    raise SystemExit("Missing temporary Ledger database.")

with closing(app.connect(books)) as db:
    if sys.argv[2] == "seed":
        app.initialize(db)
        with db:
            contacts.save(db, dict(kind="customer", name="Prairie Bench",
                                   address="1 Test Lane", terms=30), app.field)
        publisher = publishing.Publisher(root / "outbox" / "ledger", site)
        publisher.publish("customer", lambda last: sharing.customers(db, last), "u-1")
        if publisher.errors["customer"]:
            raise RuntimeError(publisher.errors["customer"])
    else:
        shared = dict(records={}, problems=[])
        for module in ("desk", "shipping"):
            state = outbox.Outbox(root / "outbox" / module, site, module).read()
            shared["records"].update(state["records"])
            shared["problems"].extend(state["problems"])
        # Use the invoice preview. Do not post any document.
        print(json.dumps(shipping.shipments(db, shared)))
