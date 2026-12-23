// The rules for goods that come back from a customer or go back to a vendor.
import { check, count, past, words } from "./receiving.mjs";
import { isSku } from "./reader.mjs";
import { carriage } from "./shipping.mjs";

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
export const left = (s) => ["shipped", "delivered"].includes(s.status);

// Units of one shipment line that came back from the customer.
export const returned = (shipment, line, arrivals) =>
  sum(
    arrivals.filter(
      (a) => a.status === "recorded" && a.shipment === shipment.id,
    ),
    (a) => sum(a.lines, (l) => (l.po_line === line.line ? l.qty : 0)),
  );
// Units of one arrival line that are going back, or went back, to the vendor.
const sentBack = (arrival, line, shipments) =>
  shipments
    .filter((s) => s.status !== "cancelled" && s.arrival === arrival.id)
    .flatMap((s) => s.lines)
    .filter((l) => l.po_line === line.po_line);

// The lines of an arrival that can still go back to its vendor.
export function returnable(arrival, shipments) {
  if (arrival.kind !== "purchase" || arrival.status !== "recorded") return [];
  return arrival.lines
    .flatMap((l, i) => {
      // Purchase lines can lack an item ID. Both the desk and Accounting
      // require one on every shipment, including returns to a vendor.
      if (!isSku(l.item)) return [];
      const gone = sentBack(arrival, l, shipments);
      const serials = gone.flatMap((x) => x.serials);
      return {
        line: l.line,
        name: arrival.names[i],
        damaged: l.damaged_qty,
        left: l.qty - sum(gone, (x) => x.qty),
        serials: l.serials.filter((s) => !serials.includes(s)),
      };
    })
    .filter((l) => l.left > 0);
}

// Reads the quantities entered for a list of lines, and leaves out the lines with none.
function chosen(entries, lines, says) {
  check(
    Array.isArray(entries) && entries.length <= lines.length,
    "Check the quantities.",
  );
  const used = new Set();
  const found = [];
  for (const v of entries) {
    const l = lines.find((x) => x.line === v?.line);
    check(l && !used.has(l), "Use each line once.");
    used.add(l);
    if (v.qty === 0) continue;
    check(
      Number.isSafeInteger(v.qty) && v.qty > 0,
      `Enter a whole quantity for ${l.name}.`,
    );
    check(v.qty <= l.left, says(l));
    found.push([l, v]);
  }
  check(found.length, "Enter a quantity for at least one line.");
  return found;
}

// Turns goods that came back from a customer into an arrival, or refuses them.
export function customerReturn(entry, shipment, today, arrivals) {
  check(
    shipment.kind === "sale" && left(shipment),
    "Only goods that were shipped to a customer can come back.",
    409,
  );
  const date = past(entry.date, today, "Enter the date the goods came back.");
  check(
    date >= shipment.shipped_date,
    "The goods can't come back before they were shipped.",
  );
  const lines = shipment.lines.map((l) => ({
    ...l,
    name: l.description,
    left: l.qty - returned(shipment, l, arrivals),
  }));
  const found = chosen(
    entry.lines,
    lines,
    (l) => `Only ${count(l.left)} of ${l.name} can still come back.`,
  );
  return {
    kind: "customer_return",
    purchase_order: null,
    shipment: shipment.id,
    arrived_date: date,
    ...carriage(entry),
    note: words(entry.note, 500, "note") || null,
    lines: found.map(([l, v], i) => {
      const damaged = v.damaged_qty ?? 0;
      check(
        Number.isSafeInteger(damaged) && damaged >= 0 && damaged <= v.qty,
        `Damaged units of ${l.name} can't be more than came back.`,
      );
      return {
        line: i + 1,
        // There is no order, so this is the line on the shipment.
        po_line: l.line,
        demand_signal: l.demand_signal,
        item: l.item,
        description: l.name,
        qty: v.qty,
        damaged_qty: damaged,
        lot: null,
        serials: [],
      };
    }),
  };
}

// Turns goods going back to a vendor into a packed shipment, or refuses them.
export function vendorReturn(entry, arrival, order, shipments) {
  const untracked = new Set(
    arrival.lines.filter((l) => !isSku(l.item)).map((l) => l.line),
  );
  check(
    !Array.isArray(entry.lines) ||
      !entry.lines.some((l) => untracked.has(l?.line)),
    "Handle lines without an item ID in Purchasing Manager. No shipment was saved.",
    409,
  );
  const lines = returnable(arrival, shipments);
  check(lines.length, "Nothing on this arrival can go back.", 409);
  check(
    typeof entry.ship_to === "string" &&
      entry.ship_to.trim() &&
      entry.ship_to.trim().length <= 300,
    "Enter where it is going, up to 300 characters.",
  );
  const found = chosen(
    entry.lines,
    lines,
    (l) => `Only ${count(l.left)} of ${l.name} can still go back.`,
  );
  return {
    kind: "vendor_return",
    customer: null,
    vendor: order?.vendor ?? null,
    arrival: arrival.id,
    ship_to: entry.ship_to.trim(),
    shipped_date: null,
    ...carriage(entry),
    note: words(entry.note, 500, "note") || null,
    lines: found.map(([l, v], i) => {
      const from = arrival.lines.find((x) => x.line === l.line);
      const serials = v.serials ?? [];
      check(
        Array.isArray(serials) &&
          (from.serials.length
            ? serials.length === v.qty &&
              new Set(serials).size === v.qty &&
              serials.every((s) => l.serials.includes(s))
            : !serials.length),
        `Choose the serial number of each ${l.name} going back.`,
      );
      return {
        line: i + 1,
        demand_signal: null,
        item: from.item,
        description: l.name,
        qty: v.qty,
        // Bought items are kept in Purchasing Manager's stock.
        stock_module: "purchasing",
        purchase_order: arrival.purchase_order,
        po_line: from.po_line,
        lot: from.lot,
        serials,
      };
    }),
  };
}
