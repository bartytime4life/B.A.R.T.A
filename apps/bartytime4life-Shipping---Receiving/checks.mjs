// Only compare complete streams. Accounting checks R17 against its private invoices.
import rules from "./docs/alignment/reconciliation.json" with { type: "json" };
import { count, differences } from "./receiving.mjs";
import { left } from "./returns.mjs";

const { defaults } = rules;
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000;

// Each key holds the figures that disagree, so a closed one opens again if they change.
export function checks({ arrivals, links, shipments, signals, today }) {
  const found = [];
  const notes = [];
  const add = (code, id, facts, text, records = [id]) =>
    found.push({ code, id, key: [code, id, ...facts].join(" "), text, records });

  if (!links) {
    notes.push("R15 and R16 need complete receipt files from Purchasing Manager.");
  } else {
    for (const a of arrivals) {
      if (a.kind !== "purchase" || a.status !== "recorded") continue;
      const receipts = links.get(a.id);
      if (!receipts) {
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

      const wrong = differences(a, receipts, defaults.quantity_tolerance);
      if (!wrong.length) continue;
      const ids = receipts.map((r) => r.id).sort();
      const figures = wrong.map((row) =>
        [row.order, row.po_line, row.item, row.arrived, row.damaged, row.posted].join(":"),
      );
      add(
        "R16",
        a.id,
        [...ids, ...figures.sort()],
        `${a.id} and ${ids.join(", ")} disagree. ` +
          wrong.map(({ order, po_line, item, arrived, damaged, posted }) => {
            const label = order + " line " + po_line + (item ? " · " + item : "");
            const damage = damaged ? ` (${count(damaged)} damaged)` : "";
            return `${label} · ${count(arrived)} arrived${damage}, ${count(posted)} posted.`;
          }).join(" "),
      );
    }
  }

  if (!signals) {
    notes.push("R18 needs complete sales files from Production Demand Desk.");
    return { found, notes };
  }

  // Group by sale and item, without counting packed units, vendor returns,
  // cancelled shipments or the desk's fulfillment totals a second time.
  const groups = new Map();
  for (const s of shipments) {
    if (s.kind !== "sale" || !left(s)) continue;
    for (const line of s.lines) {
      const sale = signals.get(line.demand_signal);
      if (sale?.kind !== "sale" || sale.item !== line.item) {
        notes.push(`R18 could not match ${s.id} to ${line.demand_signal} for ${line.item}. Review the sale in the desk.`);
        continue;
      }
      if (!groups.has(sale.id))
        groups.set(sale.id, { sale, ids: new Set(), sent: 0n });
      const group = groups.get(sale.id);
      group.ids.add(s.id);
      group.sent += BigInt(line.qty);
    }
  }

  // A return counts once the desk has taken it off this sale.
  for (const a of arrivals) {
    if (a.kind !== "customer_return" || a.status !== "recorded") continue;
    for (const line of a.lines) {
      const group = groups.get(line.demand_signal);
      if (
        group?.ids.has(a.shipment) &&
        group.sale.item === line.item &&
        group.sale.returns?.includes(a.id)
      )
        group.sent -= BigInt(line.qty);
    }
  }
  for (const { sale, ids, sent } of groups.values()) {
    const sold = sale.status === "cancelled" ? 0 : sale.qty;
    if (sent > BigInt(sold))
      add(
        "R18",
        sale.id,
        [sent, sold],
        `${count(sent)} of ${sale.description ?? sale.item} were shipped for ${sale.id}, but ${count(sold)} were sold.`,
        [...ids],
      );
  }
  return { found, notes };
}
export const resolvers = {
  R15: "receiver",
  R16: "receiver",
  R18: "shipper",
};
