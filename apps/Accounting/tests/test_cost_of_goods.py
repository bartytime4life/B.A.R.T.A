"""The cost of goods sold is prepared from shipments and the unit costs Production Demand Desk shares."""
from src import app
from tests import test_shipping
from tests.test_online import OnlineTest
from tests.test_shipping import back, publish, sale, shipment


class CostOfGoods(OnlineTest):
    link, post, connect, send_shipping = (getattr(test_shipping.Shipping, name) for name in ("link", "post", "connect", "send_shipping"))

    def setUp(self):
        super().setUp()
        self.out = self.root / "outbox"
        self.link(self.site)
        self.post("/contacts", kind="customer", name="Bike Shop", address="1 Road", terms=30)
        publish(self.out, "shipping", "shipment", shipment())
        self.connect()
        publish(self.out, "desk", "demand_signal", sale(unit_cost=30000))

    def prepare(self, through="2026-01-31", status=200):
        return self.post("/cost-of-goods/prepare", status, through=through)

    def save(self, found, status=201, **change):
        return self.post("/cost-of-goods", status, **dict(dict(through=found["through"], date=found["through"], total=found["total"],
                                                              expense="5000", stock="1200", request_id="c" + found["total"]), **change))

    def lines(self):
        entries = self.owner.get(self.base + "/books")[1]["entries"]
        return sorted((e["id"], l["code"], int(l["cents"])) for e in entries for l in e["lines"])

    def test_a_shipment_moves_its_cost_once(self):
        self.assertEqual(self.prepare("2026-01-04")["rows"], [])
        found = self.prepare()
        self.assertEqual((found["rows"], found["total"], found["unknown"]),
                         ([dict(shipment="SH-0001", line=1, description="City bike", units=4, cents="120000")], "120000", []))
        self.assertIn(dict(code="5000", name="Cost of goods sold", balance="0"), found["expenses"])
        self.assertIn("different", self.save(found, 400, total="1").replace("changed", "different"))
        self.assertIn("expense account", self.save(found, 400, expense="1200"))
        self.save(found)
        self.assertEqual(self.lines(), [(1, "1200", -120000), (1, "5000", 120000)])
        self.assertEqual(self.prepare()["rows"], [])
        self.assertIn("changed", self.save(found, 400, request_id="again"))

    def test_a_return_a_cancelled_shipment_and_a_reversed_entry(self):
        self.save(self.prepare())
        # Two came back, one of them damaged. Only the good one is stock again.
        self.send_shipping(shipment(), back("AV-0001", 2, lines=[dict(line=1, po_line=1, demand_signal="DS-0001", item="BIKE", description="City bike",
                                                                      qty=2, damaged_qty=1, lot=None, serials=[])]))
        found = self.prepare()
        self.assertEqual([(r["units"], r["cents"]) for r in found["rows"]], [(-1, "-30000")])
        self.save(found)
        self.assertEqual(self.lines()[2:], [(2, "1200", 30000), (2, "5000", -30000)])
        # Reversing the first entry leaves its units to be covered again, at today's cost.
        self.post("/reverse", entry=1, date="2026-01-31", request_id="undo")
        publish(self.out, "desk", "demand_signal", sale(unit_cost=31000))
        found = self.prepare()
        self.assertEqual([(r["units"], r["cents"]) for r in found["rows"]], [(4, "123000")])  # 3 out at 310.00, less the 300.00 already given back.
        self.save(found)
        # A shipment cancelled afterwards gives back exactly what is in the books for it.
        self.send_shipping(shipment(status="cancelled"))
        found = self.prepare()
        self.assertEqual([(r["units"], r["cents"]) for r in found["rows"]], [(-3, "-93000")])

    def test_an_earlier_day_and_a_new_cost_change_nothing_already_posted(self):
        self.save(self.prepare())
        # A worksheet for a day before the shipment left is not a cancellation.
        self.assertEqual(self.prepare("2026-01-04")["rows"], [])
        # One comes back after the cost went up. It returns at what it was posted at, and the rest is not revalued.
        publish(self.out, "desk", "demand_signal", sale(unit_cost=60000))
        self.send_shipping(shipment(), back("AV-0001", 1, lines=[dict(line=1, po_line=1, demand_signal="DS-0001", item="BIKE", description="City bike",
                                                                      qty=1, damaged_qty=0, lot=None, serials=[])]))
        found = self.prepare()
        self.assertEqual([(r["units"], r["cents"]) for r in found["rows"]], [(-1, "-30000")])
        self.save(found)
        # A worksheet for a day before that return does not put the unit back into cost of goods sold.
        arrived = next(iter(self.prepare()["rows"]), None)
        self.assertIsNone(arrived)
        self.assertEqual(self.prepare("2026-01-05")["rows"], [])

    def test_a_sale_without_a_cost_is_listed_and_left_out(self):
        publish(self.out, "desk", "demand_signal", sale())
        found = self.prepare()
        self.assertEqual((found["rows"], found["total"]), ([], "0"))
        self.assertEqual(found["unknown"], [dict(shipment="SH-0001", line=1, description="City bike", units=4)])
        self.assertIn("changed", self.save(found, 400))

    def test_it_needs_the_shipments(self):
        self.connect(False)
        self.assertIn("can't verify shipments", self.prepare(status=400))
