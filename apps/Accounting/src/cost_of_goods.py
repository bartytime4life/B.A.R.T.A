"""Prepares the cost of goods sold from what was shipped. Nothing is posted until a person chooses to.

Production Demand Desk shares what one unit of each sale costs to make or buy. A shipment moves that cost from
stock to cost of goods sold. Units a customer sent back undamaged, and a cancelled shipment, move it back.
Each entry remembers the units it covered, so a later one holds only what changed, and a reversed one counts for nothing.
"""
from datetime import date


def initialize(db):
    """Runs inside the caller's transaction."""
    db.execute("""CREATE TABLE IF NOT EXISTS cost_sources(
        entry INTEGER NOT NULL REFERENCES journal(id), shipment TEXT NOT NULL, line INTEGER NOT NULL,
        units INTEGER NOT NULL, cents INTEGER NOT NULL, PRIMARY KEY(entry,shipment,line))""")


def day(value, name):
    try:
        if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
            raise ValueError
    except ValueError:
        raise ValueError(f"Choose {name}.") from None
    return value


def worksheet(db, shared, through):
    """What the shipments up to a day cost and no entry covers yet. Amounts are whole cents, as text."""
    through = day(through, "the last day to include")
    sales, sent, arrivals = (shared["records"][kind] for kind in ("demand_signal", "shipment", "arrival"))
    units, later = {}, set()
    for key, shipment in sent.items():
        if shipment["kind"] != "sale":
            continue
        left = shipment["status"] in ("shipped", "delivered")
        for line in shipment["lines"]:
            # One that left after this day waits for a later worksheet. It is not a cancellation.
            if left and not (shipment["shipped_date"] and shipment["shipped_date"] <= through):
                later.add((key, line["line"]))
            else:
                units[key, line["line"]] = line["qty"] if left else 0
    for arrival in arrivals.values():
        if arrival["kind"] != "customer_return" or arrival["status"] != "recorded" or not arrival["arrived_date"]:
            continue
        for line in arrival["lines"]:
            key = arrival["shipment"], line["po_line"]
            if arrival["arrived_date"] > through:
                later.add(("back", *key))
            # Damaged units never go back into stock, so their cost stays where it is.
            elif units.get(key):
                units[key] = max(0, units[key] - max(0, line["qty"] - (line["damaged_qty"] or 0)))
    covered = {(r["shipment"], r["line"]): (r["units"], r["cents"]) for r in db.execute(
        """SELECT shipment,line,sum(units) units,sum(cents) cents FROM cost_sources
           WHERE entry NOT IN (SELECT entry FROM reversals) GROUP BY shipment,line""")}
    rows, unknown = [], []
    for key in sorted(set(units) | set(covered)):
        shipment, number = key
        had, posted = covered.get(key, (0, 0))
        # An entry may already count a return that came after this day, so leave the line as it is.
        if key in later or (had and ("back", *key) in later):
            continue
        now = units.get(key, 0)
        if now == had:
            continue
        line = next((l for l in sent.get(shipment, {}).get("lines", []) if l["line"] == number), None)
        cost = line and sales.get(line["demand_signal"], {}).get("unit_cost")
        name = str(line and (line.get("description") or line["item"]) or "")[:200]
        if not now:
            cents = -posted  # All of it comes back at what was posted, whatever the cost is today.
        elif now < had:
            # Part of it comes back at what those units were posted at. The rest keeps its cost.
            cents = -((posted * (had - now) * 2 + had) // (2 * had))
        elif isinstance(cost, int) and not isinstance(cost, bool) and cost >= 0:
            # Only the added units take today's cost, unless nothing stands in the books for the line.
            cents = (now - had) * cost if had > 0 else now * cost - posted
        else:
            unknown.append(dict(shipment=shipment, line=number, description=name, units=now - had))
            continue
        rows.append(dict(shipment=shipment, line=number, description=name, units=now - had, cents=str(cents)))
    # Each account's balance goes along, so the screen can say when the entry would take stock below zero.
    accounts = lambda kind: [dict(code=r["code"], name=r["name"], balance=str(r["balance"])) for r in db.execute(
        """SELECT code,name,(SELECT coalesce(sum(cents),0) FROM lines WHERE lines.code=accounts.code) balance
           FROM accounts WHERE kind=? ORDER BY code""", (kind,))]
    return dict(through=through, rows=rows, unknown=unknown, total=str(sum(int(r["cents"]) for r in rows)),
                expenses=accounts("Expense"), assets=accounts("Asset"), problems=shared["problems"])


def save(db, obj, shared, field, post):
    """Posts what the worksheet shows, and remembers the units it covers."""
    found = worksheet(db, shared, obj.get("through") if isinstance(obj, dict) else None)
    when, token = day(obj.get("date"), "the date of the entry"), field(obj, "request_id", 64)
    expense, stock = field(obj, "expense", 8), field(obj, "stock", 8)
    kinds = {r["code"]: r["kind"] for r in db.execute("SELECT code,kind FROM accounts WHERE code IN (?,?)", (expense, stock))}
    if kinds.get(expense) != "Expense" or kinds.get(stock) != "Asset":
        raise ValueError("Choose an expense account for the cost and an asset account for the stock.")
    if shared["problems"]:
        raise ValueError("Check the files from the other apps first: " + shared["problems"][0])
    total = int(found["total"])
    # The page shows a total. If the shipments changed since, the person should see the new one first.
    if not found["rows"] or obj.get("total") != found["total"]:
        raise ValueError("The shipments have changed. Look at the list again.")
    if not total:
        raise ValueError("These changes add up to nothing, so there is no entry to post.")
    entry = post(db, when, f"Cost of goods sold through {found['through']}", token, {expense: total, stock: -total})
    db.executemany("INSERT INTO cost_sources VALUES(?,?,?,?,?)",
                   [(entry, r["shipment"], r["line"], r["units"], int(r["cents"])) for r in found["rows"]])
    return entry
