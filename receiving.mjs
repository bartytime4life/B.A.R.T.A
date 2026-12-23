// The receiving rules: which orders can arrive, and what an arrival must say.
export const open = ["issued", "in_transit", "partially_received"];

export class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function check(ok, message, status) {
  if (!ok) throw new Problem(message, status);
}
export const count = (n) => n.toLocaleString("en-US");
export const words = (value, max, name) => {
  check(
    value === undefined || value === null || typeof value === "string",
    `Check the ${name}.`,
  );
  const s = (value ?? "").trim().replace(/\s+/g, " ");
  check(s.length <= max, `Use up to ${max} characters for the ${name}.`);
  return s;
};
// JavaScript accepts year zero and rolls some impossible dates into the next month.
// The other apps need the exact calendar day that was entered.
export const businessDate = (date) =>
  typeof date === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(date) &&
  !date.startsWith("0000-") &&
  new Date(date + "T00:00:00Z").toJSON()?.slice(0, 10) === date;

export function past(date, today, message) {
  check(
    businessDate(date) && date <= today,
    message + " It can't be in the future.",
  );
  return date;
}
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

// Index the posted receipts once per read. A receipt naming an arrival
// takes precedence over a manual link. Reversals no longer count.
export function receiptLinks(arrivals, receipts) {
  const links = new Map();
  function link(id, receipt) {
    if (!links.has(id)) links.set(id, []);
    links.get(id).push(receipt);
  }
  for (const r of receipts.values())
    if (r.status === "posted" && r.arrival) link(r.arrival, r);
  for (const a of arrivals) {
    const r = receipts.get(a.receipt);
    if (r?.status === "posted" && !r.arrival) link(a.id, r);
  }
  return links;
}

export function progress(arrival, links) {
  if (arrival.status === "cancelled") return "cancelled";
  if (arrival.kind === "customer_return") return "waiting";
  return links.has(arrival.id) ? "posted" : "waiting";
}

// Match quantities by order, line and item. Purchasing can split one line
// across bins. Damaged units are part of the quantity that reached the dock.
export function differences(arrival, receipts, tolerance = 0) {
  const totals = new Map();
  function add(record, side) {
    for (const { po_line, item, qty, damaged_qty } of record.lines) {
      const order = record.purchase_order;
      const key = JSON.stringify([order, po_line, item]);
      if (!totals.has(key))
        totals.set(key, { order, po_line, item, arrived: 0n, damaged: 0n, posted: 0n });
      const row = totals.get(key);
      row[side] += BigInt(qty);
      if (side === "arrived") row.damaged += BigInt(damaged_qty ?? 0);
    }
  }
  add(arrival, "arrived");
  for (const receipt of receipts) add(receipt, "posted");
  const margin = BigInt(tolerance);
  return [...totals.values()].filter(
    ({ arrived, damaged, posted }) =>
      posted < arrived - damaged - margin || posted > arrived + margin,
  );
}

// Orders with their vendor and item names, and what is still on its way.
export function orders(shared, arrivals, links = receiptLinks(arrivals, shared.receipt)) {
  const waiting = arrivals.filter((a) => progress(a, links) === "waiting");
  return [...shared.purchase_order.values()]
    .filter((o) => open.includes(o.status))
    .map((o) => ({
      id: o.id,
      status: o.status,
      due: o.due_date,
      vendor: shared.vendor.get(o.vendor)?.name ?? o.vendor,
      lines: o.lines.map((l) => {
        const item = shared.item.get(l.item);
        const docked = sum(waiting, (a) =>
          a.purchase_order === o.id
            ? sum(a.lines, (x) => (x.po_line === l.line ? x.qty : 0))
            : 0,
        );
        return {
          line: l.line,
          item: l.item,
          name: String(
            item?.name ?? (l.description || null) ?? l.item ?? "Item",
          ).slice(0, 200),
          unit: String(item?.base_unit ?? l.unit ?? "").slice(0, 40),
          tracking: item?.tracking ?? "quantity",
          ordered: l.qty,
          received: l.received_qty,
          docked,
          left: Math.max(0, l.qty - l.received_qty - docked),
        };
      }),
    }))
    .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}

// A serial identifies one unit of an item, even across separate order lines.
// Check only the incoming serials against history, so an older duplicate
// doesn't prevent unrelated deliveries from being recorded.
export function duplicateSerial(lines, arrivals = []) {
  const key = (s) => s.trim().replace(/\s+/g, " ").toUpperCase();
  const incoming = new Map();
  for (const { item, serials } of lines) {
    if (!serials?.length) continue;
    const seen = incoming.get(item) ?? new Set();
    if (item) incoming.set(item, seen);
    for (const serial of serials) {
      const code = key(serial);
      if (seen.has(code)) return serial;
      seen.add(code);
    }
  }
  if (!incoming.size) return null;
  for (const a of arrivals) {
    if (a.status !== "recorded") continue;
    for (const { item, serials } of a.lines) {
      const seen = incoming.get(item);
      if (!seen) continue;
      for (const serial of serials ?? [])
        if (seen.has(key(serial))) return serial;
    }
  }
  return null;
}

// Turns what the receiver entered into an arrival, or refuses it with what to put right.
export function arrival(entry, order, today, arrivals) {
  check(
    order,
    "That order isn't open for receiving. Reload to see the latest orders.",
    409,
  );
  const date = past(entry.date, today, "Enter the date the goods arrived.");
  check(
    Array.isArray(entry.lines) && entry.lines.length <= order.lines.length,
    "Check the quantities.",
  );
  const used = new Set();
  const over = [];
  const lines = [];
  for (const v of entry.lines) {
    const l = order.lines.find((x) => x.line === v?.po_line);
    check(l && !used.has(l.line), "Use each line of the order once.");
    used.add(l.line);
    if (v.qty === 0) continue;
    check(
      Number.isSafeInteger(v.qty) && v.qty > 0 && v.qty <= 1e9,
      `Enter a whole quantity for ${l.name}.`,
    );
    const damaged = v.damaged_qty ?? 0;
    check(
      Number.isSafeInteger(damaged) && damaged >= 0 && damaged <= v.qty,
      `Damaged units of ${l.name} can't be more than arrived.`,
    );
    const lot = words(v.lot, 60, "lot");
    check(
      lot || !l.tracking.includes("lot"),
      `Enter the lot for ${l.name}. Record each lot as its own arrival.`,
    );
    check(
      v.serials === undefined || Array.isArray(v.serials),
      "Check the serial numbers.",
    );
    const serials = (v.serials ?? []).map((s) => words(s, 60, "serial number"));
    if (serials.length || l.tracking.includes("serial")) {
      check(
        serials.length === v.qty && serials.every(Boolean),
        `Enter one serial number for each unit of ${l.name}: ${count(v.qty)} needed, ${count(serials.length)} entered.`,
      );
    }
    if (v.qty > l.left)
      over.push(
        `${l.name}: ${count(v.qty)} arrived, ${count(l.left)} expected`,
      );
    lines.push({
      line: lines.length + 1,
      po_line: l.line,
      item: l.item,
      qty: v.qty,
      damaged_qty: damaged,
      lot: lot || null,
      serials,
    });
  }
  check(lines.length, "Enter the quantity that arrived on at least one line.");
  const repeated = duplicateSerial(lines, arrivals);
  check(
    repeated === null,
    `Serial ${repeated} is entered twice or is already on another arrival.`,
  );
  check(
    !over.length || entry.over === true,
    `More arrived than expected. ${over.join(". ")}. Check the count, then tick “More arrived than expected” to record it.`,
  );
  return {
    kind: "purchase",
    purchase_order: order.id,
    shipment: null,
    arrived_date: date,
    carrier: words(entry.carrier, 80, "carrier") || null,
    tracking: words(entry.tracking, 100, "tracking number") || null,
    note: words(entry.note, 500, "note") || null,
    lines,
  };
}

// Receipts posted without an arrival number need a person to choose the match.
export function matches(a, receipts, arrivals) {
  const taken = new Set(
    arrivals
      .filter((x) => x.id !== a.id && x.status === "recorded")
      .map((x) => x.receipt),
  );
  return [...receipts.values()]
    .filter(
      (r) =>
        r.status === "posted" &&
        !r.arrival &&
        r.purchase_order === a.purchase_order &&
        r.received_date >= a.arrived_date &&
        !taken.has(r.id),
    )
    .map((r) => ({
      id: r.id,
      date: r.received_date,
      same: differences(a, [r]).length === 0,
    }))
    .sort((x, y) => y.same - x.same || x.id.localeCompare(y.id));
}
