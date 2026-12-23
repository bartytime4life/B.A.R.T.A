import { progressSummary } from "./development.mjs";
import { assessment } from "./compliance.mjs";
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
    const q = assessment(
      db.suppliers.find((v) => v.name === s.name),
      db.requireQualification,
      today,
    );
    s.qualification = q;
    const d = (s.development = progressSummary(
      db.suppliers.find((v) => v.name === s.name)?.development,
      today,
    ));
    s.corrective += d.plans;
    const disruptions = (db.continuity || []).flatMap((f) =>
      f.incidents.filter(
        (i) => i.status !== "Resolved" && i.supplier === s.name,
      ),
    );
    s.signals = [
      ...(disruptions.length ? ["Active supply disruption"] : []),
      ...q.reasons,
      ...(d.critical ? ["Critical corrective plan"] : []),
      ...(d.overdue ? ["Supplier follow-up overdue"] : []),
      ...(d.score < 70 ? ["Evaluation below 70"] : []),
      ...(q.warning ? ["Renewal due " + q.next] : []),
      ...(s.overdue ? ["Overdue deliveries"] : []),
      ...(s.corrective ? ["Open corrective actions"] : []),
      ...(s.reviewDue ? ["Risk review due"] : []),
      ...(["High", "Watch"].includes(s.review?.level)
        ? ["Buyer risk rating"]
        : []),
    ];
    s.risk =
      disruptions.some((i) => i.severity === "Critical" || i.due < today) ||
      d.critical ||
      q.checks.some((c) => c.state === "Expired" || c.state === "Revoked") ||
      ["Suspended", "Rejected", "Lapsed"].includes(q.status) ||
      s.review?.level === "High"
        ? "High"
        : disruptions.length ||
            d.overdue ||
            d.score < 70 ||
            q.warning ||
            q.blocked ||
            s.reviewDue ||
            s.overdue ||
            s.corrective ||
            s.review?.level === "Watch"
          ? "Watch"
          : s.review
            ? "Reviewed"
            : "Unreviewed";
  }
  return [...suppliers.values()];
}

// Persist transitions only. Repeated dashboard reads never add history.
export function monitorRisk(db, today = day()) {
  if (!db.suppliers.some((s) => s.compliance || s.development)) return 0;
  let count = 0;
  for (const card of scorecards(db, today)) {
    const supplier = db.suppliers.find((s) => s.name === card.name);
    const file = supplier?.compliance || supplier?.development;
    if (!file) continue;
    const { risk, signals, overdue, corrective } = card;
    const { status, blocked } = card.qualification;
    const item = { risk, signals, overdue, corrective, status, blocked };
    const log = (file.riskLog ??= []);
    if (JSON.stringify(log[0]?.item) === JSON.stringify(item)) continue;
    log.unshift({ date: today, time: new Date().toISOString(), item });
    count++;
  }
  return count;
}
