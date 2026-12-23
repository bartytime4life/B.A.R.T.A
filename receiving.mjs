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
export function past(date, today, message) {
  check(
    typeof date === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(date) &&
      new Date(date + "T00:00:00Z").toJSON()?.slice(0, 10) === date &&
      date <= today,
    message + " It can't be in the future.",
  );
  return date;
}
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

// An arrival is posted once a receipt in Purchasing Manager is matched to it. If that
// receipt is reversed there, the arrival waits again.
export function progress(arrival, receipts) {
  if (arrival.status === "cancelled") return "cancelled";
  return posting(arrival, receipts) ? "posted" : "waiting";
}
// The receipt that names this arrival, or the one a person matched.
export function posting(arrival, receipts) {
  return [...receipts.values()].find(
    (r) =>
      r.status === "posted" &&
      (r.arrival ? r.arrival === arrival.id : r.id === arrival.receipt),
  )?.id;
}

// Orders with their vendor and item names, and what is still on its way.
export function orders(shared, arrivals) {
  const waiting = arrivals.filter(
    (a) => progress(a, shared.receipt) === "waiting",
  );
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
      const taken = new Set(
        arrivals
          .filter((a) => a.status === "recorded")
          .flatMap((a) => a.lines)
          .filter((x) => l.item && x.item === l.item)
          .flatMap((x) => x.serials.map((s) => s.toUpperCase())),
      );
      for (const s of serials) {
        check(
          !taken.has(s.toUpperCase()),
          `Serial ${s} is entered twice or is already on another arrival.`,
        );
        taken.add(s.toUpperCase());
      }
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

// Receipts in Purchasing Manager that could be the posting of this arrival. A person
// chooses, because receipts there don't carry the arrival number yet.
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
      same:
        a.lines.every(
          (l) =>
            sum(r.lines, (x) => (x.po_line === l.po_line ? x.qty : 0)) ===
            l.qty,
        ) && sum(r.lines, (x) => x.qty) === sum(a.lines, (x) => x.qty),
    }))
    .sort((x, y) => y.same - x.same || x.id.localeCompare(y.id));
}
