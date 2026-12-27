from datetime import date
from tests.test_sorting import Books
from src.order_economics import evidence


class Economics(Books):
    def setUp(self):
        super().setUp()
        self.document("invoice", "1", "19.05")
        self.db.execute("INSERT INTO invoice_shipments VALUES(1,0,'SH-1',1)")
        self.db.commit()
        self.send("/jobs", {"name": "Test"})
        self.send("/jobs", {"entries": [1], "job": 1})

    def sample(self):
        return evidence(self.db, "demo", [1], date(2026, 2, 1))

    def test_unassigned_bill_is_an_obligation_not_a_job_expense(self):
        self.document("bill", "9", "5.01")
        self.db.execute("PRAGMA query_only=ON")
        x = self.sample()
        self.assertEqual((x["openAR"], x["opening"], x["unassignedMagnitude"]), (1905, 0, 501))
        self.assertEqual(x["bills"], [dict(id="B-2", due="2026-02-01", cents=501)])
        self.assertEqual([p["cents"] for p in x["postings"]], [-1905])

    def test_partial_job_is_held(self):
        self.document("invoice", "2", "2")
        self.send("/jobs", {"entries": [2], "job": 1})
        with self.assertRaisesRegex(ValueError, "all invoices"):
            self.sample()

    def test_date_control_and_balance(self):
        with self.assertRaisesRegex(ValueError, "later postings"):
            evidence(self.db, "demo", [1], date(2025, 12, 31))
        self.db.execute("UPDATE documents SET total=1")
        with self.assertRaisesRegex(ValueError, "control"):
            self.sample()
        self.db.execute("UPDATE documents SET total=1905")
        self.db.execute("UPDATE lines SET cents=-5 WHERE code='4100'")
        with self.assertRaisesRegex(ValueError, "Unbalanced"):
            self.sample()
