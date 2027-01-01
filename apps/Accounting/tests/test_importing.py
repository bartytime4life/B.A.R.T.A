import json
import re
import unittest
from datetime import date
from unittest import mock
from urllib.parse import parse_qs, parse_qsl, urlsplit

from src import app, connections, importing, online, providers, starters
from tests.test_online import OnlineTest

TODAY = date.today().isoformat()
YEAR = TODAY[:4]


def review(found):
    """What the browser sends after someone accepts every suggestion."""
    fresh = [dict(code=a["code"], name=a["name"], kind=a["kind"] or "Expense", role=a["role"]) for a in found["accounts"]
             if not a["target"]]
    lines = {}
    for a in found["accounts"]:
        if a["role"] not in importing.CONTROL:
            code = a["target"] or a["code"]
            lines[code] = lines.get(code, 0) + a["cents"]
    text = lambda n: f"{n // 100}.{n % 100:02}"
    return dict(accounts=fresh, contacts=found["contacts"]), dict(
        date=found["date"], request_id="import", offset=None,
        lines=[dict(code=c, debit=text(n) if n > 0 else "", credit=text(-n) if n < 0 else "") for c, n in lines.items() if n],
        documents=[dict(kind=d["kind"], number=d["number"], party=d["party"], issued=d["issued"], due=d["due"], amount=text(d["cents"]))
                   for d in found["documents"]])


class Books(unittest.TestCase):
    def setUp(self):
        self.db = app.connect(":memory:")
        self.addCleanup(self.db.close)
        app.initialize(self.db, *starters.build("corporation", "both"))

    def files(self, day="2026-01-31", order="MDY", **files):
        reply = app.act(self.db, "/import/files", dict(files=files, date=day, order=order))
        self.assertEqual(reply[1], 200, reply[0])
        return reply[0]

    def bring_in(self, found):
        first, second = review(found)
        self.assertEqual(app.act(self.db, "/import", first)[:2], (True, 201))
        self.assertEqual(app.act(self.db, "/opening", second)[:2], (True, 201))
        return {a["name"]: int(a["balance"]) for a in app.snapshot(self.db)["accounts"] if int(a["balance"])}


class Files(Books):
    TRIAL = """Example Co,,
Trial Balance,,
"As of January 31, 2026",,
,Debit,Credit
1000 Checking,"$5,000.00",
Accounts Receivable (A/R),300.00,
1700 Trucks:Van,"12,000.00",
Accounts Payable,,"(0.00)"
Loan from Bank,,"9,000.00"
Retained Earnings,,"5,000.00"
Interest,,"100.00"
4000 Consulting,,"3,300.00"
Rent,100.00,
TOTAL,"$17,400.00","$17,400.00"
"""
    INVOICES = """Open Invoices
Customer,Transaction type,Num,Date,Due date,Open balance
Birch LLC,Invoice,101,01/05/2026,02/04/2026,200.00
Birch LLC,Payment,,01/09/2026,,-50.00
Ash Inc,Invoice,102,1/6/2026,2/5/2026,"150.00"
Ash Inc,Invoice,103,2/6/2026,3/5/2026,"999.00"
Total,,,,,350.00
"""

    def test_trial_balance_and_invoices_post_and_balance(self):
        found = self.files(accounts=self.TRIAL, invoices=self.INVOICES, customers="Name,Email\nBirch LLC,a@example.com\nCedar,\n")
        by = {a["name"]: a for a in found["accounts"]}
        self.assertEqual((by["Checking"]["target"], by["Rent"]["target"], by["Retained Earnings"]["target"]), ("1000", "6000", "3200"))
        self.assertEqual((by["Trucks:Van"]["code"], by["Trucks:Van"]["target"]), ("1700", None))
        # 4000 is Sales here, so the other system's 4000 needs a different number.
        self.assertNotEqual(by["Consulting"]["code"], "4000")
        by["Trucks:Van"]["kind"], by["Consulting"]["kind"], by["Interest"]["kind"] = "Asset", "Revenue", "Revenue"
        self.assertEqual([(d["number"], d["party"], d["cents"]) for d in found["documents"]], [("101", "Birch LLC", 20000), ("102", "Ash Inc", 15000)])
        self.assertIn("1 invoice dated after", found["notes"][0])
        self.assertTrue(any("$50.00 more than accounts receivable" in n for n in found["notes"]))
        balances = self.bring_in(found)
        self.assertEqual(balances["Accounts receivable"], 35000)
        self.assertEqual(balances["Customer credits"], -5000)
        self.assertEqual(balances["Trucks:Van"], 1200000)
        self.assertEqual(sum(balances.values()), 0)
        self.assertEqual({c["name"]: c["email"] for c in app.snapshot(self.db)["contacts"]}, {"Birch LLC": "a@example.com", "Cedar": "", "Ash Inc": ""})
        again = self.files(accounts=self.TRIAL, customers="Name\nCedar\n")
        self.assertEqual((again["opened"], again["known"], again["contacts"]), (True, 1, []))
        self.assertEqual([a["name"] for a in again["accounts"] if not a["target"] and a["name"] != "Loan from Bank"], [])

    def test_a_new_company_keeps_one_account_of_each_sort(self):
        data = "Account,Type,Debit,Credit\nBusiness Checking,Bank,900,\nSales of Product Income,Income,,700\nRent or Lease,Expense,50,\nMastercard,Credit Card,,250\n"
        found = self.files(accounts=data)
        self.assertEqual({a["name"]: a["target"] for a in found["accounts"]},
                         {"Business Checking": "1000", "Sales of Product Income": "4000", "Rent or Lease": "6000", "Mastercard": "2100"})
        first, second = review(found)
        first["matched"] = [dict(key=a["key"], code=a["target"]) for a in found["accounts"]]
        for bad in ("x", [dict(key="Asset|business checking", code="9999")], [dict(key=1, code="1000")]):
            self.assertEqual(app.act(self.db, "/import", dict(first, matched=bad))[1], 400)
        self.assertEqual(app.act(self.db, "/import", first)[:2], (True, 201))
        self.assertEqual(app.act(self.db, "/opening", second)[:2], (True, 201))
        balances = {a["name"]: int(a["balance"]) for a in app.snapshot(self.db)["accounts"]}
        self.assertEqual((balances["Checking"], balances["Sales"], balances["Rent"], balances["Credit card"]), (90000, -70000, 5000, -25000))
        # The accounts are in use now. The same files still find them, and other names start fresh.
        self.assertEqual([a["target"] for a in self.files(accounts=data)["accounts"]], [a["target"] for a in found["accounts"]])
        self.assertIsNone(self.files(accounts="Account,Type,Balance\nOther Checking,Bank,5\n")["accounts"][0]["target"])

    def test_a_reviewed_choice_comes_before_a_suggestion(self):
        data = "Account,Type,Debit,Credit\nChecking,Bank,900,\nOwner funds,Equity,,900\n"
        targets = lambda: {a["name"]: a["target"] for a in self.files(accounts=data)["accounts"]}
        found = self.files(accounts=data)
        first, second = review(found)
        checking = next(a for a in found["accounts"] if a["name"] == "Checking")
        self.assertEqual(checking["target"], "1000")
        first["matched"] = [dict(key=checking["key"], code="1050")]
        self.assertEqual(app.act(self.db, "/import", first)[:2], (True, 201))
        self.assertEqual(targets()["Checking"], "1050")
        # Balances are in, and nothing is new. A changed choice is still kept, and is not an import to undo.
        self.assertEqual(app.act(self.db, "/opening", second)[:2], (True, 201))
        last = importing.latest(self.db)["id"]
        only = dict(accounts=[], contacts=[], matched=[dict(key=checking["key"], code="1000")])
        self.assertEqual(app.act(self.db, "/import", only)[:2], (True, 201))
        self.assertEqual((targets()["Checking"], importing.latest(self.db)["id"]), ("1000", last))

    def test_a_new_account_replaces_an_earlier_match(self):
        name = "\u00df" * 60  # Its remembered form is twice as long.
        data = f"Account,Type,Balance\n{name},Expense,5\n"
        found = self.files(accounts=data)["accounts"][0]
        for accounts, code in (([], "6000"), ([dict(code="6011", name=name, kind="Expense")], "6011")):
            choice = dict(accounts=accounts, contacts=[], matched=[dict(key=found["key"], code=code)])
            self.assertEqual(app.act(self.db, "/import", choice)[:2], (True, 201))
            self.assertEqual(self.files(accounts=data)["accounts"][0]["target"], code)

    def test_choices_are_kept_when_the_opening_balances_were_typed_by_hand(self):
        data = "Account,Type,Debit,Credit\nRiver Bank,Bank,500,\nOwner money,Equity,,500\n"
        _, balances = review(self.files(accounts="Account,Type,Debit,Credit\nChecking,Bank,500,\nOwner funds,Equity,,500\n"))
        balances["lines"] = [dict(code="1000", debit="500.00", credit=""), dict(code="3000", debit="", credit="500.00")]
        self.assertEqual(app.act(self.db, "/opening", balances)[:2], (True, 201))
        targets = lambda: {a["name"]: a["target"] for a in self.files(accounts=data)["accounts"]}
        keys = {a["name"]: a["key"] for a in self.files(accounts=data)["accounts"]}
        for bank in ("1010", "1000"):  # The newest choice counts.
            only = dict(accounts=[], contacts=[], matched=[dict(key=keys["River Bank"], code=bank), dict(key=keys["Owner money"], code="3000")])
            self.assertEqual(app.act(self.db, "/import", only)[:2], (True, 201))
            self.assertEqual(targets(), {"River Bank": bank, "Owner money": "3000"})
        self.assertIsNone(importing.latest(self.db))  # Nothing was added, so there is nothing to undo.

    def test_accounts_with_the_same_name_and_type_keep_their_own_choices(self):
        data = "Number,Account,Type,Balance\n7100,Repairs,Expense,40\n7300,Repairs,Expense,60\n"
        found = self.files(accounts=data)["accounts"]
        self.assertEqual(len({a["key"] for a in found}), 2)
        choice = dict(accounts=[], contacts=[], matched=[dict(key=a["key"], code=code) for a, code in zip(found, ("6000", "6200"))])
        self.assertEqual(app.act(self.db, "/import", choice)[:2], (True, 201))
        again = lambda text: {a["cents"]: a["target"] for a in self.files(accounts=text)["accounts"]}
        self.assertEqual(again(data), {4000: "6000", 6000: "6200"})
        # One of them was closed in the other system. The one that is left keeps its choice.
        self.assertEqual(again("Number,Account,Type,Balance\n7100,Repairs,Expense,45\n"), {4500: "6000"})

    def test_accounts_that_share_a_name_stay_apart_when_their_types_differ(self):
        data = "Number,Account,Type,Balance\n1011,Business Checking,Bank,900\n6011,Business Checking,Expense,20\n"
        found = self.files(accounts=data)
        self.assertEqual({a["kind"]: a["target"] for a in found["accounts"]}, {"Asset": "1000", "Expense": None})
        first, _ = review(found)
        first["matched"] = [dict(key=a["key"], code=a["target"]) for a in found["accounts"] if a["target"]]
        self.assertEqual(app.act(self.db, "/import", first)[:2], (True, 201))
        again = {a["kind"]: a["target"] for a in self.files(accounts=data)["accounts"]}
        self.assertEqual(again["Asset"], "1000")
        self.assertNotIn(again["Expense"], (None, "1000"))

    def test_only_a_single_clear_match_uses_a_starter_account(self):
        two = self.files(accounts="Account,Type,Balance\nMain Checking,Bank,5\nPayroll Checking,Bank,7\nChecking supplies,Expense,2\n")
        self.assertEqual([a["target"] for a in two["accounts"]], [None] * 3)
        named = self.files(accounts="Account,Type,Balance\nChecking,Bank,5\nPayroll Checking,Bank,7\n")
        self.assertEqual({a["name"]: a["target"] for a in named["accounts"]}, {"Checking": "1000", "Payroll Checking": None})

    def test_unlisted_payables_become_one_bill(self):
        found = self.files(accounts="Account,Balance\nChecking,100\nAccounts payable,-100\n")
        self.assertEqual([(d["kind"], d["number"], d["cents"]) for d in found["documents"]], [("bill", "OPENING", 10000)])
        self.assertEqual(self.bring_in(found), {"Checking": 10000, "Accounts payable": -10000})

    def test_report_with_vendor_headings_and_day_first_dates(self):
        found = self.files(order="DMY", bills="Date,No.,Due date,Amount due\nOak Supply,,,\n15/01/2026,A1,14/02/2026,20.00\nTotal Oak Supply,,,20.00\n")
        self.assertEqual([(d["party"], d["issued"], d["due"]) for d in found["documents"]], [("Oak Supply", "2026-01-15", "2026-02-14")])

    def test_the_extra_document_gets_its_own_number(self):
        found = self.files(accounts="Account,Balance\nChecking,-80\nAccounts receivable,100\nAccounts payable,-20\n",
                           invoices="Customer,Number,Date,Balance\nA,Opening,1/1/2026,30\n", bills="Vendor,Number,Date,Balance\nVendors not listed separately,OPENING,1/1/2026,5\n")
        self.assertEqual([d["number"] for d in found["documents"]], ["Opening", "OPENING", "OPENING (2)", "OPENING (2)"])
        self.assertEqual(self.bring_in(found)["Accounts receivable"], 10000)

    def test_repeated_and_missing_numbers_stay_distinct(self):
        found = self.files(invoices="Customer,Number,Date,Balance\nA,,1/1/2026,5\nB,,1/1/2026,6\nC,7,1/1/2026,1\nD,7,1/1/2026,1\n")
        self.assertEqual([d["number"] for d in found["documents"]], ["No number", "No number (2)", "7", "7 (2)"])

    def test_problems_are_explained(self):
        for files, message in ((dict(accounts="a,b\n1,2\n"), "Debit and Credit"), (dict(invoices="Customer,Date\nA,1/1/2026\n"), "open balance"),
                               (dict(invoices="Customer,Date,Balance\nA,31/01/2026,5\n"), "row 1.*not a date"),
                               (dict(accounts="Account,Balance\nCash,NaN\nX,1e99\n"), "not an amount"), ({}, "at least one file")):
            with self.subTest(message):
                text, status, _ = app.act(self.db, "/import/files", dict(files=files, date="2026-01-31", order="MDY"))
                self.assertEqual(status, 400)
                self.assertRegex(text, message)

    def test_apply_is_all_or_nothing(self):
        good = dict(code="7000", name="Fuel", kind="Expense")
        for bad in (dict(code="1000", name="New", kind="Asset"), dict(code="7010", name="checking", kind="Asset"),
                    dict(code="7010", name="X", kind="Cash"), dict(code="3900", name="X", kind="Equity"), "x"):
            with self.subTest(bad):
                self.assertEqual(app.act(self.db, "/import", dict(accounts=[good, bad], contacts=[]))[1], 400)
        self.assertFalse(self.db.execute("SELECT 1 FROM accounts WHERE name='Fuel'").fetchone())


class Layouts(Books):
    """Layouts written from the published descriptions of QuickBooks reports, with a made-up company. Not real exports."""

    TITLE = "Cedar & Pine Workshop\n%s\nAs of November 30, 2026\n\n"

    def test_a_phone_number_under_the_vendor_is_not_a_vendor(self):
        found = importing.read_unpaid(self.TITLE % "Unpaid Bills" + """Date,Transaction type,Num,Due date,Past due,Amount,Open balance
Keystone Hardware,,,,,,
555-0170,,,,,,
11/09/2026,Bill,K-881,12/09/2026,-9,"6,204.18","6,204.18"
Total for Keystone Hardware,,,,,"$6,204.18","$6,204.18"
24 Hour Glass,,,,,,
billing@example.com,,,,,,
11/10/2026,Bill,7,12/10/2026,,1.00,1.00
""", "bill", "MDY")
        self.assertEqual([(d["party"], d["cents"]) for d in found], [("Keystone Hardware", 620418), ("24 Hour Glass", 100)])

    def test_the_name_on_the_invoices_wins(self):
        online = importing.read_contacts("Name,Company name,Street Address,City,State,Zip,Phone,Email,Terms\n"
                                         "Harbor Street Cafe,Harbor Street Cafe LLC,14 Harbor St,Portland,ME,04101,555-0114,orders@example.com,Net 30\n", "customer")
        self.assertEqual(online, [dict(kind="customer", name="Harbor Street Cafe", email="orders@example.com", phone="555-0114",
                                       address="14 Harbor St, Portland, ME, 04101", terms=30)])
        report = importing.read_contacts(self.TITLE % "Customer Contact List" + "Customer full name,Phone numbers,Email,Full name,Bill address\n"
                                         "Harbor Street Cafe,Phone:555-0114 Mobile:555-0115,orders@example.com,Rosa Lind,14 Harbor St\n", "customer")
        self.assertEqual([(c["name"], c["phone"], c["address"]) for c in report], [("Harbor Street Cafe", "555-0114", "14 Harbor St")])
        sheet = importing.read_contacts("Company,Name,Email\nBirch LLC,Ana Birch,a@example.com\n", "customer")
        self.assertEqual(sheet[0]["name"], "Birch LLC")

    def test_desktop_lists_leave_out_inactive_contacts(self):
        found = importing.read_contacts("Active Status,Customer,Company,Main Phone,Main Email,Bill to 1,Bill to 2,Terms\n"
                                        "Active,Harbor Street Cafe,Harbor LLC,555-0114,o@example.com,Harbor Street Cafe,14 Harbor St,Due on receipt\n"
                                        "Not-active,Old Mill,,,,,,\n", "customer")
        self.assertEqual([(c["name"], c["address"], c["terms"]) for c in found], [("Harbor Street Cafe", "14 Harbor St", 0)])

    def test_account_types_from_names_and_from_the_order_of_the_list(self):
        def kinds(*names):
            rows = "".join(f"{name},1.00,\n" for name in names)
            return [a["kind"] for a in importing.read_accounts("Account name,Debit,Credit\n" + rows)]
        self.assertEqual(kinds("Equipment Rental", "Repairs:Equipment Repairs", "Bank Service Charges", "Equipment", "Rental Income", "Prepaid Expenses", "Accrued Expenses", "Loan Payable", "Deferred Tax Asset", "Deferred Revenue", "Net Assets"),
                         ["Expense", "Expense", "Expense", "Asset", "Revenue", "Asset", "Liability", "Liability", "Asset", "Liability", "Equity"])
        self.assertEqual(kinds("Utilities:Telephone", "Truck:Original Cost", "Garden Work:Repairs"), ["Expense", None, None])
        listed = ("Checking", "Savings", "Truck", "Accounts Payable", "Loan Payable", "Opening Balance Equity", "Design income", "Garden Work", "Garden Work:Labor", "Sales", "Odd Jobs", "Cost of Goods Sold", "Automobile", "Insurance", "Sundries")
        found = kinds(*listed)
        self.assertEqual([found[i] for i in (7, 8, 12)], ["Revenue", "Revenue", "Expense"])
        self.assertEqual([listed[i] for i, kind in enumerate(found) if kind is None], ["Truck", "Odd Jobs", "Sundries"])
        self.assertIn(None, kinds(*sorted(listed)))

    def test_a_trial_balance_with_empty_columns_first(self):
        found = importing.read_accounts(',,"Nov 30, 26",\n,,Debit,Credit\n,1000 · Checking,"5.00",\n,30000 · Opening Balance Equity,,5.00\nTOTAL,,5.00,5.00\n')
        self.assertEqual([(a["code"], a["name"], a["cents"]) for a in found], [("1000", "Checking", 500), ("30000", "Opening Balance Equity", -500)])

    def test_terms(self):
        self.assertEqual([importing.terms_of(t) for t in ("Net 30", "2% 10 Net 45", "15 days", "Due on receipt", "", "1st of month", "Net 900")],
                         [30, 45, 15, 0, None, None, None])


class Repeats(Books):
    FILES = dict(accounts="Account,Balance\nChecking,80\nTool float,40\nAccounts receivable,30\nOwner contributions,-150\n",
                 invoices="Customer,Number,Date,Balance\nAsh,1,1/1/2026,30\n",
                 customers="Name,Email,Phone,Terms\nAsh,a@example.com,1,Net 30\nBirch,b@example.com,2,\n")

    def state(self):
        tables = [r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('imports','sqlite_sequence')")]
        return {t: sorted(map(repr, map(tuple, self.db.execute(f"SELECT * FROM {t}")))) for t in tables}

    def bring(self, **files):
        found = self.files(**files)
        first, second = review(found)
        reply = app.act(self.db, "/import", dict(first, changes=found["changed"], source="Old Books"))
        self.assertEqual(reply[1], 201, reply[0])
        if not found["opened"]:
            self.assertEqual(app.act(self.db, "/opening", dict(second, imported=True))[1], 201)
        return found

    def undo(self):
        return app.act(self.db, "/import/undo", dict(id=importing.status(self.db)["id"]))

    def test_undo_leaves_every_record_as_before(self):
        self.db.execute("INSERT INTO contacts(kind,name,email) VALUES('customer','Already here','x@example.com')")
        self.db.commit()
        before = self.state()
        self.bring(**self.FILES)
        self.assertNotEqual(self.state(), before)
        self.assertEqual(self.undo()[0], dict(removed=4, kept=[]))
        self.assertEqual(self.state(), before)
        self.assertEqual(app.act(self.db, "/import/undo", dict(id=1))[1], 400)
        self.bring(**self.FILES)  # And it can be brought in again.

    def test_undo_keeps_a_contact_with_any_correction(self):
        for change in ("name='Ash & Sons'", "exempt=1", "active=0", "contractor=1"):
            with self.subTest(change):
                found = self.files(customers="Name,Email\nBirch,b@example.com\nCedar,c@example.com\n")
                self.assertEqual(app.act(self.db, "/import", dict(accounts=[], contacts=found["contacts"]))[1], 201)
                self.db.execute(f"UPDATE contacts SET {change} WHERE name='Birch'")
                self.db.commit()
                self.assertEqual(self.undo()[0]["removed"], 1)
                self.assertEqual(self.db.execute("SELECT count(*) FROM contacts").fetchone()[0], 1)
                self.db.execute("DELETE FROM contacts")
                self.db.commit()

    def test_the_same_files_again_add_nothing(self):
        self.bring(**self.FILES)
        before = self.state()
        found = self.bring(**self.FILES)
        self.assertEqual((found["contacts"], found["changed"], found["known"]), ([], [], 2))
        self.assertEqual(self.state(), before)
        self.assertTrue(importing.status(self.db)["opening"])  # An import that added nothing doesn't hide the one before.

    def test_changed_details_come_over_unless_corrected_here(self):
        self.bring(**self.FILES)
        self.db.execute("UPDATE contacts SET phone='99' WHERE name='Birch'")
        self.db.commit()
        found = self.bring(customers="Name,Email,Phone,Terms\nAsh,new@example.com,1,\nBirch,b@example.com,3,\nCedar,,,\n")
        self.assertEqual([(c["name"], c["now"]) for c in found["changed"]], [("Ash", dict(email="new@example.com"))])
        self.assertIn("Birch changed both here", found["notes"][0])
        rows = {r["name"]: (r["email"], r["phone"], r["terms"]) for r in self.db.execute("SELECT * FROM contacts")}
        self.assertEqual(rows, dict(Ash=("new@example.com", "1", 30), Birch=("b@example.com", "99", None), Cedar=("", "", None)))
        self.assertEqual(self.undo()[0]["kept"], [])
        rows = {r["name"]: r["email"] for r in self.db.execute("SELECT * FROM contacts")}
        self.assertEqual(rows, dict(Ash="a@example.com", Birch="b@example.com"))

    def test_undo_stops_when_a_payment_uses_the_balances(self):
        self.bring(**self.FILES)
        entry = self.db.execute("SELECT id FROM documents").fetchone()[0]
        self.assertEqual(app.act(self.db, "/payments", dict(document=entry, code="1000", date=TODAY, amount="5.00", request_id="p"))[1], 201)
        before = self.state()
        self.assertIn("A payment is recorded", self.undo()[0])
        self.assertEqual(self.state(), before)

    def test_a_contact_on_a_job_stays(self):
        self.bring(**self.FILES)
        self.db.execute("INSERT INTO jobs(name,contact) VALUES('Shop fit',(SELECT id FROM contacts WHERE name='Birch'))")
        self.db.commit()
        self.assertEqual(self.undo()[0]["kept"], ["Birch"])

    def test_changes_must_come_from_an_earlier_import(self):
        self.db.execute("INSERT INTO contacts(id,kind,name,email) VALUES(7,'vendor','Oak','x@example.com')")
        self.db.commit()
        for change in (dict(id=7, now=dict(email="y@example.com")), dict(id=8, now=dict(email="y")), dict(id=7, now=dict(name="Elm")), "x"):
            with self.subTest(change):
                self.assertEqual(app.act(self.db, "/import", dict(accounts=[], contacts=[], changes=[change]))[1], 400)


# Answers shaped like each system's own documentation. The figures are the same company everywhere:
# cash 1,000, receivable 300 (one 300 invoice), payable 120 (one bill), equity 900, sales 280 this year.

def money_rows(*values):
    return [dict(ColData=[dict(value=n, id=i), dict(value=d), dict(value=c)]) for i, n, d, c in values]


def edges(*nodes):
    return dict(pageInfo=dict(totalPages=1), edges=[dict(node=n) for n in nodes])


def quickbooks(method, url, query, body):
    if "/reports/" in url:
        return dict(Header=dict(Currency="USD"), Rows=dict(Row=money_rows(
            ("1", "Checking", "1000.00", ""), ("2", "Accounts Receivable (A/R)", "300.00", ""), ("3", "Accounts Payable (A/P)", "", "120.00"),
            ("4", "Opening Balance Equity", "", "900.00"), ("5", "Services", "", "280.00")) + [dict(type="Section", group="GrandTotal", Summary={})]))
    entity = re.search(r"from (\w+)", query["query"])[1]
    return dict(QueryResponse={entity: {
        "Account": [dict(Id=i, Name=n, FullyQualifiedName=n, AccountType=t, Classification=c) for i, n, t, c in (
            ("1", "Checking", "Bank", "Asset"), ("2", "Accounts Receivable (A/R)", "Accounts Receivable", "Asset"),
            ("3", "Accounts Payable (A/P)", "Accounts Payable", "Liability"), ("4", "Opening Balance Equity", "Equity", "Equity"), ("5", "Services", "Income", "Revenue"))],
        "Customer": [dict(DisplayName="Birch", PrimaryEmailAddr=dict(Address="b@example.com"))], "Vendor": [dict(DisplayName="Oak")],
        "Invoice": [dict(DocNumber="1", CustomerRef=dict(name="Birch"), TxnDate=YEAR + "-01-01", DueDate=YEAR + "-01-31", Balance=300.0, CurrencyRef=dict(value="USD"))],
        "Bill": [dict(DocNumber="B1", VendorRef=dict(name="Oak"), TxnDate=YEAR + "-01-01", DueDate=YEAR + "-01-31", Balance=120)]}[entity]})


def xero(method, url, query, body):
    path = url.rsplit("/", 1)[1]
    if method == "DELETE":
        return {}
    if path == "connections":
        return [dict(id="c1", tenantId="t1", tenantType="ORGANISATION", tenantName="One"), dict(id="c2", tenantId="t2", tenantType="ORGANISATION", tenantName="Two")]
    row = lambda i, n, d, c: dict(RowType="Row", Cells=[dict(Value=v, Attributes=[dict(Id="account", Value=i)]) for v in (n, "", "9.99", d, c)])
    return {path: {
        "Organisation": None, "Accounts": [dict(AccountID=i, Code=k, Name=n, Class=c, Type=t, SystemAccount=s) for i, k, n, c, t, s in (
            ("1", "090", "Checking", "ASSET", "BANK", ""), ("2", "610", "Debtors", "ASSET", "CURRENT", "DEBTORS"), ("3", "800", "Creditors", "LIABILITY", "CURRLIAB", "CREDITORS"),
            ("4", "970", "Owner Funds", "EQUITY", "EQUITY", ""), ("5", "200", "Services", "REVENUE", "REVENUE", ""))],
        "Contacts": [dict(Name="Birch", EmailAddress="b@example.com", IsCustomer=True, IsSupplier=False), dict(Name="Oak", IsCustomer=False, IsSupplier=True)],
        "Invoices": [dict(Type=t, InvoiceNumber=n, Contact=dict(Name=c), DateString=YEAR + "-01-01T00:00:00", DueDateString=YEAR + "-01-31T00:00:00", AmountDue=a, CurrencyCode="USD")
                     for t, n, c, a in (("ACCREC", "1", "Birch", 300.0), ("ACCPAY", "B1", "Oak", 120.0))], "TrialBalance": None}[path],
            "Organisations": [dict(BaseCurrency="USD")],
            "Reports": [dict(Rows=[dict(RowType="Header", Cells=[]), dict(RowType="Section", Rows=[
                row("1", "Checking (090)", "1000.00", ""), row("2", "Debtors (610)", "300.00", ""), row("3", "Creditors (800)", "", "120.00"),
                row("4", "Owner Funds (970)", "", "900.00"), row("5", "Services (200)", "", "280.00")])])]}


def freshbooks(method, url, query, body):
    if url.endswith("/me"):
        return dict(response=dict(business_memberships=[dict(id=1, business=dict(id=2, name="One", account_id="abc", business_uuid="u-1"))]))
    path = url.rsplit("/", 1)[1]
    amount = lambda n: dict(amount=n, code="USD")
    if path == "trial_balance":
        old = query["end_date"] != TODAY
        data = [("1", "Checking", "asset", "400.00" if old else "1000.00", "0"), ("2", "Accounts Receivable", "asset", "0" if old else "300.00", "0"), ("3", "Accounts Payable", "liability", "0", "0" if old else "120.00"),
                ("4", "Owner Investment", "equity", "0", "100.00" if old else "600.00"), ("5", "Services", "income", "0", "300.00" if old else "580.00")]
        result = dict(trial_balance=dict(currency_code="USD", data=[dict(sub_accountid=i, account_name=n, account_sub_name=n, account_type=t, account_sub_type="Cash & Bank" if i == "1" else "",
                                                                         debit=amount(d), credit=amount(c)) for i, n, t, d, c in data]))
    else:
        result = {path: {"clients": [dict(organization="Birch", email="b@example.com")], "bill_vendors": [dict(vendorid=9, vendor_name="Oak")],
                         "invoices": [dict(status=2, invoice_number="1", current_organization="Birch", create_date=YEAR + "-01-01", due_date=YEAR + "-01-31", outstanding=amount("300.00")),
                                      dict(status=1, invoice_number="2", create_date=YEAR + "-01-01", outstanding=amount("77.00"))],
                         "bills": [dict(bill_number="B1", vendorid=9, issue_date=YEAR + "-01-01", due_date=YEAR + "-01-31", outstanding=amount("120.00"))]}[path], "pages": 1}
    return dict(response=dict(result=result))


def wave(method, url, query, body):
    text = body["query"]
    if "businesses" in text:
        return dict(data=dict(businesses=edges(dict(id="w", name="One", isArchived=False))))
    name = re.search(r"} (\w+)\(page", text)[1]
    node = lambda n, t, s, side, v: dict(name=n, displayId=None, isArchived=False, normalBalanceType=side, type=dict(value=t), subtype=dict(value=s), balanceInBusinessCurrency=v)
    return dict(data=dict(business=dict(currency=dict(code="USD"), **{name: {
        "accounts": edges(node("Checking", "ASSET", "CASH_AND_BANK", "DEBIT", "1000.00"), node("Accounts Receivable", "ASSET", "RECEIVABLE_INVOICES", "DEBIT", "300.00"),
                          node("Accounts Payable", "LIABILITY", "PAYABLE_BILLS", "CREDIT", "120.00"), node("Owner Investment", "EQUITY", "NON_RETAINED_EARNINGS", "CREDIT", "900.00"),
                          node("Services", "INCOME", "INCOME", "CREDIT", "280.00")),
        "customers": edges(dict(name="Birch", email="b@example.com", phone=None)), "vendors": edges(dict(name="Oak", email=None, phone=None)),
        "invoices": edges(dict(status="SENT", invoiceNumber="1", invoiceDate=YEAR + "-01-01", dueDate=YEAR + "-01-31", customer=dict(name="Birch"), amountDue=dict(value="300.00", currency=dict(code="USD"))),
                          dict(status="DRAFT", invoiceNumber="2", invoiceDate=YEAR + "-01-01", dueDate=None, customer=None, amountDue=dict(value="5", currency=dict(code="USD"))))}[name]})))


def zoho(method, url, query, body):
    path = url.rsplit("/", 1)[1]
    invoice = dict(date=YEAR + "-01-01", due_date=YEAR + "-01-31", currency_code="USD")
    return {"page_context": dict(has_more_page=False), path: {
        "organizations": [dict(organization_id="7", name="One", currency_code="USD")],
        "chartofaccounts": [dict(account_name=n, account_type=t, current_balance=v) for n, t, v in (
            ("Checking", "bank", 1000), ("Accounts Receivable", "accounts_receivable", 300), ("Accounts Payable", "accounts_payable", 120), ("Owner Equity", "equity", 900), ("Services", "income", 280))],
        "contacts": [dict(contact_type="customer", contact_name="Birch", email="b@example.com"), dict(contact_type="vendor", contact_name="Oak")],
        "invoices": [dict(invoice, invoice_number="1", customer_name="Birch", balance=300)],
        "bills": [dict(invoice, bill_number="B1", vendor_name="Oak", balance=120, status="open"), dict(invoice, bill_number="B2", vendor_name="Oak", balance=50, status="draft")]}[path]}


def sage(method, url, query, body):
    path = url.rsplit("/", 1)[1]
    data = (("1", "1200", "Checking", "Bank", 1000), ("2", "1100", "Trade Debtors", "Current Assets", 300), ("3", "2100", "Trade Creditors", "Current Liabilities", -120),
            ("4", "3000", "Owner Equity", "Equity", -900), ("5", "4000", "Services", "Sales income", -280))
    if path == "financial_settings":
        return dict(base_currency=dict(id="USD"))
    if path == "trial_balance":
        return dict(ledger_accounts=[dict(id=i, displayed_as=f"{n} ({c})", closing_balance=dict(debit=max(v, 0), credit=max(-v, 0))) for i, c, n, _, v in data])
    items = {"businesses": [dict(id="b1", displayed_as="One")],
             "ledger_accounts": [dict(id=i, nominal_code=int(c), name=n, ledger_account_group=dict(id="X", displayed_as=g)) for i, c, n, g, _ in data],
             "contacts": [dict(name="Birch", email="b@example.com", contact_types=[dict(id="CUSTOMER")]), dict(name="Oak", contact_types=[dict(id="VENDOR")])],
             "sales_invoices": [dict(invoice_number="1", contact=dict(displayed_as="Birch"), date=YEAR + "-01-01", due_date=YEAR + "-01-31", outstanding_amount="300.0", currency=dict(id="USD"), status=dict(id="UNPAID"))],
             "purchase_invoices": [dict(vendor_reference="B1", contact=dict(displayed_as="Oak"), date=YEAR + "-01-01", due_date=YEAR + "-01-31", outstanding_amount="120.0", currency=dict(id="USD"), status=dict(id="UNPAID"))]}
    return {"$items": items[path], "$next": None}


def netsuite(method, url, query, body):
    text = body["q"]
    if "accounttype" in text or "accttype" in text:
        old = body["params"] != [TODAY]
        items = [dict(id=i, acctnumber=None, name=n, accttype=t, balance=v) for i, n, t, v in (
            ("1", "Checking", "Bank", "400" if old else "1000"), ("2", "Receivables", "AcctRec", "0" if old else "300"), ("3", "Payables", "AcctPay", "0" if old else "-120"),
            ("4", "Common Stock", "Equity", "-100" if old else "-600"), ("5", "Services", "Income", "-300" if old else "-580"))]
    elif "FROM transaction" in text:
        row = dict(issued=YEAR + "-01-01", due=YEAR + "-01-31", currency="USD")
        items = [dict(row, number="1", party="Birch", unpaid="300")] if body["params"] == ["CustInvc"] else [dict(row, number="B1", party="Oak", unpaid="120")]
    else:
        items = [dict(name="Birch", email="b@example.com")] if "FROM customer" in text else [dict(name="Oak")]
    return dict(items=items, hasMore=False)


def businesscentral(method, url, query, body):
    path = url.rsplit("/", 1)[1]
    data = (("1000", "Checking", "Assets", "Cash", 1000), ("1100", "Receivables", "Assets", "Accounts Receivable", 300), ("2000", "Payables", "Liabilities", "Accounts Payable", -120),
            ("3000", "Owner Equity", "Equity", "", -900), ("4000", "Services", "Income", "", -280))
    text = lambda v: f"{v:,.2f}"
    return dict(value={
        "companies": [dict(id="g1", name="One")], "companyInformation": [dict(currencyCode="USD")],
        "accounts": [dict(number=n, displayName=d, category=c, subCategory=s, accountType="Posting") for n, d, c, s, _ in data],
        "trialBalances": [dict(number=n, display=d, accountType="Posting", balanceAtDateDebit=text(max(v, 0)), balanceAtDateCredit=text(max(-v, 0))) for n, d, _, _, v in data]
        + [dict(number="1999", display="Total Assets", accountType="End-Total", balanceAtDateDebit="1,300.00", balanceAtDateCredit="0.00")],
        "customers": [dict(displayName="Birch", email="b@example.com")], "vendors": [dict(displayName="Oak")],
        "salesInvoices": [dict(number="1", customerName="Birch", invoiceDate=YEAR + "-01-01", dueDate=YEAR + "-01-31", remainingAmount=300, currencyCode="USD")],
        "purchaseInvoices": [dict(number="B1", vendorInvoiceNumber="", vendorName="Oak", invoiceDate=YEAR + "-01-01", dueDate=YEAR + "-01-31", totalAmountIncludingTax=120, currencyCode="USD")]}[path])


def odoo(method, url, query, body):
    model, call = url.split("/json/2/")[1].split("/")
    if model == "res.company":
        return [dict(id=1, name="One", currency_id=[1, "USD"])]
    data = ((1, "Checking", "asset_cash", 1000, 400), (2, "Receivable", "asset_receivable", 300, 0), (3, "Payable", "liability_payable", -120, 0),
            (4, "Capital", "equity", -600, -100), (5, "Services", "income", -580, -300))
    if model == "account.account":
        return [dict(id=i, code="10100" + str(i), name=n, account_type=t) for i, n, t, _, _ in data]
    if call == "formatted_read_group":
        old = body["domain"][1][2] != TODAY
        return [{"account_id": [i, n], "balance:sum": b if old else a} for i, n, _, a, b in data]
    if model == "res.partner":
        return [dict(name="Birch", email="b@example.com", phone=False)] if body["domain"][0][0] == "customer_rank" else [dict(name="Oak", email=False, phone=False)]
    row = dict(invoice_date=YEAR + "-01-01", invoice_date_due=YEAR + "-01-31", currency_id=[1, "USD"])
    return [dict(row, move_type="out_invoice", name="1", ref=False, partner_id=[1, "Birch"], amount_residual=300.0),
            dict(row, move_type="in_invoice", name="BILL/1", ref="B1", partner_id=[2, "Oak"], amount_residual=120.0)]


ANSWERS = dict(quickbooks=quickbooks, xero=xero, freshbooks=freshbooks, wave=wave, zoho=zoho, sage=sage, netsuite=netsuite,
               businesscentral=businesscentral, odoo=odoo)
HOMES = dict(netsuite="1234567_SB1", businesscentral="Production", odoo="https://Example.odoo.com/")


class Connect(OnlineTest):
    def setUp(self):
        super().setUp()
        keys = {f"LEDGER_{n.upper()}_{part}": f"{n}-{part}" for n in ANSWERS for part in ("ID", "SECRET")}
        self.site = online.Online(self.store, settings=keys.get)
        self.owner.site = self.site
        self.calls, self.override = [], None
        patch = mock.patch.object(connections, "fetch", self.fetch)
        patch.start()
        self.addCleanup(patch.stop)

    def fetch(self, method, url, headers, body, timeout):
        parts = urlsplit(url)
        self.assertEqual(parts.scheme, "https")
        self.calls.append((method, url, headers, body))
        plain = url.partition("?")[0]
        if self.override:
            answer = self.override(method, url)
            if answer:
                return answer
        if any(p.get("revoke") == plain for p in providers.PROVIDERS.values()):
            return 200, {}, b""
        if "token" in plain:
            return 200, {}, json.dumps(dict(access_token="private-token", refresh_token="private-refresh")).encode()
        self.assertEqual(headers["Authorization"], ("Zoho-oauthtoken " if self.name == "zoho" else "Bearer ") + ("k" * 40 if self.name == "odoo" else "private-token"))
        data = json.loads(body) if body else None
        return 200, {}, json.dumps(ANSWERS[self.name](method, plain, dict(parse_qsl(parts.query)), data)).encode()

    def start(self, name, base=None, browser=None):
        self.name = name
        return (browser or self.owner).post((base or self.base) + "/connect/start", provider=name, date=TODAY, home=HOMES.get(name), key="k" * 40)

    def approve(self, name, **more):
        """Start, then come back from the other site. Returns the key for reading."""
        status, reply = self.start(name)
        self.assertEqual(status, 200, reply)
        if "id" in reply:
            return reply["id"]
        self.asked = {k: v[0] for k, v in parse_qs(urlsplit(reply["url"]).query).items()}
        self.assertEqual(self.owner.send("GET", "/connect/callback", QUERY_STRING=f"code=abc&state={self.asked['state']}" + "".join(f"&{k}={v}" for k, v in more.items()))[0], 303)
        base, _, key = self.owner.headers["Location"].partition("#import=")
        self.assertEqual(base, self.base + "/")
        return key

    def read(self, key, org=None):
        return self.owner.post(self.base + "/connect/read", id=key, org=org)

    def test_every_connection_produces_the_same_balanced_books(self):
        for name in ANSWERS:
            with self.subTest(name):
                self.calls.clear()
                self.company = self.owner.post("/companies", name=name, kind="corporation", sells="both")[1]
                self.base = f"/c/{self.company}"
                key = self.approve(name, **({"realmId": "42"} if name == "quickbooks" else {}))
                status, found = self.read(key)
                self.assertEqual(status, 200, found)
                if "choose" in found:
                    self.assertEqual([c["name"] for c in found["choose"]], ["One", "Two"])
                    status, found = self.read(found["id"], "t1")
                    self.assertEqual(status, 200, found)
                self.assertEqual([(c["kind"], c["name"], c["email"]) for c in found["contacts"]], [("customer", "Birch", "b@example.com"), ("vendor", "Oak", "")])
                self.assertEqual([(d["kind"], d["party"], d["issued"], d["due"], d["cents"]) for d in found["documents"]],
                                 [("invoice", "Birch", YEAR + "-01-01", YEAR + "-01-31", 30000),
                                  ("bill", "Vendors not listed separately" if name == "wave" else "Oak", TODAY if name == "wave" else YEAR + "-01-01",
                                   TODAY if name == "wave" else YEAR + "-01-31", 12000)])
                self.assertFalse(any("out. Check" in n for n in found["notes"]), found["notes"])
                self.assertTrue(all(a["kind"] for a in found["accounts"]))
                first, second = review(found)
                self.assertEqual(self.owner.post(self.base + "/import", **first)[0], 201)
                self.assertEqual(self.owner.post(self.base + "/opening", **second), (201, True))
                books = self.owner.get(self.base + "/books")[1]
                balance = {}
                for a in books["accounts"]:
                    balance[a["kind"]] = balance.get(a["kind"], 0) + int(a["balance"])
                self.assertEqual(balance, dict(Asset=130000, Liability=-12000, Equity=-90000, Revenue=-28000, Expense=0))
                self.assertEqual({a["code"]: int(a["balance"]) for a in books["accounts"] if a["code"] in ("1000", "1100", "2000")}, {"1000": 100000, "1100": 30000, "2000": -12000})
                for method, url, headers, _ in self.calls:
                    self.assertNotIn("private-", url)
                    self.assertTrue(method == "GET" or "token" in url or "revoke" in url or name in ("wave", "netsuite", "odoo") or method == "DELETE", (method, url))
                self.assertEqual(self.site.connections.pending, {})

    def test_nothing_secret_is_saved(self):
        self.read(self.approve("quickbooks", realmId="42"))
        for path in self.root.rglob("*"):
            if path.is_file():
                self.assertNotIn(b"private-", path.read_bytes(), path)
        self.assertEqual(self.calls[-1][1], "https://developer.api.intuit.com/v2/oauth2/tokens/revoke")
        self.assertTrue(any(h["action"] == "/connect/read" for h in self.history()))

    def test_abandoned_access_is_dropped_and_cancelled(self):
        links = self.site.connections
        waiting = self.read(self.approve("xero"))[1]["id"]
        links.sweep()
        links.cancel()
        self.assertIn(waiting, links.pending)
        with mock.patch.object(connections.time, "monotonic", return_value=connections.time.monotonic() + 601):
            links.sweep()
            # Forgetting is immediate. Telling the vendor is separate, so a slow one can't hold it up.
            self.assertEqual((links.pending, [c for c in self.calls if c[0] == "DELETE"]), ({}, []))
            links.cancel()
        self.assertEqual([c[1] for c in self.calls if c[0] == "DELETE"], ["https://api.xero.com/connections/c1", "https://api.xero.com/connections/c2"])
        # Starting over replaces the earlier attempt, even before a company was chosen.
        self.approve("xero")
        self.calls.clear()
        self.start("xero")
        links.cancel()
        self.assertEqual(len([c for c in self.calls if c[0] == "DELETE"]), 2)
        self.assertEqual(len(links.pending), 1)

    def test_waiting_cancellations_do_not_keep_access(self):
        links = self.site.connections
        self.approve("xero")
        self.start("xero")
        self.calls.clear()
        with mock.patch.object(connections.time, "monotonic", return_value=connections.time.monotonic() + 61):
            links.sweep()
        self.assertEqual(len(links.leaving), 0)
        links.cancel()
        self.assertEqual(self.calls, [])

    def test_a_full_server_still_lets_someone_start_over(self):
        links = self.site.connections
        self.start("sage")
        for n in range(199):
            links.keep(dict(user=-1, company=str(n), name="sage", until=connections.time.monotonic() + 600))
        self.assertEqual(self.start("sage")[0], 200)
        other = self.owner.post("/companies", name="B", kind="sole", sells="both")[1]
        before = set(links.pending)
        self.assertEqual(self.start("sage", f"/c/{other}")[0], 400)
        self.assertEqual(set(links.pending), before)

    def test_state_belongs_to_one_person_company_and_use(self):
        other = self.join("other@example.com")
        state = parse_qs(urlsplit(self.start("xero")[1]["url"]).query)["state"][0]
        self.assertEqual(other.send("GET", "/connect/callback", QUERY_STRING=f"code=abc&state={state}")[0], 400)
        self.assertEqual(self.calls, [])
        key = self.approve("sage")
        self.assertEqual(self.owner.send("GET", "/connect/callback", QUERY_STRING=f"code=abc&state={self.asked['state']}")[0], 400)
        self.assertIn("code_challenge", self.asked)
        second = self.owner.post("/companies", name="B", kind="sole", sells="both")[1]
        self.assertEqual(self.owner.post(f"/c/{second}/connect/read", id=key)[0], 400)
        self.assertEqual(other.post(self.base + "/connect/read", id=key)[0], 404)
        self.assertEqual(self.read(key)[0], 200)
        self.assertEqual(self.read(key)[0], 400)
        with mock.patch.object(connections.time, "monotonic", return_value=connections.time.monotonic() + 3600):
            self.assertEqual(self.read(self.site.connections.keep(dict(user=1, company=self.company, name="sage", until=0)))[0], 400)
        self.assertEqual(self.member("cpa@example.com", "accountant").post(self.base + "/connect/start", provider="sage", date=TODAY)[0], 403)

    def test_addresses_cannot_be_redirected_elsewhere(self):
        for name, home in (("odoo", "evil.com"), ("odoo", "x.odoo.com.evil.com"), ("odoo", "evil.com/.odoo.com"), ("odoo", "127.0.0.1"), ("netsuite", "a.evil.com/x"),
                           ("netsuite", "x@evil"), ("businesscentral", "../x"), ("odoo", "a.odoo.com:8080"), ("odoo", "a.odoo.com\n")):
            with self.subTest(home), mock.patch.dict(HOMES, {name: home}):
                self.assertEqual(self.start(name)[0], 200 if home.endswith("\n") else 400)
        key = self.approve("zoho", **{"accounts-server": "https%3A%2F%2Fevil.com"})
        self.assertIn("region", self.read(key)[1])
        self.assertFalse(any("evil" in c[1] for c in self.calls))
        self.assertIsNone(connections.NoRedirect().redirect_request(None, None, 302, "", {}, "https://evil.com"))

    def test_problems_are_explained(self):
        self.assertIn("isn't set up", self.start("quickbooks-desktop")[1])
        for status, message in ((401, "refused access"), (500, r"error \(500\)"), (200, "couldn't read")):
            key = self.approve("sage")
            self.override = lambda method, url, status=status: None if "token" in url else (status, {}, b"private-detail <html>")
            code, text = self.read(key)
            self.override = None
            self.assertEqual(code, 400)
            self.assertRegex(text, message)
            self.assertNotIn("private-", text)
        key = self.approve("wave")
        self.override = lambda method, url: None if "oauth2" in url else (200, {}, b'{"data":{"businesses":{"edges":[{"node":{}}]}}}')
        self.assertIn("didn't expect", self.read(key)[1])
        self.override = None
        status, reply = self.start("xero")
        state = parse_qs(urlsplit(reply["url"]).query)["state"][0]
        self.owner.send("GET", "/connect/callback", QUERY_STRING=f"error=access_denied&state={state}")
        self.assertIn("wasn't connected", self.read(self.owner.headers["Location"].partition("#import=")[2])[1])

    def test_limits_wait_and_other_currencies_stop(self):
        key, seen = self.approve("sage"), []
        self.override = lambda method, url: (429, {"Retry-After": "3"}, b"") if "businesses" in url and not seen.append(1) and len(seen) == 1 else None
        with mock.patch.object(connections.time, "sleep") as sleep:
            self.assertEqual(self.read(key)[0], 200)
        sleep.assert_called_once_with(3)
        key = self.approve("sage")
        self.override = lambda method, url: (200, {}, b'{"base_currency":{"id":"GBP"}}') if "financial_settings" in url else None
        self.assertIn("GBP", self.read(key)[1])


if __name__ == "__main__":
    unittest.main()
