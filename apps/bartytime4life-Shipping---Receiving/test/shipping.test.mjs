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
  assert.equal(Object.hasOwn(rows[0].record, "customer_from_desk"), false);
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

test("pickup rechecks reservations, shipments and the desk's latest fulfillment", (t) => {
  const { site, act, shipping } = launch(t);
  act("shipment", send(3));
  act("delivered", { id: "SH-0001" });
  act("shipment", send(2));
  act("shipment", send(2, { sent: false }));
  act("shipment", send(3, { sent: false }));
  const pickup = () => act("send", { id: "SH-0004", date: today() });
  const over = () =>
    assert.throws(pickup, { status: 409, message: /exceed sale DS-0002 by 1/ });

  // All ten were committed, but only nine are now on order.
  site.add("demand_signal", "DS-0002", (r) => (r.qty = 9));
  over();
  // The desk counts the delivered three, plus one fulfilled elsewhere.
  site.add("demand_signal", "DS-0002", (r) => {
    r.qty = 10;
    r.fulfilled_qty = 4;
    r.shipments = ["SH-0001"];
  });
  over();
  assert.equal(shipping().shipments[0].status, "packed");
  assert.equal(site.published().rows.length, 5);

  // The three acknowledged units count once. Both reservations now fit exactly.
  site.add("demand_signal", "DS-0002", (r) => (r.qty = 11));
  pickup();
  act("send", { id: "SH-0003", date: today() });
  assert.equal(left(shipping()), 0);
  assert.equal(site.published().rows.length, 7);
});

test("a change to any packed sale line stops the entire pickup", (t) => {
  const { site, act, shipping } = launch(t);
  site.add("demand_signal", "DS-0002", (r) => (r.id = "DS-0003"));
  const { id } = act(
    "shipment",
    send(1, {
      sent: false,
      lines: [
        { demand_signal: "DS-0002", qty: 1 },
        { demand_signal: "DS-0003", qty: 1 },
      ],
    }),
  );
  const original = {
    kind: "sale",
    status: "confirmed",
    item: "BICYCLE",
    customer: "CUS-0001",
    order_reference: "PO 7781",
  };
  for (const edit of [
    { status: "cancelled" },
    { status: "fulfilled" },
    { kind: "forecast" },
    { item: "HELMET" },
    { customer: "CUS-0009" },
    { customer: null },
    { order_reference: "PO 7782" },
  ]) {
    site.add("demand_signal", "DS-0003", (r) =>
      Object.assign(r, original, edit),
    );
    assert.throws(() => act("send", { id, date: today() }), {
      status: 409,
      message: /DS-0003/,
    });
  }
  assert.equal(shipping().shipments[0].status, "packed");
  assert.deepEqual(
    site.published().rows.map((r) => r.record.status),
    ["packed"],
  );
  act("unship", { id, reason: "Order changed before pickup" });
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
  // A buyer Accounting doesn't have yet is left open, not matched to someone else.
  const unlisted = act("shipment", alone({ customer: null, unlisted: true })).id;
  const open = shipping().shipments.find((s) => s.id === unlisted);
  assert.deepEqual([open.customer, open.name], [null, null]);
  act("unship", { id: unlisted, reason: "Entered to test" });
  const { id } = act("shipment", alone({ customer: "CUS-0001", sent: false }));
  act("send", { id, date: today() });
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

test("Desk acknowledgments cannot free dispatched units when fulfillment is missing or understated", (t) => {
  const { site, act, shipping } = launch(t);
  act("shipment", send(5));
  const { id } = act("shipment", send(5, { sent: false }));
  for (const qty of [undefined, 0, 3]) {
    site.add("demand_signal", "DS-0002", (r) => {
      r.shipments = ["SH-0001"];
      r.fulfilled_qty = qty;
      r.qty = 9;
    });
    assert.equal(left(shipping()), 0);
    assert.throws(() => act("send", { id, date: today() }), { status: 409 });
  }
  assert.equal(site.published().rows.length, 2);
});

test("only the acknowledged return of an acknowledged shipment frees replacement units", (t) => {
  const { site, act, shipping } = launch(t);
  act("shipment", send(4));
  act("shipment", send(6));
  const { id } = act("customerReturn", {
    key: "customer-return-1",
    shipment: "SH-0002",
    date: today(),
    lines: [{ line: 1, qty: 2 }],
  });
  const update = (fields) =>
    site.add("demand_signal", "DS-0002", (r) => Object.assign(r, fields));
  // Neither a return against another dispatch nor an uncounted return
  // can reduce the shipment floor, even if the desk omits fulfilled_qty.
  update({ shipments: ["SH-0001"], returns: [id], fulfilled_qty: undefined });
  assert.equal(left(shipping()), 0);
  update({ shipments: ["SH-0001", "SH-0002"], returns: [] });
  assert.equal(left(shipping()), 0);
  // A refund reduces the sale as well. A replacement keeps the original ten.
  update({ qty: 8, returns: [id], fulfilled_qty: 8 });
  assert.equal(left(shipping()), 0);
  update({ qty: 10 });
  assert.equal(left(shipping()), 2);
  update({ returns: [id, id], fulfilled_qty: undefined });
  assert.equal(left(shipping()), 2);
  const replacement = act("shipment", send(2, { sent: false }));
  act("send", { id: replacement.id, date: today() });
  assert.equal(left(shipping()), 0);
  assert.equal(shipping().shipments[0].status, "shipped");
});

test("pickup waits until the desk stops counting a cancelled return", (t) => {
  const { site, act, shipping } = launch(t);
  act("shipment", send(8));
  const back = act("customerReturn", {
    key: "customer-return-2",
    shipment: "SH-0001",
    date: today(),
    lines: [{ line: 1, qty: 3 }],
  });
  site.add("demand_signal", "DS-0002", (r) => {
    r.shipments = ["SH-0001"];
    r.returns = [back.id];
    r.fulfilled_qty = 5;
  });
  const { id } = act("shipment", send(1, { sent: false }));
  act("cancel", { id: back.id, reason: "Wrong customer" });
  const pickup = () => act("send", { id, date: today() });
  assert.throws(pickup, { status: 409, message: /cancelled return AV-0001/ });
  assert.throws(() => act("shipment", send(1)), { status: 409 });
  assert.equal(site.published().rows.length, 4);
  assert.equal(shipping().shipments[0].status, "packed");
  site.add("demand_signal", "DS-0002", (r) => {
    r.returns = [];
    r.fulfilled_qty = 8;
  });
  pickup();
  assert.equal(left(shipping()), 1);
});

test("a changed buyer or destination stops both packing and immediate shipment", (t) => {
  const { site, act, shipping } = launch(t);
  site.add("demand_signal", "DS-0002", (r) => {
    delete r.customer;
    delete r.order_reference;
  });
  const [sale] = shipping().sales;
  const openForm = {
    sale: sale.id,
    previousCustomer: sale.customer,
    previousShipTo: sale.ship_to,
    ship_to: "Dock 4",
    customer: null,
    unlisted: true,
  };
  const conflict = { status: 409, message: /customer.*address/i };
  site.add("demand_signal", "DS-0002", (r) => (r.customer = "CUS-0001"));
  for (const sent of [false, true]) {
    assert.throws(() => act("shipment", send(1, { ...openForm, sent })), conflict);
  }
  for (const choice of [
    { unlisted: true },
    { customer: "CUS-0002" },
    { previousCustomer: null, customer: "CUS-0001" },
  ]) {
    assert.throws(() => act("shipment", send(1, { sale: sale.id, ...choice })), conflict);
  }
  site.add("demand_signal", "DS-0002", (r) => {
    delete r.customer;
    r.ship_to = "2 New Lane";
  });
  for (const sent of [false, true]) {
    assert.throws(() => act("shipment", send(1, { ...openForm, sent })), conflict);
  }
  assert.deepEqual(shipping().shipments, []);
  act("shipment", send(1, { ...openForm, previousShipTo: "2 New Lane" }));
  const [row] = site.published().rows;
  assert.equal(row.record.customer, null);
  assert.equal(row.record.ship_to, "Dock 4");
  assert.equal(row.record.id, "SH-0001");
});

test("one order reference with different destinations gets separate shipments", (t) => {
  const { site, shipping, act } = launch(t);
  site.add("demand_signal", "DS-0002", (r) => delete r.customer);
  for (const [id, ship_to] of [
    ["DS-0003", "2 New Lane"],
    ["DS-0004", "2 New Lane"],
    ["DS-0005", null],
  ]) {
    site.add("demand_signal", "DS-0002", (r) => Object.assign(r, { id, ship_to }));
  }
  const groups = shipping().sales;
  assert.equal(new Set(groups.map((g) => g.id)).size, 3);
  const second = groups.find((g) => g.ship_to === "2 New Lane");
  assert.deepEqual(second.lines.map((l) => l.demand_signal), ["DS-0003", "DS-0004"]);
  const order = {
    sale: second.id,
    ship_to: second.ship_to,
    unlisted: true,
    lines: second.lines.map(({ demand_signal }) => ({ demand_signal, qty: 1 })),
  };
  assert.throws(
    () => act("shipment", send(1, {
      ...order, lines: [{ demand_signal: "DS-0002", qty: 1 }],
    })),
    /each line/,
  );
  act("shipment", send(1, order));
  assert.equal(site.published().rows[0].record.ship_to, "2 New Lane");
});
