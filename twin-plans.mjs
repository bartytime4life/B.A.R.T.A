import { day, selfReview } from "./model.mjs";
import { text, stamp, check } from "./compliance.mjs";
import { exposure } from "./continuity.mjs";
import { networkSummary } from "./network.mjs";
import { twin, defaults } from "./assets/twin.mjs";
export const twinActions = [
  "saveTwin",
  "captureTwin",
  "reviewTwin",
  "closeTwinTask",
  "archiveTwin",
];
function inputs(db, v, risks) {
  const s = { ...defaults, ...v };
  for (const [key, min, max] of [
    ["uplift", 0, 100],
    ["delay", 0, 4],
    ["days", 1, 365],
    ["percent", 1, 100],
    ["premium", 0, 1000],
    ["budget", 0, 1e12],
    ["cap", 1, 1e8],
  ]) {
    if (s[key] === null && ["cap", "budget"].includes(key)) continue;
    check(
      Number.isSafeInteger(s[key]) && s[key] >= min && s[key] <= max,
      "Invalid scenario limit.",
    );
  }
  check(
    typeof s.buffer === "boolean" && typeof s.regional === "boolean",
    "Invalid scope.",
  );
  check(
    s.site === "" || db.network?.sites.some((x) => x.id === s.site),
    "Select a current facility.",
  );
  check(
    s.blocked === "" ||
      db.network?.sites.some((x) => x.supplier === s.blocked) ||
      risks.some(
        (r) =>
          r.primary === s.blocked ||
          r.routes.some((a) => a.supplier === s.blocked),
      ),
    "Select a current supplier.",
  );
  return Object.fromEntries(Object.keys(defaults).map((k) => [k, s[k]]));
}
function run(db, data) {
  check(db.sync?.plan, "Load a production plan first.");
  const risks = exposure(db);
  networkSummary(db, risks);
  const settings = inputs(db, data, risks);
  const result = twin(db, risks, settings, day());
  // Save the proposal and its inputs. Do not copy the editable production plan.
  return {
    ...result,
    rows: result.rows.map(({ weeks, options, ...row }) => ({
      ...row,
      weeks,
      options,
      first: weeks.find((w) => w.balance < 0)?.date || null,
      gap: Math.max(0, ...weeks.map((w) => -w.recovered)),
    })),
  };
}
export function twinAction(db, user, c) {
  const v = c.data || {},
    who = stamp(user);
  const allow = (...roles) =>
    check(
      user.role === "Admin" || roles.includes(user.role),
      "Access denied.",
      403,
    );
  const plans = (db.twinPlans ??= []);
  if (["saveTwin", "captureTwin"].includes(c.type)) {
    allow("Buyer", "Planner");
    const result = run(db, c.type === "captureTwin" ? db.scenario : v.settings);
    const name =
      c.type === "captureTwin"
        ? "Demand Desk · " + result.title
        : text(v.name, 100);
    const owner = c.type === "captureTwin" ? user.name : text(v.owner, 100);
    check(
      plans.filter((p) => !p.archived).length < 40,
      "Archive a scenario before adding another.",
    );
    const id = "TWIN-" + (plans.length + 1);
    plans.unshift({
      id,
      name,
      owner,
      ...who,
      result,
      status: "Pending",
      done: [],
    });
    return id + " · Scenario saved";
  }
  const plan = plans.find((p) => p.id === c.id && !p.archived);
  check(plan, "Scenario unavailable.");
  if (c.type === "reviewTwin") {
    allow("Approver");
    check(
      plan.status === "Pending" &&
        (plan.uid !== user.id || selfReview(db, user)),
      "Independent approval required.",
    );
    check(["Approved", "Returned"].includes(v.status), "Choose a decision.");
    if (v.status === "Approved")
      check(
        JSON.stringify({
          ...run(db, plan.result.settings),
          today: plan.result.today,
        }) === JSON.stringify(plan.result),
        "Inputs changed. Run and save a fresh scenario.",
      );
    plan.review = { ...who, notes: text(v.notes, 500) };
    plan.status = v.status;
  } else if (c.type === "closeTwinTask") {
    allow("Buyer", "Planner");
    check(
      plan.status === "Approved" &&
        Number.isInteger(v.index) &&
        plan.result.tasks[v.index] &&
        !plan.done.some((d) => d.index === v.index),
      "Select an open approved task.",
    );
    plan.done.push({ ...who, index: v.index, notes: text(v.notes, 500) });
    if (plan.done.length === plan.result.tasks.length)
      plan.status = "Completed";
  } else {
    allow("Planner", "Buyer");
    plan.archived = { ...who, notes: text(v.notes, 500) };
    return plan.id + " · Archived";
  }
  return plan.id + " · " + plan.status;
}
export function liveTwin(db, risks) {
  const result = twin(db, risks, db.scenario, day());
  if (!result) return null;
  const { base, stress, metrics, policy, spent, unpriced, tasks } = result;
  return {
    base,
    stress,
    metrics,
    policy,
    spent,
    unpriced,
    tasks,
    plans: (db.twinPlans || [])
      .filter((p) => !p.archived)
      .map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        score: p.result.metrics.score,
        remaining: p.result.tasks.length - p.done.length,
      })),
  };
}
