import { mkdtempSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import assert from "node:assert/strict";
import {
  initial,
  apply,
  reconcile,
  demandKey,
  replenish,
} from "./workflow.mjs";
if (!process.argv[2]) {
  const root = mkdtempSync(join(tmpdir(), "pm-test-"));
  try {
    const env = {
      ...process.env,
      PURCHASING_DB: join(root, "test.sqlite"),
      PASS: randomUUID(),
      PUBLIC_ORIGIN: "",
    };
    for (const stage of ["create", "restart", "backup"]) {
      if (stage === "backup") {
        const backup = spawnSync(process.execPath, ["backup.mjs"], {
          env,
          stdio: "inherit",
        });
        assert.equal(backup.status, 0);
        env.PURCHASING_DB = join(
          root,
          readdirSync(root).find((f) => /^test\.sqlite\.\d+\.sqlite$/.test(f)),
        );
      }
      const r = spawnSync(process.execPath, [process.argv[1], stage], {
        env,
        stdio: "inherit",
      });
      if (r.error) throw r.error;
      assert.equal(r.status, 0);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  const a = { id: 1, role: "Buyer" },
    b = { id: 2, role: "Approver" },
    r = { id: 3, role: "Requester" },
    p = { id: 4, role: "Planner" },
    w = { id: 5, role: "Receiver" },
    f = { id: 6, role: "Finance" };
  const db = initial("demo");
  const independent = initial("empty");
  function run(store, user, command) {
    apply(store, user, command);
    reconcile(store);
    return replenish(store);
  }
  const part = {
    id: "P-100",
    name: "Gaskets",
    unit: "ea",
    supplier: "Supplier",
    price: 4,
    lead: 2,
    point: 10,
    safety: 5,
    target: 35,
    multiple: 10,
    onHand: 11,
    auto: true,
  };
  const config = { type: "inventory", data: part };
  assert.throws(
    () => run(independent, w, config),
    (e) => e.status === 403,
  );
  assert.equal(run(independent, p, config).length, 0);
  const issue = {
    type: "movement",
    id: part.id,
    data: { kind: "Issue", qty: 1, reason: "Assembly" },
  };
  assert.throws(
    () => run(independent, p, issue),
    (e) => e.status === 403,
  );
  assert.equal(run(independent, w, issue).length, 1);
  const generated = independent.requests[0];
  assert.equal(generated.status, "Requested");
  assert.equal(generated.lines[0].qty, 30);
  assert.equal(run(independent, w, issue).length, 0);
  assert.equal(independent.requests.length, 1);
  assert.throws(
    () => run(independent, w, { ...issue, data: { ...issue.data, qty: 10 } }),
    /Insufficient/,
  );
  run(independent, b, {
    type: "transition",
    id: generated.id,
    status: "Rejected",
  });
  assert.equal(independent.inventory[0].auto, false);
  assert.equal(independent.requests.length, 1);
  const buyerAdmin = { id: 99, role: "Admin", name: "Morgan" };
  run(independent, buyerAdmin, {
    type: "policy",
    data: { second: 100, maximum: 110 },
  });
  run(independent, p, { ...config, id: part.id });
  assert.equal(independent.inventory[0].summary.hold, "Over order limit");
  assert.equal(independent.requests.length, 1);
  run(independent, buyerAdmin, {
    type: "policy",
    data: { second: 100, maximum: 120 },
  });
  assert.equal(independent.requests[0].requiredReviews, 2);
  assert.equal(independent.requests.length, 2);
  const mixed = initial("demo");
  const tracks = mixed.inventory.slice(0, 2);
  const before = tracks.map((x) => x.onHand);
  const draft = {
    type: "document",
    kind: "PO",
    data: {
      supplier: "Test vendor",
      category: "Materials",
      requester: "Dock",
      due: mixed.plan.start,
      lines: tracks.map((x) => ({
        sku: x.id,
        item: x.name,
        qty: 8,
        unit: x.unit,
        price: 2,
      })),
    },
  };
  run(mixed, a, draft);
  for (const [actor, status] of [
    [a, "Pending approval"],
    [b, "Approved"],
    [a, "Issued"],
  ])
    run(mixed, actor, { type: "transition", id: draft.result, status });
  run(mixed, w, { type: "receive", id: draft.result, data: { q0: 2, q1: 5 } });
  assert.deepEqual(
    tracks.map((x) => x.onHand),
    [before[0] + 2, before[1] + 5],
  );
  assert.deepEqual(
    mixed.sync.included.map((l) => l.qty),
    [6, 3],
  );
  assert.deepEqual(mixed.sync.plan.purchasingOrders, [draft.result]);
  console.log(
    "Inventory, automatic requests, mixed receipts and order limits passed",
  );
  const planned = initial("demo"),
    m = planned.inventory[0];
  const forecast = m.summary.qty;
  assert.ok(forecast > 0);
  run(planned, p, { type: "scenario", delay: 2, uplift: 50 });
  assert.equal(m.summary.qty, forecast);
  run(planned, w, { ...issue, id: m.id });
  const balance = m.onHand;
  run(planned, p, { type: "plan", plan: structuredClone(planned.plan) });
  assert.equal(planned.sync.plan.materials[0].stock, balance);
  assert.equal(
    run(planned, p, {
      type: "inventory",
      id: m.id,
      data: { ...m, price: 2, auto: true },
    }).length,
    1,
  );
  assert.equal(
    run(planned, p, { type: "plan", plan: structuredClone(planned.plan) })
      .length,
    0,
  );
  assert.equal(planned.requests.filter((q) => q.automatic).length, 1);
  assert.equal(planned.sync.plan.materials[0].stock, balance);
  const action = db.demand[0];
  const cmd = (u, type, data = {}) => {
    const c = { type, ...data };
    apply(db, u, c);
    reconcile(db);
    return c.result;
  };
  const data = {
    supplier: action.supplier,
    category: "Test",
    requester: "User",
    due: action.date,
    lines: [{ item: action.name, qty: action.proposed, unit: "ea", price: 3 }],
  };
  const request = cmd(r, "document", {
    kind: "PR",
    data,
    demand: demandKey(action),
  });
  const transition = (u, id, status) => cmd(u, "transition", { id, status });
  assert.throws(() => transition(a, request, "Approved"));
  transition(b, request, "Rejected");
  cmd(r, "document", { id: request, kind: "PR", data });
  transition(b, request, "Approved");
  assert.throws(() => cmd(r, "document", { kind: "PO", data }));
  const make = () => cmd(a, "document", { kind: "PO", data, request });
  const id = make();
  assert.throws(() => transition(a, id, "Issued"));
  transition(a, id, "Pending approval");
  assert.throws(() => transition({ ...a, role: "Admin" }, id, "Approved"));
  transition(b, id, "Approved");
  transition(a, id, "Issued");
  assert.equal(db.sync.included.length, 1);
  const snapshot = structuredClone(db.sync);
  reconcile(db);
  assert.deepEqual(db.sync, snapshot);
  assert.throws(() => cmd(a, "receive", { id, data: { q0: 1 } }));
  const bill = cmd(f, "invoice", {
    data: {
      id: "SAMPLE",
      amount: action.proposed * 3,
      po: id,
      due: action.date,
    },
  });
  assert.throws(() => cmd(f, "pay", { id: "SAMPLE" }));
  cmd(w, "receive", { id, data: { q0: 1 } });
  const item = db.inventory.find((x) => x.id === action.id);
  assert.equal(
    item.onHand,
    db.plan.materials.find((x) => x.id === action.id).stock + 1,
  );
  assert.equal(item.summary.incoming, action.proposed - 1);
  assert.equal(db.sync.included[0].qty, action.proposed - 1);
  cmd(w, "receive", { id, data: { q0: action.proposed - 1 } });
  assert.equal(db.sync.included[0].qty, 0);
  assert.equal(item.summary.incoming, 0);
  assert.equal(db.movements.filter((m) => m.reference === id).length, 2);
  const old = structuredClone(db);
  delete old.inventory;
  delete old.movements;
  for (const doc of [...old.requests, ...old.orders])
    for (const line of doc.lines) delete line.sku;
  reconcile(old);
  reconcile(old);
  assert.equal(
    old.inventory.find((x) => x.id === action.id).onHand,
    item.onHand,
  );
  cmd(f, "pay", { id: "SAMPLE" });
  assert.equal(db.invoices[0].status, "Paid");
  cmd(p, "scenario", { uplift: 10, delay: 1 });
  const admin = { id: 7, role: "Admin", name: "Taylor" };
  const policy = (second, maximum) =>
    cmd(admin, "policy", { data: { second, maximum } });
  assert.throws(() => policy(-1, null));
  policy(100, 500);
  const create = (price, kind = "PO") =>
    cmd(a, "document", {
      kind,
      data: { ...data, lines: [{ item: "Test", unit: "ea", qty: 1, price }] },
    });
  const high = create(500.01);
  assert.throws(() => transition(a, high, "Pending approval"), /exceeds/);
  const edge = create(500);
  transition(a, edge, "Pending approval");
  transition(b, edge, "Approved");
  assert.equal(db.orders[0].status, "Pending approval");
  assert.throws(() => transition(b, edge, "Approved"), /different reviewer/);
  assert.throws(() => transition(a, edge, "Issued"));
  transition(admin, edge, "Approved");
  policy(null, 499);
  assert.throws(() => transition(a, edge, "Issued"), /exceeds/);
  transition(a, edge, "Draft");
  assert.deepEqual(db.orders[0].reviews, []);
  policy(100, 500);
  const at = create(100, "PR");
  policy(null, null);
  transition(b, at, "Approved");
  assert.equal(db.requests[0].status, "Requested");
  transition(admin, at, "Rejected");
  assert.equal(db.requests[0].status, "Rejected");
  policy(100, 500);
  const low = create(99.99, "PR");
  transition(b, low, "Approved");
  assert.equal(db.requests[0].status, "Approved");
  for (const type of [
    "inventory",
    "movement",
    "policy",
    "settings",
    "scenario",
    "document",
    "transition",
    "pay",
    "plan",
    "decision",
    "contract",
    "vendor",
    "receive",
    "quote",
    "invoice",
    "csv",
  ])
    assert.throws(
      () => cmd({ role: "Viewer" }, type, { id, status: "Issued" }),
      (e) => e.status === 403,
    );
  console.log(
    "Role, approval, receipt, payment and reconciliation checks passed",
  );
} else {
  const { api } = await import("./api.mjs");
  let cookie = "";
  async function call(path, v) {
    const req = Readable.from(v ? [Buffer.from(JSON.stringify(v))] : []);
    req.headers = {
      cookie,
      origin: "http://127.0.0.1:4320",
      host: "127.0.0.1:4320",
      "content-type": "application/json",
    };
    req.method = v ? "POST" : "GET";
    let code, body;
    const res = {
      setHeader(k, value) {
        if (k === "Set-Cookie") cookie = value.split(";")[0];
      },
      writeHead(n) {
        code = n;
      },
      end(s) {
        body = JSON.parse(s);
      },
    };
    await api(req, res, "/api/" + path);
    assert.equal(code, 200, body.error);
    return body;
  }
  const auth = { login: "admin", password: process.env.PASS };
  if (process.argv[2] === "create") {
    const st = await call("setup", { ...auth, mode: "empty", name: "Admin" });
    await call("change", {
      type: "vendor",
      data: {
        name: "Persistent Vendor",
        terms: "Net 30",
        category: "IT",
        email: "",
        contact: "",
        notes: "",
      },
      revision: st.revision,
      uid: st.user.id,
    });
  } else {
    const st = await call("login", auth);
    assert.equal(st.db.suppliers[0].name, "Persistent Vendor");
    assert.equal(st.revision, 2);
    assert.equal(st.db.history.length, 2);
    console.log("Accounts, records and activity survived a database restart");
  }
}
