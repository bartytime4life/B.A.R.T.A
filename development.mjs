import { day, selfReview } from "./model.mjs";
import { check, text, date, stamp } from "./compliance.mjs";

export const replies = ["planResponse", "goalProgress"];
export const developmentActions = [
  ...replies,
  "scheduleAudit",
  "auditResult",
  "evaluateSupplier",
  "newGoal",
  "newPlan",
  "verifyImprovement",
];
function number(value) {
  check(
    ["number", "string"].includes(typeof value) &&
      String(value).trim() &&
      Number.isFinite(Number(value)) &&
      Math.abs(Number(value)) <= 1e12,
    "Enter a valid measurement.",
  );
  return Number(value);
}
function due(value) {
  check(date(value) >= day(), "Choose today or later.");
  return value;
}
function reached(g, n) {
  return g.target > g.baseline ? n >= g.target : n <= g.target;
}
export function progressSummary(file, today = day()) {
  const records = file?.records || [];
  const latest = records.filter((x) => x.kind === "Evaluation");
  const score = latest[0]?.score;
  const active = records.filter(
    (x) => x.status !== "Closed" && x.kind !== "Evaluation",
  );
  const goals = records.filter((x) => x.kind === "Goal");
  const review = latest[0]?.due;
  const dates = active
    .filter((x) => x.status !== "Follow-up")
    .map((x) => x.due);
  if (review) dates.push(review);
  return {
    score,
    delta: latest.length > 1 ? score - latest[1].score : undefined,
    audits: active.filter((x) => x.kind === "Audit").length,
    plans: active.filter((x) => x.kind === "Plan").length,
    critical: active.some((x) => x.severity === "Critical"),
    goals: goals.length,
    achieved: goals.filter((x) => x.status === "Closed").length,
    overdue: dates.filter((d) => d < today).length,
    next: dates.sort()[0],
  };
}
export function portalDevelopment(db, name) {
  const file = db.suppliers.find((s) => s.name === name)?.development;
  if (!file) return;
  return file.records
    .filter((x) => ["Goal", "Plan"].includes(x.kind))
    .map(
      ({
        id,
        kind,
        title,
        owner,
        due,
        status,
        severity,
        metric,
        baseline,
        target,
        events,
      }) => ({
        id,
        kind,
        title,
        owner,
        due,
        status,
        severity,
        metric,
        baseline,
        target,
        events: events.map(({ uid, by, ...rest }) => rest),
      }),
    );
}
export function develop(db, user, c, cards) {
  const external = user.role === "Supplier";
  const allow = (...roles) =>
    check(
      user.role === "Admin" || roles.includes(user.role),
      "Access denied.",
      403,
    );
  if (external)
    check(
      replies.includes(c.type) && user.supplier === c.id,
      "Access denied.",
      403,
    );
  else allow("Buyer", "Quality");
  const s = db.suppliers.find((x) => x.name === c.id);
  check(s, "Unknown supplier.");
  const file = (s.development ??= { records: [] });
  const records = file.records;
  const v = c.data || {};
  const item = records.find((x) => x.id === v.record);
  const action = stamp(user);
  const add = (kind, status, fields) => {
    const x = {
      id: kind.slice(0, 3).toUpperCase() + "-" + (records.length + 1),
      kind,
      status,
      ...action,
      events: [],
      ...fields,
    };
    records.unshift(x);
    return x;
  };
  const event = (x, status, fields) => {
    x.status = status;
    x.events.unshift({ ...action, status, ...fields });
  };
  const plan = (source) => {
    check(
      ["Minor", "Major", "Critical"].includes(v.severity),
      "Choose a severity.",
    );
    return add("Plan", "Open", {
      source,
      title: text(v.title, 500),
      owner: text(v.owner),
      due: due(v.due),
      severity: v.severity,
    });
  };
  const source = () => {
    if (!v.record) return;
    check(
      item && ["Evaluation", "Audit", "Plan"].includes(item.kind),
      "Choose a source from this supplier.",
    );
    return item.id;
  };
  let record = item;
  switch (c.type) {
    case "scheduleAudit":
      record = add("Audit", "Scheduled", {
        title: text(v.title),
        owner: text(v.owner),
        due: due(v.due),
      });
      break;
    case "auditResult": {
      allow("Quality");
      check(
        item?.kind === "Audit" && item.status === "Scheduled",
        "Select a scheduled audit.",
      );
      check(["Pass", "Finding"].includes(v.outcome), "Choose an audit result.");
      const notes = text(v.notes, 1000);
      const finding = v.outcome === "Finding" ? plan(item.id) : null;
      event(item, finding ? "Follow-up" : "Closed", {
        notes,
        plan: finding?.id,
      });
      break;
    }
    case "newPlan":
      if (item?.kind === "Audit") {
        allow("Quality");
        check(item.status === "Follow-up", "Select an audit in follow-up.");
      }
      record = plan(source());
      if (item?.kind === "Audit")
        event(item, "Follow-up", {
          plan: record.id,
          notes: "Additional finding",
        });

      break;
    case "planResponse":
      check(
        item?.kind === "Plan" && ["Open", "Returned"].includes(item.status),
        "Choose an open plan.",
      );
      event(item, "Verify", {
        cause: text(v.cause, 500),
        action: text(v.action, 500),
        prevention: text(v.prevention, 500),
        notes: text(v.notes, 500),
      });
      break;
    case "verifyImprovement": {
      allow("Quality");
      check(
        item &&
          ["Plan", "Goal"].includes(item.kind) &&
          item.status === "Verify",
        "Select work awaiting verification.",
      );
      check(
        item.events[0].uid !== user.id || selfReview(db, user),
        "Another person must verify this work.",
        403,
      );
      check(
        ["Closed", "Returned"].includes(v.status),
        "Choose a verification outcome.",
      );
      event(item, v.status, { notes: text(v.notes, 500) });
      const audit = records.find(
        (x) =>
          x.kind === "Audit" &&
          x.status === "Follow-up" &&
          x.id === item.source,
      );
      if (
        audit &&
        v.status === "Closed" &&
        !records.some(
          (x) =>
            x.kind === "Plan" && x.source === audit.id && x.status !== "Closed",
        )
      )
        event(audit, "Closed", {
          notes: "Effectiveness verified for " + item.id,
        });
      break;
    }
    case "evaluateSupplier": {
      const ratings = {};
      for (const k of ["quality", "delivery", "service", "value"]) {
        const n = number(v[k]);
        check(
          Number.isInteger(n) && n >= 1 && n <= 5,
          "Rate each category from 1 to 5.",
        );
        ratings[k] = n;
      }
      const card = cards(db).find((x) => x.name === s.name);
      const { rate, overdue, corrective } = card;
      const score = Object.values(ratings).reduce((a, b) => a + b) * 5;
      check(date(v.due) > day(), "Schedule a future evaluation.");
      record = add("Evaluation", "Recorded", {
        title: text(v.title),
        ratings,
        score,
        rate,
        overdue,
        corrective,
        notes: text(v.notes, 1000),
        due: v.due,
      });
      break;
    }
    case "newGoal": {
      const baseline = number(v.baseline),
        target = number(v.target);
      check(baseline !== target, "Set a target different from the baseline.");
      record = add("Goal", "Active", {
        title: text(v.title),
        metric: text(v.metric),
        owner: text(v.owner),
        baseline,
        target,
        due: due(v.due),
        source: source(),
      });
      break;
    }
    case "goalProgress": {
      check(
        item?.kind === "Goal" && ["Active", "Returned"].includes(item.status),
        "Choose an active goal.",
      );
      const value = number(v.value);
      event(item, reached(item, value) ? "Verify" : "Active", {
        value,
        notes: text(v.notes, 500),
      });
      break;
    }
    default:
      check(false, "Unknown action.");
  }
  return s.name + " · " + record.id + " " + record.status;
}
