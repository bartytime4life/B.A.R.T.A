import { modelNetwork } from "./cascade.mjs";
import { shift } from "../desk/planning.mjs";

export const defaults = {
  uplift: 0,
  delay: 0,
  site: "",
  regional: false,
  percent: 100,
  days: 28,
  budget: null,
  premium: 0,
  cap: null,
  buffer: false,
  blocked: "",
};
function simulate(db, risks, settings, today) {
  const plan = structuredClone(db.sync.plan);

  for (const m of plan.materials)
    m.receipt = m.receipt.map((_, i, a) => a[i - settings.delay] ?? 0);
  const included = (db.sync.included || []).map((l) => ({
    ...l,
    date: shift(l.date, settings.delay * 7),
  }));
  const view = modelNetwork(
    { ...db, sync: { plan, included } },
    risks,
    today,
    settings,
  );
  const rows = new Map(view.rows.map((r) => [r.id, r]));
  return plan.materials.map((m) => {
    const r = rows.get(m.id);
    const card = risks.find((s) => s.id === m.id);
    const stock = db.inventory.find((s) => s.id === m.id);
    const sources = db.continuity?.find((f) => f.id === m.id)?.sources || [];
    const options = [];
    for (const a of r.options) {
      if (
        !r.site ||
        a.supplier === settings.blocked ||
        !a.mapped ||
        a.shared.length ||
        a.compromised ||
        a.warning
      )
        continue;
      const arrival = shift(today, a.lead);
      const index = r.weeks.findIndex((w) => w.date >= arrival);
      const source = sources.find((s) => s.id === a.id);
      if (
        index < 0 ||
        !source ||
        source.until < r.weeks[index].date ||
        a.capacity < m.multiple
      )
        continue;
      const price =
        (source.estimateCurrency === db.currency && source.estimate) ||
        stock.price ||
        0;
      const unitCents = Math.round(price * 100);
      const cents = Math.round((unitCents * (100 + settings.premium)) / 100);
      if (!Number.isSafeInteger(cents * a.capacity)) continue;
      options.push({
        supplier: a.supplier,
        index,
        cents,
        capacity: a.capacity,
        lead: a.lead,
      });
    }
    return {
      id: m.id,
      primary: r.primary,
      products: r.products,
      stock: m.stock,
      multiple: m.multiple,
      safety: m.safety,
      options,
      approved: card.state === "Approved",
      advice: r.advice,
      affected: r.affected,
      weeks: r.weeks.map((w) => ({ ...w, recovered: w.balance })),
      allocations: [],
    };
  });
}
function metrics(rows, field) {
  let intervals = 0,
    covered = 0,
    short = 0,
    peak = 0,
    first = null;
  for (const row of rows) {
    let shortage = 0;
    for (const w of row.weeks) {
      intervals++;
      if (w[field] >= 0) covered++;
      else {
        shortage = Math.max(shortage, -w[field]);
        short -= w[field];
        if (!first || first > w.date) first = w.date;
      }
    }
    peak += shortage;
  }
  const service = covered / intervals;
  const backup = rows.filter((r) => r.options.length).length;
  const plans = rows.filter((r) => r.approved).length;
  return {
    score: Math.round(70 * service + (20 * backup + 10 * plans) / rows.length),
    service: Math.round(1000 * service) / 10,
    backup,
    plans,
    peak,
    short,
    first,
  };
}
function allocate(input, settings, policy) {
  const rows = structuredClone(input),
    used = new Map();
  let spent = 0,
    unpriced = 0;
  const routes = rows.flatMap((row) =>
    row.options.map((a) => ({ row, a, left: a.capacity })),
  );
  const cost = (a) => a.cents || Infinity;
  routes.sort(({ a }, { a: b }) =>
    policy === "Speed"
      ? a.index - b.index || cost(a) - cost(b)
      : cost(a) - cost(b) || a.index - b.index,
  );
  // Commit available lots to the earliest unresolved deficit. Capacity is
  // consumed once per horizon, even if that shortage continues for weeks.
  const passes = settings.buffer ? [false, true] : [false];
  for (const safety of passes)
    for (let i = 0; i < rows[0].weeks.length; i++) {
      const order =
        policy === "Coverage"
          ? routes
              .slice()
              .sort((x, y) => x.row.options.length - y.row.options.length)
          : routes;
      for (const entry of order) {
        const { row, a } = entry;
        if (!entry.left || a.index > i || (!a.cents && settings.budget != null))
          continue;
        const gap = (safety ? row.safety : 0) - row.weeks[i].recovered;
        if (gap <= 0) continue;
        const limit = (settings.cap ?? Infinity) - (used.get(a.supplier) || 0);
        const affordable =
          settings.budget == null
            ? Infinity
            : Math.floor((settings.budget - spent) / a.cents);
        const qty =
          row.multiple *
          Math.min(
            Math.ceil(gap / row.multiple),
            Math.floor(Math.min(limit, entry.left, affordable) / row.multiple),
          );
        if (!qty || !Number.isSafeInteger(spent + qty * a.cents)) continue;
        entry.left -= qty;
        spent += qty * a.cents;
        if (!a.cents) unpriced += qty;
        used.set(a.supplier, (used.get(a.supplier) || 0) + qty);
        for (let j = a.index; j < row.weeks.length; j++)
          row.weeks[j].recovered += qty;
        let allocation = row.allocations.find((v) => v.supplier === a.supplier);
        if (!allocation) {
          allocation = {
            supplier: a.supplier,
            qty: 0,
            cents: a.cents,
            date: row.weeks[a.index].date,
            deadline: shift(row.weeks[a.index].date, -a.lead),
          };
          row.allocations.push(allocation);
        }
        allocation.qty += qty;
      }
    }
  return { policy, rows, spent, unpriced, metrics: metrics(rows, "recovered") };
}
export function twin(db, risks, scenario = {}, today) {
  if (!db.sync?.plan) return null;
  const settings = { ...defaults, ...scenario };
  const base = simulate(db, risks, defaults, today);
  const stressed = simulate(db, risks, settings, today);
  const candidates = ["Coverage", "Cost", "Speed"].map((policy) =>
    allocate(stressed, settings, policy),
  );
  candidates.sort(
    (a, b) =>
      b.metrics.score - a.metrics.score ||
      a.metrics.short - b.metrics.short ||
      a.unpriced - b.unpriced ||
      a.spent - b.spent,
  );
  const winner = candidates[0];
  const tasks = [];
  for (const row of winner.rows) {
    const first = row.weeks.find((w) => w.balance < 0);
    const gap = row.weeks.find((w) => w.recovered < 0);
    for (const a of row.allocations)
      tasks.push({
        sku: row.id,
        due: a.deadline,
        action:
          "Confirm " +
          a.qty +
          " units from " +
          a.supplier +
          " by " +
          a.date +
          ". " +
          (row.approved
            ? "Review recovery activation."
            : "Submit a recovery plan for approval."),
        supplier: a.supplier,
        qty: a.qty,
        arrival: a.date,
      });
    if (gap)
      tasks.push({
        sku: row.id,
        due: gap.date,
        action:
          "Resequence " +
          (row.products.join(", ") || "production") +
          " or expedite supply. Uncovered peak: " +
          Math.max(...row.weeks.map((w) => -w.recovered)) +
          " units.",
      });
    if (!row.options.length || !row.approved)
      tasks.push({
        sku: row.id,
        due: first?.date || winner.rows[0].weeks[0].date,
        action: !row.options.length
          ? "Verify capacity and qualify an independent mapped alternate."
          : "Review continuity coverage and obtain approval.",
      });
  }
  tasks.sort((a, b) => a.due.localeCompare(b.due));
  return {
    today,
    title: db.sync.plan.title,
    start: db.sync.plan.start,
    currency: db.currency,
    siteName: db.network?.sites.find((x) => x.id === settings.site)?.name || "",
    settings,
    base: metrics(base, "balance"),
    stress: metrics(stressed, "balance"),
    ...winner,
    weekly: winner.rows[0].weeks.map((w, i) => ({
      date: w.date,
      base: base.reduce((sum, r) => sum + Math.max(0, -r.weeks[i].balance), 0),
      stress: winner.rows.reduce(
        (sum, r) => sum + Math.max(0, -r.weeks[i].balance),
        0,
      ),
      recovery: winner.rows.reduce(
        (sum, r) => sum + Math.max(0, -r.weeks[i].recovered),
        0,
      ),
    })),
    tasks,
    comparison: candidates.map(({ policy, metrics, spent, unpriced }) => ({
      policy,
      ...metrics,
      spent,
      unpriced,
    })),
  };
}
