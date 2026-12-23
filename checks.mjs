// Finds records that don't agree between the apps. It only reads. The numbers are those in
// docs/alignment/reconciliation.json. Accounting does R17, because it has the invoices.
import { readFileSync } from "node:fs";
import { count, posting } from "./receiving.mjs";
import { left } from "./returns.mjs";

const { defaults } = JSON.parse(
  readFileSync(
    new URL("./docs/alignment/reconciliation.json", import.meta.url),
    "utf8",
  ),
);
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000;

// Each key holds the figures that disagree, so a closed one opens again if they change.
export function checks({ arrivals, receipts, shipments, signals, today }) {
  const found = [];
  const add = (code, id, facts, text) =>
    found.push({ code, id, key: [code, id, ...facts].join(" "), text });
  for (const a of arrivals) {
    if (a.kind !== "purchase" || a.status !== "recorded") continue;
    const receipt = receipts.get(posting(a, receipts));
    if (!receipt) {
      const age = days(a.arrived_date, today);
      if (age > defaults.arrival_without_receipt_days)
        add(
          "R15",
          a.id,
          [],
          `${a.id} for ${a.purchase_order} arrived ${count(age)} days ago and isn't posted in Purchasing Manager.`,
        );
      continue;
    }
    const lines = new Set([...a.lines, ...receipt.lines].map((l) => l.po_line));
    const wrong = [];
    for (const n of [...lines].sort((x, y) => x - y)) {
      const units = (list, f) =>
        sum(
          list.filter((l) => l.po_line === n),
          f,
        );
      const arrived = units(a.lines, (l) => l.qty);
      const good = arrived - units(a.lines, (l) => l.damaged_qty);
      const posted = units(receipt.lines, (l) => l.qty);
      // Damaged units may be kept or left out.
      if (
        posted < good - defaults.quantity_tolerance ||
        posted > arrived + defaults.quantity_tolerance
      )
        wrong.push({ n, arrived, good, posted });
    }
    if (wrong.length)
      add(
        "R16",
        a.id,
        [receipt.id, ...wrong.map((w) => [w.n, w.good, w.posted].join(":"))],
        `${receipt.id} differs from ${a.id}. ` +
          wrong
            .map((w) => {
              const name =
                a.names[a.lines.findIndex((l) => l.po_line === w.n)] ??
                `Line ${w.n} of the order`;
              const damaged = w.arrived - w.good;
              return `${name}: ${count(w.arrived)} arrived${damaged ? ` (${count(damaged)} damaged)` : ""}, ${count(w.posted)} posted.`;
            })
            .join(" "),
      );
  }
  const out = shipments.filter(left).flatMap((s) => s.lines);
  for (const s of signals.values()) {
    const mine = (l) => (l.demand_signal === s.id ? l.qty : 0);
    // A return counts once the desk has taken it off the sale.
    const back = sum(
      arrivals.filter(
        (a) => a.status === "recorded" && s.returns?.includes(a.id),
      ),
      (a) => sum(a.lines, mine),
    );
    const sent = sum(out, mine) - back;
    const sold = s.status === "cancelled" ? 0 : s.qty;
    if (sent > sold)
      add(
        "R18",
        s.id,
        [sent, sold],
        `${count(sent)} of ${s.description ?? s.item} were shipped for ${s.id}, but ${count(sold)} were sold.`,
      );
  }
  return found;
}
export const resolvers = {
  R15: "receiver",
  R16: "receiver",
  R18: "shipper",
};
