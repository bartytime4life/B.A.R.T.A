import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { checks } from "../checks.mjs";
import { receiptLinks } from "../receiving.mjs";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";

const byId = (list) => new Map(list.map((r) => [r.id, r]));
const rule = (result, code) => result.found.filter((r) => r.code === code);
const wheel = (qty) => ({ po_line: 1, item: "WHEEL-26", qty, bin: "A" });
const arrival = {
  id: "AV-0001",
  status: "recorded",
  kind: "purchase",
  purchase_order: "PO-1001",
  arrived_date: "2026-03-07",
  lines: [{ ...wheel(5), damaged_qty: 0 }],
};
const receipt = {
  id: "GR-0001",
  status: "posted",
  purchase_order: "PO-1001",
  lines: [wheel(3), { ...wheel(2), bin: "B" }],
  arrival: arrival.id,
};

function inbound(arrivals, receipts, today = "2026-03-10") {
  return checks({
    today,
    arrivals,
    links: receiptLinks(arrivals, byId(receipts)),
    shipments: [],
    signals: null,
  });
}

test("R15 uses site calendar days, ignores cancellations and reopens on reversal", () => {
  const late = (result) => rule(result, "R15");
  assert.deepEqual(late(inbound([arrival], [], "2026-03-09")), []);
  const result = inbound(
    [arrival, { ...arrival, id: "AV-0002", status: "cancelled" }],
    [{ ...receipt, status: "reversed" }],
  );
  assert.deepEqual(late(result).map((f) => f.records), [["AV-0001"]]);
  assert.match(late(result)[0].text, /3 days ago/);
  assert.deepEqual(late(inbound([arrival], [receipt])), []);
});

test("R16 combines split bins and posted receipts but keeps distinct items, orders and lines separate", () => {
  const compare = (receipts) => rule(inbound([arrival], receipts), "R16");
  assert.deepEqual(compare([receipt]), []);
  const first = { ...receipt, lines: [wheel(3)] };
  const second = { ...receipt, id: "GR-0002", lines: [wheel(2)] };
  assert.deepEqual(compare([first, second]), []);
  for (const edit of [
    { purchase_order: "PO-1002" },
    { lines: [{ ...wheel(2), po_line: 2 }] },
    { lines: [{ ...wheel(2), item: "BRAKE" }] },
    { lines: [{ ...wheel(2), item: null }] },
  ]) {
    const [finding] = compare([first, { ...second, ...edit }]);
    assert.match(finding.text, /5 arrived, 3 posted/);
    assert.match(finding.text, /0 arrived, 2 posted/);
  }
});

test("R18 compares dispatched units once per sale and marks unmatched lines as partial", () => {
  const sale = {
    id: "DS-0001", item: "WHEEL-26", kind: "sale", status: "fulfilled",
    qty: 5, fulfilled_qty: 5, shipments: ["SH-0001", "SH-0002"],
  };
  const sent = (id, status, qty) => ({
    id, status, kind: "sale",
    lines: [{ demand_signal: sale.id, item: sale.item, qty }],
  });
  const shipments = [
    sent("SH-0001", "delivered", 2),
    sent("SH-0002", "shipped", 3),
    sent("SH-0003", "packed", 3),
    sent("SH-0004", "cancelled", 4),
  ];
  const run = (change) =>
    checks({
      arrivals: [], links: new Map(), shipments, today: "2026-12-22",
      signals: byId([{ ...sale, ...change }]),
    });
  assert.deepEqual(run({}).found, []);
  const [finding] = run({ qty: 4 }).found;
  assert.deepEqual(finding.records, ["SH-0001", "SH-0002"]);
  assert.match(finding.text, /5 of WHEEL-26 .* but 4 were sold/);
  assert.match(run({ status: "cancelled" }).found[0].text, /0 were sold/);
  for (const change of [{ id: "DS-0002" }, { item: "BRAKE" }, { kind: "forecast" }]) {
    const result = run({ ...change, qty: 1 });
    assert.match(result.notes[0], /SH-0001/);
    assert.deepEqual(result.found, []);
  }
});

function setup(t) {
  const site = makeSite();
  const store = createStore(place(site.env));
  t.after(() => {
    store.close();
    site.remove();
  });
  const admin = store.who(store.first({
    name: "Ada", login: "ada", password: "correct horse battery",
  }));
  const act = (action, body) => store.act(admin, action, body);
  const state = () => store.state(admin);
  const read = (code) => state().checks.filter((r) => r.code === code);
  const receive = () => act("arrival", {
    key: "delivery-1", order: "PO-1001", date: "2020-01-01",
    lines: [{ po_line: 1, qty: 5 }],
  });
  return { site, act, state, read, receive };
}

test("manual matches stay local and a direct posting cannot be unlinked or overwritten", (t) => {
  const { site, act, state, read, receive } = setup(t);
  const { id } = receive();
  assert.equal(read("R15").length, 1);
  site.add("receipt", "GR-1002", (r) => {
    r.id = "GR-1007";
    r.lines = [{ ...wheel(5), item: "BRAKE" }];
  });
  const candidate = state().arrivals[0].matches.find((r) => r.id === "GR-1007");
  assert.equal(candidate.same, false);
  const match = (receipt) => act("match", { id, receipt });
  match("GR-1007");
  assert.deepEqual(read("R15"), []);
  assert.equal(read("R16").length, 1);
  site.add("receipt", "GR-1007", (r) => (r.lines = [wheel(5)]));
  assert.deepEqual(read("R16"), []);
  match(null);
  site.add("receipt", "GR-1007", (r) => (r.arrival = id));
  assert.equal(state().arrivals[0].manualReceipt, null);
  assert.throws(() => match(null), { status: 409 });
  assert.throws(() => match("GR-1002"), { status: 409 });
  assert.equal(site.published().rows.length, 1);
  assert.equal(state().changes.length, 4);
});

test("a refused receipt batch pauses checks and cancellation without stopping sales", (t) => {
  const { site, act, state, read, receive } = setup(t);
  const { id } = receive();
  site.add("receipt", "GR-1002", (r) => {
    r.arrival = id;
    r.lines[0].po_line = "one";
  });
  assert.equal(state().receiptsReady, false);
  for (const code of ["R15", "R16"]) {
    assert.match(state().checkNotes[0], /receipt files/);
    assert.deepEqual(read(code), []);
  }
  assert.ok(!state().checkNotes.some((note) => note.includes("R18")));
  assert.throws(() => act("cancel", { id, reason: "Check" }), { status: 409 });
  assert.throws(() => act("match", { id, receipt: "GR-1002" }), { status: 409 });
  assert.equal(site.published().rows.length, 1);
});

test("a new site can cancel its first arrival even before the first receipt file", (t) => {
  const { site, act, state, receive } = setup(t);
  const path = join(site.inbox, "manifest.json");
  const manifest = JSON.parse(readFileSync(path));
  manifest.files = manifest.files.filter((f) => {
    if (!f.name.includes(".receipt.")) return true;
    rmSync(join(site.inbox, f.name));
    return false;
  });
  writeFileSync(path, JSON.stringify(manifest));
  const { id } = receive();
  assert.match(state().checkNotes[0], /receipt files/);
  act("cancel", { id, reason: "Wrong order" });
  assert.equal(site.published().rows.at(-1).record.status, "cancelled");
});

test("Desk errors stop new dispatches and pickup, while Accounting is optional", (t) => {
  const { site, act, state, read } = setup(t);
  rmSync(join(site.root, "outbox", "ledger"), { recursive: true });
  assert.deepEqual(read("R17"), []);
  assert.ok(!state().checkNotes.some((note) => note.includes("R18")));
  const sale = {
    key: "packed-1", sale: JSON.stringify(["CUS-0001", "PO 7781"]),
    ship_to: "12 Main St", date: state().today, sent: false,
    lines: [{ demand_signal: "DS-0002", qty: 1 }],
  };
  const { id } = act("shipment", sale);
  site.add("demand_signal", "DS-0002", (r) => (r.qty = -1));
  assert.match(state().checkNotes[0], /sales files/);
  assert.ok(!state().checkNotes.some((note) => note.includes("R16")));
  assert.throws(() => act("send", { id, date: sale.date }), { status: 409 });
  assert.throws(() => act("shipment", { ...sale, key: "direct-1", sent: true }), { status: 409 });
  assert.deepEqual(act("shipment", sale), { id });
  assert.equal(site.published().rows.length, 1);
});

test("a receipt check cannot be closed against incomplete files and returns after recovery", (t) => {
  const { site, act, read, receive } = setup(t);
  receive();
  const [{ key }] = read("R15");
  const file = join(site.inbox, "purchasing.receipt.000002.jsonl");
  const original = readFileSync(file);
  rmSync(file);
  assert.throws(() => act("close", { key, reason: "Reviewed" }), { status: 409 });
  writeFileSync(file, original);
  assert.equal(read("R15")[0].key, key);
  assert.equal(read("R15")[0].closed, null);
});

test("a vendor return can leave with Desk offline", (t) => {
  const { site, act, state, receive } = setup(t);
  const { id: arrival } = receive();
  rmSync(join(site.root, "outbox", "desk"), { recursive: true });
  const { id } = act("vendorReturn", {
    arrival,
    key: "vendor-return-1",
    ship_to: "1 Rim Road",
    sent: false,
    lines: [{ line: 1, qty: 1 }],
  });
  act("send", { id, date: state().today });
  assert.equal(state().shipping.shipments[0].status, "shipped");
});
