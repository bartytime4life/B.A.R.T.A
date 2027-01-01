"""Bring accounts, contacts, balances and unpaid documents in from other accounting software.

A snapshot is what the other system said on one day. It comes from CSV files here or from a
connection (see connections.py). prepare() suggests where everything belongs without changing
anything. apply() adds the accounts and contacts the person agreed to. The balances and unpaid
documents then go through the opening balances screen, which checks and posts them.

snapshot = {source, date, accounts: [{code, name, kind, role, cents}], contacts: [{kind, name, email, phone, address, terms}],
            documents: [{kind, number, party, issued, due, cents}], notes: [text]}
role is receivable, payable, cash or None. cents is positive for a debit.

Each import is remembered, so undo() can take back exactly what it added, and a later import from the
same system can bring over contact details that changed there without undoing a correction made here.
"""
import csv
import json
import re
import sqlite3
from collections import Counter
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from io import StringIO

if __package__:
    from . import opening
else:
    import opening

TYPES = ("Asset", "Liability", "Equity", "Revenue", "Expense")
CONTROL = {"receivable": "1100", "payable": "2000"}
RESERVED = {"1000", "1010", "1100", "2000", "2200", "3900"}
FREE = {"Asset": (1600, 2000), "Liability": (2700, 3000), "Equity": (3300, 3900), "Revenue": (4500, 5000), "Expense": (7000, 10000)}
MOST = {"accounts": 1000, "contacts": 5000, "documents": opening.LIMIT}
KIND_WORDS = [
    ("Asset", r"prepaid|accumulated"),
    ("Liability", r"payable|liabilit|accrued|deferred (?:revenue|income)|unearned"),
    ("Revenue", r"^(?!.*cost of).*\b(?:income|revenue)$"),
    # Renting or repairing equipment, and what a bank charges, are costs. The words after these would call them assets.
    ("Expense", r"^(?!.*\b(?:income|revenue)\b).*(?:expense|\brentals?\b|\brepairs?\b|\bfees?\b|\bcharges?\b)"),
    ("Liability", r"payable|credit card|\b(?:visa|mastercard|amex)\b(?!.*\bfees?\b)|loan|mortgage|accrued|deferred revenue|unearned|liabilit"),
    ("Equity", r"equity|capital|retained|draw|dividend|net assets|common stock|contribution"),
    ("Asset", r"asset|bank|cash|checking|chequing|savings|receivable|inventory|prepaid|undeposited|equipment|accumulated|deposits? paid"),
    ("Expense", r"expense|cost of|cogs|wages|rent|insurance|utilities|fees|supplies|advertising|depreciation|payroll|meals|travel"),
    ("Revenue", r"income|revenue|sales|turnover")]


def cents(value):
    """Whole cents from another system's amount: 1,234.50, $5, (12.00), -3 or a number."""
    text = str(value if value is not None else "").strip().replace("\u2212", "-")
    negative = text.startswith("(") and text.endswith(")")
    text = re.sub(r"[$,\s]|USD", "", text.strip("()"))
    if text in ("", "-"):
        return 0
    try:
        number = Decimal(text)
        if not number.is_finite() or abs(number) >= 10**10:
            raise InvalidOperation
    except InvalidOperation:
        raise ValueError(f"“{str(value)[:30]}” is not an amount.") from None
    result = int((number * 100).to_integral_value(rounding="ROUND_HALF_UP"))
    return -result if negative else result


DETAILS = ("email", "phone", "address", "terms")


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS imports(id INTEGER PRIMARY KEY, source TEXT NOT NULL, made TEXT DEFAULT CURRENT_TIMESTAMP,
                  added TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0)""")
    # Choices made when there was nothing new to add and no earlier import to keep them with.
    db.execute("CREATE TABLE IF NOT EXISTS import_choices(key TEXT PRIMARY KEY, code TEXT NOT NULL)")


def latest(db):
    """The newest import that can still be undone."""
    row = db.execute("SELECT id,source,made,added FROM imports WHERE undone=0 ORDER BY id DESC LIMIT 1").fetchone()
    return row and dict(row, added=json.loads(row["added"]))


def status(db):
    last = latest(db)
    return last and dict(id=last["id"], source=last["source"], made=last["made"], contacts=len(last["added"]["contacts"]),
                         accounts=len(last["added"]["accounts"]), opening=bool(last["added"]["entries"]))


def clean(value, limit):
    return " ".join(str(value or "").split())[:limit].strip()


def role_of(name, kind=None):
    """Spot the receivables and payables accounts by name when the other system doesn't say."""
    if kind in (None, "Asset") and re.search(r"accounts?\s*receivable|trade debtors|\bA/R\b", name, re.I):
        return "receivable"
    if kind in (None, "Liability") and re.search(r"accounts?\s*payable|trade creditors|\bA/P\b", name, re.I):
        return "payable"
    return None


# Review

# What other systems call the accounts a new company starts with. Each is offered only while the
# starter account is untouched and exactly one imported account fits, and the person can change it.
STARTERS = (("1000", "Checking", "Asset", r"(?=.*\b(checking|chequing|current account)\b).*"),
            ("1050", "Savings", "Asset", r"(?=.*\bsavings?\b).*"),
            ("1200", "Inventory", "Asset", r"inventory asset|(inventory|stock)( on hand)?"),
            ("2100", "Credit card", "Liability", r"(?=.*\b(credit card|visa|master ?card|amex|american express)\b).*"),
            ("4000", "Sales", "Revenue", r"sales? (of product )?income|product sales|sales revenue"),
            ("6000", "Rent", "Expense", r"rent (or lease|expense|and lease)"),
            ("6200", "Utilities", "Expense", r"utilit(y|ies) expenses?"))


def source_key(name, kind):
    """How a choice is remembered. Two accounts can share a name when their types differ."""
    return f"{kind or ''}|{name.casefold()}"


def remembered(db):
    """The account chosen for each imported one in earlier imports, the newest choice first."""
    result = {r["key"]: r["code"] for r in db.execute("SELECT key,code FROM import_choices")}
    for row in db.execute("SELECT added FROM imports WHERE undone=0 ORDER BY id"):
        result.update(json.loads(row["added"]).get("matched", {}))
    return result


def starters(db, sources, existing):
    """Pair imported accounts with untouched starter accounts that mean the same,
    so a company doesn't end up with two checking accounts."""
    incoming = [(clean(a["name"], 80), a.get("kind")) for a in sources if a.get("role") not in CONTROL]
    exact, found = {name.casefold() for name, _ in incoming}, {}
    for code, name, kind, words in STARTERS:
        here = existing.get(name.casefold())
        if (not here or here["code"] != code or here["kind"] != kind or name.casefold() in exact
                or db.execute("SELECT 1 FROM lines WHERE code=?", (code,)).fetchone()):
            continue
        fits = [n for n, k in incoming if k == kind and n.casefold() not in existing and re.fullmatch(words, n, re.I)]
        if len(fits) == 1:
            found.setdefault(source_key(fits[0], kind), code)
    return found


def prepare(db, snapshot):
    """Suggest where each account goes, and list what is new. Changes nothing."""
    day, notes = snapshot["date"], list(snapshot.get("notes", ()))
    existing = {r["name"].casefold(): dict(r) for r in db.execute("SELECT code,name,kind FROM accounts")}
    used, names = RESERVED | {a["code"] for a in existing.values()}, set(existing)
    # Numbers the other system uses are set aside, so an invented one never takes them.
    wanted = {clean(a.get("code"), 20) for a in snapshot["accounts"]}
    accounts, totals = [], {"receivable": 0, "payable": 0}
    same = starters(db, snapshot["accounts"], existing)
    kinds = {a["code"]: a["kind"] for a in existing.values() if a["code"] not in (*CONTROL.values(), opening.CLEARING)}
    chosen = {k: c for k, c in remembered(db).items() if c in kinds}
    alike = Counter(source_key(clean(a["name"], 80), a.get("kind")) for a in snapshot["accounts"])
    for source in sorted(snapshot["accounts"], key=lambda a: (clean(a.get("code"), 20), a["name"])):
        name, code, kind, role = clean(source["name"], 80), clean(source.get("code"), 20), source.get("kind"), source.get("role")
        if not name:
            continue
        match, key = existing.get(name.casefold()), source_key(name, kind)
        numbered = f"{key}|{code}"
        if code and (alike[key] > 1 or numbered in chosen):
            key = numbered  # Two accounts with the same name and type are told apart by their numbers.
        if role in CONTROL:
            totals[role] += source["cents"]
            target = CONTROL[role]
        elif key in chosen:
            target = chosen[key]
        elif match and (match["kind"] == kind or not kind) and match["code"] not in (*CONTROL.values(), opening.CLEARING):
            target, kind = match["code"], match["kind"]
        elif (again := existing.get(f"{name[:60]} · {kind}".casefold())) and again["kind"] == kind:
            target = again["code"]
        elif key in same:
            target = same[key]
        else:
            target = None
            if name.casefold() in names:
                name = distinct(f"{name[:60]} · {kind or 'Imported'}", names)
            names.add(name.casefold())
            if not re.fullmatch("[0-9]{3,8}", code) or code in used:
                code = next_code(kind, used | wanted)
            used.add(code)
        accounts.append(dict(name=name, code=code, kind=kind, role=role, cents=source["cents"], target=target, key=key))

    documents, seen = [], set()

    def unused(kind, party, number):
        # Ledger needs invoice numbers to be unique overall, and bill numbers for each vendor.
        group, label, n = None if kind == "invoice" else party.casefold(), number, 1
        while (kind, group, label.casefold()) in seen:
            n += 1
            label = f"{number[:33]} ({n})"
        seen.add((kind, group, label.casefold()))
        return label

    for source in snapshot["documents"]:
        kind, party = source["kind"], clean(source["party"], 100) or "Name not given"
        if source["cents"] <= 0 or source["issued"] > day:
            continue
        number = unused(kind, party, clean(source["number"], 36) or "No number")
        documents.append(dict(kind=kind, number=number, party=party, issued=source["issued"],
                              due=max(source["due"] or source["issued"], source["issued"]), cents=source["cents"]))
    listed = {k: sum(d["cents"] for d in documents if d["kind"] == k) for k in ("invoice", "bill")}
    # Whatever the unpaid documents don't explain still has to be carried forward.
    if snapshot["accounts"]:
        for kind, role, sign, who, credit in (("invoice", "receivable", 1, "Customers", ("Customer credits", "Liability")),
                                              ("bill", "payable", -1, "Vendors", ("Vendor credits", "Asset"))):
            rest = totals[role] * sign - listed[kind]
            word = "receivable" if kind == "invoice" else "payable"
            if rest > 0:
                party = f"{who} not listed separately"
                documents.append(dict(kind=kind, number=unused(kind, party, "OPENING"), party=party, issued=day, due=day, cents=rest))
                notes.append(f"{opening.dollars(rest)} of accounts {word} isn't on the unpaid {kind}s found, so it's added as one extra {kind}.")
            elif rest < 0:
                name, group = credit
                match = next((a for a in accounts if a["name"].casefold() == name.casefold() and a["kind"] == group), None)
                known = existing.get(name.casefold())
                if match:
                    match["cents"] += rest * sign
                elif known and known["kind"] == group:
                    accounts.append(dict(name=name, code=known["code"], kind=group, role=None, cents=rest * sign,
                                         target=known["code"], key=source_key(name, group)))
                else:
                    accounts.append(dict(name=distinct(name, names), code=next_code(group, used | wanted), kind=group,
                                         role=None, cents=rest * sign, target=None, key=source_key(name, group)))
                notes.append(f"The unpaid {kind}s come to {opening.dollars(rest)} more than accounts {word}. This is usually credits or "
                             f"payments not yet applied, so the difference goes to {name}.")
    difference = sum(a["cents"] for a in accounts if a["role"] not in CONTROL) + sum(
        d["cents"] * (1 if d["kind"] == "invoice" else -1) for d in documents)
    if snapshot["accounts"] and difference:
        notes.append(f"The balances are {opening.dollars(difference)} out. Check that nothing is missing before you post them.")
    if len(documents) > MOST["documents"]:
        raise ValueError(f"There are {len(documents):,} unpaid invoices and bills. Ledger can bring in up to {MOST['documents']:,}.")

    have = {(r["kind"], r["name"].casefold()): dict(r) for r in db.execute("SELECT * FROM contacts")}
    before = brought(db)
    contacts, changed, kept, known = [], [], [], 0
    for source in snapshot["contacts"]:
        name, email = clean(source["name"], 100), clean(source.get("email"), 254)
        key = (source["kind"], name.casefold())
        if not name:
            continue
        found = dict(email=email if "@" in email else "", phone=clean(source.get("phone"), 40),
                     address=clean(source.get("address"), 300), terms=source.get("terms"))
        if key in have:
            here = have[key]
            known += 1
            # Only details an earlier import brought in can change. Blank ones say nothing.
            old = before.get(here["id"]) if here else None
            fresh = {f: v for f, v in found.items() if old and v not in ("", None) and v != old[f] and v != here[f]}
            now = {f: v for f, v in fresh.items() if here[f] == old[f]}
            if now:
                changed.append(dict(id=here["id"], kind=here["kind"], name=here["name"], was={f: here[f] for f in now}, now=now))
            if len(now) < len(fresh):
                kept.append(here["name"])
            continue
        have[key] = None
        contacts.append(dict(kind=source["kind"], name=name, **found))
    if kept:
        notes.append(f"{', '.join(kept[:5])}{' and others' if len(kept) > 5 else ''} changed both here and in the other system. What you have here was kept.")
    for key, items in (("accounts", accounts), ("contacts", contacts)):
        if len(items) > MOST[key]:
            raise ValueError(f"There are {len(items):,} {key}. Ledger can bring in up to {MOST[key]:,} at a time.")
    return dict(source=snapshot["source"], date=day, accounts=accounts, documents=documents, contacts=contacts,
                changed=changed, known=known, notes=notes, opened=opening.status(db) is not None)


def brought(db):
    """What earlier imports last set for each contact, by its ID."""
    result = {}
    for row in db.execute("SELECT added FROM imports WHERE undone=0 ORDER BY id"):
        added = json.loads(row["added"])
        for c in added["contacts"]:
            result[c["id"]] = {f: c[f] for f in DETAILS}
        for c in added["changes"]:
            result.setdefault(c["id"], dict(c["was"])).update(c["now"])
    return result


def distinct(name, names):
    result, n = name, 1
    while result.casefold() in names:
        n += 1
        result = f"{name[:74]} ({n})"
    names.add(result.casefold())
    return result


def next_code(kind, used):
    first, last = FREE.get(kind, (90000, 99999))
    for code in (*range(first, last, 10), *range(first * 100, last * 100)):
        if str(code) not in used:
            used.add(str(code))
            return str(code)
    raise ValueError("There are no free account numbers left.")


def apply(db, obj, field):
    """Add the accounts and contacts the person reviewed, and the changed details they agreed to."""
    accounts, contacts, changes = obj.get("accounts"), obj.get("contacts"), obj.get("changes", [])
    if not isinstance(changes, list) or len(changes) > MOST["contacts"]:
        raise ValueError("Review the changed contacts again.")
    if not isinstance(accounts, list) or not isinstance(contacts, list) or len(accounts) > MOST["accounts"] or len(contacts) > MOST["contacts"]:
        raise ValueError("Review the accounts and contacts again.")
    codes, names = set(), set()
    for row in db.execute("SELECT code,name FROM accounts"):
        codes.add(row["code"])
        names.add(row["name"].casefold())
    for a in accounts:
        code, name, kind = field(a, "code", 8), field(a, "name", 80), a.get("kind")
        if not re.fullmatch("[0-9]{3,8}", code) or kind not in TYPES:
            raise ValueError(f"Choose a type and a 3–8 digit number for {name}.")
        if code in codes or code == opening.CLEARING:
            raise ValueError(f"Account number {code} is already used. Choose another for {name}.")
        if name.casefold() in names:
            raise ValueError(f"An account named {name} already exists. Choose it from the list instead.")
        codes.add(code)
        names.add(name.casefold())
        db.execute("INSERT INTO accounts VALUES(?,?,?)", (code, name, kind))
        if a.get("role") == "cash" and kind == "Asset":
            db.execute("INSERT INTO flow_roles VALUES(?,'Cash')", (code,))
    added = []
    for c in contacts:
        kind, name = c.get("kind") if isinstance(c, dict) else None, " ".join(field(c, "name", 100).split())
        if kind not in ("customer", "vendor"):
            raise ValueError(f"Check the details for {name}.")
        values = {f: c.get(f, None if f == "terms" else "") for f in DETAILS}
        check(name, values)
        made = db.execute("""INSERT INTO contacts(kind,name,email,phone,address,terms) VALUES(?,?,?,?,?,?)
                             ON CONFLICT(kind,name) DO NOTHING""", (kind, name, *values.values()))
        if made.rowcount:
            added.append(dict(id=made.lastrowid, name=name, **values))
    done, before = [], brought(db) if changes else {}
    for c in changes:
        now = c.get("now") if isinstance(c, dict) else None
        here = db.execute("SELECT * FROM contacts WHERE id=?", (c["id"],)).fetchone() if now and type(c.get("id")) is int and abs(c["id"]) < 2**63 else None
        if not here or not isinstance(now, dict) or not set(now) <= set(DETAILS):
            raise ValueError("A changed contact is no longer here. Check the files again.")
        if here["id"] not in before or any(before[here["id"]][f] != here[f] for f in now):
            raise ValueError(f"{here['name']} was changed here in the meantime. Check the files again.")
        check(here["name"], now)
        for f, value in now.items():
            db.execute(f"UPDATE contacts SET {f}=? WHERE id=?", (value, here["id"]))  # f is one of DETAILS.
        done.append(dict(id=here["id"], was={f: here[f] for f in now}, now=now))
    matched = obj.get("matched", [])
    if (not isinstance(matched, list) or len(matched) > MOST["accounts"]
            or not all(isinstance(m, dict) and isinstance(m.get("key"), str) and len(m["key"]) <= 300 and m.get("code") in codes for m in matched)):
        raise ValueError("Review the accounts again.")
    choices = {m["key"]: m["code"] for m in matched}
    if not (accounts or added or done) and opening.status(db):
        # Nothing to undo, so this isn't an import of its own. The last one remembers the choices.
        last = latest(db)
        if not last:
            db.executemany("INSERT OR REPLACE INTO import_choices VALUES(?,?)", choices.items())
        if last and choices != last["added"].get("matched"):
            db.execute("UPDATE imports SET added=? WHERE id=?",
                       (json.dumps(dict(last["added"], matched={**last["added"].get("matched", {}), **choices})), last["id"]))
        return  # Without opening balances, those still follow in a second step.
    source = obj.get("source")
    db.execute("INSERT INTO imports(source,added) VALUES(?,?)", (clean(source, 100) if isinstance(source, str) and source.strip() else "your files", json.dumps(
        dict(accounts=[dict(code=a["code"].strip(), name=a["name"].strip(), kind=a["kind"]) for a in accounts], contacts=added, changes=done, entries=[],
             matched=choices))))


def check(name, values):
    for f, limit in (("email", 254), ("phone", 40), ("address", 300)):
        if f in values and (not isinstance(values[f], str) or len(values[f]) > limit):
            raise ValueError(f"Check the details for {name}.")
    terms = values.get("terms")
    if terms is not None and (type(terms) is not int or not 0 <= terms <= 365):
        raise ValueError(f"Check the payment terms for {name}.")


def posting(db, work):
    """Post imported opening balances, and remember what they added so that undoing the import removes it."""
    last = latest(db)
    codes = {r[0] for r in db.execute("SELECT code FROM accounts")}
    top = db.execute("SELECT coalesce(max(id),0) FROM contacts").fetchone()[0]
    work()
    if not last:
        return
    added = last["added"]
    added["entries"] = [r[0] for r in db.execute("SELECT entry FROM opening_entries ORDER BY entry")]
    added["accounts"] += [dict(r) for r in db.execute("SELECT code,name,kind FROM accounts") if r["code"] not in codes]
    added["contacts"] += [{k: r[k] for k in ("id", "name", *DETAILS)} for r in db.execute("SELECT * FROM contacts WHERE id>?", (top,))]
    db.execute("UPDATE imports SET added=? WHERE id=?", (json.dumps(added), last["id"]))


def undo(db, obj):
    """Take back the newest import: its balances, contacts, changed details and accounts.

    Balances already used stop the whole undo. Anything else used or corrected since stays, and is named."""
    last = latest(db)
    if not last or not isinstance(obj, dict) or obj.get("id") != last["id"]:
        raise ValueError("There is no import to undo. Reload the page to see what was imported last.")
    added, kept, removed = last["added"], [], 0
    now = [r[0] for r in db.execute("SELECT entry FROM opening_entries ORDER BY entry")]
    if added["entries"] and now == added["entries"]:
        opening.undo(db)
    for c in added["changes"]:
        here = db.execute("SELECT * FROM contacts WHERE id=?", (c["id"],)).fetchone()
        for f, value in c["was"].items():
            if here and f in DETAILS and here[f] == c["now"][f]:
                db.execute(f"UPDATE contacts SET {f}=? WHERE id=?", (value, c["id"]))
            elif here and here["name"] not in kept:
                kept.append(here["name"])
    for c in added["contacts"]:
        here = db.execute("SELECT * FROM contacts WHERE id=?", (c["id"],)).fetchone()
        if not here:
            continue
        # An import leaves the other settings as they start, so anything else there was set by a person.
        corrected = any(here[f] != c[f] for f in ("name", *DETAILS)) or here["exempt"] or here["contractor"] or not here["active"]
        if corrected or not drop(db, "contacts", "id", c["id"]):
            kept.append(here["name"])
        else:
            removed += 1
    for a in added["accounts"]:
        here = db.execute("SELECT * FROM accounts WHERE code=?", (a["code"],)).fetchone()
        if not here:
            continue
        if here["name"] != a["name"] or db.execute("SELECT 1 FROM lines WHERE code=?", (a["code"],)).fetchone():
            kept.append(here["name"])
            continue
        role = db.execute("SELECT role FROM flow_roles WHERE code=?", (a["code"],)).fetchone()
        db.execute("DELETE FROM flow_roles WHERE code=?", (a["code"],))
        if drop(db, "accounts", "code", a["code"]):
            removed += 1
        else:
            kept.append(here["name"])
            if role:
                db.execute("INSERT INTO flow_roles VALUES(?,?)", (a["code"], role[0]))
    db.execute("UPDATE imports SET undone=1 WHERE id=?", (last["id"],))
    return dict(removed=removed, kept=kept)


def drop(db, table, column, value):
    """Delete a row unless another record refers to it."""
    try:
        db.execute(f"DELETE FROM {table} WHERE {column}=?", (value,))
        return True
    except sqlite3.IntegrityError:
        return False


# Files

def key(text):
    return re.sub(r"[^a-z0-9]+", " ", str(text).lower()).strip()


def table(raw, label, *required):
    """Rows under the first line that has the needed columns. Reports often start with a title."""
    if not isinstance(raw, str) or "\x00" in raw:
        raise ValueError(f"The {label} file isn't a CSV file. In Excel, use Save As and choose CSV.")
    try:
        lines = [[c.strip() for c in row] for row in csv.reader(StringIO(raw.lstrip("\ufeff"), newline=""))]
    except csv.Error:
        raise ValueError(f"The {label} file couldn't be read as CSV.") from None
    for i, row in enumerate(lines[:30]):
        heads = [key(c) for c in row]
        if all(any(alias in heads for alias in aliases) for aliases in required):
            width = len(heads)
            return heads, [(r + [""] * width)[:max(width, len(r))] for r in lines[i + 1:] if any(r)]
    needed = ", ".join(aliases[0] for aliases in required)
    raise ValueError(f"The {label} file needs these column headings: {needed}.")


def pick(heads, *aliases):
    return next((heads.index(a) for a in aliases if a in heads), None)


def cell(row, index):
    return row[index] if index is not None else ""


def day_of(value, order):
    text = value.strip().split("T")[0]
    for style in ("%Y-%m-%d", *(("%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y") if order == "DMY" else ("%m/%d/%Y", "%m/%d/%y", "%m-%d-%Y")),
                  "%d %b %Y", "%b %d, %Y", "%d %B %Y", "%B %d, %Y"):
        try:
            return datetime.strptime(text, style).date().isoformat()
        except ValueError:
            pass
    raise ValueError(f"“{text[:30]}” is not a date in the format you chose.")


def kind_of(text):
    """Ledger's account type from another system's type or account name."""
    text = str(text).replace("_", " ")
    return next((kind for kind, words in KIND_WORDS if re.search(words, text, re.I)), None)


def kind_of_account(name):
    """An account called “Parent:Child” is always of its parent's type, so only the parent's name counts."""
    return kind_of(name.split(":")[0])


def fill_kinds(accounts):
    """QuickBooks lists assets, liabilities, equity, revenue and expenses in that order. Where a list plainly does,
    an account between two of one type is suggested as that type too. The person still sees and can change it."""
    known = [(i, TYPES.index(a["kind"])) for i, a in enumerate(accounts) if a["kind"]]
    order = [kind for _, kind in known]
    if len(known) < 8 or len(set(order)) < 4 or order != sorted(order):
        return
    for (start, kind), (end, after) in zip(known, known[1:]):
        if kind == after:
            for account in accounts[start + 1:end]:
                account["kind"] = TYPES[kind]


BALANCES = ("balance", "closing balance", "ending balance", "amount", "net")
OWED = ("open balance", "amount due", "balance due", "outstanding", "outstanding amount", "amount outstanding", "unpaid amount", "unpaid", "remaining amount", "due amount", "balance")


def read_accounts(raw):
    heads, rows = None, None
    for need in ((("debit", "debits", "ytd debit"), ("credit", "credits", "ytd credit")), (BALANCES,)):
        try:
            heads, rows = table(raw, "trial balance", *need)
            break
        except ValueError as error:
            problem = error
    if heads is None:
        if "column headings" in str(problem):
            raise ValueError("The trial balance file needs Debit and Credit columns, or a Balance column.")
        raise problem
    debit, credit = pick(heads, "ytd debit", "debit", "debits"), pick(heads, "ytd credit", "credit", "credits")
    balance = pick(heads, *BALANCES) if debit is None or credit is None else None
    code_at = pick(heads, "account code", "account number", "account no", "acct no", "code", "number", "nominal code")
    type_at = pick(heads, "account type", "type", "category", "classification")
    name_at = pick(heads, "account name", "account", "name", "ledger account", "description")
    if name_at is None:
        # QuickBooks leaves the names without a heading, sometimes after empty columns. They are in the fullest one.
        free = [i for i in range(len(heads) + 1) if i not in (debit, credit, balance, code_at, type_at)]
        name_at = max(free, key=lambda i: sum(bool(re.search(r"[^\W\d_]", cell(r, i))) for r in rows if i < len(r)))
    accounts = []
    for row in rows:
        name, code = cell(row, name_at) if name_at < len(row) else "", cell(row, code_at)
        if not name or re.match(r"(grand |net )?totals?\b", name, re.I):
            continue
        amounts = [cell(row, i) for i in ((balance,) if balance is not None else (debit, credit))]
        if not any(re.search(r"\d", a) for a in amounts):
            continue
        value = cents(amounts[0]) - (cents(amounts[1]) if balance is None else 0)
        if not code:
            lead, tail = re.match(r"(\d{3,8})\s*[·:.-]?\s+(\D.*)$", name), re.match(r"(.*\S)\s*\((\d{1,8})\)$", name)
            if lead:
                code, name = lead[1], lead[2]
            elif tail:
                name, code = tail[1], tail[2]
        kind = kind_of(cell(row, type_at)) or kind_of_account(name)
        role = role_of(name) or role_of(cell(row, type_at))
        if not role and kind == "Asset" and re.search(r"\b(bank|cash|checking|chequing|savings)\b", f"{name} {cell(row, type_at)}", re.I):
            role = "cash"
        accounts.append(dict(code=code, name=name, kind=kind, role=role, cents=value))
    if not accounts:
        raise ValueError("The trial balance file has no accounts with balances.")
    fill_kinds(accounts)
    return accounts


def read_unpaid(raw, kind, order):
    label = f"unpaid {kind}s"
    dates = ("date", "invoice date", "bill date", "issue date", "issued", "transaction date", "txn date")
    heads, rows = table(raw, label, dates, OWED)
    issued, due, owed = pick(heads, "invoice date", "bill date", "issue date", "issued", *dates), pick(heads, "due date", "due"), pick(heads, *OWED)
    party = pick(heads, *(("customer", "customer name", "client", "client name") if kind == "invoice" else ("vendor", "vendor name", "supplier", "supplier name")),
                 "contact", "contact name", "name", "display name", "company")
    number = pick(heads, *(("invoice number", "invoice no", "invoice") if kind == "invoice" else ("bill number", "bill no", "bill", "invoice number")),
                  "number", "num", "no", "document number", "reference", "ref")
    kind_at = pick(heads, "transaction type", "type")
    result, group, heading = [], "", False
    for i, row in enumerate(rows):
        text = next(c for c in row if c)
        if re.match(r"(grand )?totals?\b", text, re.I):
            continue
        if not cell(row, owed):
            # Some reports put the customer or vendor on its own line above their documents.
            # A phone number or email can follow the name on a line of its own.
            if sum(map(bool, row)) == 1:
                group = group if heading and re.fullmatch(r"(?:\w+\s*:\s*)?[\d\s()+.x-]{7,}|\S+@\S+", text, re.I) else text
                heading = True
            continue
        heading = False
        if re.search(r"payment|credit|journal|deposit", cell(row, kind_at), re.I):
            continue
        try:
            value = cents(cell(row, owed))
            when = day_of(cell(row, issued), order)
            until = day_of(cell(row, due), order) if cell(row, due) else None
        except ValueError as error:
            raise ValueError(f"{label.capitalize()} file, row {i + 1} under the headings: {error}") from None
        result.append(dict(kind=kind, number=cell(row, number), party=cell(row, party) or group, issued=when, due=until, cents=value))
    return result


NAMES = ("display name", "customer full name", "vendor full name", "supplier full name", "customer name", "vendor name", "supplier name",
         "customer", "vendor", "supplier")
COMPANY = ("company name", "company", "organization")
ADDRESS = (("street address", "billing street", "bill street", "street", "address line 1", "address 1"), ("address line 2", "address 2"),
           ("city", "town", "billing city", "bill city"), ("state", "province", "county", "region", "billing state", "bill state"),
           ("zip", "zip code", "postal code", "postcode", "billing zip", "bill zip"), ("country", "billing country", "bill country"))


def read_contacts(raw, kind):
    heads, rows = table(raw, f"{kind}s", ("name", *NAMES, *COMPANY, "contact name", "client", "full name"))
    name = pick(heads, *NAMES)
    if name is None:
        company, plain = pick(heads, *COMPANY), pick(heads, "name")
        # QuickBooks Online lists its own name for a customer first, and that name is on their invoices.
        name = plain if plain is not None and (company is None or plain < company) else company
    if name is None:
        name = pick(heads, "contact name", "client", "full name")
    email = pick(heads, "email", "email address", "emailaddress", "main email", "e mail")
    phone = pick(heads, "phone", "phone number", "phone numbers", "main phone", "telephone", "mobile", "work phone")
    state, terms = pick(heads, "active status", "active", "status"), pick(heads, "terms", "payment terms", "term")
    whole = pick(heads, "billing address", "bill address", "address")
    parts = [whole] if whole is not None else [i for i in (*(pick(heads, *names) for names in ADDRESS),) if i is not None]
    lines = [i for i, h in enumerate(heads) if re.fullmatch(r"bill to [1-5]", h)]
    result = []
    for r in rows:
        if not cell(r, name) or re.match(r"totals?$", cell(r, name), re.I):
            continue
        if re.fullmatch(r"(not|in)[- ]?active|no|false|archived", cell(r, state), re.I):
            continue
        where = [cell(r, i) for i in (lines or parts)]
        if lines and where[0].casefold() == cell(r, name).casefold():
            where = where[1:]  # QuickBooks Desktop repeats the name as the first address line.
        result.append(dict(kind=kind, name=cell(r, name), email=cell(r, email).split(",")[0], phone=phone_of(cell(r, phone)),
                           address=", ".join(w for w in where if w), terms=terms_of(cell(r, terms))))
    return result


def phone_of(text):
    """The first number of "Phone:555-0114 Mobile:555-0115"."""
    return re.sub(r"^(?:phone|tel|main|work|office|mobile|cell)\s*:\s*", "", re.split(r"(?<=\d)[\s,;]+(?=[A-Za-z]+\s*:)", text)[0], flags=re.I)


def terms_of(text):
    """Days until payment is due from "Net 30", "2% 10 Net 30" or "30". None when it isn't clear."""
    text = text.strip()
    found = re.search(r"\bnet\s*(\d{1,3})\b", text, re.I) or re.fullmatch(r"(\d{1,3})(?:\s*days?)?", text, re.I)
    if found:
        return int(found[1]) if int(found[1]) <= 365 else None
    return 0 if re.fullmatch(r"(due )?(up)?on receipt|cod|prepaid", text, re.I) else None


def from_files(obj, field):
    files, order, day = obj.get("files"), obj.get("order"), field(obj, "date", 10)
    if order not in ("MDY", "DMY") or not isinstance(files, dict):
        raise ValueError("Choose the files and the date order.")
    if date.fromisoformat(day).isoformat() != day or day > date.today().isoformat():
        raise ValueError("Choose a date that isn't in the future.")
    source = clean(obj.get("source"), 60) if isinstance(obj.get("source"), str) else ""
    snapshot = dict(source=source or "your files", date=day, accounts=[], contacts=[], documents=[], notes=[])
    if files.get("accounts"):
        snapshot["accounts"] = read_accounts(files["accounts"])
    for kind in ("invoice", "bill"):
        if files.get(kind + "s"):
            found = read_unpaid(files[kind + "s"], kind, order)
            later = sum(d["issued"] > day for d in found)
            if later:
                snapshot["notes"].append(f"{later} {kind}{'s' if later > 1 else ''} dated after {day} left out.")
            snapshot["documents"] += found
    for kind in ("customer", "vendor"):
        if files.get(kind + "s"):
            snapshot["contacts"] += read_contacts(files[kind + "s"], kind)
    if not (snapshot["accounts"] or snapshot["contacts"] or snapshot["documents"]):
        raise ValueError("Choose at least one file.")
    return snapshot
