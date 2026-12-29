// Loads a list of suppliers or inventory items from a spreadsheet saved as CSV.
// The browser uses this to show what a file holds, and the server reads it again.
import { csvRows } from "./model.mjs";

const limit = 2000;
const number = (whole) => (text, name) => {
  const n = Number(text.replace(/^\$/, "").replace(/,(?=\d{3}(\D|$))/g, ""));
  if (!Number.isFinite(n) || n < 0 || (whole && !Number.isSafeInteger(n)))
    throw Error(
      name +
        " must be a " +
        (whole ? "whole number" : "number") +
        ", 0 or more.",
    );
  return n;
};
const money = (text, name) => {
  const n = number(false)(text, name);
  if (+n.toFixed(2) !== n)
    throw Error(name + " can have up to two decimal places.");
  return n;
};
const oneOf = (list) => (text, name) => {
  const found = list.find((v) => v.toLowerCase() === text.toLowerCase());
  if (!found) throw Error(name + " must be " + list.join(", ") + ".");
  return found;
};
// Title, field, value when blank (none means required), how to read it, example.
export const lists = {
  suppliers: {
    title: "suppliers",
    page: "Suppliers",
    columns: [
      ["Name", "name", undefined, null, "Example Supply Co."],
      ["Category", "category", "General", null, "Parts"],
      ["Email", "email", "", null, "orders@example.com"],
      ["Payment terms", "terms", "Net 30", null, "Net 30"],
      ["Contact", "contact", "", null, "555-0100"],
      ["Notes", "notes", "", null, ""],
    ],
  },
  items: {
    title: "inventory items",
    page: "Inventory",
    columns: [
      ["SKU", "id", undefined, (v) => v.toUpperCase(), "BOLT-M8"],
      ["Name", "name", undefined, null, "M8 bolt"],
      ["Supplier", "supplier", undefined, null, "Example Supply Co."],
      ["Unit", "unit", "ea", null, "ea"],
      ["Unit cost", "price", 0, money, "0.35"],
      ["On hand", "onHand", 0, number(true), "250"],
      ["Bin", "defaultBin", "MAIN/GENERAL", (v) => v.toUpperCase(), ""],
      ["Reorder point", "point", 0, number(true), "100"],
      ["Target stock", "target", null, number(true), "400"],
      ["Safety stock", "safety", 0, number(true), "50"],
      ["Order multiple", "multiple", 1, number(true), "50"],
      ["Lead time in weeks", "lead", 0, number(true), "2"],
      ["Barcode", "barcode", "", null, ""],
      [
        "Tracking",
        "tracking",
        "Quantity",
        oneOf(["Quantity", "Lot", "Serial", "Lot + serial"]),
        "Quantity",
      ],
    ],
  },
};
const plain = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();

export const template = (kind) =>
  [0, 4]
    .map((n) => lists[kind].columns.map((c) => c[n]).join(",") + "\r\n")
    .join("");

// What the file would add. Records already here are never changed, so the same
// file can be loaded twice.
export function readList(kind, text, db) {
  const { columns } = lists[kind];
  if (typeof text !== "string") throw Error("Choose a CSV file.");
  if (text.startsWith("PK"))
    throw Error("This is an Excel workbook. Save it as CSV UTF-8 first.");
  if (text.includes("\ufffd"))
    throw Error("Some letters can't be read. Save the file as CSV UTF-8.");
  const rows = csvRows(text.replace(/^\ufeff/, ""));
  const head = (rows.shift() || []).map(plain);
  const at = columns.map((c) => head.indexOf(plain(c[0])));
  const missing = columns.filter((c, i) => c[2] === undefined && at[i] < 0);
  if (missing.length)
    throw Error(
      "The first row must name the columns. Missing: " +
        missing.map((c) => c[0]).join(", ") +
        ".",
    );
  const twice = columns.find((c) => head.filter((h) => h === plain(c[0]))[1]);
  if (twice) throw Error("Two columns are called " + twice[0] + ".");
  if (rows.length > limit)
    throw Error("Load up to " + limit + " rows at a time.");
  const [key, held] =
    kind === "suppliers"
      ? [(r) => plain(r.name), db.suppliers.map((s) => plain(s.name))]
      : [(r) => r.id, db.inventory.map((x) => x.id)];
  const here = new Set(held),
    seen = new Map(),
    result = {
      add: [],
      same: [],
      known: 0,
      problems: [],
      ignored: head.filter((h) => h && !columns.some((c) => plain(c[0]) === h)),
    };
  rows.forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    const row = i + 2;
    try {
      const data = {};
      columns.forEach(([name, field, blank, read], n) => {
        const value = (cells[at[n]] ?? "").trim();
        if (!value && blank === undefined) throw Error(name + " is empty.");
        data[field] = !value ? blank : read ? read(value, name) : value;
      });
      if (kind === "items") {
        data.target ??= data.point + 1;
        data.auto = false;
        if (data.point < data.safety || data.target <= data.point)
          throw Error(
            "Reorder point must cover the safety stock, and target stock must be above it.",
          );
      }
      const id = key(data);
      if (seen.has(id))
        throw Error("This is the same record as row " + seen.get(id) + ".");
      seen.set(id, row);
      if (here.has(id)) {
        result.known++;
        const given = columns.filter((c, n) => (cells[at[n]] ?? "").trim());
        result.same.push({ row, data, given: given.map((c) => c[1]) });
      } else result.add.push({ row, data });
    } catch (e) {
      result.problems.push("Row " + row + ": " + e.message);
    }
  });
  return result;
}
