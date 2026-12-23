// What reached the dock is read from files made by Shipping & Receiving
// (fixtures/shipping), and an arrival must never be posted twice.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  appendFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { arrivalReader, checkArrival, waiting } from "./arrivals.mjs";

const site = JSON.parse(
  readFileSync(new URL("./docs/alignment/site.example.json", import.meta.url)),
);
const fixture = fileURLToPath(new URL("./fixtures/shipping", import.meta.url));
const folder = (t) => {
  const root = mkdtempSync(join(tmpdir(), "pm-arrivals-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
};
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

test("the server posts an arrival once, with its number on the receipt", async (t) => {
  const root = folder(t),
    dir = join(root, "outbox", "shipping");
  writeFileSync(join(root, "site.json"), JSON.stringify(site));
  cpSync(fixture, dir, { recursive: true });
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  const base = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL(".", import.meta.url),
    env: {
      ...process.env,
      ...{ PORT: port, PURCHASING_DB: "", PURCHASING_BACKUPS: "" },
      ...{ PUBLIC_ORIGIN: "", PURCHASING_DATA_ROOT: root },
    },
    stdio: "ignore",
  });
  t.after(() => server.kill("SIGKILL"));
  let cookie, state;
  async function call(path, body, status = 200) {
    const r = await fetch(base + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...{ Origin: base, "Content-Type": "application/json" },
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body && JSON.stringify(body),
    });
    cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const data = await r.json();
    assert.equal(r.status, status, data.error);
    return data;
  }
  async function change(c, status = 200) {
    const body = { ...c, revision: state.revision, uid: state.user.id };
    const next = await call("change", body, status);
    if (status === 200) state = next;
    return next;
  }
  for (let n = 0; ; n++)
    try {
      await call("session");
      break;
    } catch (e) {
      if (n > 100) throw e;
      await new Promise((r) => setTimeout(r, 50));
    }
  state = await call("setup", {
    ...{ login: "pat", name: "Pat", mode: "blank", solo: true },
    password: "a long test password",
  });
  await change({
    type: "inventory",
    data: {
      ...{ id: "WHEEL-26", name: "26 inch wheel", supplier: "Example Rim Co." },
      ...{ unit: "ea", safety: 0, point: 0, target: 50, multiple: 1, lead: 7 },
      ...{ price: 25, auto: false, onHand: 0, tracking: "Lot + serial" },
    },
  });
  await change({
    ...{ type: "document", kind: "PO", place: true },
    data: {
      ...{ supplier: "Example Rim Co.", category: "Parts", requester: "Pat" },
      due: "2027-01-10",
      lines: [
        ...[
          {
            sku: "WHEEL-26",
            item: "26 inch wheel",
            unit: "ea",
            qty: 80,
            price: 25,
          },
        ],
      ],
    },
  });
  const po = state.db.orders[0].id;
  assert.equal(po, "PO-1001");
  assert.deepEqual(
    state.arrivals.rows.map((a) => a.id),
    ["AV-0001", "AV-0003"],
  );
  const post = {
    ...{ type: "receive", id: po, arrival: "AV-0001" },
    data: { q0: 2, lot0: "L1", serials0: "S1, S2" },
  };
  await change({ ...post, arrival: "AV-0002" }, 409);
  await change(post);
  assert.deepEqual(
    state.arrivals.rows.map((a) => a.id),
    ["AV-0003"],
  );
  assert.equal(state.db.inventory[0].onHand, 2);
  await change({ ...post, data: { q0: 1, lot0: "L1", serials0: "S9" } }, 409);
  assert.equal((await call("state")).db.inventory[0].onHand, 2);
  const receipts = () => {
    const out = join(root, "outbox", "purchasing");
    return readdirSync(out)
      .filter((n) => n.includes(".receipt."))
      .sort()
      .flatMap((n) =>
        readFileSync(join(out, n), "utf8")
          .trimEnd()
          .split("\n")
          .map((l) => JSON.parse(l).record),
      );
  };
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
  await change({
    ...{ type: "undoReceipt", id: receipts()[0].id },
    data: { reason: "Wrong count" },
  });
  assert.equal(state.arrivals.rows.length, 2);

  // A damaged file keeps the last arrivals and says why.
  const before = state.feedVersion;
  appendFileSync(join(dir, "shipping.arrival.000003.jsonl"), "x");
  await change({ ...post, arrival: "AV-0002" }, 409);
  assert.notEqual((await call("revision")).feedVersion, before);
  state = await call("state");
  assert.match(state.arrivals.error, /contents changed after it was written/);
  assert.equal(state.arrivals.rows.length, 2);
});
