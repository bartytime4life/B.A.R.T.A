import csv
from html import escape
import os
import json
import re
import shutil
import sqlite3
import threading
import weakref
from contextlib import closing, contextmanager
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

if __package__:
    from . import suite_menu
    from .central_backup import request_startup_backup
else:
    import suite_menu
    from central_backup import request_startup_backup

if __package__:
    from . import bank, billing, budgets, closed_books, contacts, cost_of_goods, estimating, importing, jobs, mailing, opening, payroll, purchasing, quantities, receipts, repeating, reversing, shipping, tax
else:
    import bank, billing, budgets, closed_books, contacts, cost_of_goods, estimating, importing, jobs, mailing, opening, payroll, purchasing, quantities, receipts, repeating, reversing, shipping, tax

ROOT = Path(__file__).resolve().parent
DB = ROOT.parent / "data" / "ledger.sqlite3"
TYPES = ["Asset", "Liability", "Equity", "Revenue", "Expense"]
STARTER = [
    ("1000", "Checking", "Asset"),
    ("1010", "Cash on hand", "Asset"),
    ("1100", "Accounts receivable", "Asset"),
    ("1500", "Equipment", "Asset"),
    ("2000", "Accounts payable", "Liability"),
    ("2100", "Credit card", "Liability"),
    ("3000", "Owner's capital", "Equity"),
    ("3100", "Owner's draws", "Equity"),
    ("4000", "Sales", "Revenue"),
    ("4100", "Service revenue", "Revenue"),
    ("5000", "Cost of goods sold", "Expense"),
    ("6000", "Rent", "Expense"),
    ("6100", "Office supplies", "Expense"),
    ("6200", "Utilities", "Expense"),
]


def connect(path=DB):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def initialize(db, accounts=STARTER, roles=None):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS accounts(
            code TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, kind TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS flow_roles(
            code TEXT PRIMARY KEY REFERENCES accounts(code), role TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS journal(
            id INTEGER PRIMARY KEY, day TEXT NOT NULL, memo TEXT NOT NULL,
            request_id TEXT UNIQUE NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS lines(
            entry INTEGER NOT NULL REFERENCES journal(id),
            code TEXT NOT NULL REFERENCES accounts(code),
            cents INTEGER NOT NULL CHECK(cents != 0),
            PRIMARY KEY(entry, code)
        );
    """)
    bank.initialize(db)
    billing.initialize(db)
    opening.initialize(db)
    closed_books.initialize(db)
    repeating.initialize(db)
    estimating.initialize(db)
    receipts.initialize(db)
    reversing.initialize(db)
    with db:
        db.execute("BEGIN IMMEDIATE")
        contacts.initialize(db)
        billing.initialize_payments(db)
        quantities.initialize(db)
        jobs.initialize(db)
        payroll.initialize(db)
        budgets.initialize(db)
        mailing.initialize(db)
        importing.initialize(db)
        tax.initialize(db)
        billing.their_reference(db)
        purchasing.initialize(db)
        shipping.initialize(db)
        cost_of_goods.initialize(db)
        # Both directions of the 50-entry journal trail must support a range lookup.
        db.execute("CREATE INDEX IF NOT EXISTS documents_void_entry ON documents(void_entry)")
        db.execute("CREATE INDEX IF NOT EXISTS credits_refund_entry ON credits(refund_entry)")
        db.execute("CREATE INDEX IF NOT EXISTS undone_document ON undone_payments(document)")
        if not db.execute("SELECT 1 FROM accounts LIMIT 1").fetchone():
            db.executemany("INSERT INTO accounts VALUES(?,?,?)", accounts)
            db.executemany("INSERT INTO flow_roles VALUES(?,?)", (roles or {}).items())


def field(obj, key, limit):
    value = obj.get(key) if isinstance(obj, dict) else None
    if not isinstance(value, str) or not 0 < len(value.strip()) <= limit:
        raise ValueError(f"Provide a valid {key} (up to {limit} characters).")
    return value.strip()


def amount(raw):
    if raw == "":
        return 0
    if not isinstance(raw, str) or not re.fullmatch(r"[0-9]{1,10}(\.[0-9]{1,2})?", raw):
        raise ValueError("Use positive amounts with up to two decimal places.")
    dollars, _, fraction = raw.partition(".")
    return int(dollars) * 100 + int(fraction.ljust(2, "0"))


def save(db, route, obj, shared=None):
    # Wait outside SQLite so a long report cannot exhaust a second writer’s busy timeout.
    with _snapshot_lock(db).lane(write=True), db:
        if route == "/close":
            db.execute("BEGIN IMMEDIATE")
            return closed_books.save(db, obj, field)
        if route == "/import":
            db.execute("BEGIN IMMEDIATE")
            return importing.apply(db, obj, field)
        if route == "/letterhead":
            db.execute("BEGIN IMMEDIATE")
            return billing.save_letterhead(db, obj, field)
        if route in ("/contacts", "/tax-rates"):
            db.execute("BEGIN IMMEDIATE")
            return (contacts if route == "/contacts" else tax).save(db, obj, field)
        if route in ("/documents", "/payments", "/credits", "/void"):
            db.execute("BEGIN IMMEDIATE")
            return billing.save(db, route, obj, field, amount, post, shared)
        if route == "/shipments/close":
            db.execute("BEGIN IMMEDIATE")
            return shipping.close(db, obj, shared, field)
        if route == "/cost-of-goods":
            shipping.require_shipping(shared)
            db.execute("BEGIN IMMEDIATE")
            return cost_of_goods.save(db, obj, shared, field, post)
        if route == "/jobs":
            db.execute("BEGIN IMMEDIATE")
            return jobs.save(db, obj, field)
        if route == "/budgets":
            db.execute("BEGIN IMMEDIATE")
            return budgets.save(db, obj, field, amount)
        if route == "/reverse":
            db.execute("BEGIN IMMEDIATE")
            return reversing.save(db, obj, field, post)
        if route == "/estimates":
            db.execute("BEGIN IMMEDIATE")
            return estimating.save(db, obj, field, amount)
        if route == "/receipts":
            db.execute("BEGIN IMMEDIATE")
            return receipts.save(db, obj, field)
        if route == "/repeats":
            db.execute("BEGIN IMMEDIATE")
            return repeating.save(db, obj, field, amount, post)
        if route == "/opening":
            db.execute("BEGIN IMMEDIATE")
            if isinstance(obj, dict) and obj.get("imported") is True:
                return importing.posting(db, lambda: opening.save(db, obj, field, amount, post))
            return opening.save(db, obj, field, amount, post)
        if route == "/flows":
            if not isinstance(obj, dict) or not obj:
                raise ValueError("Choose account classifications.")
            for code, role in obj.items():
                account = db.execute("SELECT kind FROM accounts WHERE code=?", (code,)).fetchone()
                if not account or role not in ("Operating", "Investing", "Financing", "Cash", "Review"):
                    raise ValueError("Invalid account classification.")
                if role == "Cash" and (account["kind"] != "Asset" or code == "1100"):
                    raise ValueError("Choose a cash asset other than accounts receivable.")
                db.execute("INSERT OR REPLACE INTO flow_roles VALUES(?,?)", (code, role))
            return
        if route == "/accounts":
            code, name, kind = field(obj, "code", 8), field(obj, "name", 80), field(obj, "kind", 12)
            if not re.fullmatch("[0-9]{3,8}", code) or kind not in TYPES:
                raise ValueError("Choose a type and a 3–8 digit account code.")
            db.execute("INSERT INTO accounts VALUES(?,?,?)", (code, name, kind))
            return

        day = billing.iso(field(obj, "date", 10))
        memo = field(obj, "description", 200)
        token = field(obj, "request_id", 64)
        rows = obj.get("lines")
        if not isinstance(rows, list) or not 2 <= len(rows) <= 100:
            raise ValueError("Include 2–100 lines.")
        lines = {}
        for row in rows:
            code = field(row, "code", 8)
            debit, credit = amount(row.get("debit")), amount(row.get("credit"))
            if bool(debit) == bool(credit):
                raise ValueError("Each line needs one positive debit or credit.")
            if code in lines:
                raise ValueError("Combine lines for the same account.")
            lines[code] = debit - credit
        if sum(lines.values()):
            raise ValueError("Debits and credits must match.")
        db.execute("BEGIN IMMEDIATE")
        source = payroll.check_source(db, obj, field, amount) if "payroll_file" in obj else None
        entry = post(db, day, memo, token, lines)
        # A tax payment has no pay in it, so it isn't listed as a payroll to review, divide between jobs or guess the next payday from.
        if source and any(db.execute("SELECT kind FROM accounts WHERE code=?", (code,)).fetchone()["kind"] == "Expense" for code in lines):
            db.execute("INSERT INTO payroll_sources VALUES(?,?,?)", (entry, *source))
        if obj.get("posting_job") is not None:
            job = obj["posting_job"]
            if not jobs.whole(job) or not db.execute("SELECT 1 FROM jobs WHERE id=? AND active=1", (job,)).fetchone():
                raise ValueError("Choose an active job.")
            jobs.save(db, dict(entries=[entry], job=job), field)


def post(db, day, memo, token, lines):
    """Insert within the caller's transaction, including any linked documents."""
    if len(lines) < 2 or sum(lines.values()) or not all(lines.values()):
        raise ValueError("A posting needs balanced nonzero lines.")
    closed_books.check(db, day)
    for code in lines:
        if db.execute("SELECT 1 FROM statements WHERE code=? AND finished IS NOT NULL AND end>=?",
                      (code, day)).fetchone():
            raise ValueError(f"Account {code} is reconciled through this date. Review the statement first.")
    entry = db.execute("INSERT INTO journal(day,memo,request_id) VALUES(?,?,?)",
                       (day, memo, token)).lastrowid
    db.executemany("INSERT INTO lines VALUES(?,?,?)",
                   ((entry, code, cents) for code, cents in lines.items()))
    return entry


# Keep the queue outside the SQLite read transaction. Different companies can
# build reports concurrently. No shared result, stale cache or change of journal mode.
_snapshot_guard = threading.Lock()
_snapshot_locks = weakref.WeakValueDictionary()


class BookGate:
    """One transaction at a time, FIFO within each lane. No SQLite reservation while queued."""
    def __init__(self):
        self.condition = threading.Condition()
        self.readers = []
        self.writers = []
        self.active = False
        self.burst = 0

    def locked(self):
        with self.condition:
            return self.active

    def acquire(self, write=False, timeout=None):
        queue = self.writers if write else self.readers
        ticket = object()

        def ready():
            prefer_write = bool(self.writers) and (not self.readers or self.burst < 4)
            return not self.active and queue[0] is ticket and write == prefer_write

        with self.condition:
            if timeout is not None and len(queue) >= 16:
                raise TimeoutError()
            queue.append(ticket)
            try:
                if not self.condition.wait_for(ready, timeout):
                    raise TimeoutError()
                self.active = True
                self.burst = self.burst + 1 if write and self.readers else 0
            finally:
                queue.remove(ticket)
                if not self.active:
                    self.condition.notify_all()

    def release(self):
        with self.condition:
            self.active = False
            self.condition.notify_all()

    def __enter__(self):
        self.acquire()
        return self

    def __exit__(self, *args):
        self.release()

    @contextmanager
    def lane(self, **options):
        self.acquire(**options)
        try:
            yield
        finally:
            self.release()


def _snapshot_lock(db):
    path = db.execute("PRAGMA database_list").fetchone()[2]
    if not path:
        return BookGate()
    key = os.path.normcase(path)
    with _snapshot_guard:
        lock = _snapshot_locks.get(key)
        if lock is None:
            lock = BookGate()
            _snapshot_locks[key] = lock
        return lock


AGE_BANDS = ('Current', '1–30', '31–60', '61–90', '91–120', 'Over 120')


def aged_balances(db, asof):
    """Rebuild effective balances, including allocations moved out of payments by undo."""
    cutoff = asof.isoformat()
    with _snapshot_lock(db), db:
        db.execute("BEGIN")
        docs = {r['id']: dict(r, balance=r['total'], events=[]) for r in db.execute("""
            SELECT d.id,d.kind,d.party,d.number,d.due,d.total,j.day
            FROM documents d JOIN journal j ON j.id=d.id
            WHERE j.day<=? ORDER BY d.due,d.id""", (cutoff,))}
        for key, entry, day, label, cents in db.execute("""
            WITH events(doc,entry,label,delta) AS (
                SELECT id,void_entry,'Void',-total FROM documents WHERE void_entry IS NOT NULL
                UNION ALL SELECT document,id,'Payment',-cents FROM payments
                UNION ALL SELECT document,id,'Payment',-cents FROM undone_payments
                UNION ALL SELECT u.document,r.id,'Reversal',u.cents FROM undone_payments u
                    JOIN reversals r ON r.entry=u.id
                UNION ALL SELECT document,id,'Credit',-cents FROM credits
                UNION ALL SELECT document,refund_entry,'Refund',refund FROM credits WHERE refund_entry IS NOT NULL
            )
            SELECT e.doc,e.entry,j.day,e.label,e.delta FROM events e JOIN journal j ON j.id=e.entry
            WHERE j.day<=? ORDER BY j.day,j.id""", (cutoff,)):
            if key in docs:
                docs[key]['balance'] += cents
                docs[key]['events'].append((entry, day, label, cents))
        control = {'invoice': 0, 'bill': 0}
        for code, cents in db.execute("""SELECT code,cents FROM lines JOIN journal ON journal.id=lines.entry
                WHERE code IN ('1100','2000') AND day<=?""", (cutoff,)):
            if code == '1100':
                control['invoice'] += cents
            else:
                control['bill'] -= cents
    groups = {kind: [0]*6 for kind in control}
    due = {kind: [0]*5 for kind in control}
    for doc in docs.values():
        late = (asof - date.fromisoformat(doc['due'])).days
        band = sum(late > n for n in (0, 30, 60, 90, 120))
        doc['band'] = AGE_BANDS[band]
        groups[doc['kind']][band] += doc['balance']
        for i, days in enumerate((7, 30, 90, 180, 365)):
            if late >= -days:
                due[doc['kind']][i] += doc['balance']
    return docs, groups, control, due


def aging_page(db, query, company="Local books"):
    from urllib.parse import parse_qsl, urlencode
    try:
        pairs = parse_qsl(query, strict_parsing=True, keep_blank_values=True, max_num_fields=4)
        fields = dict(pairs)
        if len(fields) != len(pairs) or fields.keys() - {'asof','party','page','kind'}:
            raise ValueError()
        day = fields.get('asof') or date.today().isoformat()
        asof = date.fromisoformat(day)
        party = fields.get('party','').strip()
        kind = fields.get('kind','')
        page = int(fields.get('page','1'))
        if day != asof.isoformat() or not 1 <= page <= 10**8 or len(party)>150 or kind not in ('','invoice','bill'):
            raise ValueError()
    except ValueError:
        return b"Check the cutoff, document type and page.", 400, "text/plain"
    docs, groups, control, due = aged_balances(db, asof)

    def money(n):
        return ('-' if n < 0 else '') + f'{abs(n)//100:,}.{abs(n)%100:02}'

    def link(key):
        return f'<a href="recent-{key+1}">#{key}</a>'

    parts = ['<!doctype html><html lang="en"><meta charset="utf-8">',
             '<meta name="viewport" content="width=device-width,initial-scale=1">',
             '<title>Aging · Ledger</title><link rel="stylesheet" href="/style.css">',
             '<main class="wrap recent"><a href="period">Period report</a> · <a href="./">Full books</a>',
             f'<h1>Open balances</h1><p>{escape(company)} · USD · Through {day}</p>',
             f'<form><label>As of <input type="date" name="asof" value="{day}"></label>',
             f'<label>Party contains <input name="party" maxlength="150" value="{escape(party)}"></label>',
             '<label>Show <select name="kind">']
    for key, label in (('', 'Both'),('invoice','Invoices'),('bill','Bills')):
        selected = ' selected' if key == kind else ''
        parts.append(f'<option value="{key}"{selected}>{label}</option>')
    parts.append('</select></label><button>Apply</button></form><p>Filters affect the document list only. '
                 'Company totals use all documents. Age is days past due.</p>')
    matched = True
    for key, title in (('invoice','Receivables'),('bill','Payables')):
        total = sum(groups[key])
        diff = control[key]-total
        matched = matched and diff == 0
        parts.append(f'<h2>{title} · {money(total)}</h2>')
        parts.extend(f'<p>{band} · {money(value)}</p>' for band, value in zip(AGE_BANDS,groups[key]))
        parts.append(f'<p>Ledger {money(control[key])} · Difference {money(diff)}</p>')
    if matched and all(d['balance'] >= 0 for d in docs.values()):
        parts.append('<details><summary>Due-date scenario</summary><p>Cumulative invoice receipts less bill payments '
                     'if all settle on time and overdue amounts settle now. Excludes payroll and other cash flows.</p>')
        for i, days in enumerate((7,30,90,180,365)):
            parts.append(f'<p>Day {days} · {money(due["invoice"][i]-due["bill"][i])}</p>')
        parts.append('</details>')
    else:
        parts.append('<strong>Review control differences or negative balances. Scenario withheld.</strong>')
    rows = [d for d in docs.values() if d['balance'] and (not kind or d['kind']==kind)
            and party.casefold() in d['party'].casefold()]
    parts.append(f'<h2>Matching open documents · {len(rows)}</h2>')
    start = (page-1)*50
    for d in rows[start:start+50]:
        parts.append(f'<details><summary>{escape(d["party"])} · {d["kind"]} {escape(d["number"])} · '
                     f'{money(d["balance"])}</summary><p>Due {d["due"]} · {d["band"]}</p>'
                     f'<p>{d["day"]} · Original {money(d["total"])} · {link(d["id"])}</p>')
        for entry, when, label, cents in d['events']:
            parts.append(f'<p>{when} · {label} {money(cents)} · {link(entry)}</p>')
        parts.append('</details>')
    for target, label in ((page-1,'Previous'),(page+1,'Next')):
        if 0 < target and (target-1)*50 < len(rows):
            url = urlencode(dict(asof=day,party=party,kind=kind,page=target))
            parts.append(f' <a href="?{escape(url)}">{label}</a> ')
    return (''.join(parts)+'</main></html>').encode(), 200, 'text/html'


def job_review(db, query, company="Local books", can_review=False):
    """All-time contribution from assigned entries. Keep payroll details out."""
    match = re.fullmatch(r"(?:before=([1-9][0-9]{0,18}))?", query)
    if not match or match[1] and int(match[1]) > 2**63 - 1:
        return b"Invalid review page.", 400, "text/plain"
    cursor = int(match[1]) if match[1] else None
    with _snapshot_lock(db), db:
        db.execute("BEGIN")
        jobs_by_id = {key: [name, active, 0, 0, 0] for key, name, active in
                      db.execute("SELECT id,name,active FROM jobs ORDER BY name")}
        breakdown = {}
        for key, kind, amount, entry, code, name in db.execute("""
            WITH assigned(entry,job) AS (
                SELECT entry,job FROM entry_jobs
                UNION ALL SELECT r.id,k.job FROM reversals r JOIN entry_jobs k ON k.entry=r.entry
                UNION ALL SELECT c.id,k.job FROM credits c JOIN entry_jobs k ON k.entry=c.document
                UNION ALL SELECT d.void_entry,k.job FROM documents d JOIN entry_jobs k ON k.entry=d.id
                    WHERE d.void_entry IS NOT NULL
            )
            SELECT k.job,a.kind,l.cents,k.entry,a.code,a.name FROM assigned k JOIN lines l ON l.entry=k.entry
            JOIN accounts a ON a.code=l.code WHERE a.kind IN ('Revenue','Expense')"""):
            accounts = breakdown.setdefault(key, {})
            detail = accounts.setdefault((code,name,kind), [0,0])
            detail[0] += -amount if kind == 'Revenue' else amount
            detail[1] = max(detail[1], entry)
            row = jobs_by_id[key]
            row[2 if kind == 'Revenue' else 3] += amount
            row[4] = max(row[4], entry)
        issues = list(db.execute("""
            SELECT p.entry,j.day FROM payroll_sources p JOIN journal j ON j.id=p.entry
            LEFT JOIN entry_jobs k ON k.entry=p.entry LEFT JOIN reversals r ON r.entry=p.entry
            WHERE k.job IS NULL AND r.id IS NULL AND (? IS NULL OR p.entry < ?)
            ORDER BY p.entry DESC LIMIT 51""", (cursor, cursor)))

    def money(n):
        return ('-' if n < 0 else '') + f'{abs(n)//100:,}.{abs(n)%100:02}'

    parts = ['<!doctype html><html lang="en"><meta charset="utf-8">',
             '<meta name="viewport" content="width=device-width,initial-scale=1">',
             '<title>Job review · Ledger</title><link rel="stylesheet" href="/style.css">',
             '<main class="wrap recent"><a href="./">Full books</a> · <a href="period">Period report</a>',
             f'<h1>Job review</h1><p>{escape(company)} · All dates · USD</p>',
             '<h2>Payroll without a job</h2><p>Check assignments with an authorized reviewer. '
             'Shared costs may be intentional. Reversed imports are excluded.</p>']
    for entry, day in issues[:50]:
        parts.append(f'<p><a href="recent-{entry+1}">Entry #{entry}</a> · {escape(day)}</p>')
        if can_review:
            parts.append(f'<a href="payroll-review-{entry}">Review import #{entry}</a>')
    if not issues:
        parts.append('<p>No further unassigned imports.</p>')
    if len(issues) > 50:
        parts.append(f'<a href="?before={issues[49][0]}">Older exceptions</a>')
    if cursor:
        parts.append('<p><a href="job-review">Newest exceptions</a></p>')
    parts.extend(['<h2>Assigned contribution</h2><p>Current labels on posted income and expenses, including '
                  'linked corrections. Net profit withheld until missing and shared costs are reconciled.</p>'])
    for key, (name, active, revenue, expense, last) in jobs_by_id.items():
        flag = '' if active else ' · archived'
        parts.append(f'<details><summary>#{key} {escape(name)}{flag} · {money(-revenue-expense)}</summary>'
                     f'<p>Income {money(-revenue)} · Expenses {money(expense)}</p>')
        for (code, title, kind), (balance, entry) in sorted(breakdown.get(key, {}).items()):
            parts.append(f'<p>{kind} · {escape(code)} {escape(title)} · {money(balance)} · '
                         f'<a href="recent-{entry+1}">Latest #{entry}</a></p>')
        if last:
            parts.append(f'<a href="recent-{last+1}">Latest assigned posting #{last}</a>')
        parts.append('</details>')
    if not jobs_by_id:
        parts.append('<p>No jobs recorded.</p>')
    return (''.join(parts)+'</main></html>').encode(), 200, 'text/html'


def period_values(db, start, end):
    """Opening and movement by account, in signed integer cents."""
    if start and end and start > end:
        raise ValueError('Reversed range')
    for value in (start, end):
        if value and date.fromisoformat(value).isoformat() != value:
            raise ValueError('Use calendar dates')
    before = start or ''
    through = end or '9999-12-31'
    with _snapshot_lock(db).lane(timeout=20), db:
        db.execute('BEGIN')
        accounts = {code: [name, kind, 0, 0] for code, name, kind in
                    db.execute('SELECT code,name,kind FROM accounts ORDER BY CAST(code AS INTEGER),code')}
        try:
            if not start and not end:
                for code, movement in db.execute("SELECT code, SUM(cents) FROM lines GROUP BY code"):
                    accounts[code][3] = movement
                return accounts
            for code, opening, movement in db.execute("""
                SELECT code, SUM(CASE WHEN day < ? THEN cents ELSE 0 END),
                       SUM(CASE WHEN day >= ? THEN cents ELSE 0 END)
                FROM lines JOIN journal ON id=entry WHERE day <= ? GROUP BY code
                """, (before, before, through)):
                accounts[code][2:] = opening, movement
        except sqlite3.OperationalError as exc:
            if 'integer overflow' not in str(exc):
                raise
            # Preserve exact cents even when a sum exceeds SQLite integer range.
            for row in accounts.values():
                row[2:] = 0, 0
            for code, day, cents in db.execute("""
                SELECT code,day,cents FROM lines JOIN journal ON id=entry WHERE day <= ?""", (through,)):
                accounts[code][2 if day < before else 3] += cents
    return accounts


def period_page(db, query, company="Local books"):
    from urllib.parse import parse_qsl
    try:
        pairs = parse_qsl(query, keep_blank_values=True, strict_parsing=True, max_num_fields=2)
        fields = dict(pairs)
        if len(fields) != len(pairs) or fields.keys() - {'start','end'}:
            raise ValueError()
        start, end = fields.get('start',''), fields.get('end','')
        accounts = period_values(db, start, end)
    except TimeoutError:
        return b"Reports busy. Retry shortly or use Recent entries.", 503, "text/plain"
    except ValueError:
        return b"Choose valid dates in chronological order.", 400, "text/plain"

    def money(n):
        return ('-' if n < 0 else '') + f'{abs(n)//100:,}.{abs(n)%100:02}'

    totals = {k: 0 for k in ('Revenue','Expense','Asset','Liability','Equity')}
    equity = 0
    rows = []
    for code, (name, kind, opening, movement) in accounts.items():
        closing_balance = opening + movement
        totals[kind] += movement if kind in ('Revenue','Expense') else closing_balance
        if kind in ('Revenue','Expense','Equity'):
            equity -= closing_balance
        rows.append(f'<details><summary>{escape(code)} · {escape(name)} · {money(closing_balance)}</summary>'
                    f'<p>{escape(kind)} · Opening {money(opening)} · Movement {money(movement)}</p></details>')
    revenue, cost = -totals['Revenue'], totals['Expense']
    assets, debt = totals['Asset'], -totals['Liability']
    if assets != debt + equity or sum(row[3] for row in accounts.values()):
        return b"Review journal differences before using these totals.", 409, "text/plain"
    html = f"""<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Period report · Ledger</title><link rel="stylesheet" href="/style.css">
    <main class="wrap recent"><a href="./">Full books</a> · <a href="recent">Recent entries</a> · <a href="job-review">Job review</a> · <a href="aging">Aging</a>
    <h1>Period report</h1><p>{escape(company)} · USD · Posted journal entries</p>
    <form method="get"><label>From <input type="date" name="start" value="{start}"></label>
    <label>Through <input type="date" name="end" value="{end}"></label><button>Apply dates</button></form>
    <h2>Income · {start or 'Beginning'} to {end or 'Latest posting'}</h2>
    <p>Revenue {money(revenue)} · Expenses {money(cost)}</p><strong>Net income {money(revenue-cost)}</strong>
    <h2>Balance sheet · {end or 'Latest posting'}</h2>
    <p>Assets {money(assets)} · Liabilities {money(debt)} · Equity including earnings {money(equity)}</p>
    <h2>Trial balance</h2><p>Signed closing amounts. Positive is debit and negative is credit.
    Expand an account for its balance before the period and its movement.</p>
    {''.join(rows)}</main></html>"""
    return html.encode(), 200, 'text/html'


def journal_sources(db, low, high):
    """Source identifiers and linked journal entries. No employee or file metadata."""
    links = {}

    def add(key, label, target=None):
        if low <= key <= high:
            links.setdefault(key, []).append((label, target))

    for doc, kind, number, void in db.execute("""SELECT id,kind,number,void_entry FROM documents
            WHERE id BETWEEN ? AND ? OR void_entry BETWEEN ? AND ? ORDER BY id""", (low, high)*2):
        add(doc, f'{kind.title()} {number}')
        if void:
            add(doc, 'Void', void)
            add(void, 'Original', doc)
    for table, column, name in (('bill_orders','purchase_order','Purchase order'),
                                ('invoice_shipments','shipment','Shipment')):
        for doc, ref, line in db.execute(f"""SELECT document,{column},line FROM {table}
                WHERE document BETWEEN ? AND ? ORDER BY document,item""", (low, high)):
            add(doc, f'{name} {ref} · Source line ID {line}')
    for table, original, label in (('credits','document','Credit'),('payments','document','Payment'),
                                   ('undone_payments','document','Reversed payment'),('reversals','entry','Reversal')):
        for entry, source in db.execute(f"""SELECT id,{original} FROM {table}
                WHERE id BETWEEN ? AND ? OR {original} BETWEEN ? AND ? ORDER BY id,{original}""", (low, high)*2):
            add(entry, 'Original', source)
            add(source, label, entry)
    for entry, refund in db.execute("""SELECT id,refund_entry FROM credits WHERE refund_entry IS NOT NULL
            AND (id BETWEEN ? AND ? OR refund_entry BETWEEN ? AND ?) ORDER BY id""", (low, high)*2):
        add(entry, 'Refund', refund)
        add(refund, 'Credit', entry)
    return links


def recent_page(db, route, company="Local books"):
    """Read a single journal page in posting order, without building a full snapshot."""
    match = re.fullmatch(r"/recent(?:-([1-9][0-9]{0,18}))?", route)
    before = int(match[1]) if match and match[1] else None
    if not match or before and before > 2**63 - 1:
        return b"Invalid journal page.", 400, "text/plain"
    where, params = ("WHERE j.id < ?", (before,)) if before else ("", ())
    with db:
        db.execute("BEGIN")
        heads = list(db.execute(f"""SELECT j.id,j.day,j.memo,p.entry,k.job
            FROM journal j LEFT JOIN payroll_sources p ON p.entry=j.id
            LEFT JOIN entry_jobs k ON k.entry=j.id {where}
            ORDER BY j.id DESC LIMIT 51""", params))
        lines = {}
        if heads:
            links = journal_sources(db, heads[:50][-1][0], heads[0][0])
            for entry, code, cents in db.execute("""SELECT entry,code,cents FROM lines
                    WHERE entry BETWEEN ? AND ? ORDER BY entry DESC,code""",
                                                 (heads[:50][-1][0], heads[0][0])):
                lines.setdefault(entry, []).append((code, cents))
    parts = ['<!doctype html><html lang="en"><meta charset="utf-8">',
             '<meta name="viewport" content="width=device-width,initial-scale=1">',
             '<title>Recent entries · Ledger</title><link rel="stylesheet" href="/style.css">',
             '<main class="wrap recent"><a href="./">Open full books</a> · <a href="recent">Latest</a>',
             '<h1>Recent entries</h1><p>'+escape(company)+' · USD · Highest entry number first. '
             'Each page is a fresh read. Open full books for corrections and period reports.</p>']
    if not heads:
        parts.append('<p>No journal entries here.</p>')
    for key, day, memo, payroll, job in heads[:50]:
        items = lines.get(key, [])
        label = ' · Payroll' if payroll is not None else ''
        label += f' · Job #{job}' if job else ' · No whole-entry job'
        parts.append(f'<details><summary>#{key} · {escape(day)} · {escape(memo)}</summary><p>'
                     +label[3:]+'</p>')
        for text, target in links.get(key, []):
            label = escape(text)
            if target is not None:
                label = f'<a href="recent-{target+1}">{label} #{target}</a>'
            parts.append(f'<p>{label}</p>')
        if not items or sum(value for _, value in items):
            parts.append('<strong>Review missing or unbalanced lines</strong>')
        for code, value in items:
            side = 'Debit' if value > 0 else 'Credit'
            parts.append(f'<div>{escape(code)} · {side} {abs(value)//100:,}.{abs(value)%100:02}</div>')
        parts.append('</details>')
    if len(heads) > 50:
        parts.append(f'<a href="recent-{heads[49][0]}">Older entries</a>')
    return (''.join(parts)+'</main></html>').encode(), 200, 'text/html'


def snapshot(db):
    # Never wait for another reader while already holding a transaction.
    if db.in_transaction:
        raise sqlite3.OperationalError("Snapshot requires a separate read connection.")
    with _snapshot_lock(db):
        return _read_snapshot(db)


def _read_snapshot(db):
    with db:
        db.execute("BEGIN")
        accounts = [dict(row, balance=0) for row in db.execute(
            "SELECT * FROM accounts ORDER BY CAST(code AS INTEGER), code")]
        roles = dict(db.execute("SELECT code, role FROM flow_roles"))
        defaults = {"1000": "Cash", "1010": "Cash", "1500": "Investing",
                    "1100": "Operating", "2000": "Operating", "2100": "Operating"}
        for account in accounts:
            kind, code = account["kind"], account["code"]
            fallback = {"Equity": "Financing", "Revenue": "Operating", "Expense": "Operating"}
            account["role"] = roles.get(code, defaults.get(code, fallback.get(kind, "Review")))
        index = {a["code"]: a for a in accounts}
        # Keep row factories on the connection intact for other consumers.
        with closing(db.cursor()) as lines:
            lines.row_factory = None
            entries = {key: {"id": key, "day": day, "memo": memo, "created": created,
                             "opening": bool(opening_flag), "lines": []}
                       for key, day, memo, created, opening_flag in lines.execute(
                           """SELECT id,day,memo,created,o.entry IS NOT NULL opening FROM journal
                              LEFT JOIN opening_entries o ON o.entry=id ORDER BY day DESC,id DESC""")}
            for entry, code, cents in lines.execute("SELECT entry,code,cents FROM lines ORDER BY rowid"):
                index[code]["balance"] += cents
                entries[entry]["lines"].append({"code": code, "cents": str(cents)})
        for a in accounts:
            a["balance"] = str(a["balance"])
        return dict(accounts=accounts, entries=list(entries.values()), types=TYPES,
                    documents=billing.documents(db), letterhead=billing.letterhead(db), opening=opening.status(db), imported=importing.status(db),
                    closed=closed_books.through(db), repeats=repeating.rows(db), bank=bank.waiting(db), estimates=estimating.rows(db), receipts=receipts.rows(db),
                    contacts=contacts.rows(db), tax_rates=tax.rows(db), bill_orders=purchasing.rows(db), invoice_shipments=shipping.rows(db), return_credits=shipping.credits(db),
                    reversals=reversing.rows(db), undone=reversing.undone(db), jobs=jobs.rows(db), budgets=budgets.rows(db), entry_jobs=jobs.assigned(db),
                    bank_matches=[dict(r) for r in db.execute("""
                        SELECT m.entry, m.statement, m.row, s.code, s.finished IS NOT NULL finished
                        FROM bank_matches m JOIN statements s ON s.id=m.statement ORDER BY m.entry,m.statement,m.row""")],
                    payroll_sources=[dict(r) for r in db.execute("SELECT * FROM payroll_sources ORDER BY entry")],
                    emails=mailing.rows(db))


ACTIONS = ("/accounts", "/entries", "/close", "/flows", "/pdf", "/bank", "/documents", "/repeats", "/payments", "/opening",
           "/contacts", "/tax-rates", "/void", "/import", "/import/files", "/import/undo", "/payroll/file",
           "/credits", "/letterhead", "/invoice-pdf", "/statement-pdf", "/export", "/estimates", "/estimate-pdf", "/receipts", "/reverse", "/jobs", "/budgets", "/shipments/close",
           "/cost-of-goods", "/cost-of-goods/prepare")


def body_limit(path):
    if path == "/entries":
        return 262144  # Payroll text plus the reviewed journal lines.
    if path == "/receipts":
        return 4400000  # A 3 MB file as text, and its name.
    return 4194304 if path in ("/pdf", "/bank", "/import", "/import/files") else 1048576 if path == "/opening" else 65536


def act(db, path, body, shared=None):
    """Run one action. Returns the response data, status and content type.

    shared is what Purchasing Manager has published, for a bill entered from one of its orders or a payment.
    For an invoice entered from a shipment it is what Shipping & Receiving and Production Demand Desk have published."""
    kind = "application/json"
    try:
        if path == "/bank":
            return bank.request(db, body, field, amount, post), 200, kind
        if path == "/export":
            if __package__:
                from . import exporting
            else:
                import exporting
            return exporting.books(db), 200, "application/zip"
        if path == "/import/files":
            return importing.prepare(db, importing.from_files(body, field)), 200, kind
        if path == "/cost-of-goods/prepare":
            shipping.require_shipping(shared)
            return cost_of_goods.worksheet(db, shared, body.get("through") if isinstance(body, dict) else None), 200, kind
        if path == "/payroll/file":
            return payroll.prepare(db, body, field), 200, kind
        if path in ("/pdf", "/invoice-pdf", "/statement-pdf", "/estimate-pdf"):
            try:
                if __package__:
                    from .invoice_pdf import render, render_statement
                    from .ledger_pdf import render_pdf
                else:
                    from invoice_pdf import render, render_statement
                    from ledger_pdf import render_pdf
            except ImportError:
                return "Install requirements.txt and run Ledger in its virtual environment.", 503, kind
            if path == "/pdf":
                return render_pdf(body), 200, "application/pdf"
            business = billing.letterhead(db)
            if not business:
                raise ValueError("Add your business details first.")
            if path == "/statement-pdf":
                return render_statement(business, billing.statement(db, body, field)), 200, "application/pdf"
            if path == "/estimate-pdf":
                return render(business, estimating.sheet(db, body.get("estimate") if isinstance(body, dict) else None)), 200, "application/pdf"
            return render(business, billing.invoice(db, body.get("document") if isinstance(body, dict) else None)), 200, "application/pdf"
        if path == "/import/undo":
            with db:
                db.execute("BEGIN IMMEDIATE")
                return importing.undo(db, body), 200, kind
        save(db, path, body, shared)
    except (ValueError, csv.Error) as error:
        return str(error), 400, kind
    except sqlite3.IntegrityError:
        if path in ("/documents", "/payments", "/credits", "/opening"):
            return "Duplicate document number, payment reference or posting. Refresh and verify.", 409, kind
        return "Check for a duplicate account, repeated submission or unknown account.", 409, kind
    return True, 201, kind


class Handler(BaseHTTPRequestHandler):
    def reply(self, data, status=200, mime="application/json", shown=None):
        stream = hasattr(data, "read")  # An export is a file, because it can be larger than memory.
        body = data if stream or isinstance(data, bytes) else json.dumps(data).encode()
        if mime == "text/html" and hasattr(self.server, "guard"):
            body = self.server.guard.page(body, self.headers.get("Accept", ""))
        size = data.seek(0, 2) if stream else len(body)
        self.send_response(status)
        self.send_header("Content-Type", mime if mime in ("application/pdf", "application/zip", "image/jpeg", "image/png") else mime + "; charset=utf-8")
        self.send_header("Content-Length", str(size))
        self.send_header("X-Content-Type-Options", "nosniff")
        if shown:
            self.send_header("Content-Disposition", shown)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        if stream:
            with data:
                data.seek(0)
                shutil.copyfileobj(data, self.wfile)
        else:
            self.wfile.write(body)

    def allowed(self):
        host = f"127.0.0.1:{self.server.server_port}"
        return self.headers.get("Host") == host and self.headers.get("Origin", "http://" + host) == "http://" + host

    def restart_control(self):
        guard = getattr(self.server, "guard", None)
        if guard and self.allowed():
            result = guard.control(self.path, self.command, self.headers.get("Sec-Fetch-Site"),
                                   self.headers.get("X-Suite-Page"))
            if result:
                self.reply(*result)
                return True
        return False

    def do_GET(self):
        if self.restart_control():
            return
        if not self.allowed():
            return self.reply("Use the local app address.", 403)
        if self.path in suite_menu.PATHS:
            body, status, mime = suite_menu.answer(self.path, self.headers.get("Sec-Fetch-Site"))
            return self.reply(body, status, mime)
        if self.path.startswith("/receipts/"):
            with closing(connect()) as db:
                found = receipts.read(db, self.path[10:])
            return self.reply(found[0], mime=found[1], shown=found[2]) if found else self.reply("That file is not here.", 404)
        if self.path.partition("?")[0] == "/aging":
            with closing(connect()) as db:
                page = aging_page(db, self.path.partition("?")[2])
            return self.reply(*page)
        if self.path.partition("?")[0] == "/job-review":
            with closing(connect()) as db:
                page = job_review(db, self.path.partition("?")[2])
            return self.reply(*page)
        if self.path.partition("?")[0] == "/period":
            with closing(connect()) as db:
                page = period_page(db, self.path.partition("?")[2])
            return self.reply(*page)
        if self.path.startswith("/recent"):
            with closing(connect()) as db:
                page = recent_page(db, self.path)
            return self.reply(*page)
        if self.path == "/books":
            with closing(connect()) as db:
                return self.reply(snapshot(db))
        files = {"/help": ("help.html", "text/html"), "/help.css": ("help.css", "text/css"), "/help.js": ("help.js", "text/javascript"),
                 "/charts.js": ("charts.js", "text/javascript"),
                 "/pictures.js": ("pictures.js", "text/javascript"),
                 "/importing.js": ("importing.js", "text/javascript"),
                 "/contacts.js": ("contacts.js", "text/javascript"),
                 "/tax.js": ("tax.js", "text/javascript"),
                 "/opening.js": ("opening.js", "text/javascript"),
                 "/repeating.js": ("repeating.js", "text/javascript"),
                 "/home.js": ("home.js", "text/javascript"),
                 "/payday.js": ("payday.js", "text/javascript"),
                 "/jobs.js": ("jobs.js", "text/javascript"),
                 "/budgets.js": ("budgets.js", "text/javascript"),
                 "/receipts.js": ("receipts.js", "text/javascript"),
                 "/estimating.js": ("estimating.js", "text/javascript"),
                 "/shipping.js": ("shipping.js", "text/javascript"),
                 "/purchasing.js": ("purchasing.js", "text/javascript"),
                 "/aging.js": ("aging.js", "text/javascript"),
                 "/billing.js": ("billing.js", "text/javascript"),
                 "/qwen.js": ("qwen.js", "text/javascript"), "/qwen.css": ("qwen.css", "text/css"),
                 "/bank.js": ("bank.js", "text/javascript"), "/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"),
                 "/icon.svg": ("icon.svg", "image/svg+xml"), "/style.css": ("style.css", "text/css")}
        if self.path not in files:
            return self.reply("Unknown page", 404)
        name, mime = files[self.path]
        self.reply((ROOT / name).read_bytes(), mime=mime)

    def do_POST(self):
        if self.restart_control():
            return
        if not self.allowed() or self.headers.get_content_type() != "application/json":
            return self.reply("Invalid request.", 403)
        if self.path == "/api/qwen":
            if not self.headers.get("Origin") or self.headers.get("X-Suite-Question") != "1":
                return self.reply("Invalid request.", 403)
            if __package__:
                from .local_qwen import ask
            else:
                from local_qwen import ask
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 16384:
                    raise ValueError()
                return self.reply(*ask(json.loads(self.rfile.read(size))))
            except (ValueError, RecursionError):
                return self.reply("Invalid question.", 400)
        if self.path == "/api/suite-drafts":
            if not self.headers.get("Origin") or self.headers.get("X-Suite-Drafts") != "1":
                return self.reply("Invalid request.", 403)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 1048576:
                    raise ValueError()
                if __package__:
                    from .suite_drafts import ledger
                else:
                    from suite_drafts import ledger
                return self.reply(*ledger(json.loads(self.rfile.read(size))))
            except (ValueError, RecursionError):
                return self.reply("Invalid draft.", 400)
        if self.path not in ACTIONS:
            return self.reply("Unknown action.", 404)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= body_limit(self.path):
                raise ValueError("Invalid request size.")
            body = json.loads(self.rfile.read(size))
        except ValueError as error:
            return self.reply(str(error), 400)
        with closing(connect()) as db:
            self.reply(*act(db, self.path, body))


if __name__ == "__main__":
    DB.parent.mkdir(exist_ok=True)
    with closing(connect()) as connection:
        initialize(connection)
    port = int(os.environ.get("LEDGER_PORT", "8765"))
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        request_startup_backup()
        print(f"Open http://127.0.0.1:{port}/  ·  Ctrl+C to stop", flush=True)
        if __package__:
            from .suite_restart import Guard
        else:
            from suite_restart import Guard
        server.guard = Guard()
        server.guard.serve_desktop(server)
