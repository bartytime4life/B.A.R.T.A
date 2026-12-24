import { day, open, selfReview } from "./model.mjs";
import { shift } from "./desk/planning.mjs";
import { check, stamp, text } from "./compliance.mjs";
import { exposure } from "./continuity.mjs";
import { modelNetwork } from "./assets/cascade.mjs";

const system = { name: "Control tower", id: 0 };
const record = (item, user, event, notes = "") =>
  item.log.unshift({ ...stamp(user), event, notes });
export const towerActions = [
  "setTowerRule",
  "claimException",
  "respondException",
  "reviewException",
  "releaseException",
];
const queues = {
  Shortage: "Planner",
  Inbound: "Buyer",
  Outage: "Buyer",
  Disruption: "Buyer",
  Contingency: "Planner",
  Quality: "Quality",
  Intelligence: "Quality",
};

export function monitorTower(db, today = day()) {
  const tower = (db.tower ??= { cases: [], daily: [] });
  tower.rules ??= Object.entries(queues).map(([kind, team]) => ({
    kind,
    team,
    critical: 1,
    high: 3,
  }));
  const pending = new Map(
    tower.cases.filter((c) => !c.closed).map((c) => [c.key, c]),
  );
  const { rows, sites } = modelNetwork(
    db,
    exposure(db, undefined, today),
    today,
  );
  const products = new Set();
  let short = 0,
    late = 0;
  function flag(
    kind,
    ref,
    critical,
    detail,
    next,
    scope = "",
    fingerprint = "",
  ) {
    const key = JSON.stringify([kind, ref, scope]);
    let c = pending.get(key);
    pending.delete(key);
    const severity = critical ? "Critical" : "High";
    if (!c) {
      const rule = tower.rules.find((r) => r.kind === kind);
      c = {
        id: "EX-" + (tower.cases.length + 1),
        key,
        kind,
        ref,
        opened: today,
        status: "New",
        team: rule.team,
        criticalDays: rule.critical,
        due: shift(today, critical ? rule.critical : rule.high),
        severity,
        log: [],
      };
      tower.cases.unshift(c);
      record(c, system, "Routed to " + c.team, detail);
    } else if (
      c.detail !== detail ||
      c.severity !== severity ||
      c.fingerprint !== fingerprint
    ) {
      record(c, system, "Impact updated", detail);
      if (critical && c.severity !== "Critical")
        c.due = [c.due, shift(today, c.criticalDays ?? 1)].sort()[0];
      if (["Review", "Monitoring"].includes(c.status)) c.status = "Working";
    }
    Object.assign(c, { detail, next, severity, fingerprint });
  }
  for (const r of rows) {
    const first = r.weeks.find((w) => w.balance < 0);
    if (!first) continue;
    short++;
    for (const p of r.products) products.add(p);
    const peak = Math.max(...r.weeks.map((w) => -w.balance));
    flag(
      "Shortage",
      r.id,
      first.date <= shift(today, 7),
      peak +
        " units short at peak · first " +
        first.date +
        " · " +
        (r.products.join(", ") || "No product links"),
      "Check the production sequence and expedite receipts. " + r.advice,
      db.planEpoch,
    );
  }
  const orders = db.orders.filter(open);
  for (const o of orders) {
    const ack = o.portal?.ack;
    const declined = ack?.status === "Declined";
    const delayed =
      o.portal?.shipments
        ?.filter(
          (s) => s.status === "In transit" && (s.eta < today || s.eta > o.due),
        )
        .map((s) => s.eta)
        .sort() || [];
    if (o.due < today) late++;
    if (o.due < today || declined || ack?.date > o.due || delayed.length)
      flag(
        "Inbound",
        o.id,
        declined || o.due < today,
        o.supplier +
          " · due " +
          o.due +
          " · " +
          (declined ? "declined" : o.due < today ? "overdue" : "at risk") +
          (ack?.date ? " · promised " + ack.date : "") +
          (delayed.length ? " · shipment ETA " + delayed.join(", ") : ""),
        "Confirm a revised arrival with the supplier and review affected production orders.",
      );
  }
  for (const s of sites.filter((s) => s.incident)) {
    const e = db.network.events.find((e) => e.site === s.id && !e.closed);
    flag(
      "Outage",
      s.id,
      e.percent >= 50 || e.due < today,
      s.name +
        " · " +
        e.percent +
        "% capacity loss through " +
        e.due +
        " · " +
        (s.materials.join(", ") || "No mapped materials"),
      "Verify recovery with the facility and check independent alternate routes.",
    );
  }
  for (const f of db.continuity || [])
    for (const i of f.incidents.filter((i) => i.status !== "Resolved"))
      flag(
        "Disruption",
        f.id,
        i.severity === "Critical" || i.due < today,
        i.id +
          " · " +
          i.supplier +
          " · " +
          i.title +
          " · " +
          i.severity +
          " · recovery due " +
          i.due,
        "Validate stock coverage and coordinate the supplier recovery plan.",
        i.id,
      );
  for (const q of db.quality || []) {
    if (q.scar && q.scar.status !== "Closed" && q.scar.due <= today)
      flag(
        "Quality",
        q.id,
        q.scar.due < today,
        q.supplier +
          " · " +
          q.sku +
          " · " +
          q.scar.id +
          " · " +
          q.scar.status +
          " · due " +
          q.scar.due,
        "Request corrective evidence and arrange independent quality verification.",
      );
  }
  for (const p of db.twinPlans || [])
    if (!p.archived && p.status === "Approved") {
      const overdue = p.result.tasks.filter(
        (x, i) => x.due < today && !p.done.some((d) => d.index === i),
      );
      if (overdue.length)
        flag(
          "Contingency",
          p.id,
          true,
          p.name + " · " + overdue.length + " overdue tasks · " + p.owner,
          "Review the approved checklist and record evidence for completed tasks.",
        );
    }
  for (const w of db.watches || [])
    if (!w.stopped) {
      const signals = w.signals.filter((e) => e.current && !e.review);
      if (signals.length)
        flag(
          "Intelligence",
          w.id,
          false,
          w.place + " · " + signals.length + " unreviewed signals",
          "Verify the sources and record a risk assessment.",
          "",
          signals
            .map((e) => e.id)
            .sort()
            .join(","),
        );
    }
  for (const c of pending.values()) {
    c.closed = today;
    c.status = "Cleared";
    record(c, system, "Source cleared");
  }
  const active = tower.cases.filter((c) => !c.closed);
  for (const c of active)
    if (!c.escalated && c.due < today && c.status !== "Monitoring") {
      c.escalated = today;
      record(c, system, "Escalated to approvers", "Response deadline passed");
    }
  const stats = {
    date: today,
    active: active.length,
    critical: active.filter((c) => c.severity === "Critical").length,
    escalated: active.filter((c) => c.escalated && c.status !== "Monitoring")
      .length,
    short,
    products: products.size,
    orders: orders.length,
    late,
    materials: db.sync?.plan?.materials.length || 0,
  };
  tower.daily = [
    ...tower.daily.filter((d) => d.date !== today).slice(-29),
    stats,
  ];
  return tower;
}

export function towerAction(db, user, cmd) {
  if (cmd.type === "setTowerRule") {
    check(user.role === "Admin", "Access denied.", 403);
    const rule = db.tower?.rules.find((r) => r.kind === cmd.id);
    const { team, critical, high } = cmd.data || {};
    check(rule && Object.values(queues).includes(team), "Select a queue.");
    check(
      Number.isInteger(critical) &&
        Number.isInteger(high) &&
        critical >= 0 &&
        critical <= high &&
        high <= 30,
      "Choose 0–30 days. Critical cases must be due first or at the same time.",
    );
    Object.assign(rule, { team, critical, high, updated: stamp(user) });
    return (
      rule.kind +
      " routed to " +
      team +
      " · Critical " +
      critical +
      "d · High " +
      high +
      "d"
    );
  }
  const operator = ["Buyer", "Planner", "Quality", "Admin"].includes(user.role);
  const reviewer = ["Approver", "Admin"].includes(user.role);
  check(
    cmd.type === "reviewException" ? reviewer : operator,
    "Access denied.",
    403,
  );
  const c = db.tower?.cases.find((c) => c.id === cmd.id && !c.closed);
  check(c, "Exception no longer active.");
  const data = cmd.data || {};
  if (cmd.type === "claimException") {
    check(c.status === "New", "Already claimed.");
    c.owner = { id: user.id, name: user.name };
    c.status = "Working";
    record(c, user, "Claimed");
  } else if (cmd.type === "releaseException") {
    check(
      c.status === "Working" &&
        (user.id === c.owner.id || user.role === "Admin"),
      "Owner or admin required.",
      403,
    );
    record(c, user, "Returned to " + c.team, text(data.notes, 500));
    delete c.owner;
    c.status = "New";
  } else if (cmd.type === "respondException") {
    check(
      c.status === "Working" && c.owner.id === user.id,
      "Only the current owner can respond.",
      403,
    );
    record(c, user, "Response submitted", text(data.notes, 500));
    c.status = "Review";
  } else {
    check(
      c.status === "Review" &&
        (c.owner.id !== user.id || selfReview(db, user)),
      "Independent review required.",
      403,
    );
    check(["Accept", "Return"].includes(data.decision), "Choose a decision.");
    const accepted = data.decision === "Accept";
    record(
      c,
      user,
      accepted ? "Response accepted" : "Response returned",
      text(data.notes, 500),
    );
    c.status = accepted ? "Monitoring" : "Working";
  }
  return c.id + " · " + c.status;
}
