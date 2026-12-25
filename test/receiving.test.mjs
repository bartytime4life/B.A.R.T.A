import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { once } from "node:events";
import { existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { duplicateSerial } from "../receiving.mjs";
import { createServer } from "../server.mjs";
import { place, snapshot } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";

const password = "correct horse battery";
async function launch(t, site = makeSite()) {
  const store = createStore(place(site.env));
  const server = createServer(store).listen(0, "127.0.0.1");
  await once(server, "listening");
  let running = true;
  const stop = () => {
    if (!running) return;
    running = false;
    server.closeAllConnections();
    server.close();
    store.close();
  };
  t.after(() => {
    stop();
    site.remove();
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  // One browser: keeps its own cookie.
  const browser = () => {
    let cookie = "";
    return async (path, body, headers = {}) => {
      const res = await fetch(origin + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          cookie,
          ...(body && { origin, "Content-Type": "application/json" }),
          ...headers,
        },
        body: body && JSON.stringify(body),
      });
      cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      return { status: res.status, ...(await res.json()) };
    };
  };
  const admin = browser();
  assert.equal(
    (await admin("first", { name: "Ada", login: "ada", password })).status,
    200,
  );
  return { site, origin, admin, browser, stop };
}
let key = 0;
const entry = (more = {}) => ({
  key: "test-key-" + ++key,
  order: "PO-1001",
  date: "2026-12-22",
  carrier: "UPS",
  tracking: "1Z999",
  lines: [{ po_line: 1, qty: 12, damaged_qty: 2 }],
  ...more,
});

test("an arrival is recorded, published and matched to its receipt", async (t) => {
  const { site, admin } = await launch(t);
  let s = await admin("state");
  assert.deepEqual(s.orders.map((o) => o.id).sort(), ["PO-1001", "PO-1005"]);
  assert.equal(s.orders.find((o) => o.id === "PO-1001").lines[0].left, 30);

  const v = entry({ note: "left at door 2" });
  assert.deepEqual(await admin("arrival", v), { status: 200, id: "AV-0001" });
  assert.equal((await admin("arrival", v)).id, "AV-0001");
  s = await admin("state");
  assert.equal(s.arrivals.length, 1);
  assert.equal(s.arrivals[0].progress, "waiting");
  assert.equal(s.orders.find((o) => o.id === "PO-1001").lines[0].left, 18);

  const { rows, manifest, dir } = site.published();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].module, "shipping");
  assert.equal(rows[0].spec, "0.2.3");
  assert.deepEqual(rows[0].record.lines, [
    {
      line: 1,
      po_line: 1,
      item: "WHEEL-26",
      qty: 12,
      damaged_qty: 2,
      lot: null,
      serials: [],
    },
  ]);
  assert.ok(!JSON.stringify(rows).includes("door 2"));
  for (const f of manifest.files) {
    const body = readFileSync(join(dir, f.name));
    assert.equal(body.length, f.bytes);
    assert.equal(hash("sha256", body), f.sha256);
  }
  const shapes = JSON.parse(
    readFileSync(new URL("../docs/alignment/records.json", import.meta.url)),
  );
  for (const f of [...shapes.common, ...shapes.records.arrival])
    assert.ok(Object.hasOwn(rows[0].record, f), f);
  for (const f of shapes.records.arrival_line)
    assert.ok(Object.hasOwn(rows[0].record.lines[0], f), f);

  // Purchasing Manager posts it.
  site.add("receipt", "GR-1002", (r) => {
    r.id = "GR-1007";
    r.lines = [{ po_line: 1, item: "WHEEL-26", qty: 12, bin: "MAIN/GENERAL" }];
  });
  site.add("purchase_order", "PO-1001", (r) => {
    r.lines = structuredClone(r.lines);
    r.lines[0].received_qty = 62;
  });
  s = await admin("state");
  assert.deepEqual(s.arrivals[0].matches[0], {
    id: "GR-1007",
    date: "2026-12-22",
    same: true,
  });
  assert.equal(
    (await admin("match", { id: "AV-0001", receipt: "GR-1004" })).status,
    409,
  );
  await admin("match", { id: "AV-0001", receipt: "GR-1007" });
  s = await admin("state");
  assert.equal(s.arrivals[0].progress, "posted");
  assert.equal(s.orders.find((o) => o.id === "PO-1001").lines[0].left, 18);
  assert.equal(
    (await admin("cancel", { id: "AV-0001", reason: "x" })).status,
    409,
  );

  // Undoing the receipt there makes the arrival wait again.
  site.add("receipt", "GR-1007", (r) => (r.status = "reversed"));
  assert.equal((await admin("state")).arrivals[0].progress, "waiting");
});

test("a receipt that names its arrival needs no matching", async (t) => {
  const { site, admin } = await launch(t);
  await admin("arrival", entry());
  site.add("receipt", "GR-1002", (r) => {
    r.id = "GR-1008";
    r.arrival = "AV-0001";
  });
  const [a] = (await admin("state")).arrivals;
  assert.equal(a.progress, "posted");
  assert.equal(a.receipt, "GR-1008");
});

test("wrong entries are refused with a reason", async (t) => {
  const { site, admin } = await launch(t);
  const refuse = async (more, pattern) => {
    const r = await admin("arrival", entry(more));
    assert.ok([400, 409].includes(r.status), JSON.stringify(r));
    assert.match(r.error, pattern);
  };
  await refuse({ order: "PO-1006" }, /isn't open/);
  await refuse({ order: "PO-1003" }, /isn't open/);
  await refuse({ date: "2999-01-01" }, /future/);
  await refuse({ date: "0000-12-22" }, /date/);
  await refuse({ date: "2026-02-30" }, /date/);
  await refuse({ lines: [] }, /at least one line/);
  await refuse({ lines: [{ po_line: 1, qty: 1.5 }] }, /whole quantity/);
  await refuse({ lines: [{ po_line: 1, qty: -1 }] }, /whole quantity/);
  await refuse({ lines: [{ po_line: 1, qty: 1, damaged_qty: 2 }] }, /Damaged/);
  await refuse({ lines: [{ po_line: 9, qty: 1 }] }, /each line/);
  await refuse(
    {
      lines: [
        { po_line: 1, qty: 1 },
        { po_line: 1, qty: 1 },
      ],
    },
    /each line/,
  );
  await refuse({ lines: [{ po_line: 1, qty: 31 }] }, /31 arrived, 30 expected/);
  assert.equal(
    (
      await admin(
        "arrival",
        entry({ over: true, lines: [{ po_line: 1, qty: 31 }] }),
      )
    ).status,
    200,
  );
  site.add("item", "WHEEL-26", (r) => (r.tracking = "lot_serial"));
  const lines = (v) => ({ over: true, lines: [{ po_line: 1, qty: 2, ...v }] });
  await refuse(lines({}), /lot/);
  await refuse(lines({ lot: "L1", serials: ["A"] }), /2 needed, 1 entered/);
  await refuse(lines({ lot: "L1", serials: ["A", "a"] }), /twice/);
  assert.equal(
    (await admin("arrival", entry(lines({ lot: "L1", serials: ["A", "B"] }))))
      .status,
    200,
  );
  await refuse(lines({ lot: "L2", serials: ["b", "C"] }), /another arrival/);
});

test("a serial can appear on two lines of one arrival only for different items", async (t) => {
  const { site, admin } = await launch(t);
  site.add("item", "WHEEL-26", (r) => (r.tracking = "serial"));
  site.add("item", "WHEEL-26", (r) => (r.id = "WHEEL-28"));
  site.add("purchase_order", "PO-1001", (r) => {
    const [wheel] = r.lines;
    r.lines = [
      wheel,
      { ...wheel, line: 2, received_qty: 0 },
      { ...wheel, line: 3, item: "WHEEL-28", received_qty: 0 },
    ];
  });
  const record = (po_line, serial) =>
    admin(
      "arrival",
      entry({
        lines: [
          { po_line: 1, qty: 1, serials: ["Ax-7"] },
          { po_line, qty: 1, serials: [serial] },
        ],
      }),
    );
  for (const value of ["Ax-7", "AX-7", "  Ax-7  "]) {
    const response = await record(2, value);
    assert.equal(response.status, 400);
    assert.match(response.error, /twice/);
  }
  assert.deepEqual((await admin("state")).arrivals, []);
  assert.equal((await record(3, "  Ax-7  ")).status, 200);
  assert.deepEqual(
    site.published().rows[0].record.lines.map((l) => [l.item, l.serials]),
    [
      ["WHEEL-26", ["Ax-7"]],
      ["WHEEL-28", ["Ax-7"]],
    ],
  );
});

test("an old duplicate only blocks reusing that serial while recorded", () => {
  const wheel = (s) => ({ item: "WHEEL-26", serials: [s] });
  const lines = [wheel("  Ax-7 "), wheel("AX-7")];
  assert.equal(duplicateSerial(lines), "AX-7");
  const old = { status: "recorded", lines };
  assert.equal(duplicateSerial([wheel("Ax-8")], [old]), null);
  assert.notEqual(duplicateSerial([wheel("ax-7")], [old]), null);
  old.status = "cancelled";
  assert.equal(duplicateSerial([wheel("ax-7")], [old]), null);
});

test("year zero cannot enter the shipment stream or consume a shipment number", async (t) => {
  const { admin, site } = await launch(t);
  const data = {
    key: "bad-year-001",
    sale: JSON.stringify(["CUS-0001", "PO 7781"]),
    ship_to: "12 Main St",
    sent: true,
    lines: [{ demand_signal: "DS-0002", qty: 1 }],
  };
  const bad = await admin("shipment", { ...data, date: "0000-12-22" });
  assert.equal(bad.status, 400);
  assert.match(bad.error, /date/);
  const good = await admin("shipment", { ...data, date: "2024-02-29" });
  assert.deepEqual(good, { status: 200, id: "SH-0001" });
  assert.deepEqual(site.published().rows.map((r) => r.record.shipped_date), ["2024-02-29"]);
});

test("cancelling publishes a new version and frees the quantity", async (t) => {
  const { site, admin } = await launch(t);
  await admin("arrival", entry());
  assert.equal(
    (await admin("cancel", { id: "AV-0001", reason: " " })).status,
    400,
  );
  await admin("cancel", { id: "AV-0001", reason: "Wrong order" });
  assert.deepEqual(
    site.published().rows.map((r) => [r.rev, r.record.status]),
    [
      [1, "recorded"],
      [2, "cancelled"],
    ],
  );
  const s = await admin("state");
  assert.equal(s.orders.find((o) => o.id === "PO-1001").lines[0].left, 30);
  assert.equal((await admin("arrival", entry())).id, "AV-0002");
});

test("roles, sign-in and requests from elsewhere", async (t) => {
  const { admin, browser, origin } = await launch(t);
  const guest = browser();
  assert.equal((await guest("state")).status, 401);
  assert.equal((await guest("arrival", entry())).status, 401);
  assert.equal(
    (await guest("first", { name: "Eve", login: "eve", password })).status,
    409,
  );
  await admin("person", {
    name: "Vic",
    login: "vic",
    role: "Viewer",
    password,
  });
  assert.equal(
    (await guest("sign-in", { login: "vic", password: "wrong" })).status,
    401,
  );
  assert.equal(
    (await guest("sign-in", { login: "vic", password })).status,
    200,
  );
  const seen = await guest("state");
  assert.equal(seen.people, undefined);
  assert.equal((await guest("arrival", entry())).status, 403);
  assert.equal(
    (await guest("cancel", { id: "AV-0001", reason: "x" })).status,
    403,
  );
  assert.equal(
    (await guest("person", { name: "X", login: "xx", role: "Admin", password }))
      .status,
    403,
  );
  assert.equal((await guest("constructor", {})).status, 404);
  assert.equal(
    (await admin("arrival", entry(), { origin: "https://evil.example" }))
      .status,
    403,
  );
  const { people } = await admin("state");
  assert.ok(!JSON.stringify(people).includes("hash"));
  await admin("account", {
    id: people.find((p) => p.login === "vic").id,
    role: "Viewer",
    active: false,
  });
  assert.equal((await guest("state")).status, 401);
  for (let i = 0; i < 8; i++)
    await guest("sign-in", { login: "ada", password: "no" });
  assert.equal(
    (await guest("sign-in", { login: "ada", password })).status,
    429,
  );
  const { port } = new URL(origin);
  const [res] = await once(
    http.get({ port, host: "127.0.0.1", headers: { host: "evil.example" } }),
    "response",
  );
  assert.equal(res.statusCode, 403);
  res.resume();
  for (const path of ["/shipping.sqlite", "/store.mjs", "/%2e%2e/etc/passwd"])
    assert.equal((await fetch(origin + path)).status, 404, path);
});

test("a deleted shared file comes back, and a restored database never overwrites", async (t) => {
  const { site, admin, stop } = await launch(t);
  const { database } = place(site.env);
  const old = join(site.root, "old.sqlite");
  snapshot(database, old);
  await admin("arrival", entry());
  const { dir } = site.published();
  const first = join(dir, "shipping.arrival.000001.jsonl");
  const body = readFileSync(first, "utf8");
  rmSync(first);
  await admin("arrival", entry());
  assert.equal(readFileSync(first, "utf8"), body);
  stop();

  for (const end of ["", "-wal", "-shm"])
    rmSync(database + end, { force: true });
  renameSync(old, database);
  const again = createStore(place(site.env));
  try {
    const token = again.signIn({ login: "ada", password });
    const user = again.who(token);
    again.act(user, "arrival", entry());
    assert.match(again.state(user).sharing, /was not written from this database/);
    assert.equal(readFileSync(first, "utf8"), body);
  } finally {
    // Release SQLite's file handles before the site cleanup runs on Windows.
    again.close();
  }
});

test("without a shared folder or site.json the app says what to set", async (t) => {
  const site = makeSite();
  rmSync(join(site.root, "site.json"));
  const { admin } = await launch(t, site);
  assert.match((await admin("state")).setup, /site\.json/);
  assert.equal((await admin("arrival", entry())).status, 400);
  assert.ok(!existsSync(join(site.root, "outbox", "shipping")));
});

test("the daily backup has the records and no sign-in sessions", async (t) => {
  const { site, admin } = await launch(t);
  const { file } = (await admin("state")).backup;
  assert.ok(file.startsWith(join(site.root, "snapshots", "shipping")));
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sessions").get().n, 0);
  db.close();
});

test("a recovery code lets the only Admin back in, once, and nobody without it", async (t) => {
  const { admin, browser } = await launch(t);
  const [desk, helper, stranger] = [browser(), browser(), browser()];
  const next = "a new battery staple";
  await admin("person", { name: "Vic", login: "vic", role: "Viewer", password });
  await helper("sign-in", { login: "vic", password });
  assert.equal((await helper("recovery", { current: password })).status, 403);
  assert.equal((await stranger("recovery", { current: password })).status, 401);
  // A screen left open is not enough to make a code.
  assert.equal((await admin("recovery", { current: "wrong" })).status, 400);
  assert.equal((await admin("state")).recovery, null);
  const { code: first } = await admin("recovery", { current: password });
  const { code } = await admin("recovery", { current: password });
  assert.match(code, /^([0-9a-f]{4}-){4}[0-9a-f]{4}$/);
  const state = await admin("state");
  assert.ok(Date.parse(state.recovery));
  assert.ok(!JSON.stringify(state).includes(code));
  assert.equal((await helper("state")).recovery, undefined);
  const recover = (who, more) =>
    who("recover", { login: "ada", code, password: next, ...more });
  for (const more of [{ code: first }, { code: "" }, { login: "vic" }, { login: "nobody" }])
    assert.equal((await recover(stranger, more)).status, 401);
  assert.equal((await recover(stranger, { password: "short" })).status, 400);
  assert.equal((await stranger("state")).status, 401);
  assert.equal(
    (await recover(desk, { login: "ADA", code: " " + code.toUpperCase() })).status,
    200,
  );
  const back = await desk("state");
  assert.equal(back.user.role, "Admin");
  assert.equal(back.recovery, null);
  assert.match(back.changes[0].event, /recovery code/);
  assert.equal((await admin("state")).status, 401);
  assert.equal((await recover(stranger)).status, 401);
  assert.equal((await stranger("sign-in", { login: "ada", password })).status, 401);
  assert.equal((await stranger("sign-in", { login: "ada", password: next })).status, 200);
});

test("turning an Admin off cancels their recovery code", async (t) => {
  const { admin, browser } = await launch(t);
  const [second, stranger] = [browser(), browser()];
  await admin("person", { name: "Bo", login: "bo", role: "Admin", password });
  await second("sign-in", { login: "bo", password });
  const { code } = await second("recovery", { current: password });
  const { id } = (await admin("state")).people.find((p) => p.login === "bo");
  for (const active of [false, true]) {
    await admin("account", { id, role: "Admin", active });
    const tried = await stranger("recover", { login: "bo", code, password });
    assert.equal(tried.status, 401);
  }
});
