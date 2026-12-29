// Lists from the Switch to B.A.R.T.A guide: a second import copies nothing, changes made
// here are kept, and undo leaves everything as it was.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { dailyBackup, importBackup } from "./snapshot.mjs";
import { lastSwitch, planSwitch } from "./switching.mjs";
import { apply, initial } from "./workflow.mjs";

const buyer = { id: 2, name: "Pat", role: "Buyer" };
const suppliers =
  "Name,Category,Email,Payment terms\nKeystone Hardware,Parts,k@example.com,Net 30\nOak Yard,Wood,,\n";
const items =
  "SKU,Name,Supplier,Unit cost,On hand\nHINGE,Brass hinge,keystone hardware,4.20,40\n000417,Oak panel,Oak Yard,31.50,12\nGLUE,Wood glue,New Glue Co,6,0\n";
const bring = (db, lists = { suppliers, items }, user = buyer) =>
  apply(db, user, { type: "switchImport", source: "Old Books", ...lists });
const undo = (db, accounts) =>
  apply(db, buyer, { type: "switchUndo", id: lastSwitch(db)?.id, accounts });
const state = ({ switches, ...db }) => structuredClone(db);

test("an import adds suppliers, items and stock, and undo leaves everything as before", () => {
  const db = initial("empty");
  apply(db, buyer, {
    type: "vendor",
    data: { name: "Already Here", category: "General", terms: "Net 15", email: "", contact: "", notes: "" },
  });
  const before = state(db);
  assert.equal(bring(db), "Imported from Old Books · 3 suppliers and 3 items added");
  assert.deepEqual(
    db.inventory.map((x) => [x.id, x.supplier, x.price, x.onHand, x.auto]),
    [
      ["HINGE", "Keystone Hardware", 4.2, 40, false],
      ["000417", "Oak Yard", 31.5, 12, false],
      ["GLUE", "New Glue Co", 6, 0, false],
    ],
  );
  assert.equal(undo(db), "Import undone · 6 removed");
  assert.deepEqual(state(db), before);
  assert.throws(() => undo(db), /no import to undo/);
});

test("the same files again add nothing and never move stock", () => {
  const db = initial("empty");
  bring(db);
  db.inventory[0].onHand = 38;
  const before = structuredClone(db);
  assert.equal(bring(db), "Everything in these files is already here");
  assert.deepEqual(db, before);
  assert.deepEqual(planSwitch(db, { suppliers, items }).stock, [
    { id: "HINGE", name: "Brass hinge", file: 40, here: 38 },
  ]);
});

test("late changes come over, except where this app has its own correction", () => {
  const db = initial("empty");
  bring(db);
  db.suppliers[0].email = "mine@example.com";
  const later = {
    suppliers: suppliers.replace("k@example.com", "theirs@example.com").replace("Oak Yard,Wood,,", "Oak Yard,Wood,oak@example.com,"),
    items: items.replace("4.20", "4.60") + "SCREW,Screw,Oak Yard,0.05,900\n",
  };
  assert.deepEqual(planSwitch(db, later).kept, ["Keystone Hardware"]);
  assert.equal(bring(db, later), "Imported from Old Books · 0 suppliers and 1 item added · 2 updated");
  assert.equal(db.suppliers[0].email, "mine@example.com");
  assert.deepEqual([db.suppliers[1].email, db.inventory[0].price, db.inventory[0].onHand], ["oak@example.com", 4.6, 40]);
  undo(db);
  assert.deepEqual([db.suppliers[1].email, db.inventory[0].price, db.inventory.length], ["", 4.2, 3]);
  undo(db);
  assert.deepEqual([db.suppliers.map((s) => s.name), db.inventory], [["Keystone Hardware"], []]);
});

test("records typed in here are never changed by an import", () => {
  const db = initial("empty");
  apply(db, buyer, {
    type: "vendor",
    data: { name: "Oak Yard", category: "General", terms: "Net 15", email: "own@example.com", contact: "", notes: "" },
  });
  const own = structuredClone(db.suppliers[0]);
  bring(db);
  assert.deepEqual(db.suppliers[0], own);
  undo(db);
  assert.deepEqual(db.suppliers, [own]);
});

test("undo keeps what has been used and says so", () => {
  const db = initial("empty");
  bring(db);
  apply(db, { ...buyer, role: "Admin" }, {
    type: "movement",
    id: "HINGE",
    data: { kind: "Issue", qty: 1, reason: "Damaged" },
  });
  const said = undo(db, ["Oak Yard"]);
  assert.match(said, /kept: HINGE, Keystone Hardware, Oak Yard$/);
  assert.deepEqual(db.inventory.map((x) => x.id), ["HINGE"]);
});

test("only a Buyer or an Admin can import or undo", () => {
  for (const role of ["Requester", "Approver", "Receiver", "Finance", "Planner", "Viewer"]) {
    const db = initial("empty");
    assert.throws(() => bring(db, undefined, { ...buyer, role }), { status: 403 });
    assert.throws(() => apply(db, { ...buyer, role }, { type: "switchUndo" }), { status: 403 });
    assert.deepEqual(db, initial("empty"));
  }
});

test("a list with a problem stops the whole import", () => {
  const db = initial("empty");
  assert.throws(() => bring(db, { suppliers, items: items + "BAD,Bad,Oak Yard,1,-4\n" }), /Items, Row 5: On hand must be/);
});

test("the copy before an import is separate from the daily copies", () => {
  const dir = mkdtempSync(join(tmpdir(), "purchasing-switch-"));
  try {
    const file = join(dir, "purchasing.sqlite");
    const sql = new DatabaseSync(file);
    sql.exec("CREATE TABLE sessions(token TEXT)");
    sql.close();
    for (let i = 0; i < 7; i++) importBackup(file);
    dailyBackup(file, "2027-01-02");
    const files = readdirSync(join(dir, "backups"));
    assert.equal(files.filter((f) => f.includes(".before-import-")).length, 5);
    assert.ok(files.includes("purchasing.sqlite.2027-01-02.sqlite"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("same-millisecond imports retain the five newest distinct session-free copies", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2027, 0, 2) });
  const dir = mkdtempSync(join(tmpdir(), "purchasing-clock-"));
  const file = join(dir, "purchasing.sqlite");
  const sql = new DatabaseSync(file);
  // Cleanups run in the order they are added, and Windows won't remove a folder that holds an open database.
  t.after(() => {
    sql.close();
    rmSync(dir, { recursive: true, force: true });
  });
  sql.exec("CREATE TABLE sessions(token TEXT); INSERT INTO sessions VALUES ('fictional'); CREATE TABLE example(n INTEGER)");
  const paths = [];
  for (let n = 1; n <= 9; n++) {
    sql.prepare("INSERT INTO example VALUES (?)").run(n);
    paths.push(importBackup(file));
  }
  assert.equal(new Set(paths).size, 9);
  assert.equal(readdirSync(join(dir, "backups")).length, 5);
  for (const [i, path] of paths.slice(-5).entries()) {
    const copy = new DatabaseSync(path, { readOnly: true });
    try {
      assert.equal(copy.prepare("SELECT max(n) AS n FROM example").get().n, i + 5);
      assert.equal(copy.prepare("SELECT count(*) AS n FROM sessions").get().n, 0);
    } finally {
      copy.close();
    }
  }
});

test("the practice copy opens empty, beside the sample and the real app", async () => {
  const child = spawn(process.execPath, ["demo.mjs", "--practice"], {
    cwd: import.meta.dirname,
    env: { ...process.env, DEMO_PORT: "4329", CENTRAL_BACKUP_ON_START: "0" },
    stdio: "ignore",
  });
  const at = "http://127.0.0.1:4329";
  try {
    let there;
    for (let i = 0; i < 80 && !there; i++) {
      await new Promise((r) => setTimeout(r, 100));
      there = await fetch(at + "/api/session").then((r) => r.json()).catch(() => null);
    }
    assert.equal(there.tour.practice, true);
    const post = (path, body, cookie = "") =>
      fetch(at + "/api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: at, cookie },
        body: JSON.stringify(body),
      });
    const signed = await post("login", { login: "practice", password: there.tour.password });
    const cookie = signed.headers.get("set-cookie").split(";")[0];
    const { db, revision, user } = await signed.json();
    assert.deepEqual([db.company, db.suppliers, db.inventory], ["Practice copy", [], []]);
    const base = { uid: user.id, revision };
    const done = await (await post("change", { ...base, type: "switchImport", source: "Old Books", suppliers, items }, cookie)).json();
    assert.match(done.message, /3 suppliers and 3 items added/);
    assert.equal(done.db.demo, false);
    const back = await (await post("change", { uid: user.id, revision: done.revision, type: "switchUndo", id: "SW-1" }, cookie)).json();
    assert.equal(back.message, "Import undone · 6 removed");
    assert.deepEqual([back.db.suppliers, back.db.inventory, back.db.movements], [[], [], []]);
  } finally {
    child.kill();
  }
});

test("undo keeps an item whose other settings were changed here", () => {
  for (const change of [{ inspection: true }, { safety: 3, point: 4, target: 9 }, { multiple: 5 }, { barcode: "B-1" }, { nonProduction: true }]) {
    const db = initial("empty");
    bring(db);
    const glue = db.inventory.find((x) => x.id === "GLUE");
    apply(db, buyer, { type: "inventory", id: "GLUE", data: { ...glue, ...change } });
    assert.match(undo(db), /kept: GLUE/, JSON.stringify(change));
    assert.deepEqual(db.inventory.map((x) => x.id), ["GLUE"]);
  }
});
