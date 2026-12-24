import { calculate, shift } from "./desk/planning.mjs";
import { day, selfReview } from "./model.mjs";
import { check, stamp, text, date } from "./compliance.mjs";
import { recommendations } from "./inventory.mjs";
import { budgetProblem } from "./budgets.mjs";
import { exposure } from "./continuity.mjs";
import { activeSignals } from "./intelligence.mjs";
import { modelNetwork } from "./assets/cascade.mjs";
import { configureCapacity, levelCapacity } from "./capacity.mjs";

// Compare frozen publications only with subsequent completed weeks.
export function accuracy(state, run) {
  if (run.status !== "Published") return [];
  return run.result.products.flatMap((p) => {
    const observed = new Map(
      (state.history[p.id] || []).map((h) => [h.week, h.qty]),
    );
    const samples = run.result.dates.flatMap((d, i) =>
      d >= run.review.date && observed.has(d)
        ? [
            {
              actual: observed.get(d),
              forecast: p.forecast[i],
              base: Math.max(p.base[i], p.orders[i]),
            },
          ]
        : [],
    );
    if (!samples.length) return [];
    const volume = samples.reduce((s, x) => s + x.actual, 0);
    const abs = samples.reduce(
      (s, x) => s + Math.abs(x.forecast - x.actual),
      0,
    );
    return [
      {
        id: p.id,
        count: samples.length,
        mae: +(abs / samples.length).toFixed(2),
        baseMae: +mean(samples.map((x) => Math.abs(x.base - x.actual))).toFixed(
          2,
        ),
        bias: +mean(samples.map((x) => x.forecast - x.actual)).toFixed(2),
        wape: volume ? +((100 * abs) / volume).toFixed(1) : null,
      },
    ];
  });
}

export const forecastActions = [
  "saveCenterCapacity",
  "removeCenterCapacity",
  "demandSignal",
  "actualDemand",
  "forecastPolicy",
  "submitForecast",
  "reviewForecast",
  "restoreForecast",
];
const mean = (a) => a.reduce((s, n) => s + n, 0) / a.length;
const units = (x) => Math.max(0, Math.min(1000000, Math.round(x)));
const quantile = (a, q) =>
  [...a].sort((x, y) => x - y)[Math.ceil(a.length * q) - 1];
const distance = (a, b) =>
  Math.round((Date.parse(a) - Date.parse(b)) / 604800000);
const features = (y, i) => [
  y[i - 1],
  y[i - 2],
  y[i - 4],
  mean(y.slice(i - 4, i)),
];

// Center and scale lags and targets, then solve ridge normal equations.
// Positive regularization keeps the system defined even for constant series.
function fit(y) {
  const center = mean(y),
    scale = Math.max(1, Math.sqrt(mean(y.map((x) => (x - center) ** 2))));
  const z = y.map((x) => (x - center) / scale);
  const a = Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: 5 }, (_, j) => (i === j ? 2 : 0)),
  );
  for (let i = 4; i < z.length; i++) {
    const x = features(z, i);
    for (let j = 0; j < 4; j++)
      for (let k = 0; k <= 4; k++) a[j][k] += x[j] * (k === 4 ? z[i] : x[k]);
  }
  for (let i = 0; i < 4; i++) {
    const pivot = a[i][i];
    for (let j = i; j <= 4; j++) a[i][j] /= pivot;
    for (let k = 0; k < 4; k++)
      if (k !== i) {
        const factor = a[k][i];
        for (let j = i; j <= 4; j++) a[k][j] -= a[i][j] * factor;
      }
  }
  return (values) =>
    center +
    features(values, values.length).reduce(
      (v, x, i) => v + (x - center) * a[i][4],
      0,
    );
}
const models = {
  "Lag regression": fit,
  "Recent mean": () => (y) => mean(y.slice(-4)),
  "Four-week cycle": () => (y) => y.at(-4),
  "Last week": () => (y) => y.at(-1),
};
function predict(p, history, start, policy, today, live) {
  const elapsed = Math.max(
    0,
    Math.floor((Date.parse(today) - Date.parse(start)) / 604800000),
  );
  const first = shift(start, 7 * elapsed);
  const points = (history || []).filter(
    (h) => h.week < first && shift(h.week, 7) <= today,
  );
  const tail = [];
  for (let i = points.length - 1; i >= 0 && tail.length < 104; i--) {
    if (tail.length && shift(points[i].week, 7) !== tail[0].week) break;
    tail.unshift(points[i]);
  }
  const last = tail.at(-1)?.week;
  const gap = last ? distance(first, last) - 1 : null;
  const reason =
    elapsed >= p.forecast.length
      ? "Load a current plan"
      : tail.length < 12
        ? "Need 12 consecutive completed weeks"
        : gap > 8
          ? "History more than eight weeks behind plan"
          : "";
  const result = {
    id: p.id,
    name: p.name,
    count: tail.length,
    last,
    gap,
    reason,
    base: p.forecast,
    orders: p.orders,
    model: "Plan",
    errors: [],
    scores: [],
  };
  const values = tail.map((h) => h.qty);
  const forecast = p.forecast.map((q, i) =>
    i < elapsed ? live.forecast[i] : q,
  );
  if (!reason) {
    const begin = Math.max(8, values.length - 16);
    const tests = Object.entries(models)
      .map(([name, train]) => {
        const errors = [];
        for (let j = begin; j < values.length; j++) {
          const prefix = values.slice(0, j);
          const predicted = units(train(prefix)(prefix));
          errors.push({ week: tail[j].week, delta: values[j] - predicted });
        }
        return {
          name,
          errors,
          mae: mean(errors.map((e) => Math.abs(e.delta))),
        };
      })
      .sort((a, b) => a.mae - b.mae);
    const winner = tests[0];
    result.model = winner.name;
    result.errors = winner.errors;
    result.scores = tests.map(({ name, mae }) => ({
      name,
      mae: +mae.toFixed(2),
    }));
    const recent = mean(values.slice(-2)),
      prior = mean(values.slice(-8, -2));
    const signal = Math.max(
      -0.35,
      Math.min(0.35, (recent - prior) / Math.max(1, prior)),
    );
    result.signal = Math.round(signal * 100);
    const train = models[winner.name](values);
    for (let i = -gap; i < p.forecast.length - elapsed; i++) {
      const raw = units(train(values));
      values.push(raw);
      if (i >= 0) {
        const sensed = raw * (1 + signal * 0.5 ** (i + gap + 1));
        forecast[i + elapsed] = units(
          (policy.weight * sensed +
            (100 - policy.weight) * p.forecast[i + elapsed]) /
            100,
        );
      }
    }
  }
  // Apply the firm-order floor separately so scenario growth never inflates bookings.
  result.unconstrained = forecast;
  result.forecast = forecast.map((x, i) => Math.max(x, p.orders[i]));
  return result;
}

export function outlook(db, today = day()) {
  if (!db.sync?.plan) return null;
  const policy = db.prediction?.policy || { weight: 70, service: 95 };
  const plan = structuredClone(db.sync.plan);
  // Always blend against the original input, never against our last publication.
  const products = db.plan.products.map((p, i) =>
    predict(
      p,
      db.prediction?.history?.[p.id],
      plan.start,
      policy,
      today,
      plan.products[i],
    ),
  );
  const materials = [];
  for (const [i, p] of plan.products.entries()) {
    delete p.scheduledBuild;
    const proposal = products[i];
    proposal.signals = (db.prediction?.signals || []).filter(
      (s) => s.id === p.id && shift(s.week, 7) > today,
    );
    for (const s of proposal.signals) {
      const j = distance(s.week, plan.start);
      proposal.unconstrained[j] = units(proposal.unconstrained[j] + s.delta);
      proposal.forecast[j] = Math.max(proposal.unconstrained[j], p.orders[j]);
    }
    p.forecast = proposal.forecast;
  }
  for (const m of plan.materials) {
    const item = db.inventory.find((x) => x.id === m.id);
    const inputs = plan.products.flatMap((p, i) =>
      Object.hasOwn(p.bom, m.id)
        ? [{ factor: p.bom[m.id], errors: products[i].errors }]
        : [],
    );
    const residuals = [];
    for (const e of inputs[0]?.errors || []) {
      const terms = inputs.map(
        (x) => x.errors.find((t) => t.week === e.week)?.delta * x.factor,
      );
      if (terms.every(Number.isFinite))
        residuals.push(terms.reduce((a, b) => a + b, 0));
    }
    const windows = [];
    const lead = Math.max(1, m.lead);
    for (let i = lead; i <= residuals.length; i++)
      windows.push(residuals.slice(i - lead, i).reduce((s, x) => s + x, 0));
    const buffer =
      windows.length >= 4
        ? Math.max(0, quantile(windows, policy.service / 100))
        : 0;
    const safety = Math.max(item.safety, Math.min(1000000, buffer));
    materials.push({
      id: m.id,
      name: m.name,
      supplier: item.supplier || m.supplier,
      lead: m.lead,
      base: item.safety,
      safety,
      windows: windows.length,
      capped: buffer > 1000000,
      price: item.price,
      auto: item.auto,
      waiting: item.summary.waiting || "",
      hold: item.summary.hold || "",
    });
    m.safety = safety;
  }
  const beforeLeveling =
    db.prediction?.centers?.length || db.prediction?.live?.capacity
      ? calculate(plan)
      : null;
  const capacity = levelCapacity(plan, products, db.prediction, today);
  const output = calculate(plan);
  if (capacity) {
    capacity.changes = output.materials.flatMap((m, i) =>
      m.buckets.flatMap((b, j) => {
        const prior = beforeLeveling.materials[i].buckets[j];
        if (prior.demand === b.demand && prior.proposed === b.proposed)
          return [];
        return [
          {
            id: m.id,
            week: b.date,
            release: b.release,
            original: prior.demand,
            demand: b.demand,
            priorLot: prior.proposed,
            lot: b.proposed,
            expedite: b.proposed > prior.proposed && b.release < today,
          },
        ];
      }),
    );
  }
  const current = calculate(db.sync.plan);
  // Re-evaluate holds and reorder targets on an isolated inventory view.
  const view = {
    ...db,
    inventory: db.inventory.map((item) => ({ ...item })),
    sync: { ...db.sync, plan },
  };
  recommendations(view);
  if (db.network?.sites.length) {
    const alerts = new Map(
      (db.watches || [])
        .filter((w) => !w.stopped)
        .map((w) => [w.id, activeSignals(w).length]),
    );
    view.network = {
      ...db.network,
      sites: db.network.sites.map((s) => ({
        ...s,
        alerts: alerts.get(s.watch) || 0,
      })),
    };
  }
  const network = modelNetwork(view, exposure(view, undefined, today), today);
  for (const [i, m] of materials.entries()) {
    const buckets = output.materials[i].buckets;
    m.weeks = buckets.map(
      ({ date, demand, receipt, expired, baseline, release, proposed }) => ({
        date,
        demand,
        receipt,
        expired,
        baseline,
        release,
        proposed,
      }),
    );
    m.qty = buckets.reduce((n, b) => n + b.proposed, 0);
    m.previous = current.materials[i].buckets.reduce(
      (n, b) => n + b.proposed,
      0,
    );
    const first = buckets.find((b) => b.proposed);
    m.release = first?.release;
    m.due = first?.date;
    m.firstQty = first?.proposed || 0;
    m.peak = Math.max(0, ...buckets.map((b) => -b.baseline));
    const item = view.inventory.find((x) => x.id === m.id);
    const risk = network.rows.find((r) => r.id === m.id);
    m.stock = item.available;
    m.multiple = item.multiple;
    m.replenish = item.summary.qty;
    m.center = item.center || "";
    m.hold = item.summary.hold || "";
    if (!m.hold && m.replenish)
      m.hold = budgetProblem(db, {
        center: m.center,
        due: item.summary.due,
        lines: [{ price: m.price, qty: m.replenish }],
      });
    m.exposed = risk.affected;
    m.atRisk = risk.missed;
    const file = db.continuity?.find((f) => f.id === m.id);
    if (
      file?.incidents.some(
        (x) => x.status !== "Resolved" && x.supplier === m.supplier,
      ) ||
      file?.responses.some((x) => !x.closed)
    )
      m.hold = "Continuity review";
    const alternative =
      risk.site &&
      first &&
      risk.options.find(
        (a) =>
          a.mapped &&
          !a.shared.length &&
          !a.compromised &&
          !a.warning &&
          a.capacity >= m.firstQty &&
          shift(today, a.lead) <= m.due &&
          file?.sources.some((s) => s.id === a.id && s.until >= m.due),
      );
    m.alternate = alternative
      ? {
          supplier: alternative.supplier,
          lead: alternative.lead,
          capacity: alternative.capacity,
        }
      : null;
    m.advice =
      !first && m.replenish
        ? m.hold || "Reorder point review"
        : m.atRisk
          ? "Verify exposed receipts"
          : !first
            ? "Covered"
            : m.waiting
              ? "Reconcile " + m.waiting
              : m.hold
                ? m.hold
                : m.capped
                  ? "Review buffer limit"
                  : m.exposed.length
                    ? "Check facility recovery"
                    : first.release < today
                      ? "Expedite or resequence"
                      : first.before < 0
                        ? "Plan purchase"
                        : "Rebuild buffer";
  }
  return {
    title: plan.title,
    start: plan.start,
    epoch: db.planEpoch,
    capacity,
    policy,
    products,
    materials,
    dates: output.weeks,
    currency: db.currency,
  };
}
export function publishInto(db, plan) {
  const live = db.prediction?.live;
  if (!live) return;
  for (const p of plan.products) {
    p.forecast = live.products.find((x) => x.id === p.id).forecast.slice();
    const schedule = live.capacity?.schedule.find((s) => s.id === p.id);
    if (schedule) p.scheduledBuild = schedule.build.slice();
  }
  for (const m of plan.materials)
    m.safety = Math.max(
      m.safety,
      live.materials.find((x) => x.id === m.id).safety,
    );
}
export function forecastAction(db, user, c) {
  const reviewer = c.type === "reviewForecast";
  check(
    user.role === "Admin" || user.role === (reviewer ? "Approver" : "Planner"),
    "Access denied.",
    403,
  );
  check(db.sync?.plan, "Load a production plan first.");
  const state = (db.prediction ??= { history: {}, runs: [] });
  if (["saveCenterCapacity", "removeCenterCapacity"].includes(c.type))
    return configureCapacity(state, db.plan, c);
  const v = c.data || {};
  const pending = state.runs.find((r) => r.status === "Pending");
  if (c.type === "demandSignal") {
    const { id, week, delta } = v;
    const plan = db.plan;
    check(
      plan.products.some((p) => p.id === id) &&
        Array.from({ length: plan.weeks }, (_, i) =>
          shift(plan.start, 7 * i),
        ).includes(week) &&
        shift(week, 7) > day(),
      "Choose an open product week.",
    );
    check(
      Number.isSafeInteger(delta) && Math.abs(delta) <= 1000000,
      "Use a whole adjustment within one million units.",
    );
    const notes = text(v.notes, 300);
    state.signals = (state.signals || []).filter(
      (s) => s.id !== id || s.week !== week,
    );
    if (delta) state.signals.push({ id, week, delta, notes, ...stamp(user) });
    return (
      id +
      " · " +
      week +
      " · " +
      (delta ? "Demand signal " + delta : "Demand signal cleared") +
      " · " +
      notes
    );
  }
  if (c.type === "actualDemand") {
    const rows = text(v.csv, 500000)
      .split(/\r?\n/)
      .map((line) =>
        line
          .split(",")
          .map((s) => s.trim().replace(/^"([^"]*)"$/, "$1"))
          .join(","),
      );
    if (rows[0].trim().toLowerCase() === "product,week,actual") rows.shift();
    check(rows.length > 0 && rows.length <= 10000, "Enter 1–10,000 actuals.");
    const updates = new Map(),
      ids = new Set(db.plan.products.map((p) => p.id));
    for (const line of rows) {
      const cells = line.split(",").map((x) => x.trim());
      const [key, week, n] = cells;
      const id = key.replace(/^'(?=-)/, "");
      check(
        cells.length === 3 && ids.has(id) && /^\d+$/.test(n) && +n <= 1000000,
        "Expected product ID, Monday and whole units (0–1,000,000).",
      );
      check(
        new Date(date(week) + "T00:00:00Z").getUTCDay() === 1 &&
          shift(week, 7) <= day(),
        "Use Mondays of completed weeks.",
      );
      if (!updates.has(id)) updates.set(id, new Map());
      check(!updates.get(id).has(week), "Duplicate product week.");
      updates.get(id).set(week, +n);
    }
    for (const [id, added] of updates) {
      const merged = new Map(
        (state.history[id] || []).map((h) => [h.week, h.qty]),
      );
      for (const [week, qty] of added) merged.set(week, qty);
      state.history[id] = [...merged]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-156)
        .map(([week, qty]) => ({ week, qty }));
    }
    state.updated = stamp(user);
    return rows.length + " actuals imported";
  }
  if (c.type === "forecastPolicy") {
    check(
      [25, 50, 70, 100].includes(v.weight) && [90, 95, 99].includes(v.service),
      "Choose a valid planning policy.",
    );
    state.policy = { weight: v.weight, service: v.service };
    return "Forecast policy updated";
  }
  if (c.type === "restoreForecast") {
    check(state.live, "No published forecast.");
    delete state.live;
    if (pending) pending.status = "Superseded";
    return "Original forecast restored";
  }
  if (c.type === "submitForecast") {
    const result = outlook(db);
    check(
      !result.capacity?.over,
      "Resolve work center overloads before submission.",
    );
    check(
      result.dates.some((d) => shift(d, 7) > day()),
      "Load a current plan.",
    );
    check(
      result.capacity?.resources.length ||
        state.live?.capacity ||
        result.products.some((p) => !p.reason || p.signals.length),
      "Import recent actuals or record a demand signal.",
    );
    check(
      !result.materials.some((m) => m.capped),
      "Review buffers above the inventory limit.",
    );
    if (pending) pending.status = "Superseded";
    const id = "FC-" + ((state.seq || 0) + 1);
    state.seq = (state.seq || 0) + 1;
    state.runs.unshift({ id, ...stamp(user), status: "Pending", result });
    state.runs = state.runs.filter((r, i) => i < 20 || r.id === state.live?.id);
    return id + " · Submitted";
  }
  check(
    pending &&
      pending.id === c.id &&
      (pending.uid !== user.id || selfReview(db, user)),
    "Independent review required.",
  );
  check(["Publish", "Return"].includes(v.decision), "Choose a decision.");
  const notes = text(v.notes, 500);
  if (v.decision === "Publish") {
    check(
      JSON.stringify(pending.result) === JSON.stringify(outlook(db)),
      "Inputs changed. Submit a fresh forecast.",
    );
    state.live = {
      id: pending.id,
      capacity: pending.result.capacity,
      products: pending.result.products.map(({ id, unconstrained }) => ({
        id,
        forecast: unconstrained,
      })),
      materials: pending.result.materials.map(({ id, safety }) => ({
        id,
        safety,
      })),
    };
  }
  pending.review = { ...stamp(user), notes, date: day() };
  pending.status = v.decision === "Publish" ? "Published" : "Returned";
  return pending.id + " · " + pending.status;
}
