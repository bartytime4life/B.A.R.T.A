// The shipping rules: which sales can leave, and what a shipment must say.
import { check, count, past, words } from "./receiving.mjs";

const confirmed = (r) => r?.kind === "sale" && r.status === "confirmed";

function balance(r, shipments, arrivals) {
  let packed = 0;
  let recent = 0;
  let acknowledged = 0;
  const sent = new Map();
  for (const s of shipments) {
    for (const l of s.lines) {
      if (l.demand_signal !== r.id) continue;
      if (s.status === "packed") packed += l.qty;
      if (["shipped", "delivered"].includes(s.status)) {
        if (r.shipments?.includes(s.id)) {
          acknowledged += l.qty;
          // Each sale can appear only once per shipment.
          sent.set(s.id, l);
        } else recent += l.qty;
      }
    }
  }
  // Only offset the original line once the desk has counted both movements.
  // A refund also lowers r.qty, while a replacement leaves r.qty unchanged.
  if (r.returns?.length) {
    const counted = new Set(r.returns);
    for (const a of arrivals) {
      if (a.kind !== "customer_return" || !counted.has(a.id)) continue;
      const original = sent.get(a.shipment);
      for (const l of a.lines) {
        if (l.demand_signal !== r.id) continue;
        if (a.status === "cancelled")
          return { packed, left: 0, cancelledReturn: a.id };
        if (
          a.status === "recorded" &&
          original &&
          original.line === l.po_line &&
          original.item === l.item
        )
          acknowledged -= l.qty;
      }
    }
  }
  // Even if fulfilled_qty is missing or understated, the desk's acknowledged
  // shipments, less its acknowledged returns, still used up those units.
  const fulfilled = Math.max(r.fulfilled_qty ?? 0, acknowledged);
  return { packed, left: r.qty - fulfilled - recent - packed };
}

// The desk can change a sale between packing and pickup. All reservations,
// including this one, must still fit before the carrier takes the shipment.
export function checkPickup(packed, signals, shipments, arrivals = []) {
  for (const line of packed.lines) {
    const r = signals.get(line.demand_signal);
    check(
      confirmed(r) &&
        r.item === line.item &&
        (r.customer
          ? r.customer === packed.customer
          : !packed.customer_from_desk) &&
        (r.order_reference ?? null) === (packed.reference ?? null),
      `Sale ${line.demand_signal} changed or is no longer confirmed. Check it in Production Demand Desk before pickup.`,
      409,
    );
    const { left, cancelledReturn } = balance(r, shipments, arrivals);
    check(
      !cancelledReturn,
      `Production Demand Desk still counts cancelled return ${cancelledReturn} for ${r.id}. Wait for it to update before pickup.`,
      409,
    );
    check(
      left >= 0,
      `Packed and fulfilled units exceed sale ${r.id} by ${count(-left)}. Cancel excess packed shipments or correct the sale in Production Demand Desk before pickup.`,
      409,
    );
  }
}

// Sales from Production Demand Desk with units still to ship. Lines of one customer order
// are listed together, because the desk keeps one sale for each product.
export function sales(signals, customers, shipments, arrivals = []) {
  const groups = new Map();
  for (const r of signals.values()) {
    if (!confirmed(r)) continue;
    const { packed, left } = balance(r, shipments, arrivals);
    if (left <= 0) continue;
    const reference = r.order_reference ?? null;
    const customer = r.customer ?? null;
    const id = reference ? JSON.stringify([customer, reference]) : r.id;
    // The same reference can cover several stops, especially for new buyers.
    // Never default a line with no destination to another line's address.
    const known = customers.get(customer);
    const destination = r.ship_to?.trim() || known?.address?.trim() || null;
    if (!groups.has(id)) groups.set(id, new Map());
    const stops = groups.get(id);
    if (!stops.has(destination)) {
      stops.set(destination, {
        id,
        reference,
        customer,
        name: known?.name ?? customer,
        ship_to: destination,
        due: r.due_date,
        lines: [],
      });
    }
    const g = stops.get(destination);
    if (r.due_date < g.due) g.due = r.due_date;
    g.lines.push({
      demand_signal: r.id,
      item: r.item,
      name: r.description ?? r.item,
      ordered: r.qty,
      packed,
      left,
    });
  }
  const orders = [];
  for (const stops of groups.values()) {
    for (const g of stops.values()) {
      // Keep the original ID for single stops and keep addresses out of IDs.
      if (stops.size > 1)
        g.id = JSON.stringify([g.customer, g.reference, g.lines[0].demand_signal]);
      orders.push(g);
    }
  }
  return orders.sort(
    (a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id),
  );
}

export const shippedOn = (date, today) =>
  past(date, today, "Enter the date the goods left.");
export const carriage = (v) => ({
  carrier: words(v.carrier, 80, "carrier") || null,
  tracking: words(v.tracking, 100, "tracking number") || null,
});

// Turns what the shipper entered into a packed shipment, or refuses it.
export function shipment(entry, sale, customers) {
  check(
    sale,
    "That sale has nothing left to ship. Reload to see the latest sales.",
    409,
  );
  check(
    (entry.previousCustomer === undefined || entry.previousCustomer === sale.customer) &&
      (entry.previousShipTo === undefined || entry.previousShipTo === sale.ship_to) &&
      (!sale.customer || !entry.customer || entry.customer === sale.customer) &&
      !(entry.unlisted === true && (sale.customer || entry.customer)),
    "The customer or delivery address changed. Reload and verify the sale before shipping.",
    409,
  );
  const customer = sale.customer ?? (entry.customer || null);
  if (!sale.customer) {
    const open = [...customers.values()].filter((c) => c.status === "active");
    // Sales can name a buyer Accounting doesn't have yet. Don't force a wrong match.
    check(
      customer === null
        ? !open.length || entry.unlisted === true
        : open.some((c) => c.id === customer),
      "Choose the customer, or “Not in this list”.",
    );
  }
  check(
    typeof entry.ship_to === "string" &&
      entry.ship_to.trim() &&
      entry.ship_to.trim().length <= 300,
    "Enter where it is going, up to 300 characters.",
  );
  check(
    Array.isArray(entry.lines) && entry.lines.length <= sale.lines.length,
    "Check the quantities.",
  );
  const used = new Set();
  const lines = [];
  for (const v of entry.lines) {
    const l = sale.lines.find((x) => x.demand_signal === v?.demand_signal);
    check(l && !used.has(l), "Use each line of the sale once.");
    used.add(l);
    if (v.qty === 0) continue;
    check(
      Number.isSafeInteger(v.qty) && v.qty > 0,
      `Enter a whole quantity for ${l.name}.`,
    );
    check(
      v.qty <= l.left,
      `Only ${count(l.left)} of ${l.name} ${l.left === 1 ? "is" : "are"} left to ship. If the customer ordered more, change the sale in Production Demand Desk first.`,
    );
    lines.push({
      line: lines.length + 1,
      demand_signal: l.demand_signal,
      item: l.item,
      description: l.name,
      qty: v.qty,
      // Everything the desk sells is kept in the desk's own stock.
      stock_module: "desk",
    });
  }
  check(lines.length, "Enter a quantity for at least one line.");
  return {
    kind: "sale",
    customer,
    // Distinguish a customer removed by the desk from one chosen at the dock.
    customer_from_desk: Boolean(sale.customer),
    vendor: null,
    ship_to: entry.ship_to.trim(),
    shipped_date: null,
    ...carriage(entry),
    note: words(entry.note, 500, "note") || null,
    lines,
  };
}
