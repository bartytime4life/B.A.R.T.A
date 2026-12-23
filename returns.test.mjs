// Goods sent back to a vendor are read from files made by Shipping & Receiving
// (fixtures/returns), and leave stock only once.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { arrivalReader, waiting } from "./arrivals.mjs";
import { receiveUnits } from "./inventory.mjs";
import { outstandingReturns, returnReader, settleReturn } from "./returns.mjs";
import { initial, reconcile } from "./workflow.mjs";

const site = JSON.parse(
  readFileSync(new URL("./docs/alignment/site.example.json", import.meta.url)),
);
const fixture = fileURLToPath(new URL("./fixtures/returns", import.meta.url));
const user = { id: 1, name: "Pat", role: "Receiver" };
const bin = "MAIN/GENERAL";
function shop(tracking = "Quantity") {
  const db = initial("blank");
  reconcile(db);
  db.suppliers.push({ id: "VEN-0001", name: "Example Rim Co." });
  db.inventory.push({
    ...{ id: "WHEEL-26", name: "26 inch wheel", supplier: "Example Rim Co." },
    ...{ unit: "ea", safety: 0, point: 0, target: 50, multiple: 1, lead: 7 },
    ...{ price: 25, auto: false, onHand: 0, tracking, rotation: "FIFO" },
  });
  reconcile(db);
  return db;
}
const wheel = (db) => db.inventory.find((x) => x.id === "WHEEL-26");
const stock = (db, qty, v = {}) =>
  receiveUnits(db, wheel(db), qty, bin, v, user, { kind: "Add" }, "Add");
const settle = (db, list, id, qty, more) =>
  settleReturn(db, user, { id, lines: [{ line: 1, qty, bin }], ...more }, list);

// Separate deliveries of the same SKU and lot into the same bin.
function delivery(db, id, arrival, qty, serials) {
  const x = wheel(db),
    po = "PO-1001";
  const source = { kind: "PO", po, supplier: x.supplier, receipt: id };
  const marks = { lot: "A", serials };
  receiveUnits(db, x, qty, bin, marks, user, source, "Purchase receipt");
  db.receipts.unshift({ id, po, arrival, lines: [{ sku: x.id, qty, bin }] });
}

test("files made by Shipping & Receiving are read", () => {
  const list = returnReader(fixture, site)();
  assert.deepEqual(
    list.map((s) => [s.id, s.kind, s.status]),
    [
      ["SH-0001", "vendor_return", "shipped"],
      ["SH-0002", "sale", "shipped"],
      ["SH-0003", "vendor_return", "cancelled"],
    ],
  );
  assert.deepEqual(
    outstandingReturns(shop(), list).map((s) => [s.id, s.order, s.supplier]),
    [["SH-0001", "PO-1001", "Example Rim Co."]],
  );
  // A customer's return is not a delivery to post.
  const arrivals = arrivalReader(fixture, site)();
  assert.deepEqual(
    arrivals.map((a) => a.kind),
    ["purchase", "customer_return"],
  );
  assert.deepEqual(
    waiting(shop(), arrivals).map((a) => a.id),
    ["AV-0001"],
  );
});

test("units leave stock once, and come back if the shipment is cancelled", () => {
  const list = returnReader(fixture, site)();
  const db = shop();
  stock(db, 2);
  assert.throws(() => settle(db, list, "SH-0001", 3), /Insufficient stock/);
  assert.throws(() => settle(db, list, "SH-0001", 4), /Only 3/);
  assert.throws(() => settle(db, list, "SH-0001", 1.5), /whole units/);
  assert.throws(() => settle(db, list, "SH-0002", 1), /already settled/);
  assert.throws(
    () => settleReturn(db, { role: "Buyer" }, { id: "SH-0001" }, list),
    /role/,
  );
  settle(db, list, "SH-0001", 2);
  assert.equal(wheel(db).onHand, 0);
  assert.equal(db.movements[0].reference, "PO-1001");
  assert.deepEqual(outstandingReturns(db, list), []);
  assert.throws(() => settle(db, list, "SH-0001", 1), /already settled/);

  list[0].status = "cancelled";
  assert.equal(outstandingReturns(db, list)[0].cancelled, true);
  settle(db, list, "SH-0001");
  assert.equal(wheel(db).onHand, 2);
  assert.deepEqual(outstandingReturns(db, list), []);
});

test("nothing leaves stock for units that never went in", () => {
  const list = returnReader(fixture, site)();
  const db = shop();
  settle(db, list, "SH-0001", 0);
  assert.equal(db.movements.filter((m) => m.delta).length, 0);
  list[0].status = "cancelled";
  settle(db, list, "SH-0001", 0, { byHand: true });
  assert.deepEqual(outstandingReturns(db, list), []);
});

test("the lots and serial numbers from the dock are the ones that leave", () => {
  const list = returnReader(fixture, site)();
  const line = list[0].lines[0];
  const lots = shop("Lot");
  stock(lots, 5, { lot: "A" });
  stock(lots, 5, { lot: "B" });
  assert.throws(() => settle(lots, list, "SH-0001", 3), /no lot/);
  line.lot = "b";
  settle(lots, list, "SH-0001", 3);
  assert.deepEqual(
    wheel(lots).lots.map((l) => l.bins[bin]),
    [5, 2],
  );
  reconcile(lots);

  const serials = shop("Serial");
  stock(serials, 4, { serials: "S1, S2, S3, S4" });
  assert.throws(() => settle(serials, list, "SH-0001", 3), /no serial/);
  line.serials = ["S2", "S3", "S9"];
  assert.throws(() => settle(serials, list, "SH-0001", 3), /S9 is not in/);
  line.serials = ["S2", "S3", "S4"];
  assert.throws(() => settle(serials, list, "SH-0001", 2), /Enter 3/);
  settle(serials, list, "SH-0001", 3);
  const held = () =>
    wheel(serials)
      .lots.filter((l) => l.bins[bin])
      .map((l) => l.serial);
  assert.deepEqual(held(), ["S1"]);
  list[0].status = "cancelled";
  settle(serials, list, "SH-0001");
  assert.deepEqual(held(), ["S1", "S2", "S3", "S4"]);
  reconcile(serials);
});

test("returns and cancellations use the linked receipt when two deliveries share a lot", () => {
  const list = returnReader(fixture, site)();
  list[0].lines[0].lot = "a";
  const db = shop("Lot");
  delivery(db, "GR-1002", "AV-0009", 4);
  delivery(db, "GR-1004", "AV-0001", 2);
  const balances = () => wheel(db).lots.map((l) => l.bins[bin]);
  const trace = wheel(db).lots[1].id;

  settle(db, list, "SH-0001", 1);
  assert.deepEqual(balances(), [4, 1]);
  assert.equal(db.movements[0].trace, trace);
  list[0].status = "cancelled";
  settle(db, list, "SH-0001");
  assert.deepEqual(balances(), [4, 2]);
  assert.equal(db.movements[0].trace, trace);
  assert.equal(wheel(db).onHand, 6);
});

test("a short linked lot cannot borrow units from another receipt", () => {
  const list = returnReader(fixture, site)();
  list[0].lines[0].lot = "A";
  const db = shop("Lot");
  delivery(db, "GR-1002", "AV-0009", 4);
  delivery(db, "GR-1004", "AV-0001", 2);
  const before = structuredClone(db);
  assert.throws(() => settle(db, list, "SH-0001", 3), /lot|receipt/i);
  assert.deepEqual(db, before);
});

test("multiple shipments share the receipt limit until cancellation", () => {
  const list = returnReader(fixture, site)();
  const db = shop();
  stock(db, 8);
  delivery(db, "GR-1004", "AV-0001", 2);
  list[2].status = "shipped";
  settle(db, list, "SH-0003", 1);
  const before = structuredClone(db);
  assert.throws(() => settle(db, list, "SH-0001", 2), /receipt GR-1004/);
  for (const mismatch of [
    { purchase_order: "PO-1002" },
    { po_line: 2 },
    { po_line: null },
  ]) {
    const other = structuredClone(list);
    Object.assign(other[0].lines[0], mismatch);
    assert.throws(() => settle(db, other, "SH-0001", 1), /order line/);
  }
  assert.deepEqual(db, before);
  list[2].status = "cancelled";
  settle(db, list, "SH-0003");
  settle(db, list, "SH-0001", 2);
  assert.equal(wheel(db).onHand, 8);
});

test("serials must be unique and belong to the linked receipt and lot", () => {
  const list = returnReader(fixture, site)();
  const line = list[0].lines[0];
  const db = shop("Lot + serial");
  delivery(db, "GR-1002", "AV-0009", 1, "S1");
  delivery(db, "GR-1004", "AV-0001", 3, "S2, S3, S4");
  const before = structuredClone(db);
  for (const [lot, serials] of [
    ["A", ["S2", "S3", "S1"]],
    ["B", ["S2", "S3", "S4"]],
    ["A", ["S2", "s2", "S4"]],
  ]) {
    Object.assign(line, { lot, serials });
    assert.throws(() => settle(db, list, "SH-0001", 3), /serial|lot|receipt/i);
    assert.deepEqual(db, before);
  }
  Object.assign(line, { lot: "a", serials: ["s2", "S3", "S4"] });
  settle(db, list, "SH-0001", 3);
  assert.deepEqual(
    wheel(db).lots.map((l) => l.bins[bin]),
    [1, 0, 0, 0],
  );
});
