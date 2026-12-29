// Takes in the supplier and item lists that the Switch to B.A.R.T.A guide checked, and can
// take an import back. The lists are read by the same rules as a list imported by hand.
// The browser uses planSwitch to show what would happen, and the server works it out again.
import { readList } from "./intake.mjs";

// What a later import may bring up to date. A stock count is never one of them: goods may
// have moved here since, so a difference is only shown.
const fields = {
  suppliers: ["category", "email", "terms", "contact", "notes"],
  items: ["name", "supplier", "price", "point", "target", "lead"],
};
// Settings a later import leaves alone. If one was changed here, undo keeps the item.
const settings = ["unit", "safety", "multiple", "inspection", "site", "defaultBin", "nonProduction", "tracking", "rotation", "barcode"];
const words = {
  category: "category",
  email: "email",
  terms: "payment terms",
  contact: "contact",
  notes: "notes",
  name: "name",
  supplier: "supplier",
  price: "unit cost",
  point: "reorder point",
  target: "target stock",
  lead: "lead time",
};
const plain = (s) =>
  String(s ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
const pick = (record, names) =>
  Object.fromEntries(names.map((f) => [f, record[f] ?? ""]));
const alike = (f, a, b) =>
  f === "supplier" ? plain(a) === plain(b) : (a ?? "") === (b ?? "");
const stock = (db, id) => db.inventory.find((x) => x.id === id);
const supplierNamed = (db, name) =>
  db.suppliers.find((s) => plain(s.name) === plain(name));
const record = (db, kind, key) =>
  kind === "suppliers" ? supplierNamed(db, key) : stock(db, key);
const refuse = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};

export const lastSwitch = (db) => db.switches?.findLast((s) => !s.undone);

// What earlier imports last set, by record.
function brought(db) {
  const known = { suppliers: new Map(), items: new Map() };
  for (const s of db.switches ?? []) {
    if (s.undone) continue;
    for (const { kind, key, now } of [...s.added, ...s.changed])
      known[kind].set(plain(key), { ...known[kind].get(plain(key)), ...now });
  }
  return known;
}

export function planSwitch(db, { suppliers, items }) {
  const before = brought(db);
  const plan = {
    suppliers: { add: [], change: [], same: 0 },
    items: { add: [], change: [], same: 0 },
    kept: [],
    stock: [],
    problems: [],
  };
  for (const [kind, text] of Object.entries({ suppliers, items })) {
    if (text == null) continue;
    const list = readList(kind, text, db);
    const part = plan[kind];
    plan.problems.push(
      ...list.problems.map((p) => (kind === "items" ? "Items" : "Suppliers") + ", " + p),
    );
    part.add = list.add.map((a) => a.data);
    for (const { data, given } of list.same) {
      const key = kind === "suppliers" ? data.name : data.id;
      const here = record(db, kind, key),
        old = before[kind].get(plain(key));
      const now = {};
      let kept = false;
      for (const f of fields[kind]) {
        // A blank says nothing, and a record typed in here belongs to this app.
        if (!old || !given.includes(f) || !(f in old)) continue;
        if (alike(f, data[f], old[f]) || alike(f, data[f], here[f])) continue;
        if (alike(f, here[f], old[f])) now[f] = data[f];
        else kept = true;
      }
      if (kept) plan.kept.push(here.name);
      if (Object.keys(now).length)
        part.change.push({ kind, key: here.id && kind === "items" ? here.id : here.name, name: here.name, was: pick(here, Object.keys(now)), now });
      else part.same++;
      if (kind === "items" && given.includes("onHand") && data.onHand !== here.onHand)
        plan.stock.push({ id: here.id, name: here.name, file: data.onHand, here: here.onHand });
    }
  }
  // An item can name a supplier that isn't on the list. Adding it here means undo removes it too.
  const names = new Set(plan.suppliers.add.map((s) => plain(s.name)));
  for (const { supplier } of [...plan.items.add, ...plan.items.change.map((c) => c.now)])
    if (supplier && !names.has(plain(supplier)) && !supplierNamed(db, supplier)) {
      names.add(plain(supplier));
      plan.suppliers.add.push({ name: supplier, category: "General", email: "", terms: "Net 30", contact: "", notes: "" });
    }
  return plan;
}

export const changeText = ({ name, was, now }) =>
  name +
  ": " +
  Object.keys(now)
    .map((f) => words[f] + " " + (was[f] === "" ? "blank" : was[f]) + " becomes " + now[f])
    .join(", ");

// save runs one of the app's own changes, so every record passes its usual checks.
export function switchImport(db, user, c, save) {
  if (![c.suppliers, c.items].some((t) => typeof t === "string"))
    refuse("There is nothing to import.");
  let plan;
  try {
    plan = planSwitch(db, c);
  } catch (e) {
    refuse(e.message);
  }
  if (plan.problems.length) refuse(plan.problems[0]);
  const added = [],
    changed = [];
  const named = (name, work) => {
    try {
      work();
    } catch (e) {
      e.message = name + ": " + e.message;
      throw e;
    }
  };
  for (const data of plan.suppliers.add)
    named(data.name, () => {
      save({ type: "vendor", data });
      added.push({ kind: "suppliers", key: data.name.trim(), now: pick(supplierNamed(db, data.name), fields.suppliers) });
    });
  for (const data of plan.items.add)
    named(data.id, () => {
      save({ type: "inventory", data });
      added.push({ kind: "items", key: data.id, now: pick(stock(db, data.id), fields.items), rest: pick(stock(db, data.id), settings) });
    });
  for (const { key, name, was, now } of plan.suppliers.change)
    named(name, () => {
      save({ type: "vendor", id: name, data: { ...supplierFields(supplierNamed(db, name)), ...now } });
      changed.push({ kind: "suppliers", key, was, now });
    });
  for (const { key, name, was, now } of plan.items.change)
    named(name, () => {
      const x = stock(db, key);
      const target = now.target ?? x.target,
        point = now.point ?? x.point;
      if (target <= point) {
        was.target = x.target;
        now.target = point + 1;
      }
      save({ type: "inventory", id: key, data: { ...x, ...now } });
      changed.push({ kind: "items", key, was, now });
    });
  const count = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  if (!added.length && !changed.length) return "Everything in these files is already here";
  (db.switches ??= []).push({
    id: "SW-" + (db.switches.length + 1),
    source: String(c.source ?? "").trim().slice(0, 60) || "your files",
    time: new Date().toISOString(),
    by: user.name,
    added,
    changed,
  });
  return (
    "Imported from " +
    db.switches.at(-1).source +
    " · " +
    count(plan.suppliers.add.length, "supplier") +
    " and " +
    count(plan.items.add.length, "item") +
    " added" +
    (changed.length ? " · " + changed.length + " updated" : "")
  );
}
const supplierFields = (s) => pick(s, ["name", ...fields.suppliers]);

// Whether anything else in the workspace names this supplier.
function mentioned(value, name) {
  if (typeof value === "string") return value === name;
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([k, v]) => k === name || mentioned(v, name));
}

// Takes back the newest import. Records used or corrected since are left alone and named.
// accounts are the suppliers that have a portal sign-in.
export function switchUndo(db, c, save, accounts = []) {
  const last = lastSwitch(db);
  if (!last || last.id !== c.id) refuse("There is no import to undo.", 409);
  const kept = [];
  let removed = 0;
  const same = (here, now) => Object.keys(now).every((f) => alike(f, here[f], now[f]));
  for (const { kind, key, was, now } of last.changed) {
    const here = record(db, kind, key);
    if (!here) continue;
    const back = Object.fromEntries(Object.entries(was).filter(([f]) => alike(f, here[f], now[f])));
    if (Object.keys(back).length < Object.keys(was).length) kept.push(here.name);
    try {
      save(
        kind === "suppliers"
          ? { type: "vendor", id: here.name, data: { ...supplierFields(here), ...back } }
          : { type: "inventory", id: here.id, data: { ...here, ...back } },
      );
    } catch {
      kept.push(here.name);
    }
  }
  for (const { key, now, rest } of last.added.filter((a) => a.kind === "items")) {
    const here = stock(db, key);
    if (!here) continue;
    try {
      if (here.auto || !same(here, { ...now, ...rest })) throw Error();
      save({ type: "removeItem", id: key });
      removed++;
    } catch {
      kept.push(key);
    }
  }
  const { suppliers, switches, ...rest } = db;
  for (const { key, now } of last.added.filter((a) => a.kind === "suppliers")) {
    const here = supplierNamed(db, key);
    if (!here) continue;
    const { id, name, category, terms, email, contact, notes, ...more } = here;
    if (same(here, now) && !Object.keys(more).length && !accounts.includes(name) && !mentioned(rest, name)) {
      db.suppliers = db.suppliers.filter((s) => s !== here);
      removed++;
    } else kept.push(name);
  }
  last.undone = new Date().toISOString();
  const left = [...new Set(kept)];
  return (
    "Import undone · " +
    removed +
    " removed" +
    (left.length ? " · Used or changed since, so kept: " + left.slice(0, 5).join(", ") + (left.length > 5 ? " and " + (left.length - 5) + " more" : "") : "")
  );
}
