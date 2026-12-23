// Reads the arrivals Shipping & Receiving shares, as described in docs/alignment/outbox.md,
// and checks a receipt that posts one. An arrival is what reached the dock. It changes no
// stock until someone posts its receipt here, and it can be posted once.
import { readFileSync } from "node:fs";
import { need, object, date, reader, watch, whole } from "./needs.mjs";
import { open } from "./model.mjs";
import { check } from "./workflow.mjs";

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

// Arrivals of ordered goods with no receipt yet, oldest first. `problem` says why one
// can't be posted as it stands.
export function waiting(db, arrivals) {
  const posted = new Set(
    db.receipts.filter((r) => r.arrival && !r.undone).map((r) => r.arrival),
  );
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

// Refuses to post an arrival that was cancelled, already posted or is for another order.
export function checkArrival(db, command, arrivals) {
  const a = waiting(db, arrivals).find((a) => a.id === command.arrival);
  check(
    a && a.po === command.id,
    "This arrival was posted or cancelled. Review the list and try again.",
    409,
  );
  check(!a.problem, a.problem, 409);
}

export function watchArrivals(dir, site) {
  const feed = watch(arrivalReader(dir, site), "Shipping & Receiving");
  return {
    ...feed,
    view: (db) =>
      feed.shared()
        ? { error: feed.error(), rows: waiting(db, feed.records()) }
        : null,
  };
}
