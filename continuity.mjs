import { day, committed, open, selfReview } from "./model.mjs";
import { shift } from "./desk/planning.mjs";
import { check, text, date, stamp } from "./compliance.mjs";
import { scorecards } from "./performance.mjs";

export const continuityActions = [
  "reportDisruption",
  "updateDisruption",
  "addSource",
  "reviewSource",
  "writeContinuity",
  "reviewContinuity",
  "exercisePlan",
  "activatePlan",
  "recoverPlan",
];
export const continuityRoles = [
  "Admin",
  "Planner",
  "Buyer",
  "Quality",
  "Approver",
];
function integer(v, min = 1) {
  const n = Number(v);
  check(
    ["number", "string"].includes(typeof v) &&
      String(v).trim() &&
      Number.isInteger(n) &&
      n >= min &&
      n <= 1000000,
    "Check quantity or days.",
  );
  return n;
}
function future(v) {
  check(date(v) > day(), "Choose a future date.");
  return v;
}
const primaryFor = (db, x) =>
  db.plan?.materials.find((m) => m.id === x.id)?.supplier || x.supplier || "";
const fileFor = (db, id) => db.continuity?.find((f) => f.id === id);

export function exposure(db, cards = scorecards(db), today = day()) {
  const since = shift(today, -364);
  const suppliers = new Map(cards.map((c) => [c.name, c]));
  const volumes = new Map(),
    incoming = new Map();
  for (const order of db.orders.filter(committed)) {
    for (const l of order.lines) {
      if (!l.sku) continue;
      if (open(order) && l.received < l.qty) {
        if (!incoming.has(l.sku)) incoming.set(l.sku, new Set());
        incoming.get(l.sku).add(order);
      }
      if (order.date >= since && order.date <= today) {
        if (!volumes.has(l.sku)) volumes.set(l.sku, new Map());
        const counts = volumes.get(l.sku);
        counts.set(order.supplier, (counts.get(order.supplier) || 0) + l.qty);
      }
    }
  }
  return db.inventory.map((x) => {
    const f = fileFor(db, x.id),
      primary = primaryFor(db, x);
    const plan = f?.plans[0],
      active = f?.responses.find((r) => !r.closed);
    const incidents = (f?.incidents || []).filter(
      (i) => i.status !== "Resolved",
    );
    const pending = [...(incoming.get(x.id) || [])];
    const late = pending.filter(
      (o) =>
        o.due < today ||
        o.portal?.ack?.status === "Declined" ||
        o.portal?.ack?.date > o.due ||
        o.portal?.shipments?.some(
          (s) =>
            s.status === "In transit" &&
            (s.eta < today || s.eta > o.due) &&
            o.lines.some((l, n) => l.sku === x.id && s.remaining[n] > 0),
        ),
    );
    const counts = [...(volumes.get(x.id) || [])].sort((a, b) => b[1] - a[1]);
    const total = counts.reduce((n, [, q]) => n + q, 0);
    const share = total ? Math.round((counts[0][1] * 1000) / total) / 10 : null;
    function issue(name) {
      const c = suppliers.get(name);
      if (!name) return "No primary";
      if (!c) return "Supplier unavailable";
      if (incidents.some((i) => i.supplier === name)) return "Disruption";
      if (c?.qualification.blocked) return "Qualification hold";
      if (c?.risk === "High") return "High supplier risk";
      if (late.some((o) => o.supplier === name))
        return "Delayed or declined PO";
    }
    const routes = (f?.sources || [])
      .filter((a) => a.status !== "Retired" && a.status !== "Rejected")
      .map((a) => {
        const reason =
          a.status !== "Approved"
            ? a.status
            : a.unit !== x.unit
              ? "Unit changed"
              : a.supplier === primary
                ? "Now primary"
                : a.until < today
                  ? "Expired"
                  : issue(a.supplier) ||
                    (plan && a.lead > plan.days
                      ? "Too slow"
                      : plan && a.capacity < plan.qty
                        ? "Insufficient capacity"
                        : "");
        const projectedShare = plan
          ? Math.round(
              (1000 *
                Math.max(
                  (volumes.get(x.id)?.get(a.supplier) || 0) + plan.qty,
                  counts[0]?.[1] || 0,
                )) /
                (total + plan.qty),
            ) / 10
          : null;
        return {
          projectedShare,
          id: a.id,
          supplier: a.supplier,
          region: a.region,
          capacity: a.capacity,
          lead: a.lead,
          reason,
        };
      })
      .sort((a, b) => a.lead - b.lead);
    const ready = routes.filter((a) => !a.reason);
    const state = !plan
      ? "Missing"
      : plan.primary !== primary || plan.unit !== x.unit
        ? "Scope changed"
        : plan.status !== "Approved"
          ? plan.status
          : plan.review < today
            ? "Review overdue"
            : plan.drills[0]?.result === "Fail"
              ? "Drill failed"
              : "Approved";
    const signals = [];
    const problem = issue(primary);
    if (problem) signals.push(problem);
    if (suppliers.get(primary)?.risk === "Watch")
      signals.push("Supplier watch");
    if (incidents.length) signals.push(incidents.length + " open incidents");
    if (incidents.some((i) => i.due < today)) signals.push("Recovery overdue");
    if (late.length) signals.push(late.length + " delayed or declined orders");
    if (!ready.length) signals.push("No ready alternate");
    if (
      ready.length > 1 &&
      new Set(ready.map((a) => a.region.toLowerCase())).size === 1
    )
      signals.push("Alternates share one region");
    if (share >= 80) signals.push("Concentrated purchases");
    if (state !== "Approved") signals.push("Plan · " + state);
    if (active && !ready.some((a) => a.id === active.route))
      signals.push("Active alternate at risk");
    if (active && state !== "Approved")
      signals.push("Active plan needs review");
    if (active && active.deadline < today)
      signals.push("Recovery target missed");
    if (x.summary?.minimum < 0) signals.push("Projected shortage");
    const high =
      incidents.some((i) => i.severity === "Critical" || i.due < today) ||
      (!!problem && !ready.length) ||
      (!!active &&
        (state !== "Approved" ||
          active.deadline < today ||
          !ready.some((a) => a.id === active.route))) ||
      (x.summary?.minimum < 0 && !ready.length);
    return {
      id: x.id,
      primary,
      state,
      risk: high ? "High" : signals.length || active ? "Watch" : "Low",
      signals,
      routes,
      share,
      largest: counts[0]?.[0],
      allocation: counts.map(([name, qty]) => ({
        name,
        qty,
        share: Math.round((qty * 1000) / total) / 10,
      })),
      vendors: counts.length,
      ready: ready.length,
      regions: new Set(ready.map((a) => a.region.toLowerCase())).size,
      late: late.map((o) => o.id),
      incidents: incidents.length,
      next: incidents.map((i) => i.due).sort()[0],
      active: active?.supplier,
      deadline: active?.deadline,
      need: x.summary?.qty || 0,
      minimum: x.summary?.minimum,
    };
  });
}

export function linkRecovery(db, o, link) {
  const f = fileFor(db, link.sku);
  const response = f?.responses.find(
    (a) => a.id === link.response && !a.closed,
  );
  check(response, "Recovery is not active.");
  check(
    !response.request || response.request === o.id,
    "Recovery request already exists.",
  );
  const summary = exposure(db).find((x) => x.id === link.sku);
  const route = summary.routes.find((a) => a.id === response.route);
  check(
    summary.state === "Approved" && route && !route.reason,
    "Recovery route unavailable.",
  );
  check(
    o.lines.length === 1 &&
      o.lines[0].sku === link.sku &&
      o.supplier === route.supplier &&
      o.lines[0].qty >= f.plans[0].qty &&
      o.lines[0].qty <= route.capacity,
    "Check the recovery supplier, SKU and capacity.",
  );
  check(
    o.due >= day(route.lead) && o.due <= response.deadline,
    "Check lead time and recovery deadline.",
  );
  response.request = o.id;
  o.recovery = { sku: f.id, response: response.id };
}
export function continuityAction(db, user, c) {
  const allow = (...roles) =>
    check(
      user.role === "Admin" || roles.includes(user.role),
      "Access denied.",
      403,
    );
  allow("Buyer", "Planner", "Quality", "Approver");
  const x = db.inventory.find((x) => x.id === c.id);
  check(x, "Choose an inventory item.");
  const primary = primaryFor(db, x);
  const v = c.data || {},
    who = stamp(user);
  let f = fileFor(db, c.id);
  if (!f) {
    f = { id: x.id, sources: [], incidents: [], plans: [], responses: [] };
    (db.continuity ??= []).push(f);
  }
  const plan = f.plans[0],
    active = f.responses.find((r) => !r.closed);
  const route = f.sources.find((a) => a.id === v.route);
  const incident = f.incidents.find((i) => i.id === v.incident);
  const review = (item) => {
    allow("Approver");
    check(
      item?.status === "Pending" &&
        (item.uid !== user.id || selfReview(db, user)),
      "Independent approval required.",
    );
    check(["Approved", "Rejected"].includes(v.status), "Choose a decision.");
    item.reviewed = { ...who, notes: text(v.notes, 500) };
    item.status = v.status;
  };
  const buyer = () => allow("Buyer", "Planner");
  let msg;
  switch (c.type) {
    case "reportDisruption": {
      allow("Planner", "Buyer", "Quality");
      const supplier = v.supplier ?? primary;
      check(
        supplier &&
          (supplier === primary ||
            f.sources.some(
              (a) => a.supplier === supplier && a.status === "Approved",
            )),
        "Select a primary or approved supplier.",
      );
      check(
        ["Moderate", "Major", "Critical"].includes(v.severity),
        "Choose severity.",
      );
      check(date(v.due) >= day(), "Check expected recovery.");
      const id = "INC-" + (f.incidents.length + 1);
      f.incidents.unshift({
        ...who,
        id,
        supplier,
        severity: v.severity,
        title: text(v.title),
        due: v.due,
        status: "Open",
        updates: [],
      });
      msg = id + " reported";
      break;
    }
    case "updateDisruption": {
      allow("Planner", "Buyer", "Quality");
      check(
        incident && incident.status !== "Resolved",
        "Select an open disruption.",
      );
      check(["Mitigating", "Resolved"].includes(v.status), "Choose an update.");
      if (v.status === "Mitigating") {
        check(date(v.due) >= day(), "Check expected recovery.");
      }
      incident.updates.unshift({
        ...who,
        status: v.status,
        prior: incident.due,
        notes: text(v.notes, 500),
      });
      if (v.status === "Mitigating") incident.due = v.due;
      incident.status = v.status;
      msg = incident.id + " " + incident.status;
      break;
    }
    case "addSource": {
      allow("Buyer");
      check(
        db.suppliers.some((s) => s.name === v.supplier) &&
          v.supplier !== primary,
        "Select a registered alternate.",
      );
      check(
        !f.sources.some(
          (a) =>
            a.supplier === v.supplier &&
            ["Approved", "Pending"].includes(a.status),
        ),
        "Retire the existing source first.",
      );
      const estimate = Number(v.estimate || 0);
      check(
        Number.isFinite(estimate) &&
          estimate >= 0 &&
          estimate <= 100000000 &&
          +estimate.toFixed(2) === estimate,
        "Check estimated price.",
      );
      f.sources.unshift({
        estimate,
        estimateCurrency: db.currency,
        ...who,
        id: "ALT-" + (f.sources.length + 1),
        supplier: v.supplier,
        unit: x.unit,
        region: text(v.region),
        lead: integer(v.lead, 0),
        capacity: integer(v.capacity),
        until: future(v.until),
        status: "Pending",
      });
      msg = "Alternate submitted";
      break;
    }
    case "reviewSource": {
      if (v.status === "Retired") {
        allow("Buyer", "Approver");
        check(route?.status === "Approved", "Select an approved source.");
        route.retired = { ...who, notes: text(v.notes) };
        route.status = "Retired";
      } else {
        if (v.status === "Approved")
          check(route?.until >= day(), "Source expired.");
        review(route);
      }
      msg = route.id + " " + route.status;
      break;
    }
    case "writeContinuity": {
      buyer();
      check(!active, "End the active response first.");
      check(primary, "Assign a primary source first.");
      f.plans.unshift({
        ...who,
        id: "BCP-" + (f.plans.length + 1),
        primary,
        unit: x.unit,
        owner: text(v.owner),
        qty: integer(v.qty),
        days: integer(v.days),
        trigger: text(v.trigger, 500),
        steps: text(v.steps, 1000),
        review: future(v.review),
        drills: [],
        status: "Pending",
      });
      msg = "Plan submitted";
      break;
    }
    case "reviewContinuity": {
      check(plan && v.plan === plan.id, "Select the current plan.");
      if (v.status === "Approved")
        check(
          plan.review >= day() &&
            plan.primary === primary &&
            plan.unit === x.unit,
          "Revise the plan.",
        );
      review(plan);
      msg = plan.id + " " + plan.status;
      break;
    }
    case "exercisePlan": {
      buyer();
      check(
        plan?.status === "Approved" && !active,
        "Choose an approved inactive plan.",
      );
      check(["Pass", "Fail"].includes(v.result), "Choose a result.");
      plan.drills.unshift({
        ...who,
        result: v.result,
        notes: text(v.notes, 500),
      });
      msg = "Drill recorded";
      break;
    }
    case "activatePlan": {
      buyer();
      const summary = exposure(db).find((r) => r.id === x.id);
      check(
        !active &&
          summary.state === "Approved" &&
          summary.routes.some((a) => a.id === v.route && !a.reason),
        "Select an approved plan and ready alternate.",
      );
      f.responses.unshift({
        ...who,
        id: "REC-" + (f.responses.length + 1),
        route: route.id,
        supplier: route.supplier,
        plan: plan.id,
        deadline: day(plan.days),
        notes: text(v.notes, 500),
      });
      msg = "Recovery activated";
      break;
    }
    case "recoverPlan": {
      buyer();
      check(active, "No active response.");
      active.closed = { ...who, notes: text(v.notes, 500) };
      msg = "Recovery closed";
      break;
    }
    default:
      check(false, "Invalid action.");
  }
  return x.id + " · " + msg;
}
