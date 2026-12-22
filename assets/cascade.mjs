import { calculate } from "../desk/planning.mjs";
const days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
export const emptyNetwork = () => ({
  sites: [],
  links: [],
  bindings: [],
  events: [],
});

// Edges divide one downstream plant's input across upstream plants.
// Shares are additive. Local damage applies only to remaining capacity.
// Preserve the supplier on linked POs. Only unassigned plan receipts use the primary.
export function modelNetwork(db, risks, today, scenario = null) {
  const sources = new Map(db.orders.map((o) => [o.id, o.supplier]));
  const receipts = (db.sync?.included || [])
    .filter((l) => l.qty && sources.has(l.id))
    .map((l) => ({ ...l, supplier: sources.get(l.id) }));
  return cascade(
    db.network || emptyNetwork(),
    risks,
    db.sync?.plan,
    today,
    scenario,
    receipts,
  );
}
export function cascade(
  network,
  risks,
  plan,
  today,
  scenario = null,
  receipts = [],
) {
  const { sites, links, bindings, events } = network;
  const inputs = new Map(
    sites.map((s) => [s.id, links.filter((e) => e.to === s.id)]),
  );
  const alerts = new Set(sites.filter((s) => s.alerts).map((s) => s.id));
  const names = new Map(sites.map((s) => [s.id, s.name]));
  const open = events.filter((e) => !e.closed);
  const start = plan && plan.start > today ? plan.start : today;
  const outage = new Map(open.map((e) => [e.site, e]));
  const selected = sites.find((s) => s.id === scenario?.site);
  const simulated = new Set();
  if (selected)
    for (const s of sites) {
      if (
        s === selected ||
        (scenario.regional &&
          s.region.toLowerCase() === selected.region.toLowerCase())
      ) {
        simulated.add(s.id);
        outage.set(s.id, { ...scenario, site: s.id, start });
      }
    }
  if (scenario?.blocked)
    for (const site of sites)
      if (site.supplier === scenario.blocked) {
        simulated.add(site.id);
        outage.set(site.id, { start, percent: 100, days: 1000 });
      }
  const memo = new Map();
  function loss(id, date) {
    const key = id + "|" + date;
    if (memo.has(key)) return memo.get(key);
    const event = outage.get(id);
    const elapsed = event ? days(date, event.start) : -1;
    const local =
      event &&
      elapsed >= 0 &&
      (event.days
        ? elapsed < event.days
        : event.due < today || date <= event.due)
        ? event.percent / 100
        : 0;
    let upstream = 0;
    for (const edge of inputs.get(id) || []) {
      // Buffer stock covers the first N consecutive days of upstream disruption.
      const since = origin(edge.from, date);
      if (since && days(date, since) >= edge.buffer)
        upstream += (edge.share / 100) * loss(edge.from, date);
    }
    const result = Math.min(1, local + (1 - local) * upstream);
    memo.set(key, result);
    return result;
  }
  const times = new Map();
  function origin(id, date) {
    const key = id + "|" + date;
    if (times.has(key)) return times.get(key);
    const e = outage.get(id);
    let first =
      e &&
      date >= e.start &&
      (e.days ? days(date, e.start) < e.days : e.due < today || date <= e.due)
        ? e.start
        : null;
    for (const edge of inputs.get(id) || []) {
      const d = origin(edge.from, date);
      if (!d || days(date, d) < edge.buffer) continue;
      const at = new Date(Date.parse(d) + edge.buffer * 86400000)
        .toISOString()
        .slice(0, 10);
      if (!first || at < first) first = at;
    }
    times.set(key, first);
    return first;
  }
  const chains = new Map();
  function ancestry(id) {
    if (chains.has(id)) return chains.get(id);
    const ancestors = new Map([[id, 1]]);
    for (const l of inputs.get(id) || [])
      for (const [site, tier] of ancestry(l.from))
        ancestors.set(site, Math.max(ancestors.get(site) || 0, tier + 1));
    chains.set(id, ancestors);
    return ancestors;
  }
  const model = plan
    ? calculate(plan, { uplift: scenario?.uplift || 0 })
    : { materials: [], products: [] };
  const tiers = new Map(),
    exposed = new Map();
  const siteData = sites.map((s) => ({
    id: s.id,
    name: s.name,
    alerts: s.alerts || 0,
    region: s.region,
    loss: Math.round(100 * loss(s.id, start)),
    simulated: simulated.has(s.id),
    incident: open.some((e) => e.site === s.id),
  }));
  const rows = risks.map((r) => {
    const routes = bindings.filter((b) => b.sku === r.id);
    const root = routes.find((b) => b.supplier === r.primary);
    const chain = root ? ancestry(root.site) : new Map();
    const incoming = receipts
      .filter((l) => l.material === r.id)
      .map((l) => ({
        ...l,
        site: routes.find((b) => b.supplier === l.supplier)?.site,
        index: Math.floor(days(l.date, plan.start) / 7),
      }));
    const exposedChain = new Set(chain.keys());
    for (const l of incoming)
      if (l.site)
        for (const id of ancestry(l.site).keys()) exposedChain.add(id);
    for (const b of routes.filter(
      (b) => b === root || r.routes.some((a) => a.supplier === b.supplier),
    )) {
      for (const [id, t] of ancestry(b.site)) {
        tiers.set(id, Math.max(tiers.get(id) || 0, t));
        if (!exposed.has(id)) exposed.set(id, new Set());
        exposed.get(id).add(r.id);
      }
    }
    const dependencies = Array.from(chain, ([id, tier]) => ({
      id,
      tier,
      loss: Math.round(100 * loss(id, start)),
    })).sort((a, b) => a.tier - b.tier);
    const warnings = [...exposedChain]
      .filter((id) => alerts.has(id))
      .map((id) => names.get(id));
    const products = model.products
      .filter((p) => Object.hasOwn(p.bom, r.id))
      .map((p) => p.id);
    const m = model.materials.find((m) => m.id === r.id);
    let missed = 0,
      need = 0,
      first = null;
    const weeks = [];
    for (const [index, b] of (m?.buckets || []).entries()) {
      let unassigned = b.receipt,
        raw = 0;
      for (const l of incoming.filter((l) => l.index === index)) {
        unassigned -= l.qty;
        if (l.date >= today)
          raw +=
            l.qty *
            (scenario?.blocked && l.supplier === scenario.blocked
              ? 1
              : l.site
                ? loss(l.site, l.date)
                : 0);
      }
      if (b.date >= today)
        raw +=
          Math.max(0, unassigned) *
          (scenario?.blocked && scenario.blocked === r.primary
            ? 1
            : root
              ? loss(root.site, b.date)
              : 0);
      const lost = Math.min(b.receipt, Math.max(0, Math.ceil(raw - 1e-9)));
      missed += lost;
      const balance = b.baseline - missed;
      if (balance < 0 && missed && !first) first = b.date;
      need = Math.max(need, Math.max(0, -balance) - Math.max(0, -b.baseline));
      weeks.push({
        date: b.date,
        demand: b.demand,
        receipt: b.receipt,
        expired: b.expired,
        lost,
        balance,
        base: b.baseline,
      });
    }
    const affected = [...exposedChain]
      .filter((id) => outage.has(id))
      .map((id) => names.get(id));
    const share = root ? Math.round(100 * loss(root.site, start)) : 0;
    const options = r.routes
      .filter((a) => !a.reason)
      .map((a) => {
        const b = routes.find((b) => b.supplier === a.supplier);
        const upstream = b ? ancestry(b.site) : new Map();
        const shared = [...upstream.keys()]
          .filter((id) => chain.has(id))
          .map((id) => names.get(id));
        const compromised = [...upstream.keys()].some((id) => outage.has(id));
        return {
          ...a,
          mapped: !!b,
          shared,
          compromised,
          warning: [...upstream.keys()].some((id) => alerts.has(id)),
        };
      });
    const independent = options.filter(
      (a) => a.mapped && !a.compromised && !a.warning && !a.shared.length,
    );
    const shared = [...new Set(options.flatMap((a) => a.shared))];
    const activeRisk =
      r.active &&
      options.some(
        (a) => a.supplier === r.active && (a.compromised || a.shared.length),
      );
    const best = independent.find(
      (a) => a.capacity >= need && (!first || a.lead <= days(first, today)),
    );
    let advice;
    if (!root) advice = "Map the primary facility.";
    else if (activeRisk)
      advice =
        "Reassess active recovery via " +
        r.active +
        ". Its upstream supply is exposed.";
    else if (affected.length || r.incidents || r.risk === "High") {
      if (best)
        advice =
          "Check " +
          best.supplier +
          " · " +
          best.lead +
          "d lead. " +
          (r.state === "Approved"
            ? "Review recovery activation."
            : "Approve the continuity plan first.");
      else if (independent.length)
        advice = "Expedite or split supply. Check capacity and due dates.";
      else if (options.some((a) => !a.mapped))
        advice = "Verify alternate upstream sites before switching.";
      else
        advice = "Seek an independent source and review production sequencing.";
    } else if (warnings.length)
      advice =
        "Verify reported conditions at " +
        warnings.join(", ") +
        " and confirm inbound dates.";
    else if (!independent.length)
      advice = shared.length
        ? "Diversify beyond " + shared.join(", ") + "."
        : "Map and qualify an independent alternate.";
    else if (r.state !== "Approved") advice = "Review the continuity plan.";
    else advice = "Test recovery with " + independent[0].supplier + ".";
    return {
      id: r.id,
      primary: r.primary,
      site: root?.site,
      dependencies,
      warnings,
      depth: Math.max(0, ...chain.values()),
      affected,
      share,
      products,
      shared,
      activeRisk: !!activeRisk,
      options,
      missed,
      first,
      extra: m ? need : null,
      weeks,
      advice,
    };
  });
  return {
    start,
    rows,
    sites: siteData.map((s) => ({
      ...s,
      tier: tiers.get(s.id),
      materials: [...(exposed.get(s.id) || [])],
    })),
  };
}
