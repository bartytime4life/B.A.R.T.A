// The shipping rules: which sales can leave, and what a shipment must say.
import { check, count, words } from "./receiving.mjs";

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

// Sales from Production Demand Desk with units still to ship. Lines of one customer order
// are listed together, because the desk keeps one sale for each product.
export function sales(signals, customers, shipments) {
  const groups = new Map();
  const units = (id, which) =>
    sum(shipments.filter(which), (s) =>
      sum(s.lines, (l) => (l.demand_signal === id ? l.qty : 0)),
    );
  for (const r of signals.values()) {
    if (r.kind !== "sale" || r.status !== "confirmed") continue;
    const packed = units(r.id, (s) => s.status === "packed");
    // Units that left, but that the desk has not counted as fulfilled yet.
    const recent = units(
      r.id,
      (s) =>
        ["shipped", "delivered"].includes(s.status) &&
        !r.shipments?.includes(s.id),
    );
    const left = r.qty - (r.fulfilled_qty ?? 0) - recent - packed;
    if (left <= 0) continue;
    const reference = r.order_reference ?? null;
    const customer = r.customer ?? null;
    const id = reference ? JSON.stringify([customer, reference]) : r.id;
    if (!groups.has(id)) {
      const known = customers.get(customer);
      groups.set(id, {
        id,
        reference,
        customer,
        name: known?.name ?? customer,
        ship_to: r.ship_to ?? (known?.address || null),
        due: r.due_date,
        lines: [],
      });
    }
    const g = groups.get(id);
    if (r.due_date < g.due) g.due = r.due_date;
    g.ship_to ??= r.ship_to ?? null;
    g.lines.push({
      demand_signal: r.id,
      item: r.item,
      name: r.description ?? r.item,
      ordered: r.qty,
      packed,
      left,
    });
  }
  return [...groups.values()].sort(
    (a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id),
  );
}

export function shippedOn(date, today) {
  check(
    typeof date === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(date) &&
      new Date(date + "T00:00:00Z").toJSON()?.slice(0, 10) === date &&
      date <= today,
    "Enter the date the goods left. It can't be in the future.",
  );
  return date;
}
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
  const customer = sale.customer ?? (entry.customer || null);
  if (!sale.customer) {
    const open = [...customers.values()].filter((c) => c.status === "active");
    check(
      customer === null ? !open.length : open.some((c) => c.id === customer),
      "Choose the customer.",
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
    vendor: null,
    ship_to: entry.ship_to.trim(),
    shipped_date: null,
    ...carriage(entry),
    note: words(entry.note, 500, "note") || null,
    lines,
  };
}
