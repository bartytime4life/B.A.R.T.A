// Lists of suppliers and items loaded from a spreadsheet: a file is taken in
// completely or not at all, and never changes a record that is already here.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lists, readList, template } from "./intake.mjs";
import { apply, initial } from "./workflow.mjs";

const buyer = { id: 2, name: "Pat", role: "Buyer" };
const load = (db, kind, csv, user = buyer) =>
  apply(db, user, { type: "importList", kind, csv });
const read = (kind, csv) => readList(kind, csv, initial("empty"));

test("both templates load as they are", () => {
  const db = initial("empty");
  assert.equal(
    load(db, "suppliers", template("suppliers")),
    "Imported suppliers · 1 added",
  );
  assert.equal(
    load(db, "items", template("items")),
    "Imported inventory items · 1 added",
  );
  const [x] = db.inventory;
  assert.equal(db.suppliers[0].email, "orders@example.com");
  assert.deepEqual(
    [
      x.id,
      x.supplier,
      x.price,
      x.onHand,
      x.point,
      x.target,
      x.multiple,
      x.lead,
    ],
    ["BOLT-M8", "Example Supply Co.", 0.35, 250, 100, 400, 50, 2],
  );
  assert.equal(x.auto, false);
  assert.equal(x.balances["MAIN/GENERAL"], 250);
  assert.equal(db.movements.filter((m) => m.sku === x.id).length, 1);
});

test("columns can be in any order, and blanks use defaults", () => {
  const { add, ignored } = read(
    "items",
    '\ufeffsupplier,Colour, sku ,NAME,Unit cost,On hand\r\nAcme,red,ab-1,"Bolt, long","$1,234.50","1,200"\r\n,,,,,\r\n',
  );
  assert.deepEqual(ignored, ["colour"]);
  assert.equal(add.length, 1);
  const { data } = add[0];
  assert.deepEqual(
    [data.id, data.name, data.price, data.onHand, data.unit, data.target],
    ["AB-1", "Bolt, long", 1234.5, 1200, "ea", 1],
  );
});

test("records already here are left unchanged", () => {
  const db = initial("empty");
  load(db, "suppliers", "Name,Category\nAcme Tools,Tools\n");
  const again = "Name,Category\nacme  tools,Other\nNew Co,Parts\n";
  assert.equal(
    load(db, "suppliers", again),
    "Imported suppliers · 1 added · 1 already here",
  );
  assert.deepEqual(
    db.suppliers.map((s) => [s.name, s.category]),
    [
      ["Acme Tools", "Tools"],
      ["New Co", "Parts"],
    ],
  );
  assert.throws(() => load(db, "suppliers", again), /nothing new/);
  // An item takes the saved spelling of its supplier.
  load(db, "items", "SKU,Name,Supplier\nA,Bolt,ACME TOOLS\n");
  assert.equal(db.inventory[0].supplier, "Acme Tools");
});

test("rows with mistakes are named and stop the import", () => {
  const { problems } = read(
    "items",
    [
      "SKU,Name,Supplier,On hand,Unit cost,Reorder point,Target stock,Tracking",
      "A,Bolt,Acme,1.5,,,,",
      "B,Bolt,Acme,,0.355,,,",
      "C,,Acme,,,,,",
      "D,Bolt,Acme,,,10,5,",
      "E,Bolt,Acme,,,,,Batch",
      "F,Bolt,Acme,-2,,,,",
      "G,Bolt,Acme,,,,,lot",
      "g,Bolt,Acme,,,,,",
    ].join("\n"),
  );
  assert.deepEqual(
    problems.map((p) => p.slice(0, 5)),
    ["Row 2", "Row 3", "Row 4", "Row 5", "Row 6", "Row 7", "Row 9"],
  );
  const db = initial("empty");
  const bad = "SKU,Name,Supplier,Bin\nA,Bolt,Acme,\nB,Nut,Acme,EAST/A1\n";
  assert.throws(() => load(db, "items", bad), /^Error: Row 3: .*bin/i);
});

test("a file that is not a usable list is refused", () => {
  assert.throws(() => read("suppliers", "Vendor\nAcme\n"), /Missing: Name/);
  assert.throws(() => read("suppliers", "Name,name\nA,B\n"), /Two columns/);
  assert.throws(() => read("suppliers", "PK\u0003\u0004"), /Excel workbook/);
  assert.throws(() => read("suppliers", "Name\nCaf\ufffd\n"), /UTF-8/);
  assert.throws(() => read("suppliers", ""), /Missing/);
  const many = "Name\n" + "x\n".repeat(2001);
  assert.throws(() => read("suppliers", many), /2000 rows/);
  assert.throws(
    () => load(initial("empty"), "other", ""),
    /Choose what to import/,
  );
  assert.ok(lists.suppliers && lists.items);
});

test("only people who may add these records can import them", () => {
  const as = (role, kind) =>
    load(initial("empty"), kind, template(kind), { ...buyer, role });
  for (const role of ["Viewer", "Receiver", "Requester"])
    for (const kind of ["suppliers", "items"])
      assert.throws(() => as(role, kind), { status: 403 });
  assert.throws(() => as("Planner", "suppliers"), { status: 403 });
  as("Planner", "items");
});
