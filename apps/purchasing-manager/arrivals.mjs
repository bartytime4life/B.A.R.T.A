// Reads the arrivals Shipping & Receiving shares, as described in docs/alignment/outbox.md,
// and checks a receipt that posts one. An arrival is what reached the dock. It changes no
// stock until someone posts its receipt here, and it can be posted once.
import { readFileSync } from "node:fs";
import { need, object, date, reader, watch, whole } from "./needs.mjs";
import { committed, open } from "./model.mjs";
import { sameCode, tracked } from "./trace.mjs";
import { check, checkReceiptReturns, requireRole } from "./workflow.mjs";

const spec = (name) =>
  JSON.parse(
    readFileSync(
      new URL("./docs/alignment/" + name + ".json", import.meta.url),
      "utf8",
    ),
  );
const { common, records: required } = spec("records");
const statuses = spec("statuses").records.arrival;
const ids = spec("ids");
const skuPattern = RegExp(ids.other_formats.item.pattern);
const text = (v, max) => typeof v === "string" && v.length <= max;

function valid(r) {
  need(
    [...common, ...required.arrival].every((f) => Object.hasOwn(r, f)),
    "a required field is missing",
  );
  need(statuses.includes(r.status), "its status is not one of the shared ones");
  need(date(r.arrived_date), "its date is not valid");
  need(
    r.purchase_order === null || /^PO-\d{4,9}$/.test(r.purchase_order),
    "its order number is not valid",
  );
  need(
    [r.carrier, r.tracking].every((v) => v === null || text(v, 200)),
    "its carrier or tracking number is not valid",
  );
  need(Array.isArray(r.lines) && r.lines.length, "it has no lines");
  for (const l of r.lines) {
    need(
      object(l) && required.arrival_line.every((f) => Object.hasOwn(l, f)),
      "a line is missing a field",
    );
    need(
      whole(l.po_line) &&
        whole(l.qty) &&
        l.qty &&
        whole(l.damaged_qty) &&
        l.damaged_qty <= l.qty,
      "a quantity is not valid",
    );
    need(l.item === null || skuPattern.test(l.item), "an item ID is not valid");
    need(
      (l.lot === null || text(l.lot, 200)) &&
        Array.isArray(l.serials) &&
        l.serials.every((s) => text(s, 200)),
      "a lot or serial number is not valid",
    );
  }
  need(
    new Set(r.lines.map((l) => l.po_line)).size === r.lines.length,
    "two lines are for the same order line",
  );
}

export const arrivalReader = (dir, site) =>
  reader(dir, site, {
    module: "shipping",
    type: "arrival",
    id: /^AV-\d{4,9}$/,
    valid,
  });

// A receipt records every PO line, including zeros. The dock only lists lines
// that arrived. Compare the quantities kept on each line, never just the total.
function matchesReceipt(db, order, arrival, receipt) {
  if (
    !date(receipt.date) ||
    receipt.date < arrival.arrived_date ||
    !Array.isArray(receipt.lines) ||
    receipt.lines.length !== order.lines.length ||
    !receipt.lines.some((l) => l.qty > 0)
  )
    return false;
  const dock = new Map(arrival.lines.map((l) => [l.po_line, l]));
  const traced = new Set();
  return receipt.lines.every((line, i) => {
    const from = dock.get(i + 1);
    if (line.qty !== (from ? from.qty - from.damaged_qty : 0)) return false;
    if (!line.qty) return true;
    if ((line.sku || null) !== from.item) return false;
    const item = db.inventory?.find((x) => x.id === line.sku);
    if (!tracked(item)) return !from.lot && !from.serials.length;

    // Trace records have a receipt and SKU but no PO line number. Don't
    // guess which lot belongs to which line when the same SKU occurs twice.
    if (traced.has(line.sku)) return false;
    traced.add(line.sku);
    const lots = item.lots.filter((l) => l.source.receipt === receipt.id);
    if (!lots.length || lots.some((l) => sameCode(l.lot) !== sameCode(from.lot)))
      return false;
    if (!from.serials.length) return lots.every((l) => !l.serial);
    // Shipping includes damaged serials. Every kept serial must be present.
    const serials = new Set(from.serials.map(sameCode));
    return (
      from.serials.length === from.qty &&
      serials.size === from.qty &&
      lots.length === line.qty &&
      lots.every((l) => l.serial && serials.delete(sameCode(l.serial)))
    );
  });
}

// An order can already be fully received when its dock record appears.
// `problem` applies only to posting new stock, never to a matching receipt.
export function waiting(db, arrivals) {
  const posted = new Set(),
    unlinked = new Map();
  for (const r of db.receipts) {
    if (r.undone) continue;
    if (r.arrival) posted.add(r.arrival);
    else {
      if (!unlinked.has(r.po)) unlinked.set(r.po, []);
      unlinked.get(r.po).push(r);
    }
  }
  return arrivals
    .filter(
      (a) =>
        a.status === "recorded" && a.kind === "purchase" && !posted.has(a.id),
    )
    .map((a) => {
      const o = db.orders.find((o) => o.id === a.purchase_order);
      const fits =
        o &&
        a.lines.every((l) => {
          const line = o.lines[l.po_line - 1];
          return line && (line.sku || null) === l.item;
        });
      const over =
        fits &&
        a.lines.some((l) => {
          const line = o.lines[l.po_line - 1];
          return l.qty - l.damaged_qty > line.qty - line.received;
        });
      return {
        id: a.id,
        po: a.purchase_order,
        supplier: o?.supplier ?? "",
        date: a.arrived_date,
        carrier: a.carrier,
        tracking: a.tracking,
        matches: fits && committed(o)
          ? (unlinked.get(o.id) ?? [])
              .filter((r) => matchesReceipt(db, o, a, r))
              .map((r) => r.id)
          : [],
        lines: a.lines.map((l) => ({
          index: l.po_line - 1,
          name: o?.lines[l.po_line - 1]?.item ?? l.item ?? "Item",
          qty: l.qty,
          damaged: l.damaged_qty,
          lot: l.lot,
          serials: l.serials,
        })),
        problem: !o
          ? "This order is not in this workspace."
          : !fits
            ? "Its lines don't match the order."
            : !open(o)
              ? "The order is no longer open for receiving."
              : null,
        over,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

// Recheck the live list inside the workspace transaction. Even if the order
// stayed open, a colleague may have linked or reversed a candidate meanwhile.
export function checkArrival(db, command, arrivals) {
  const [a] = waiting(db, arrivals.filter((r) => r.id === command.arrival));
  check(
    a && a.po === command.id,
    "This arrival was posted or cancelled. Review the list and try again.",
    409,
  );
  if (command.type === "linkArrival") {
    check(
      a.matches.includes(command.receipt),
      "That receipt no longer matches this arrival. Review the list again.",
      409,
    );
    return;
  }
  check(!a.problem, a.problem, 409);
  const reviewed = command.reviewedReceipts ?? [];
  check(
    Array.isArray(reviewed) &&
      reviewed.length === a.matches.length &&
      a.matches.every((id) => reviewed.includes(id)),
    "Review the possible receipts for this arrival before adding stock.",
    409,
  );
}

// Only the association changes. Keep the original date, receiver and stock
// movements. Removing a later match is distinct from reversing a delivery.
function changeLink(db, user, command, arrivals) {
  requireRole(user, "Receiver");
  const { id, receipt, arrival } = command;
  const r = db.receipts.find((r) => r.id === receipt && r.po === id);
  check(r && !r.undone, "Review the current receipts for this order.", 409);
  if (command.type === "linkArrival") {
    checkArrival(db, command, arrivals);
    r.arrival = arrival;
    r.linkedAfterPosting = true;
    return receipt + " linked to " + arrival + " · " + id + " · Stock unchanged";
  }
  check(
    command.type === "unlinkArrival" &&
      r.linkedAfterPosting === true &&
      r.arrival === arrival,
    "Only a link added after receiving can be removed.",
    409,
  );
  checkReceiptReturns(db, r);
  const reason = command.data?.reason;
  check(
    typeof reason === "string" && reason.trim() && reason.length <= 250,
    "Enter a reason for removing this link.",
  );
  delete r.arrival;
  delete r.linkedAfterPosting;
  return `${receipt} unlinked from ${arrival} · ${id} · ${reason.trim()}`;
}

export function watchArrivals(dir, site) {
  const feed = watch(arrivalReader(dir, site), "Shipping & Receiving");
  return {
    ...feed,
    changeLink: (db, user, command) =>
      changeLink(db, user, command, feed.records()),
    view: (db) =>
      feed.shared()
        ? { error: feed.error(), rows: waiting(db, feed.records()) }
        : null,
  };
}
