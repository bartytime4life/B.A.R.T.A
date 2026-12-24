// The sample company must build on any day, look like a normal workspace to every part
// of the app, and stay away from real records.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { budgetReport } from "./budgets.mjs";
import { open } from "./model.mjs";
import { people, sample } from "./sample.mjs";

const count = (list, status) => list.filter((x) => x.status === status).length;

test("the sample has something for every role on any day", () => {
  // A weekday, a weekend, a leap day, the turn of a quarter and the turn of a year.
  for (const when of [
    "2026-12-23T15:00:00",
    "2027-05-16T23:59:00",
    "2028-02-29T00:01:00",
    "2027-07-01T09:00:00",
    "2028-01-01T12:00:00",
  ]) {
    const now = Date.parse(when);
    const { db, log, feeds } = sample(now);
    const today = when.slice(0, 10);
    assert.equal(count(db.orders, "Pending approval"), 3, when);
    assert.equal(count(db.orders, "Approved"), 1, when);
    assert.equal(count(db.orders, "Draft"), 1, when);
    assert.equal(count(db.orders, "Partial"), 1, when);
    assert.ok(
      db.orders.some((o) => open(o) && o.due < today),
      when,
    );
    assert.ok(count(db.requests, "Requested"), when);
    assert.equal(count(db.requests, "Sourcing"), 1, when);
    assert.ok(count(db.quality, "Pending inspection"), when);
    assert.ok(count(db.quality, "Awaiting credit"), when);
    assert.ok(
      db.tower.cases.some((c) => c.severity === "Critical"),
      when,
    );
    assert.equal(db.prediction.runs[0].status, "Pending", when);
    // Nothing is over budget, and nothing has happened yet that is still to come.
    for (const { free } of budgetReport(db).balances)
      assert.ok(free >= 0, when);
    assert.ok(
      db.orders.every((o) => o.date <= today),
      when,
    );
    assert.ok(
      db.receipts.every((r) => r.date <= today),
      when,
    );
    assert.ok(
      log.every((e) => Date.parse(e.stamp) <= now),
      when,
    );
    assert.ok(feeds.ledger.vendor_invoice.length > 40, when);
    // The clock is put back.
    assert.ok(Math.abs(Date.now() - new Date()) < 1000);
  }
});

test("the sample opens beside the app with its own folder and accounts", async () => {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  await once(probe, "close");
  const server = spawn(process.execPath, ["demo.mjs"], {
    cwd: fileURLToPath(new URL(".", import.meta.url)),
    env: {
      ...process.env,
      DEMO_PORT: port,
      // A real installation's settings must not reach the sample.
      PORT: "1",
      PURCHASING_DB: "/no/such/place/purchasing.sqlite",
      PURCHASING_DATA_ROOT: "/no/such/place",
      SUPPLIER_WEBHOOK_URL: "https://hooks.example.com/",
    },
  });
  const ended = once(server, "exit");
  try {
    let text = "";
    server.stderr.on("data", (d) => (text += d));
    for await (const d of server.stdout) if ((text += d).includes(port)) break;
    const base = "http://127.0.0.1:" + port;
    assert.match(text, new RegExp(base));
    const get = async (path, cookie = "") => {
      const r = await fetch(base + "/api/" + path, { headers: { cookie } });
      return r.json();
    };
    const { tour, setup } = await get("session");
    assert.equal(setup, false);
    assert.equal(tour.people.length, people.length);
    let folder;
    for (const { login, role } of tour.people) {
      const r = await fetch(base + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: base },
        body: JSON.stringify({ login, password: tour.password }),
      });
      assert.equal(r.status, 200, login);
      const cookie = r.headers.getSetCookie()[0].split(";")[0];
      // The browser would send this one to the real app too, and sign you out there.
      assert.doesNotMatch(cookie, /^pm_session=/);
      const state = await get("state", cookie);
      assert.equal(state.user.role, role);
      if (role === "Supplier") {
        assert.equal(state.db.supplier, "Tallgrass Fabrication");
        continue;
      }
      if (role !== "Admin") continue;
      // Every file from the other apps is read, and this app's own are written.
      assert.deepEqual(
        state.apps.filter((a) => a.shared).map((a) => a.app),
        ["desk", "shipping", "ledger"],
      );
      assert.ok(state.apps.every((a) => !a.error && !a.url));
      assert.equal(state.needs.rows.length, 4);
      assert.equal(state.arrivals.rows.length, 2);
      assert.equal(state.returns.rows.length, 1);
      assert.ok(state.bills.rows.length > 40);
      assert.equal(state.shared.held, 0);
      assert.equal(state.backup.error, undefined);
      folder = state.shared.folder.replace(/[\\/]outbox.*/, "");
      assert.match(folder, /purchasing-sample-/);
      assert.ok(existsSync(folder));
    }
    server.kill();
    await ended;
    // Windows ends a program at once, so there it can't tidy up after itself.
    if (process.platform !== "win32") assert.ok(!existsSync(folder));
  } finally {
    server.kill();
  }
});
