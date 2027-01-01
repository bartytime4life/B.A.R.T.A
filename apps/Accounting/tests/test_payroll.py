import unittest
from pathlib import Path

from src import app, payroll
from tests.test_online import OnlineTest
from tests.test_sorting import Books

# Made by Payroll itself, for one made-up employee.
FILE = (Path(__file__).parent / "fixtures" / "payroll-journal.csv").read_text("utf-8")
HEAD = ",".join(payroll.HEADER)


def journal(*rows, day="2026-01-09", memo="Payroll 2026-01-01 to 2026-01-07 (#1)"):
    return "\r\n".join([HEAD, *(f"{day},{memo},{code},{name},x,{debit},{credit}" for code, name, debit, credit in rows)]) + "\r\n"


class Payroll(Books):
    def read(self, file=FILE, status=200):
        return self.send("/payroll/file", dict(file=file), status)

    def post(self, found, status=201):
        return self.send("/entries", {k: v for k, v in found.items() if k != "missing"}, status)

    def refused(self, file, message):
        before = list(self.db.iterdump())
        self.assertIn(message, self.read(file, 400))
        self.assertEqual(list(self.db.iterdump()), before)

    def test_source_and_job_commit_together_and_reverse(self):
        import hashlib
        self.send("/jobs", dict(name="Build"))
        payload = dict(self.read(), payroll_file=FILE, posting_job=1)
        self.post(dict(payload, posting_job=999), 400)
        self.post(dict(payload, description="Changed"), 400)
        altered = [dict(line) for line in payload["lines"]]
        altered[0]["debit"], altered[1]["debit"] = "1750.01", "179.37"
        self.post(dict(payload, lines=altered), 400)
        self.assertFalse(app.snapshot(self.db)["entries"])
        self.post(payload)
        snapshot = app.snapshot(self.db)
        self.assertEqual(snapshot["payroll_sources"], [dict(entry=1,file_sha256=hashlib.sha256(FILE.encode()).hexdigest(),remapped=0)])
        self.assertEqual(snapshot["entry_jobs"], [dict(entry=1, job=1)])
        self.assertTrue(snapshot["entries"][0]["created"])
        self.post(payload, 400)
        self.send("/reverse", dict(entry=1,date=payload["date"]))
        self.post(dict(self.read(), payroll_file=FILE, posting_job=1))
        self.assertEqual([r["entry"] for r in app.snapshot(self.db)["payroll_sources"]], [1,3])

    def test_a_tax_payment_lowers_what_is_owed_and_is_not_a_payroll(self):
        file = journal(("2300", "Payroll liabilities", "613.64", ""), ("1000", "Checking", "", "613.64"), day="2026-02-17",
                       memo='"Payroll tax payment: Federal income tax, Social Security and Medicare (#T1)"')
        self.post(dict(self.read(file), payroll_file=file))
        self.assertEqual({r["code"]: r["cents"] for r in self.db.execute("SELECT code,cents FROM lines")}, {"2300": 61364, "1000": -61364})
        self.assertEqual(app.snapshot(self.db)["payroll_sources"], [])
        self.refused(file, "already in the journal as entry #1")

    def test_an_approved_payroll_can_be_posted_before_its_payday(self):
        file = FILE.replace(FILE.splitlines()[1].split(",")[0], "2099-01-08")
        self.post(dict(self.read(file), payroll_file=file))
        snapshot = app.snapshot(self.db)
        self.assertEqual([(e["day"], e["id"]) for e in snapshot["entries"]], [("2099-01-08", 1)])
        self.assertEqual([r["entry"] for r in snapshot["payroll_sources"]], [1])

    def test_fills_in_one_balanced_line_for_each_account(self):
        before = list(self.db.iterdump())
        found = self.read()
        self.assertEqual(list(self.db.iterdump()), before)
        self.assertEqual((found["date"], found["description"], found["missing"]), ("2026-01-23", "Payroll 2026-01-05 to 2026-01-18 (#1)", []))
        codes = [line["code"] for line in found["lines"]]
        self.assertEqual(len(codes), len(set(codes)))
        self.assertGreater(FILE.count(",2300,"), 1)
        self.post(found)
        posted = {r["code"]: r["cents"] for r in self.db.execute("SELECT code,cents FROM lines")}
        self.assertEqual(sum(posted.values()), 0)
        wanted = {}
        for row in FILE.splitlines()[1:]:
            if row:
                *_, code, _, _, debit, credit = row.split(",")
                wanted[code] = wanted.get(code, 0) + round(float(debit or 0) * 100) - round(float(credit or 0) * 100)
        self.assertEqual(posted, wanted)

    def test_one_payroll_is_posted_once(self):
        first, second = self.read(), self.read()
        self.assertEqual(first, second)
        self.post(first)
        self.assertIn("repeated submission", self.post(second, 409))
        self.refused(FILE, "already in the journal as entry #1")
        self.send("/reverse", dict(entry=1, date=first["date"]))
        again = self.read()
        self.assertNotEqual(again["request_id"], first["request_id"])
        self.post(again)
        self.refused(FILE, "already in the journal as entry #3")

    def test_finds_a_payroll_that_was_typed_in(self):
        found = self.read()
        self.post(dict(found, request_id="typed"))
        self.refused(FILE, "entry #1")

    def test_names_accounts_that_ledger_does_not_have(self):
        found = self.read(journal(("6999", "Wages", "10.00", ""), ("1000", "Checking", "", "10.00")))
        self.assertEqual(found["missing"], [dict(code="6999", name="Wages")])

    def test_combines_an_account_and_drops_it_at_zero(self):
        found = self.read(journal(("6500", "Wages", "10.00", ""), ("2300", "Payroll liabilities", "", "3.00"),
                                  ("2300", "Payroll liabilities", "3.00", ""), ("1000", "Checking", "", "10.00")))
        self.assertEqual(found["lines"], [dict(code="6500", debit="10.00", credit=""), dict(code="1000", debit="", credit="10.00")])

    def test_refuses_other_files(self):
        good = (("6500", "Wages", "10.00", ""), ("1000", "Checking", "", "10.00"))
        for file in ("Date,Amount\n2026-01-01,5", HEAD, HEAD + "\nonly,two", journal(*good, day="01/09/2026"), journal(*good, memo=""),
                     journal(good[0], ("1000", "Checking", "1.00", "10.00")), journal(good[0], ("Checking", "Checking", "", "10.00"))):
            self.refused(file, "isn't a journal file for Ledger")
        self.refused(journal(good[0], ("1000", "Checking", "", "9.99")), "don't match")
        self.refused(journal(good[0], ("1000", "Checking", "", "-10.00")), "can't be read")
        self.refused(journal(good[0], ("6500", "Wages", "", "10.00")), "same account")
        self.refused(journal(*good) + journal(*good, day="2026-01-10").split("\r\n", 1)[1], "more than one payroll")
        self.refused(journal(*good, day="2026-02-30"), "")
        self.refused("", "Provide a valid file")
        self.refused("x" * 60001, "Provide a valid file")
        self.refused('"' + HEAD, "")


class Online(OnlineTest):
    def test_a_bookkeeper_reads_the_file_and_an_accountant_does_not(self):
        clerk, viewer = self.member("clerk@example.com", "bookkeeper"), self.member("cpa@example.com", "accountant")
        self.assertEqual(clerk.post(self.base + "/payroll/file", file=FILE)[0], 200)
        self.assertEqual(viewer.post(self.base + "/payroll/file", file=FILE)[0], 403)
        self.assertEqual(self.owner.get(self.base + "/books")[1]["entries"], [])


if __name__ == "__main__":
    unittest.main()
