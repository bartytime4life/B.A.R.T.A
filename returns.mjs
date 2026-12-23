// Reads the goods Shipping & Receiving sent back to vendors, as described in
// docs/alignment/outbox.md, and takes them out of stock once. If a shipment is cancelled
// there, the same units are put back.
import { readFileSync } from "node:fs";
import { bin, move } from "./inventory.mjs";
import { day } from "./model.mjs";
import { date, need, object, reader, watch, whole } from "./needs.mjs";
import { sameCode, traceRef, tracked } from "./trace.mjs";
import { check, requireRole } from "./workflow.mjs";

const spec = (name) =>
  JSON.parse(
    readFileSync(
      new URL("./docs/alignment/" + name + ".json", import.meta.url),
      "utf8",
    ),
  );
const { common, records: required } = spec("records");
const statuses = spec("statuses").records.shipment;
const ids = spec("ids");
const skuPattern = RegExp(ids.other_formats.item.pattern);
const text = (v, max) => typeof v === "string" && v.length <= max;
const optional = (v, max) => (v ?? null) === null || text(v, max);
const left = (s) => ["shipped", "delivered"].includes(s.status);

function valid(r) {
  need(
    [...common, ...required.shipment].every((f) => Object.hasOwn(r, f)),
    "a required field is missing",
  );
  need(statuses.includes(r.status), "its status is not one of the shared ones");
  if (r.kind !== "vendor_return") return;
  need(!left(r) || date(r.shipped_date), "its date is not valid");
  need(
    [r.vendor, r.arrival].every((v) => optional(v, 40)),
    "its vendor or arrival is not valid",
  );
  need(Array.isArray(r.lines) && r.lines.length, "it has no lines");
  for (const l of r.lines) {
    need(
      object(l) && required.shipment_line.every((f) => Object.hasOwn(l, f)),
      "a line is missing a field",
    );
    need(whole(l.line) && whole(l.qty) && l.qty, "a quantity is not valid");
    need(l.item === null || skuPattern.test(l.item), "an item ID is not valid");
    need(
      optional(l.description, 500) &&
        optional(l.purchase_order, 40) &&
        optional(l.lot, 200) &&
        (l.serials === undefined ||
          (Array.isArray(l.serials) && l.serials.every((s) => text(s, 200)))),
      "a description, order, lot or serial number is not valid",
    );
  }
  need(
    new Set(r.lines.map((l) => l.line)).size === r.lines.length,
    "two lines have the same number",
  );
}

export const returnReader = (dir, site) =>
  reader(dir, site, {
    module: "shipping",
    type: "shipment",
    id: /^SH-\d{4,9}$/,
    valid,
  });

const taken = (db, id) =>
  (db.vendorReturns || []).find((r) => r.shipment === id && !r.undone);

// Vendor returns whose units still have to leave stock, or go back into it.
export function outstandingReturns(db, shipments) {
  return shipments
    .filter(
      (s) =>
        s.kind === "vendor_return" &&
        (taken(db, s.id) ? s.status === "cancelled" : left(s)),
    )
    .map((s) => ({
      id: s.id,
      cancelled: s.status === "cancelled",
      date: s.shipped_date,
      arrival: s.arrival ?? null,
      receipt: s.arrival
        ? db.receipts.find((r) => r.arrival === s.arrival && !r.undone)?.id ?? null
        : null,
      localOrder: s.lines.some(
        (l) => l.stock_module === "purchasing" &&
          db.orders.some((o) => o.id === l.purchase_order),
      ),
      order: s.lines.find((l) => l.purchase_order)?.purchase_order ?? null,
      supplier:
        db.suppliers.find((v) => v.id === s.vendor)?.name ?? s.vendor ?? "",
      lines: s.lines
        // Another app keeps the stock of the other lines.
        .filter((l) => l.stock_module === "purchasing")
        .map((l) => ({
          line: l.line,
          order: l.purchase_order ?? null,
          poLine: l.po_line ?? null,
          sku: db.inventory.some((x) => x.id === l.item) ? l.item : null,
          name: l.description ?? l.item ?? "Item",
          qty: l.qty,
          lot: l.lot ?? null,
          serials: l.serials ?? [],
        })),
    }))
    .sort(
      (a, b) =>
        (a.date ?? "").localeCompare(b.date ?? "") || a.id.localeCompare(b.id),
    );
}

// Which lots or serial numbers to take, or null for an item that isn't tracked.
function picks(x, l, qty, path, receipt) {
  if (!tracked(x)) return null;
  const lots = receipt
    ? x.lots.filter((b) => b.source?.receipt === receipt.id)
    : x.lots;
  const by = "Take these out under Inventory, then enter 0 here.";
  if (x.tracking.toLowerCase().includes("serial")) {
    check(
      l.serials.length === l.qty,
      x.id + " has no serial numbers on this shipment. " + by,
    );
    check(
      qty === l.qty,
      "Enter " + l.qty + " to take out every serial number listed, or 0.",
    );
    const serials = l.serials.map((s) => sameCode(s.trim()));
    check(
      serials.every(Boolean) && new Set(serials).size === serials.length,
      "Check the shipment for missing or repeated serial numbers.",
    );
    const matchLot = l.lot && x.tracking.toLowerCase().includes("lot");
    return serials.map((serial) => {
      const lot = lots.find(
        (b) =>
          sameCode(b.serial) === serial &&
          (!matchLot || sameCode(b.lot) === sameCode(l.lot)),
      );
      const place =
        lot && Object.keys(lot.bins).find((path) => lot.bins[path] > 0);
      check(place, "Serial " + serial + " is not in stock for this delivery. Check the receipt and lot.");
      return [lot, 1, place];
    });
  }
  check(l.lot, x.id + " has no lot on this shipment. " + by);
  const found = [];
  for (const lot of lots) {
    if (!qty) break;
    if (sameCode(lot.lot) !== sameCode(l.lot) || !(lot.bins[path] > 0))
      continue;
    const n = Math.min(qty, lot.bins[path]);
    found.push([lot, n, path]);
    qty -= n;
  }
  check(!qty, "Not enough of lot " + l.lot + " in " + path + ".");
  return found;
}

export function settleReturn(db, user, command, shipments) {
  requireRole(user, "Receiver");
  const s = outstandingReturns(db, shipments).find((s) => s.id === command.id);
  check(
    s,
    "This return was already settled or has changed. Review the list and try again.",
    409,
  );
  const item = (id) => db.inventory.find((x) => x.id === id);
  if (s.cancelled) {
    const entry = taken(db, s.id);
    // Someone may have corrected the stock already.
    const units = command.byHand === true ? [] : entry.units;
    for (const { sku, trace, bin: path, qty } of units) {
      const x = item(sku);
      const lot = trace && x?.lots.find((l) => l.id === trace);
      check(
        x && (!trace || lot),
        sku +
          " has changed since. Correct the stock under Inventory, then choose Already corrected.",
      );
      if (lot) lot.bins[path] = (lot.bins[path] || 0) + qty;
      move(
        db,
        x,
        qty,
        "Vendor return cancelled · " + s.id,
        user.name,
        s.order || "",
        path,
        lot ? traceRef(lot) : {},
      );
    }
    entry.undone = { by: user.id, date: day() };
    return (
      s.id +
      " · Vendor return cancelled · " +
      (units.length ? "Units put back" : "Stock not changed")
    );
  }
  const { lines } = command;
  check(
    Array.isArray(lines) &&
      lines.length === s.lines.length &&
      s.lines.every(
        (l) => lines.filter((v) => v?.line === l.line).length === 1,
      ),
    "Check the quantities.",
  );
  const receipt = s.receipt && db.receipts.find((r) => r.id === s.receipt);
  // One delivery can have several shipments back to the vendor. Count each
  // active debit against its own order line, including splits in this shipment.
  const remaining = receipt?.lines?.map((l) => l.qty);
  if (remaining)
    for (const r of db.vendorReturns ?? [])
      if (!r.undone && r.receipt === receipt.id)
        for (const u of r.units) remaining[u.poLine - 1] -= u.qty;
  const units = [];
  for (const l of s.lines) {
    const v = lines.find((v) => v.line === l.line);
    const { qty } = v;
    check(whole(qty), "Use whole units.");
    if (!qty) continue;
    check(l.sku, l.name + " is not in Inventory. Enter 0.");
    check(qty <= l.qty, "Only " + l.qty + " of " + l.name + " went back.");
    // Otherwise a later link and undo could deduct these same units twice.
    check(
      receipt || !s.localOrder,
      "Check the receipt for " + (s.arrival || s.order) +
        " in Receiving before taking stock. Enter 0 for goods never stocked.",
      409,
    );
    if (receipt) {
      check(
        l.order === receipt.po &&
          Number.isSafeInteger(l.poLine) &&
          l.poLine > 0 &&
          receipt.lines?.[l.poLine - 1]?.sku === l.sku,
        "The shipment does not match the order line on receipt " + receipt.id + ".",
        409,
      );
      check(
        qty <= remaining[l.poLine - 1],
        "Only " + remaining[l.poLine - 1] + " units on this line of receipt " +
          receipt.id + " are available to return.",
        409,
      );
      remaining[l.poLine - 1] -= qty;
    }
    const x = item(l.sku);
    if (!tracked(x) || !x.tracking.toLowerCase().includes("serial"))
      bin(db, v.bin);
    for (const [lot, n, path] of picks(x, l, qty, v.bin, receipt) ?? [
      [null, qty, v.bin],
    ]) {
      if (lot) lot.bins[path] -= n;
      move(
        db,
        x,
        -n,
        "Returned to vendor · " + s.id,
        user.name,
        s.order || "",
        path,
        lot ? traceRef(lot) : {},
      );
      units.push({
        sku: x.id, bin: path, qty: n, trace: lot?.id ?? null,
        ...(receipt ? { poLine: l.poLine } : {}),
      });
    }
  }
  (db.vendorReturns ??= []).unshift({
    shipment: s.id,
    ...(receipt && units.length ? { receipt: receipt.id } : {}),
    by: user.id,
    date: day(),
    units,
  });
  const total = units.reduce((n, u) => n + u.qty, 0);
  return s.id + " · Vendor return · " + total + " taken out of stock";
}

export function watchReturns(dir, site) {
  const feed = watch(returnReader(dir, site), "Shipping & Receiving");
  return {
    ...feed,
    view: (db) =>
      feed.shared()
        ? { error: feed.error(), rows: outstandingReturns(db, feed.records()) }
        : null,
  };
}
