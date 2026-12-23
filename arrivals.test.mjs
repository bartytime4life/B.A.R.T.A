// What reached the dock is read from files made by Shipping & Receiving
// (fixtures/shipping), and an arrival must never be posted twice.
import assert from "node:assert/strict";
import { appendFileSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { arrivalReader, checkArrival, waiting } from "./arrivals.mjs";
import { fixture, setup, site } from "./arrival-test-server.mjs";

const shop = () => ({
  receipts: [],
  orders: [
    {
      ...{ id: "PO-1001", supplier: "Example Rim Co.", status: "Issued" },
      lines: [{ sku: "WHEEL-26", item: "Wheel", qty: 80, received: 0 }],
    },
  ],
});

test("files made by Shipping & Receiving are read", () => {
  const list = arrivalReader(fixture, site)();
  assert.deepEqual(
    list.map((a) => [a.id, a.status, a.lines[0].qty, a.lines[0].damaged_qty]),
    [
      ["AV-0001", "recorded", 3, 1],
      ["AV-0002", "cancelled", 2, 0],
      ["AV-0003", "recorded", 2, 0],
    ],
  );
});

test("only arrivals that still need a receipt are waiting", () => {
  const list = arrivalReader(fixture, site)();
  const db = shop();
  const now = () => waiting(db, list);
  assert.deepEqual(
    now().map((a) => [a.id, a.problem, a.over]),
    [
      ["AV-0001", null, false],
      ["AV-0003", null, false],
    ],
  );
  db.receipts.push({ id: "GR-1", arrival: "AV-0001" });
  assert.deepEqual(
    now().map((a) => a.id),
    ["AV-0003"],
  );
  db.receipts[0].undone = { reason: "Wrong count" };
  assert.equal(now().length, 2);
  db.orders[0].lines[0].received = 79;
  assert.equal(now()[0].over, true);
  db.orders[0].lines[0].sku = "OTHER";
  assert.match(now()[0].problem, /don't match/);
  db.orders[0].status = "Received";
  db.orders[0].lines[0].sku = "WHEEL-26";
  assert.match(now()[0].problem, /no longer open/);
  db.orders = [];
  assert.match(now()[0].problem, /not in this workspace/);
});

test("a cancelled arrival or one for another order is refused", () => {
  const list = arrivalReader(fixture, site)();
  const post = (id, arrival) =>
    checkArrival(shop(), { type: "receive", id, arrival }, list);
  post("PO-1001", "AV-0001");
  for (const [id, arrival] of [
    ["PO-1001", "AV-0002"],
    ["PO-1002", "AV-0001"],
    ["PO-1001", "AV-0009"],
    ["PO-1001", { id: "AV-0001" }],
    ["PO-1001", null],
  ])
    assert.throws(() => post(id, arrival), /posted or cancelled/);
});

test("matches require the right date and quantities on every order line", () => {
  const db = shop();
  const [arrival] = arrivalReader(fixture, site)();
  Object.assign(arrival.lines[0], { lot: null, serials: [] });
  db.orders[0].lines.push({ item: "Packaging", qty: 1, received: 0 });
  const receipt = {
    id: "GR-0001",
    po: arrival.purchase_order,
    date: arrival.arrived_date,
    lines: [{ sku: "WHEEL-26", qty: 2 }, { qty: 0 }],
  };
  db.receipts.push(receipt, { ...receipt, id: "GR-0002" });
  const candidates = () => waiting(db, [arrival])[0].matches;
  const post = { type: "receive", id: receipt.po, arrival: arrival.id };
  assert.deepEqual(candidates(), ["GR-0001", "GR-0002"]);
  const reviewed = { ...post, reviewedReceipts: candidates().reverse() };
  checkArrival(db, reviewed, [arrival]);
  db.receipts.pop();
  assert.throws(() => checkArrival(db, reviewed, [arrival]), /Review/);
  assert.deepEqual(candidates(), [receipt.id]);
  const original = structuredClone(receipt);
  for (const change of [
    { date: "2026-12-21" },
    { date: "invalid" },
    { po: "PO-9999" },
    { arrival: "AV-1111" },
    { undone: {} },
    { lines: undefined },
    { lines: [{ sku: "WHEEL-26", qty: 1 }, { qty: 1 }] },
    { lines: [{ sku: "OTHER", qty: 2 }, { qty: 0 }] },
    { lines: [{ sku: "WHEEL-26", qty: 3 }, { qty: 0 }] },
  ]) {
    db.receipts = [{ ...original, ...change }];
    assert.deepEqual(candidates(), []);
    assert.throws(() => checkArrival(db, reviewed, [arrival]), /Review/);
  }
});

test("a tracked match uses original trace records even after consumption", () => {
  const db = shop();
  const [arrival] = arrivalReader(fixture, site)();
  const sku = "WHEEL-26";
  const receipt = "GR-0001";
  db.receipts.push({
    id: receipt, po: arrival.purchase_order, date: arrival.arrived_date,
    lines: [{ sku, qty: 2 }],
  });
  const lots = ["s3", "S1"].map((serial) => ({
    lot: "l1", serial, bins: {}, source: { receipt },
  }));
  db.inventory = [{ id: sku, tracking: "Lot + serial", lots }];
  const candidates = () => waiting(db, [arrival])[0].matches;
  assert.deepEqual(candidates(), [receipt]);
  lots[0].lot = "L2";
  assert.deepEqual(candidates(), []);
  lots[0].lot = "L1";
  arrival.lines[0].serials.push("S1");
  assert.deepEqual(candidates(), []);
  arrival.lines[0].serials.pop();
  db.orders[0].lines.push({ ...db.orders[0].lines[0] });
  db.receipts[0].lines.push({ sku, qty: 2 });
  arrival.lines.push({ ...arrival.lines[0], po_line: 2 });
  assert.deepEqual(candidates(), []);
});

test("the server posts an arrival once, with its number on the receipt", async (t) => {
  const { call, change, po, dir, published } = await setup(t);
  const post = {
    ...{ type: "receive", id: po, arrival: "AV-0001" },
    data: { q0: 2, lot0: "L1", serials0: "S1, S2" },
  };
  await change({ ...post, arrival: "AV-0002" }, 409);
  let state = await change(post);
  assert.deepEqual(
    state.arrivals.rows.map((a) => a.id),
    ["AV-0003"],
  );
  assert.equal(state.db.inventory[0].onHand, 2);
  await change({
    type: "unlinkArrival", id: po, arrival: post.arrival,
    receipt: state.db.receipts[0].id, data: { reason: "Incorrect match" },
  }, 409);
  await change({ ...post, data: { q0: 1, lot0: "L1", serials0: "S9" } }, 409);
  assert.equal((await call("state")).db.inventory[0].onHand, 2);
  const receipts = () => published().map((e) => e.record);
  assert.deepEqual(
    receipts().map((r) => [r.arrival, r.status]),
    [["AV-0001", "posted"]],
  );
  // A delivery without an arrival is received as before.
  await change({
    ...{ type: "receive", id: po },
    data: { q0: 1, lot0: "L2", serials0: "S8" },
  });
  assert.ok(!("arrival" in receipts().at(-1)));
  state = await change({
    ...{ type: "undoReceipt", id: receipts()[0].id },
    data: { reason: "Wrong count" },
  });
  assert.equal(state.arrivals.rows.length, 2);

  // A damaged file keeps the last arrivals and says why.
  const before = state.feedVersion;
  appendFileSync(join(dir, "shipping.arrival.000003.jsonl"), "x");
  await change(post, 409);
  assert.notEqual((await call("revision")).feedVersion, before);
  state = await call("state");
  assert.match(state.arrivals.error, /contents changed after it was written/);
  assert.equal(state.arrivals.rows.length, 2);
});

test("a receiver can link a delivery on a fully received order without changing stock", async (t) => {
  const { change, signIn, password, po, published } = await setup(t, 2);
  for (const role of ["Viewer", "Receiver"])
    await change({ type: "invite", name: role, login: role, role, password });

  // Three wheels arrived. The original receipt left out the damaged one.
  const original = await change({
    type: "receive",
    id: po,
    data: { q0: 2, lot0: "L1", serials0: "S1, S2" },
  });
  const receipt = original.db.receipts[0].id;
  const arrival = "AV-0001";
  const link = { type: "linkArrival", id: po, arrival, receipt };
  assert.equal(original.db.orders[0].status, "Received");
  assert.deepEqual(
    original.arrivals.rows.map((a) => [a.id, a.matches]),
    [
      [arrival, [receipt]],
      ["AV-0003", []], // Same order and quantity but different serials.
    ],
  );
  await change({ ...link, arrival: "AV-0002" }, 409);
  await change({ ...link, arrival: "AV-0003" }, 409);
  await change({ ...link, id: "PO-1002" }, 409);
  await signIn("viewer");
  await change(link, 403);
  const before = await signIn("receiver");
  assert.equal(before.revision, original.revision);
  const linked = await change(link);
  assert.equal(linked.revision, before.revision + 1);
  const [event] = linked.db.history;
  assert.match(event.by, /Receiver/);
  assert.ok(event.event.includes(receipt) && event.event.includes(arrival));
  assert.deepEqual(linked.db, {
    ...before.db,
    receipts: [{ ...before.db.receipts[0], arrival, linkedAfterPosting: true }],
    history: [event, ...before.db.history],
  });
  assert.deepEqual(linked.arrivals.rows.map((a) => a.id), ["AV-0003"]);
  await change(link, 409);
  const files = published();
  assert.deepEqual(
    files.map((e) => [e.id, e.rev, e.record.arrival, e.record.status]),
    [
      [receipt, 1, undefined, "posted"],
      [receipt, 2, arrival, "posted"],
    ],
  );
  assert.equal(files[1].record.received_by, files[0].record.received_by);
  assert.equal(files[1].by, "u-" + before.user.id);

  const undone = await change({
    type: "undoReceipt",
    id: receipt,
    data: { reason: "Incorrect delivery" },
  });
  assert.equal(undone.db.inventory[0].onHand, 0);
  assert.equal(undone.arrivals.rows[0].id, arrival);
  assert.deepEqual(undone.arrivals.rows[0].matches, []);
  await change(link, 409);
});

test("a mistaken link can be removed with a reason without undoing the delivery", async (t) => {
  const { change, po, published } = await setup(t);
  const first = await change({
    type: "receive", id: po,
    data: { q0: 2, lot0: "L1", serials0: "S1, S3" },
  });
  const receipt = first.db.receipts[0].id;
  const link = { type: "linkArrival", id: po, arrival: "AV-0001", receipt };
  await change(link);
  const remove = { ...link, type: "unlinkArrival", data: { reason: "Wrong truck" } };
  await change({ ...remove, arrival: "AV-0003" }, 409);
  await change({ ...remove, data: { reason: "  " } }, 400);
  const corrected = await change(remove);
  assert.match(corrected.db.history[0].event, /Wrong truck/);
  assert.deepEqual(corrected.arrivals, first.arrivals);
  assert.deepEqual(corrected.db.receipts, first.db.receipts);
  assert.deepEqual(corrected.db.inventory, first.db.inventory);
  assert.deepEqual(corrected.db.movements, first.db.movements);
  assert.deepEqual(published().map((e) => [e.rev, e.record.arrival]), [
    [1, undefined], [2, link.arrival], [3, undefined],
  ]);
  await change(remove, 409);
});

test("a manifest change revalidates cached arrivals before linking", async (t) => {
  const { call, change, po, dir } = await setup(t);
  const first = await change({
    type: "receive",
    id: po,
    data: { q0: 2, lot0: "L1", serials0: "S1, S2" },
  });
  const link = {
    type: "linkArrival",
    id: po,
    arrival: "AV-0001",
    receipt: first.db.receipts[0].id,
  };
  const file = join(dir, "manifest.json");
  const original = readFileSync(file, "utf8");
  for (const field of ["records", "bytes"]) {
    const manifest = JSON.parse(original);
    manifest.files[0][field]++;
    writeFileSync(file, JSON.stringify(manifest));
    await change(link, 409);
    const paused = await call("state");
    assert.match(paused.arrivals.error, /was refused/);
    assert.equal(paused.revision, first.revision);
    assert.deepEqual(paused.arrivals.rows, first.arrivals.rows);
  }
  writeFileSync(file, original);
  const linked = await change(link);
  assert.equal(linked.arrivals.error, null);
  assert.equal(linked.db.receipts[0].arrival, link.arrival);
});

test("a rejected shipment feed cannot debit or restore a linked delivery", async (t) => {
  const { change, call, dir, po, published } = await setup(t, 10, { returns: true });
  const first = await change({ type: "receive", id: po, data: { q0: 10 } });
  const receipt = first.db.receipts[0].id;
  const linked = await change({
    type: "linkArrival", id: po, receipt, arrival: "AV-0001",
  });
  const post = {
    type: "vendorReturn", id: "SH-0001",
    lines: [{ line: 1, qty: 1, bin: "MAIN/GENERAL" }],
  };
  const file = join(dir, "manifest.json");
  const original = readFileSync(file, "utf8");
  const invalid = JSON.parse(original);
  invalid.files.find((f) => f.name === "shipping.shipment.000001.jsonl").records++;
  writeFileSync(file, JSON.stringify(invalid));
  await change(post, 409);
  const stale = await call("state");
  assert.match(stale.returns.error, /was refused/);
  assert.deepEqual(stale.returns.rows, linked.returns.rows);
  assert.equal(stale.revision, linked.revision);
  assert.deepEqual(stale.db, linked.db);

  // Replay the real batches up to the last shipment, then its cancellation.
  const shipped = JSON.parse(original);
  shipped.files.pop();
  writeFileSync(file, JSON.stringify(shipped));
  const sent = await change({ ...post, id: "SH-0003" });
  assert.equal(sent.db.inventory[0].onHand, 9);
  writeFileSync(file, original);
  const second = await change(post);
  assert.equal(second.db.inventory[0].onHand, 8);
  assert.equal(second.returns.rows[0].cancelled, true);
  await change({
    type: "unlinkArrival", id: po, receipt, arrival: "AV-0001",
    data: { reason: "Check return" },
  }, 409);
  const restore = { type: "vendorReturn", id: "SH-0003" };
  writeFileSync(file, JSON.stringify(invalid));
  await change(restore, 409);
  await change({ ...restore, byHand: true }, 409);
  assert.deepEqual((await call("state")).db, second.db);
  writeFileSync(file, original);
  const restored = await change(restore);
  assert.equal(restored.db.inventory[0].onHand, 9);
  assert.deepEqual(restored.db.receipts, linked.db.receipts);
  assert.deepEqual(restored.db.orders, linked.db.orders);
  assert.equal(published().length, 2);
  await change(restore, 409);
  await change(post, 409);
});

test("resolve a local receipt before taking stock, but allow never-stocked goods", async (t) => {
  const { change, call, po, dir } = await setup(t, 16, { returns: true });
  const first = await change({ type: "receive", id: po, data: { q0: 10 } });
  const second = await change({ type: "receive", id: po, data: { q0: 6 } });
  const receipt = first.db.receipts[0].id;
  const post = {
    type: "vendorReturn", id: "SH-0001",
    lines: [{ line: 1, qty: 1, bin: "MAIN/GENERAL" }],
  };
  const refused = await change(post, 409);
  assert.match(refused.error, /AV-0001/);
  assert.deepEqual((await call("state")).db, second.db);
  const file = join(dir, "manifest.json");
  const shipped = JSON.parse(readFileSync(file, "utf8"));
  shipped.files.pop();
  writeFileSync(file, JSON.stringify(shipped));
  const damaged = await change({
    type: "vendorReturn", id: "SH-0003", lines: [{ line: 1, qty: 0 }],
  });
  assert.equal(damaged.db.inventory[0].onHand, 16);
  await change({ type: "linkArrival", id: po, receipt, arrival: "AV-0001" });
  const sent = await change(post);
  assert.equal(sent.db.inventory[0].onHand, 15);
  await change({
    type: "undoReceipt", id: receipt, data: { reason: "Wrong delivery" },
  }, 409);
  assert.deepEqual((await call("state")).db, sent.db);
});

test("a linked return cannot consume another delivery or be deducted again by undo", async (t) => {
  const { change, call, po } = await setup(t, 12, { returns: true });
  await change({ type: "receive", id: po, data: { q0: 6 } });
  const partial = await change({
    type: "receive", id: po, arrival: "AV-0001", reviewedReceipts: [],
    data: { q0: 1 },
  });
  const post = (qty) => ({
    type: "vendorReturn", id: "SH-0001",
    lines: [{ line: 1, qty, bin: "MAIN/GENERAL" }],
  });
  await change(post(2), 409);
  const sent = await change(post(1));
  assert.equal(sent.db.inventory[0].onHand, 6);
  await change({
    type: "undoReceipt", id: partial.db.receipts[0].id,
    data: { reason: "Check return" },
  }, 409);
  assert.deepEqual((await call("state")).db, sent.db);
});

test("a separate delivery requires review of the matching receipts and a valid feed", async (t) => {
  const { call, change, po, dir } = await setup(t);
  const first = await change({
    type: "receive",
    id: po,
    data: { q0: 2, lot0: "L1", serials0: "S1, S2" },
  });
  const receipt = first.db.receipts[0].id;
  const arrival = "AV-0001";
  const post = {
    type: "receive",
    id: po,
    arrival,
    data: { q0: 1, lot0: "L1", serials0: "S3" },
  };
  await change(post, 409);
  await change({ ...post, reviewedReceipts: ["GR-0000"] }, 409);
  const reviewed = { ...post, reviewedReceipts: [receipt] };

  // Even a cached match must not authorize a write after the feed breaks.
  const file = "shipping.arrival.000001.jsonl";
  appendFileSync(join(dir, file), "x");
  await change({ type: "linkArrival", id: po, arrival, receipt }, 409);
  await change(reviewed, 409);
  const paused = await call("state");
  assert.ok(paused.arrivals.error);
  assert.equal(paused.revision, first.revision);
  assert.deepEqual(paused.db, first.db);
  cpSync(join(fixture, file), join(dir, file));
  const separate = await change(reviewed);
  assert.equal(separate.db.inventory[0].onHand, 3);
  assert.equal(separate.db.receipts.length, 2);
  assert.equal(separate.db.receipts[0].arrival, arrival);
  assert.deepEqual(separate.db.receipts[1], first.db.receipts[0]);
});
