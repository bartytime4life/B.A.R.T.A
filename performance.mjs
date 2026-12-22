import { committed, day, open, total } from "./model.mjs";

// Freeze the comparison at issue. Never infer a historical price from today's rules.
export function benchmark(db, order) {
  const request = db.requests.find(
    (r) =>
      r.id === order.request && r.link === order.id && r.status === "Converted",
  );
  for (const line of order.lines) {
    const item = db.inventory.find((x) => x.id === line.sku);
    const matches =
      request?.lines.filter(
        (l) =>
          l.unit === line.unit &&
          (line.sku ? l.sku === line.sku : !l.sku && l.item === line.item),
      ) || [];
    if (item?.price > 0)
      line.benchmark = { price: item.price, source: "SKU estimate" };
    else if (matches.length === 1 && matches[0].price > 0)
      line.benchmark = { price: matches[0].price, source: request.id };
    else delete line.benchmark;
  }
}

function variance(line) {
  if (!line.benchmark || !line.received) return null;
  const diff =
    Math.round(line.price * 100) - Math.round(line.benchmark.price * 100);
  // Non-stock lines permit three decimal places. Round the cumulative line once.
  return (
    Math.sign(diff) *
    Number(
      (BigInt(Math.abs(diff)) * BigInt(Math.round(line.received * 1000)) +
        500n) /
        1000n,
    )
  );
}

export function scorecards(db, today = day()) {
  const suppliers = new Map();
  function get(name) {
    if (!suppliers.has(name))
      suppliers.set(name, {
        name,
        orders: [],
        materials: [],
        onTime: 0,
        late: 0,
        overdue: 0,
        unknown: 0,
        priced: 0,
        missing: 0,
        ppv: 0,
        spend: 0,
        corrective: 0,
      });
    return suppliers.get(name);
  }
  for (const s of db.suppliers) get(s.name).review = s.riskHistory?.[0];
  for (const x of db.inventory)
    if (x.supplier) get(x.supplier).materials.push(x.id);
  for (const m of db.plan?.materials || [])
    if (m.supplier) {
      const ids = get(m.supplier).materials;
      if (!ids.includes(m.id)) ids.push(m.id);
    }
  for (const q of db.quality || [])
    if (q.scar && q.scar.status !== "Closed") get(q.supplier).corrective++;
  const last = new Map();
  for (const receipt of db.receipts) {
    if (receipt.date > (last.get(receipt.po) || ""))
      last.set(receipt.po, receipt.date);
  }
  for (const o of db.orders.filter(committed)) {
    const s = get(o.supplier);
    const completed = open(o) ? null : last.get(o.id);
    const outcome = open(o)
      ? o.due < today
        ? "Overdue"
        : "Open"
      : !completed
        ? "Date unavailable"
        : completed <= o.due
          ? "On time"
          : "Late";
    if (outcome === "On time") s.onTime++;
    if (outcome === "Late") s.late++;
    if (outcome === "Overdue") s.overdue++;
    if (outcome === "Date unavailable") s.unknown++;
    s.spend += Math.round(total(o) * 100);
    const lines = o.lines.map(variance);
    for (const [i, value] of lines.entries()) {
      if (value !== null) {
        s.priced++;
        s.ppv += value;
      } else if (o.lines[i].received) s.missing++;
    }
    s.orders.push({ id: o.id, due: o.due, completed, outcome, lines });
  }
  for (const s of suppliers.values()) {
    const measured = s.onTime + s.late + s.overdue;
    s.rate = measured ? Math.round((1000 * s.onTime) / measured) / 10 : null;
    s.reviewDue = !!s.review?.due && s.review.due <= today;
    s.risk =
      s.review?.level === "High"
        ? "High"
        : s.overdue || s.corrective || s.review?.level === "Watch"
          ? "Watch"
          : s.review
            ? "Reviewed"
            : "Unreviewed";
  }
  return [...suppliers.values()];
}
