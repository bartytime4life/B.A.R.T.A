// The sample dock is what people see first, so it has to pass the app's own rules.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createDemo, password, serve } from "../demo.mjs";

test("the sample dock is accepted whole and shows every stage", () => {
  const demo = createDemo();
  try {
    const user = demo.store.who(demo.token);
    const state = () => demo.store.state(user);
    const s = state();
    assert.deepEqual(
      [...s.problems, ...s.shipping.problems, ...s.checkNotes],
      [],
    );
    assert.equal(s.setup, null);
    assert.equal(s.sharing, null);
    // The name in the header is what says the records are made up.
    assert.match(s.site, /sample data/);
    const found = (list) => [...new Set(list)].sort();
    assert.deepEqual(found(s.arrivals.map((a) => a.progress)), [
      "counted",
      "posted",
      "waiting",
    ]);
    assert.deepEqual(found(s.shipping.shipments.map((x) => x.status)), [
      "delivered",
      "packed",
      "shipped",
    ]);
    assert.deepEqual(s.checks.map((c) => [c.code, !!c.closed]).sort(), [
      ["R15", false],
      ["R16", false],
      ["R18", true],
    ]);
    assert.ok(s.shipping.shipments.some((x) => x.label?.tracking));

    // What a visitor saves is posted and counted, and the rest is left alone.
    const waiting = s.arrivals.filter((a) => a.progress === "waiting").length;
    const { id } = demo.store.act(user, "arrival", {
      key: randomUUID(),
      order: "PO-4002",
      date: s.today,
      lines: [{ po_line: 1, qty: 12 }],
    });
    const sale = s.shipping.sales.find((g) => g.reference === "PO 5514");
    const sent = demo.store.act(user, "shipment", {
      key: randomUUID(),
      sale: sale.id,
      ship_to: sale.ship_to,
      sent: true,
      date: s.today,
      lines: [{ demand_signal: sale.lines[0].demand_signal, qty: 2 }],
    });
    demo.catchUp();
    const after = state();
    assert.equal(after.arrivals.find((a) => a.id === id).progress, "posted");
    assert.equal(
      after.arrivals.filter((a) => a.progress === "waiting").length,
      waiting,
    );
    assert.ok(!after.orders.some((o) => o.id === "PO-4002"));
    assert.ok(after.shipping.shipments.find((x) => x.id === sent.id).counted);
    assert.deepEqual([...after.problems, ...after.shipping.problems], []);
  } finally {
    demo.close();
  }
  assert.equal(existsSync(demo.root), false);
});

test("the sample opens signed in, and signing out shows the sign-in page", async () => {
  const demo = createDemo();
  const server = serve(demo).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = "http://127.0.0.1:" + server.address().port;
    const post = (path, body) =>
      fetch(url + path, {
        method: "POST",
        headers: { origin: url, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const session = async () => (await fetch(url + "/api/session")).json();
    assert.deepEqual(await session(), { first: false, signedIn: true });
    assert.equal((await post("/api/sign-out", {})).status, 200);
    assert.deepEqual(await session(), { first: false, signedIn: false });
    const signedIn = await post("/api/sign-in", { login: "lee", password });
    assert.equal(signedIn.status, 200);
    assert.match(signedIn.headers.get("set-cookie"), /HttpOnly/);
    const help = await fetch(url + "/help");
    assert.equal(help.status, 200);
    assert.match(await help.text(), /What the labels mean/);
  } finally {
    server.close();
    demo.close();
  }
});

test("the spreadsheet example agrees with the sample dock", () => {
  const demo = createDemo();
  const out = mkdtempSync(join(tmpdir(), "spreadsheets-"));
  try {
    const script = new URL(
      "../docs/examples/to-spreadsheet.mjs",
      import.meta.url,
    );
    const said = execFileSync(
      process.execPath,
      [fileURLToPath(script), demo.root, out],
      { encoding: "utf8" },
    );
    const { arrivals, shipping } = demo.store.state(demo.store.who(demo.token));
    const lines = (list) => list.flatMap((x) => x.lines);
    const units = (list) => lines(list).reduce((n, l) => n + l.qty, 0);
    const left = shipping.shipments.filter((s) =>
      ["shipped", "delivered"].includes(s.status),
    );
    assert.deepEqual(/Total +(\d+) +(\d+)/.exec(said).slice(1).map(Number), [
      units(arrivals.filter((a) => a.status === "recorded")),
      units(left),
    ]);
    const rows = (name) =>
      readFileSync(join(out, name), "utf8").trimEnd().split("\r\n");
    assert.equal(rows("arrivals.csv").length, 1 + lines(arrivals).length);
    // Addresses have line breaks of their own, so only the ends of rows are counted.
    assert.equal(
      rows("shipments.csv").length,
      1 + lines(shipping.shipments).length,
    );
    assert.match(rows("arrivals.csv")[0], /^\uFEFF"Arrival","Date",/);
  } finally {
    demo.close();
    rmSync(out, { recursive: true, force: true });
  }
});
