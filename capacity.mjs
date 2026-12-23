import { check, text } from "./compliance.mjs";
import { shift } from "./desk/planning.mjs";

// Per-unit routings consume all assigned centers in the same weekly bucket.
export function configureCapacity(state, plan, c) {
  const centers = (state.centers ??= []);
  const index = centers.findIndex((x) => x.id === c.id);
  check(!c.id || index >= 0, "Select an existing work center.");
  if (c.type === "removeCenterCapacity") {
    check(index >= 0, "Select a work center.");
    return centers.splice(index, 1)[0].name + " removed from preview";
  }
  const data = c.data || {};
  const name = text(data.name, 60);
  check(
    !centers.some(
      (x) => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase(),
    ),
    "Use a unique work center name.",
  );
  const minutes = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1000000;
  for (const key of ["regular", "overtime", "downtime"]) {
    const a = data[key];
    check(
      Array.isArray(a) && a.length === plan.weeks && a.every(minutes),
      "Enter whole minutes for each week.",
    );
  }
  check(
    data.downtime.every((n, i) => n <= data.regular[i]),
    "Downtime exceeds regular capacity.",
  );
  check(
    Array.isArray(data.rates) &&
      data.rates.length === plan.products.length &&
      data.rates.every(minutes) &&
      data.rates.some(Boolean),
    "Assign at least one product and enter whole minutes per unit.",
  );
  const id = c.id || "WC-" + (state.nextCenter = (state.nextCenter || 0) + 1);
  const row = {
    id,
    name,
    regular: data.regular,
    overtime: data.overtime,
    downtime: data.downtime,
    rates: data.rates,
  };
  if (index >= 0) centers[index] = row;
  else {
    check(centers.length < 40, "Up to 40 work centers per plan.");
    centers.push(row);
  }
  return name + " · Capacity saved";
}

export function levelCapacity(plan, products, state, today) {
  const centers = state?.centers || [];
  const dates = Array.from({ length: plan.weeks }, (_, i) =>
    shift(plan.start, 7 * i),
  );
  const open = dates.filter((d) => shift(d, 7) <= today).length;
  const moves = [];
  const builds = products.map((p) => p.forecast.slice());
  for (const [i, p] of plan.products.entries()) {
    const approved = state?.live?.capacity?.schedule.find((s) => s.id === p.id);
    if (approved)
      for (let j = 0; j < open; j++) builds[i][j] = approved.build[j];
  }
  // Carry previously scheduled prebuilds across a weekly boundary exactly once.
  for (const move of state?.live?.capacity?.moves || []) {
    if (move.to >= open || move.from < open) continue;
    const i = products.findIndex((p) => p.id === move.id);
    const n = Math.min(
      move.qty,
      builds[i][move.from] - products[i].orders[move.from],
    );
    if (n > 0) {
      builds[i][move.from] -= n;
      moves.push({ ...move, qty: n, frozen: true });
    }
  }
  if (
    !centers.length &&
    !moves.length &&
    !builds.some((row, i) => row.some((n, j) => n !== products[i].forecast[j]))
  )
    return null;
  const resources = centers.map((c) => ({
    ...c,
    weeks: dates.map((date, j) => {
      const regular = c.regular[j] - c.downtime[j];
      const before = builds.reduce((s, a, i) => s + a[j] * c.rates[i], 0);
      const firm = products.reduce(
        (sum, p, i) => sum + p.orders[j] * c.rates[i],
        0,
      );
      return {
        date,
        firm,
        regular,
        limit: regular + c.overtime[j],
        before,
        used: before,
        closed: j < open,
      };
    }),
  }));
  const evaluate = (order) => {
    const trial = structuredClone({ resources, moves, builds });
    return allocate(trial, products, dates, open, order);
  };
  const indexes = products.map((_, i) => i);
  const loads = indexes.map((i) =>
    resources.reduce((sum, r) => sum + r.rates[i], 0),
  );
  const routesPerProduct = indexes.map(
    (i) => resources.filter((r) => r.rates[i]).length,
  );
  const candidates = [evaluate(indexes)];
  if (candidates[0].moves.some((m) => !m.frozen) || candidates[0].over) {
    const orders = [
      indexes.slice().reverse(),
      indexes.slice().sort((a, b) => routesPerProduct[b] - routesPerProduct[a]),
      indexes.slice().sort((a, b) => loads[b] - loads[a]),
    ];
    const seen = new Set([indexes.join(",")]);
    for (const order of orders) {
      if (seen.has(order.join(","))) continue;
      seen.add(order.join(","));
      candidates.push(evaluate(order));
    }
  }
  candidates.sort(
    (a, b) => a.over - b.over || a.extra - b.extra || a.unitWeeks - b.unitWeeks,
  );
  const best = candidates[0];
  for (const [i, p] of plan.products.entries())
    p.scheduledBuild = best.schedule[i].build;
  return { ...best, trials: candidates.length };
}

function allocate({ resources, moves, builds }, products, dates, open, order) {
  const routes = products.map((_, i) =>
    resources.filter((r) => r.rates[i] > 0),
  );
  // Resolve the earliest overloaded bucket first. Prefer regular capacity,
  // then permitted overtime. A moved unit cannot create another overload.
  for (let j = open; j < dates.length; j++) {
    for (const overtime of [false, true]) {
      for (const i of order) {
        const p = products[i];
        const route = routes[i];
        let flexible = builds[i][j] - p.orders[j];
        if (!route.length || !flexible) continue;
        for (let k = j - 1; k >= open && flexible > 0; k--) {
          const excess = Math.max(
            ...route.map((r) =>
              Math.ceil((r.weeks[j].used - r.weeks[j].limit) / r.rates[i]),
            ),
          );
          if (excess <= 0) break;
          const qty = Math.min(
            excess,
            flexible,
            1000000 - builds[i][k],
            ...route.map((r) => {
              const w = r.weeks[k];
              return Math.floor(
                ((overtime ? w.limit : w.regular) - w.used) / r.rates[i],
              );
            }),
          );
          if (qty <= 0) continue;
          for (const r of route) {
            r.weeks[j].used -= qty * r.rates[i];
            r.weeks[k].used += qty * r.rates[i];
          }
          flexible -= qty;
          builds[i][j] -= qty;
          builds[i][k] += qty;
          moves.push({ id: p.id, from: j, to: k, qty });
        }
      }
    }
  }
  let over = 0,
    extra = 0;
  for (const r of resources)
    for (const w of r.weeks) {
      w.over = Math.max(0, w.used - w.limit);
      w.extra = Math.max(0, Math.min(w.used, w.limit) - w.regular);
      if (!w.closed) {
        over += w.over;
        extra += w.extra;
      }
    }
  return {
    unitWeeks: moves.reduce((s, m) => s + (m.from - m.to) * m.qty, 0),
    resources,
    moves,
    over,
    extra,
    unmapped: products.filter((_, i) => !routes[i].length).map((p) => p.id),
    schedule: products.map((p, i) => ({
      id: p.id,
      build: builds[i],
    })),
  };
}
