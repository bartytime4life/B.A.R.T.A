import assert from "node:assert/strict";
import {
  appendFileSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createReader } from "../reader.mjs";
import { makeSite } from "./site.mjs";

function open(t) {
  const site = makeSite();
  t.after(site.remove);
  return { ...site, read: createReader(site.inbox, "prairie-test") };
}

test("reads the newest version of each record", (t) => {
  const { read } = open(t);
  const found = read();
  assert.deepEqual(found.problems, []);
  assert.equal(
    found.purchase_order.get("PO-1001").status,
    "partially_received",
  );
  assert.equal(found.purchase_order.get("PO-1003").status, "closed_short");
  assert.equal(found.item.get("WHEEL-26").name, "26 inch wheel");
  assert.equal(found.receipt.size, 2);
});

test("a changed file is refused, and what came before it still shows", (t) => {
  const { read, inbox } = open(t);
  read();
  appendFileSync(join(inbox, "purchasing.purchase_order.000004.jsonl"), " ");
  const found = read();
  assert.match(found.problems[0], /000004.*changed after it was written/);
  assert.equal(found.purchase_order.get("PO-1001").status, "pending_approval");
  assert.equal(found.receipt.size, 2);
});

test("a missing file, a gap and an unlisted file are reported", (t) => {
  const a = open(t);
  rmSync(join(a.inbox, "purchasing.receipt.000001.jsonl"));
  assert.match(a.read().problems[0], /receipt\.000001.*missing/);

  const b = open(t);
  const file = join(b.inbox, "manifest.json");
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  manifest.files = manifest.files.filter(
    (f) => !f.name.includes("receipt.000001"),
  );
  writeFileSync(file, JSON.stringify(manifest));
  const old = new Date(Date.now() - 3600000);
  utimesSync(join(b.inbox, "purchasing.receipt.000001.jsonl"), old, old);
  const { problems } = b.read();
  assert.match(problems[0], /000001 is missing before it/);
  assert.match(problems[1], /doesn't list it/);
});

test("another site, another format or an unknown status is refused", (t) => {
  const a = open(t);
  assert.match(createReader(a.inbox, "other")().problems[0], /another site/);
  const file = join(a.inbox, "manifest.json");
  writeFileSync(
    file,
    readFileSync(file, "utf8").replace('"spec":"0.2.0"', '"spec":"0.3.0"'),
  );
  assert.match(a.read().problems[0], /can't read its format/);

  const b = open(t);
  b.add("purchase_order", "PO-1005", (r) => (r.status = "teleported"));
  assert.match(b.read().problems[0], /PO-1005: its status/);
  assert.equal(b.read().purchase_order.get("PO-1005").status, "issued");
});

test("no files yet is not an error", (t) => {
  const { inbox, read } = open(t);
  rmSync(inbox, { recursive: true });
  assert.deepEqual(read().problems, [
    "Purchasing Manager hasn't shared any files yet.",
  ]);
});

test("item IDs stay strings even when a number would pass the SKU pattern", (t) => {
  const a = open(t);
  a.add("purchase_order", "PO-1005", (r) => (r.lines[0].item = 123));
  const purchasing = a.read();
  assert.match(purchasing.problems[0], /item ID/);
  assert.equal(purchasing.purchase_order.get("PO-1005").lines[0].item, null);
  a.add("demand_signal", "DS-0002", (r) => (r.item = 123));
  const desk = createReader(join(a.root, "outbox", "desk"), "prairie-test", "desk")();
  assert.match(desk.problems[0], /item ID/);
  assert.equal(desk.complete.has("demand_signal"), false);
});

test("a list containing a number is not a vendor, order or customer ID", (t) => {
  const a = open(t);
  a.add("purchase_order", "PO-1001", (r) => (r.vendor = [r.vendor]));
  a.add("receipt", "GR-1002", (r) => (r.purchase_order = [r.purchase_order]));
  const purchasing = a.read();
  assert.equal(purchasing.complete.has("purchase_order"), false);
  assert.equal(purchasing.complete.has("receipt"), false);
  assert.equal(purchasing.purchase_order.get("PO-1001").vendor, "VEN-0001");
  assert.equal(purchasing.receipt.get("GR-1002").purchase_order, "PO-1001");

  a.add("demand_signal", "DS-0002", (r) => (r.customer = [r.customer]));
  const desk = createReader(join(a.root, "outbox", "desk"), "prairie-test", "desk")();
  assert.match(desk.problems[0], /customer's number/);
  assert.equal(desk.complete.has("demand_signal"), false);
  assert.equal(desk.demand_signal.get("DS-0002").customer, "CUS-0001");
});

test("optional sale links may be omitted but must refer to the right record type", (t) => {
  for (const wrong of [
    { customer: "VEN-0001" },
    { shipments: ["AV-0001"] },
    { returns: ["SH-0001"] },
  ]) {
    const a = open(t);
    const read = createReader(join(a.root, "outbox", "desk"), "prairie-test", "desk");
    a.add("demand_signal", "DS-0002", (r) => {
      r.customer = null;
      delete r.shipments;
      delete r.returns;
    });
    assert.deepEqual(read().problems, []);
    a.add("demand_signal", "DS-0002", (r) => Object.assign(r, wrong));
    assert.equal(read().complete.has("demand_signal"), false);
  }
});

test("shared business dates must be real calendar days in years 0001 through 9999", (t) => {
  const a = open(t);
  a.add("purchase_order", "PO-1001", (r) => (r.due_date = "2028-02-29"));
  assert.equal(a.read().purchase_order.get("PO-1001").due_date, "2028-02-29");
  a.add("purchase_order", "PO-1001", (r) => (r.due_date = "2026-02-29"));
  a.add("receipt", "GR-1002", (r) => (r.received_date = "0000-01-01"));
  const purchasing = a.read();
  assert.equal(purchasing.complete.has("purchase_order"), false);
  assert.equal(purchasing.complete.has("receipt"), false);
  assert.equal(purchasing.purchase_order.get("PO-1001").due_date, "2028-02-29");

  a.add("demand_signal", "DS-0002", (r) => (r.due_date = "2026-04-31"));
  const desk = createReader(join(a.root, "outbox", "desk"), "prairie-test", "desk")();
  assert.match(desk.problems[0], /due date/);
  assert.equal(desk.complete.has("demand_signal"), false);
});
