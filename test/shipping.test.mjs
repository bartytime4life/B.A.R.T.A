import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";

const password = "correct horse battery";
function launch(t) {
  const site = makeSite();
  const store = createStore(place(site.env));
  t.after(() => {
    store.close();
    site.remove();
  });
  store.first({ name: "Ada", login: "ada", password });
  const login = (login) => store.who(store.signIn({ login, password }));
  const admin = login("ada");
  const act = (what, v, user = admin) => store.act(user, what, v);
  const shipping = () => store.state(admin).shipping;
  const add = (role) => {
    const login_ = role.toLowerCase().replaceAll(" ", "-");
    act("person", { name: role, login: login_, role, password });
    return login(login_);
  };
  return { site, act, shipping, add };
}
let key = 0;
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const send = (qty, more = {}) => ({
  key: "ship-key-" + ++key,
  sale: JSON.stringify(["CUS-0001", "PO 7781"]),
  ship_to: "12 Main St",
  sent: true,
  date: today(),
  carrier: "UPS",
  tracking: "1Z",
  lines: [{ demand_signal: "DS-0002", qty }],
  ...more,
});
const left = (s) => s.sales[0]?.lines[0].left ?? 0;

test("a sale ships in two parts and is published as the rules say", (t) => {
  const { site, act, shipping } = launch(t);
  const [sale] = shipping().sales;
  assert.equal(sale.name, "Corner Bike Shop");
  assert.equal(sale.ship_to, "12 Main St, Topeka, KS 66603");
  assert.equal(left(shipping()), 10);

  const first = send(4, { note: "back door" });
  assert.equal(act("shipment", first).id, "SH-0001");
  assert.equal(act("shipment", first).id, "SH-0001");
  assert.equal(left(shipping()), 6);
  assert.equal(shipping().shipments[0].counted, false);

  // The desk counts it. The units must not be taken off twice.
  site.add("demand_signal", "DS-0002", (r) => {
    r.fulfilled_qty = 4;
    r.shipments = ["SH-0001"];
  });
  assert.equal(left(shipping()), 6);
  assert.equal(shipping().shipments[0].counted, true);

  assert.throws(() => act("shipment", send(7)), /Only 6 of Bicycle are left/);
  act("shipment", send(6));
  assert.deepEqual(shipping().sales, []);

  const { rows } = site.published();
  assert.deepEqual(
    rows.map((r) => [r.type, r.id, r.rev, r.record.status]),
    [
      ["shipment", "SH-0001", 1, "shipped"],
      ["shipment", "SH-0002", 1, "shipped"],
    ],
  );
  assert.deepEqual(rows[0].record.lines, [
    {
      line: 1,
      demand_signal: "DS-0002",
      item: "BICYCLE",
      description: "Bicycle",
      qty: 4,
      stock_module: "desk",
    },
  ]);
  assert.ok(!JSON.stringify(rows).includes("back door"));
  const shapes = JSON.parse(
    readFileSync(new URL("../docs/alignment/records.json", import.meta.url)),
  );
  for (const f of [...shapes.common, ...shapes.records.shipment])
    assert.ok(Object.hasOwn(rows[0].record, f), f);
});

test("a packed shipment holds its units until it leaves or is cancelled", (t) => {
  const { site, act, shipping } = launch(t);
  act("shipment", send(4, { sent: false }));
  let s = shipping();
  assert.deepEqual([left(s), s.sales[0].lines[0].packed], [6, 4]);
  assert.equal(s.shipments[0].shipped_date, null);
  assert.throws(() => act("delivered", { id: "SH-0001" }), /shipped/);
  assert.throws(
    () => act("send", { id: "SH-0001", date: "2999-01-01" }),
    /future/,
  );
  act("send", { id: "SH-0001", date: today(), carrier: "FedEx" });
  assert.throws(() => act("unship", { id: "SH-0001", reason: " " }));
  act("unship", { id: "SH-0001", reason: "Never picked up" });
  assert.equal(left(shipping()), 10);
  assert.deepEqual(
    site.published().rows.map((r) => [r.rev, r.record.status]),
    [
      [1, "packed"],
      [2, "shipped"],
      [3, "cancelled"],
    ],
  );
  act("shipment", send(1));
  act("delivered", { id: "SH-0002" });
  assert.throws(
    () => act("unship", { id: "SH-0002", reason: "x" }),
    /delivered/,
  );
});

test("wrong shipments are refused with a reason", (t) => {
  const { site, act, shipping } = launch(t);
  const refuse = (qty, more, pattern) =>
    assert.throws(() => act("shipment", send(qty, more)), pattern);
  refuse(0, {}, /at least one line/);
  refuse(-1, {}, /whole quantity/);
  refuse(1.5, {}, /whole quantity/);
  refuse(1, { sale: "DS-0009" }, /nothing left to ship/);
  refuse(1, { ship_to: " " }, /where it is going/);
  refuse(1, { date: "2026-02-30" }, /date/);
  refuse(1, { lines: [{ demand_signal: "DS-0001", qty: 1 }] }, /each line/);
  site.add("demand_signal", "DS-0002", (r) => (r.status = "cancelled"));
  refuse(1, {}, /nothing left to ship/);
  assert.deepEqual(shipping().shipments, []);
});

test("lines of one customer order ship together, and a missing customer is asked for", (t) => {
  const { site, act, shipping } = launch(t);
  site.add("demand_signal", "DS-0002", (r) => {
    r.id = "DS-0003";
    r.item = "HELMET";
    r.description = "Helmet";
  });
  site.add("demand_signal", "DS-0002", (r) => {
    r.id = "DS-0004";
    for (const f of ["customer", "order_reference", "ship_to", "description"])
      delete r[f];
  });
  const { sales } = shipping();
  assert.deepEqual(
    sales.map((g) => g.lines.map((l) => l.demand_signal)).sort(),
    [["DS-0002", "DS-0003"], ["DS-0004"]],
  );
  const alone = (more) =>
    send(1, {
      sale: "DS-0004",
      lines: [{ demand_signal: "DS-0004", qty: 1 }],
      ...more,
    });
  assert.throws(() => act("shipment", alone()), /Choose the customer/);
  assert.throws(
    () => act("shipment", alone({ customer: "CUS-0009" })),
    /Choose the customer/,
  );
  act("shipment", alone({ customer: "CUS-0001" }));
  assert.equal(shipping().shipments[0].name, "Corner Bike Shop");
});

test("only shippers ship, and only receivers receive", (t) => {
  const { act, add } = launch(t);
  const arrival = (user) =>
    act(
      "arrival",
      {
        key: "test-key-" + ++key,
        order: "PO-1001",
        date: today(),
        lines: [{ po_line: 1, qty: 1, damaged_qty: 0 }],
      },
      user,
    );
  const denied = (f) => assert.throws(f, (e) => e.status === 403);
  const [receiver, shipper, both, viewer] = [
    "Receiver",
    "Shipper",
    "Receiver and shipper",
    "Viewer",
  ].map(add);
  denied(() => act("shipment", send(1), receiver));
  denied(() => act("shipment", send(1), viewer));
  denied(() => arrival(shipper));
  arrival(receiver);
  arrival(both);
  act("shipment", send(1), shipper);
  act("shipment", send(1), both);
  denied(() => act("send", { id: "SH-0001" }, receiver));
  denied(() => act("unship", { id: "SH-0001", reason: "x" }, viewer));
});

test("a damaged desk or Accounting file shows a warning and keeps what it had", (t) => {
  const { site, shipping } = launch(t);
  site.add("demand_signal", "DS-0002", (r) => (r.qty = -1));
  site.add("customer", "CUS-0001", (r) => (r.name = 7));
  const s = shipping();
  assert.equal(s.problems.length, 2);
  assert.equal(left(s), 10);
  assert.equal(s.customers[0].name, "Corner Bike Shop");
});
