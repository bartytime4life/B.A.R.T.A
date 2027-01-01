// The parts a build used are read from files made by the Production Demand
// Desk, and leave stock here once, all together.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { receiveUnits } from "./inventory.mjs";
import { records } from "./outbox.mjs";
import { outstandingUses, settleUse, useReader } from "./uses.mjs";
import { initial, reconcile } from "./workflow.mjs";

const spec = (name) =>
  JSON.parse(
    readFileSync(new URL("./docs/alignment/" + name, import.meta.url)),
  );
const site = spec("site.example.json");
const user = { id: 1, name: "Pat", role: "Receiver" };
const bin = "MAIN/GENERAL";
function shop(tracking = "Quantity") {
  const db = initial("blank");
  reconcile(db);
  db.suppliers.push({ id: "VEN-0001", name: "Example Rim Co." });
  for (const [id, name, t] of [
    ["WHEEL-26", "26 inch wheel", tracking],
    ["TIRE-26", "26 inch tire", "Quantity"],
  ])
    db.inventory.push({
      ...{ id, name, supplier: "Example Rim Co.", unit: "ea", safety: 0 },
      ...{ point: 0, target: 50, multiple: 1, lead: 7, price: 25 },
      ...{ auto: false, onHand: 0, tracking: t, rotation: "FIFO" },
    });
  reconcile(db);
  return db;
}
const item = (db, id) => db.inventory.find((x) => x.id === id);
const add = (db, id, qty, v = {}) =>
  receiveUnits(db, item(db, id), qty, bin, v, user, { kind: "Add" }, "Add");
const use = (id, lines, status = "posted") => ({
  ...{ id, reason: "Built 2 Cart", used_date: "2027-01-04", status },
  lines: lines.map(([item, qty]) => ({ item, qty })),
  ...{ updated_at: "2027-01-04T12:00:00.000Z", updated_by: "desk" },
});
// Writes the desk's files the way it does.
function shared(t, list) {
  const dir = mkdtempSync(join(tmpdir(), "pm-uses-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const body = list
    .map(
      (record) =>
        JSON.stringify({
          ...{ spec: "0.2.4", site: site.site, module: "desk" },
          ...{ type: "stock_use", id: record.id, rev: 1 },
          ...{ at: record.updated_at, by: "desk", record },
        }) + "\n",
    )
    .join("");
  const name = "desk.stock_use.000001.jsonl";
  writeFileSync(join(dir, name), body);
  const files = [
    {
      ...{ name, bytes: Buffer.byteLength(body), records: list.length },
      sha256: createHash("sha256").update(body).digest("hex"),
    },
  ];
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({ spec: "0.2.4", site: site.site, module: "desk", files }),
  );
  return useReader(dir, site);
}

test("a build's parts leave stock together, once", (t) => {
  const list = shared(t, [
    use("SU-0001", [["WHEEL-26", 4], ["TIRE-26", 4]]),
    use("SU-0002", [["TIRE-26", 1]], "cancelled"),
    use("SU-0003", [["BELL-01", 1]]),
  ])();
  const db = shop();
  add(db, "WHEEL-26", 10);
  add(db, "TIRE-26", 3);
  assert.deepEqual(
    outstandingUses(db, list).map((u) => [u.id, u.lines.map((l) => l.enough)]),
    [["SU-0001", [true, false]], ["SU-0003", [false]]],
  );
  // One short part holds the whole build back, so stock is never half taken.
  assert.throws(
    () => settleUse(db, user, { id: "SU-0001" }, list),
    /not 4 of 26 inch tire/,
  );
  assert.equal(item(db, "WHEEL-26").onHand, 10);
  add(db, "TIRE-26", 5);
  assert.match(settleUse(db, user, { id: "SU-0001" }, list), /8 taken out of stock/);
  assert.deepEqual(
    [item(db, "WHEEL-26").onHand, item(db, "TIRE-26").onHand],
    [6, 4],
  );
  assert.equal(db.movements[0].reference, "SU-0001");
  assert.throws(
    () => settleUse(db, user, { id: "SU-0001" }, list),
    /no longer waiting/,
  );
  assert.throws(
    () => settleUse(db, user, { id: "SU-0002" }, list),
    /no longer waiting/,
  );
  assert.throws(
    () => settleUse(db, { ...user, role: "Buyer" }, { id: "SU-0003" }, list),
    /role cannot/,
  );
  // An item this app does not know can only be marked as done by hand.
  assert.throws(
    () => settleUse(db, user, { id: "SU-0003" }, list),
    /not in Inventory/,
  );
  assert.match(
    settleUse(db, user, { id: "SU-0003", byHand: true }, list),
    /already taken out/,
  );
  assert.deepEqual(outstandingUses(db, list), []);
  // The desk reads these and stops asking.
  const told = records(db).out.filter((r) => r.type === "stock_movement");
  assert.deepEqual(
    told.map((r) => [r.id, r.record.kind, r.record.reference, r.record.status]),
    [
      ["SM-0003", "issue", "SU-0003", "posted"],
      ["SM-0001", "issue", "SU-0001", "posted"],
    ],
  );
  // Operations flags a number that two apps both use, so the movement never reuses the desk's.
  assert.ok(told.every((r) => r.id !== r.record.reference));
  const shapes = spec("records.json");
  for (const r of told) {
    for (const f of shapes.records.stock_movement)
      assert.ok(Object.hasOwn(r.record, f), f);
    for (const l of r.record.lines)
      assert.deepEqual(Object.keys(l), shapes.records.stock_movement_line);
  }
});

test("lot-tracked parts leave by their rotation", (t) => {
  const list = shared(t, [use("SU-0001", [["WHEEL-26", 3]])])();
  const db = shop("Lot");
  add(db, "WHEEL-26", 2, { lot: "A" });
  add(db, "WHEEL-26", 5, { lot: "B" });
  settleUse(db, user, { id: "SU-0001" }, list);
  const x = item(db, "WHEEL-26");
  assert.equal(x.onHand, 4);
  assert.deepEqual(x.lots.map((l) => [l.lot, l.bins[bin]]), [["A", 0], ["B", 4]]);
});

test("held lots are passed over without trying every unit", (t) => {
  const list = shared(t, [
    use("SU-0001", [["WHEEL-26", 3]]),
    use("SU-0002", [["WHEEL-26", 9]]),
  ])();
  const db = shop("Lot");
  add(db, "WHEEL-26", 100000, { lot: "A" });
  add(db, "WHEEL-26", 5, { lot: "B" });
  const x = item(db, "WHEEL-26");
  x.lots.find((l) => l.lot === "A").hold = true;
  const started = Date.now();
  assert.deepEqual(
    outstandingUses(db, list).map((u) => u.lines.map((l) => l.enough)),
    [[true], [false]],
  );
  assert.ok(Date.now() - started < 100, "a large held lot costs no time");
  settleUse(db, user, { id: "SU-0001" }, list);
  assert.deepEqual(
    x.lots.map((l) => [l.lot, l.bins[bin]]),
    [["A", 100000], ["B", 2]],
  );
});

test("a damaged file is refused", (t) => {
  const bad = (record, why) =>
    assert.throws(shared(t, [record]), why);
  bad({ ...use("SU-0001", [["WHEEL-26", 1]]), status: "open" }, /status/);
  bad(use("SU-0001", [["WHEEL-26", 0]]), /quantity/);
  bad(use("SU-0001", [["WHEEL-26", 1], ["WHEEL-26", 2]]), /twice/);
  bad(use("SU-0001", []), /no lines/);
});
