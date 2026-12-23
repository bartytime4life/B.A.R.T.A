import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";

const password = "correct horse battery";
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const ago = (n) =>
  new Date(Date.parse(today()) - n * 86400000).toISOString().slice(0, 10);
let key = 0;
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
  const act = (what, v, user = admin) =>
    store.act(user, what, { key: "return-key-" + ++key, ...v });
  const state = () => store.state(admin);
  return {
    site,
    act,
    state,
    add(role) {
      const name = role.toLowerCase();
      act("person", { name, login: name, role, password });
      return login(name);
    },
    arrive: (lines, more) =>
      act("arrival", { order: "PO-1001", date: today(), lines, ...more }).id,
    ship: (qty, more) =>
      act("shipment", {
        sale: JSON.stringify(["CUS-0001", "PO 7781"]),
        ship_to: "12 Main St",
        sent: true,
        date: today(),
        lines: [{ demand_signal: "DS-0002", qty }],
        ...more,
      }).id,
    post(id, arrival, qty) {
      site.add("receipt", "GR-1002", (r, line) => {
        r.id = id;
        line.rev = ++key; // Each version replaces the one before.
        r.arrival = arrival;
        r.lines = [{ po_line: 1, item: "WHEEL-26", qty, bin: "MAIN/GENERAL" }];
      });
    },
    open: () =>
      state()
        .checks.filter((c) => !c.closed)
        .map((c) => [c.code, c.id]),
  };
}

test("a customer return names its shipment and waits for the desk", (t) => {
  const { site, act, state, ship } = launch(t);
  ship(4);
  const back = (qty, more) =>
    act("customerReturn", {
      shipment: "SH-0001",
      date: today(),
      lines: [{ line: 1, qty, damaged_qty: 1 }],
      ...more,
    });
  assert.throws(() => back(5), /Only 4 of Bicycle/);
  assert.throws(() => back(0), /at least one line/);
  assert.throws(() => back(1, { date: ago(3) }), /before they were shipped/);
  assert.throws(
    () => back(1, { lines: [{ line: 1, qty: 1, damaged_qty: 2 }] }),
    /Damaged/,
  );
  assert.equal(back(3).id, "AV-0001");
  assert.throws(() => back(2), /Only 1 of Bicycle/);
  const { record } = site.published().rows.find((r) => r.type === "arrival");
  assert.deepEqual(
    [record.kind, record.purchase_order, record.shipment, record.lines],
    [
      "customer_return",
      null,
      "SH-0001",
      [
        {
          line: 1,
          po_line: 1,
          demand_signal: "DS-0002",
          item: "BICYCLE",
          description: "Bicycle",
          qty: 3,
          damaged_qty: 1,
          lot: null,
          serials: [],
        },
      ],
    ],
  );
  let s = state();
  assert.equal(s.arrivals[0].progress, "waiting");
  assert.equal(s.shipping.shipments[0].lines[0].returned, 3);
  assert.throws(
    () => act("unship", { id: "SH-0001", reason: "x" }),
    /came back/,
  );
  assert.throws(
    () => act("match", { id: "AV-0001", receipt: null }),
    /no receipt/,
  );

  // The desk counts it as still owed, so the units can be shipped again.
  site.add("demand_signal", "DS-0002", (r) => {
    r.fulfilled_qty = 1;
    r.shipments = ["SH-0001"];
    r.returns = ["AV-0001"];
  });
  s = state();
  assert.equal(s.arrivals[0].progress, "counted");
  assert.equal(s.shipping.sales[0].lines[0].left, 9);
  ship(9);
  assert.deepEqual(state().checks, []);

  act("cancel", { id: "AV-0001", reason: "Wrong shipment" });
  assert.equal(state().shipping.shipments[1].lines[0].returned, 0);
});

test("goods go back to the vendor from the arrival they came in on", (t) => {
  const { site, act, state, arrive } = launch(t);
  arrive([{ po_line: 1, qty: 12, damaged_qty: 2 }]);
  const back = (qty, more) =>
    act("vendorReturn", {
      arrival: "AV-0001",
      ship_to: "1 Rim Road",
      sent: true,
      date: today(),
      lines: [{ line: 1, qty }],
      ...more,
    });
  assert.throws(() => back(13), /Only 12 of/);
  assert.throws(() => back(1, { ship_to: "" }), /where it is going/);
  assert.throws(
    () => back(1, { lines: [{ line: 1, qty: 1, serials: ["A"] }] }),
    /serial/,
  );
  assert.equal(back(2).id, "SH-0001");
  const { record } = site.published().rows.find((r) => r.type === "shipment");
  assert.deepEqual(
    [record.kind, record.arrival, record.customer, record.shipped_date],
    ["vendor_return", "AV-0001", null, today()],
  );
  assert.match(record.vendor, /^VEN-/);
  assert.deepEqual(record.lines[0], {
    line: 1,
    demand_signal: null,
    item: "WHEEL-26",
    description: record.lines[0].description,
    qty: 2,
    stock_module: "purchasing",
    purchase_order: "PO-1001",
    po_line: 1,
    lot: null,
    serials: [],
  });
  assert.equal(state().arrivals[0].returnable[0].left, 10);
  assert.throws(
    () => act("cancel", { id: "AV-0001", reason: "x" }),
    /went back/,
  );
  assert.throws(
    () =>
      act("customerReturn", {
        shipment: "SH-0001",
        date: today(),
        lines: [{ line: 1, qty: 1 }],
      }),
    /shipped to a customer/,
  );
  act("unship", { id: "SH-0001", reason: "Vendor sent a credit instead" });
  assert.equal(state().arrivals[0].returnable[0].left, 12);
});

test("a vendor return cannot ship before arrival, even at later pickup", (t) => {
  const { site, act, state, arrive } = launch(t);
  const arrival = arrive([{ po_line: 1, qty: 3 }], { date: ago(2) });
  const entry = {
    arrival,
    ship_to: "1 Rim Road",
    lines: [{ line: 1, qty: 1 }],
  };
  const before = site.published().rows;
  assert.throws(
    () => act("vendorReturn", { ...entry, sent: true, date: ago(3) }),
    /before.*arrived/,
  );
  assert.deepEqual(site.published().rows, before);
  const { id } = act("vendorReturn", { ...entry, sent: false });
  const packed = site.published().rows;
  assert.equal(id, "SH-0001");
  assert.throws(() => act("send", { id, date: ago(3) }), /before.*arrived/);
  assert.deepEqual(site.published().rows, packed);
  assert.equal(state().shipping.shipments[0].status, "packed");
  act("send", { id, date: ago(2) });
  assert.equal(state().shipping.shipments[0].shipped_date, ago(2));
  act("vendorReturn", { ...entry, sent: true, date: ago(2) });
  assert.equal(state().arrivals[0].returnable[0].left, 1);
});

test("ambiguous serials on a legacy arrival block new and packed returns", (t) => {
  const { site, act, state, arrive } = launch(t);
  site.add("item", "WHEEL-26", (r) => (r.tracking = "serial"));
  const arrival = arrive([{ po_line: 1, qty: 2, serials: ["A", "B"] }]);
  const entry = {
    arrival, ship_to: "1 Rim Road", sent: false,
    lines: [{ line: 1, qty: 1, serials: ["A"] }],
  };
  const { id } = act("vendorReturn", entry);
  // Earlier versions could accept the same serial on two lines of one SKU.
  const db = new DatabaseSync(place(site.env).database);
  try {
    const old = JSON.parse(db.prepare("SELECT data FROM arrival WHERE n=1").get().data);
    old.lines.push({
      ...old.lines[0], line: 2, po_line: 2, qty: 1, serials: ["a"],
    });
    old.names.push(old.names[0]);
    db.prepare("UPDATE arrival SET data=? WHERE n=1").run(JSON.stringify(old));
  } finally {
    db.close();
  }
  act("carriers", { ups: true, fedex: false });
  const before = site.published().rows;
  assert.throws(
    () => act("label", { id, carrier: "ups" }),
    { status: 409, message: /serial/i },
  );
  assert.throws(() => act("send", { id, date: today() }), /serial/i);
  assert.throws(
    () => act("vendorReturn", {
      ...entry, lines: [{ line: 2, qty: 1, serials: ["a"] }],
    }),
    /serial/i,
  );
  assert.deepEqual(site.published().rows, before);
  assert.equal(state().shipping.shipments[0].status, "packed");
  act("unship", { id, reason: "Correct the arrival" });
  assert.equal(state().shipping.shipments[0].status, "cancelled");
});

test("serial numbers going back are the ones that came in", (t) => {
  const { site, act, state, arrive } = launch(t);
  site.add("item", "WHEEL-26", (r) => (r.tracking = "serial"));
  arrive([{ po_line: 1, qty: 3, damaged_qty: 0, serials: ["A", "B", "C"] }]);
  const back = (serials) =>
    act("vendorReturn", {
      arrival: "AV-0001",
      ship_to: "1 Rim Road",
      sent: false,
      lines: [{ line: 1, qty: serials.length, serials }],
    });
  for (const wrong of [["D"], ["A", "A"]])
    assert.throws(() => back(wrong), /serial number/);
  back(["B"]);
  assert.throws(() => back(["B"]), /serial number/);
  assert.deepEqual(state().arrivals[0].returnable[0].serials, ["A", "C"]);
});

test("R15 finds an arrival nobody posted", (t) => {
  const { arrive, open, post } = launch(t);
  arrive([{ po_line: 1, qty: 2 }], { date: ago(2) });
  assert.deepEqual(open(), []);
  arrive([{ po_line: 1, qty: 2 }], { date: ago(3) });
  assert.deepEqual(open(), [["R15", "AV-0002"]]);
  post("GR-1007", "AV-0002", 2);
  assert.deepEqual(open(), []);
});

test("R16 finds a receipt that differs, and closing it lasts until it changes", (t) => {
  const { act, add, arrive, open, post, state } = launch(t);
  arrive([{ po_line: 1, qty: 12, damaged_qty: 2 }]);
  for (const fine of [10, 12]) {
    post("GR-1007", "AV-0001", fine);
    assert.deepEqual(open(), []);
  }
  post("GR-1007", "AV-0001", 9);
  assert.deepEqual(open(), [["R16", "AV-0001"]]);
  const [{ key, text }] = state().checks;
  assert.match(text, /12 arrived \(2 damaged\), 9 posted/);
  const close = (reason, user) => act("close", { key, reason }, user);
  assert.throws(() => close("x", add("Shipper")), /Receiver/);
  assert.throws(() => close(" "), /reason/);
  close("One was lost");
  assert.deepEqual(open(), []);
  assert.deepEqual(state().checks[0].closed, {
    reason: "One was lost",
    name: "Ada",
  });
  assert.throws(() => close("again"), /already closed/);
  post("GR-1007", "AV-0001", 8);
  assert.deepEqual(open(), [["R16", "AV-0001"]]);
});

test("R18 finds more shipped than sold", (t) => {
  const { site, act, open, ship, state } = launch(t);
  ship(10);
  assert.deepEqual(open(), []);
  act("customerReturn", {
    shipment: "SH-0001",
    date: today(),
    lines: [{ line: 1, qty: 2 }],
  });
  // Refunded in the desk, so fewer were sold.
  site.add("demand_signal", "DS-0002", (r) => {
    r.qty = 8;
    r.fulfilled_qty = 8;
    r.returns = ["AV-0001"];
  });
  assert.deepEqual(open(), []);
  site.add("demand_signal", "DS-0002", (r) => (r.qty = 7));
  assert.deepEqual(open(), [["R18", "DS-0002"]]);
  assert.match(state().checks[0].text, /8 of Bicycle .* but 7 were sold/);
});

test("a purchase without an item ID can arrive but cannot publish a vendor shipment", (t) => {
  const { site, act, state, arrive } = launch(t);
  const id = arrive([{ po_line: 1, qty: 2 }], { order: "PO-1005" });
  const [paint] = state().arrivals;
  assert.equal(paint.lines[0].item, null);
  assert.deepEqual(paint.returnable, []);
  for (const sent of [false, true]) {
    assert.throws(
      () => act("vendorReturn", {
        arrival: id,
        ship_to: "1 Paint Road",
        sent,
        date: today(),
        lines: [{ line: 1, qty: 1 }],
      }),
      /item ID/,
    );
  }
  assert.deepEqual(state().shipping.shipments, []);
  assert.deepEqual(site.published().rows.map((r) => r.type), ["arrival"]);
});

test("a mixed arrival keeps the original numbered line and never exports a missing item", (t) => {
  const { site, act, state, arrive } = launch(t);
  // The untracked rim tape comes first. Filtering must preserve the wheel's
  // original line number and its corresponding display name.
  const arrival = arrive(
    [{ po_line: 2, qty: 1 }, { po_line: 1, qty: 3 }],
    { over: true },
  );
  const back = (lines) => act("vendorReturn", {
    arrival,
    ship_to: "1 Rim Road",
    sent: true,
    date: today(),
    lines,
  });
  assert.deepEqual(
    state().arrivals[0].returnable.map((l) => [l.line, l.name, l.left]),
    [[2, "26 inch wheel", 3]],
  );
  const tape = { line: 1, qty: 1 };
  const wheel = { line: 2, qty: 2 };
  assert.throws(() => back([tape]), /item ID/);
  assert.throws(() => back([wheel, tape]), /item ID/);
  assert.equal(site.published().rows.length, 1);
  assert.equal(back([wheel]).id, "SH-0001");
  const shipment = site.published().rows.find((r) => r.type === "shipment");
  assert.deepEqual(
    shipment.record.lines.map((l) => [l.item, l.po_line, l.qty]),
    [["WHEEL-26", 1, 2]],
  );
  assert.equal(state().arrivals[0].returnable[0].left, 1);
});
