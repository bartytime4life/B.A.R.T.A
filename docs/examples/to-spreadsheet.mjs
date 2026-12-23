// Turns the arrivals and shipments in the shared folder into two spreadsheets, and
// adds up the units for each day. It only reads the shared folder.
//
//   node docs/examples/to-spreadsheet.mjs <shared folder> <folder for the spreadsheets>
import { hash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [root, out] = process.argv.slice(2);
if (!root || !out) {
  console.error(
    "Name the shared folder, and a folder for the spreadsheets. For example: C:\\BusinessData C:\\Reports",
  );
  process.exit(1);
}

// The newest version of each record. Only files on the list count, and only unchanged.
const folder = join(root, "outbox", "shipping");
const newest = { arrival: new Map(), shipment: new Map() };
const { files } = JSON.parse(
  readFileSync(join(folder, "manifest.json"), "utf8"),
);
for (const { name, sha256 } of files) {
  const content = readFileSync(join(folder, name));
  if (hash("sha256", content) !== sha256)
    throw Error(`${name} was changed after it was written.`);
  for (const line of content.toString("utf8").trimEnd().split("\n")) {
    const { type, id, rev, record } = JSON.parse(line);
    const known = newest[type];
    if (known && !(known.get(id)?.rev > rev)) known.set(id, { rev, record });
  }
}
const list = (type) => [...newest[type].values()].map((v) => v.record);

// Quotes a value, and keeps a spreadsheet from running text as a formula.
const cell = (value) => {
  const text = [value ?? ""].flat().join(" ");
  const safe = /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  return `"${safe.replaceAll('"', '""')}"`;
};
function save(name, columns, rows) {
  const table = [Object.keys(columns)];
  for (const [record, line] of rows)
    table.push(Object.values(columns).map((read) => read(record, line)));
  // The first character tells Excel that the file is UTF-8.
  const text =
    "\uFEFF" + table.map((row) => row.map(cell).join(",") + "\r\n").join("");
  writeFileSync(join(out, name), text);
  console.log(`${join(out, name)}: ${rows.length} rows`);
}
mkdirSync(out, { recursive: true });
const byLine = (records) => records.flatMap((r) => r.lines.map((l) => [r, l]));

const arrivals = list("arrival");
const shipments = list("shipment");
save(
  "arrivals.csv",
  {
    Arrival: (a) => a.id,
    Date: (a) => a.arrived_date,
    Status: (a) => a.status,
    Kind: (a) => a.kind,
    "Purchase order": (a) => a.purchase_order,
    "Came back from": (a) => a.shipment,
    Carrier: (a) => a.carrier,
    Tracking: (a) => a.tracking,
    Item: (_, l) => l.item,
    Arrived: (_, l) => l.qty,
    Damaged: (_, l) => l.damaged_qty,
    Lot: (_, l) => l.lot,
    "Serial numbers": (_, l) => l.serials,
  },
  byLine(arrivals),
);
save(
  "shipments.csv",
  {
    Shipment: (s) => s.id,
    Date: (s) => s.shipped_date,
    Status: (s) => s.status,
    Kind: (s) => s.kind,
    Customer: (s) => s.customer,
    Vendor: (s) => s.vendor,
    "Ship to": (s) => s.ship_to,
    Carrier: (s) => s.carrier,
    Tracking: (s) => s.tracking,
    Sale: (_, l) => l.demand_signal,
    Item: (_, l) => l.item,
    Description: (_, l) => l.description,
    Quantity: (_, l) => l.qty,
  },
  byLine(shipments),
);

// Units through the door each day. Cancelled records and packed boxes don't count.
const days = new Map();
function add(day, side, lines) {
  if (!days.has(day)) days.set(day, { in: 0, out: 0 });
  for (const { qty } of lines) days.get(day)[side] += qty;
}
for (const a of arrivals)
  if (a.status === "recorded") add(a.arrived_date, "in", a.lines);
for (const s of shipments)
  if (["shipped", "delivered"].includes(s.status))
    add(s.shipped_date, "out", s.lines);

const row = (day, came, left) =>
  console.log(day.padEnd(12) + `${came}`.padStart(5) + `${left}`.padStart(7));
const total = { in: 0, out: 0 };
console.log();
row("Day", "In", "Out");
for (const [day, units] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
  row(day, units.in, units.out);
  total.in += units.in;
  total.out += units.out;
}
row("Total", total.in, total.out);
