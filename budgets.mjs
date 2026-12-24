import { total, payable, committed, selfReview } from "./model.mjs";
import { calculate, shift } from "./desk/planning.mjs";
import { cents } from "./costing.mjs";

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function name(value) {
  check(
    typeof value === "string" && value.trim() && value.length <= 200,
    "Enter a name or reason of up to 200 characters.",
  );
  return value.trim();
}
function date(value) {
  check(
    typeof value === "string" &&
      /^20\d\d-\d\d-\d\d$/.test(value) &&
      shift(value, 0) === value,
    "Enter valid period dates.",
  );
  return value;
}
const stamp = (u) => ({
  uid: u.id,
  by: u.name,
  time: new Date().toISOString(),
});
const center = (db, id) => db.centers?.find((c) => c.code === id);
const covers = (b, d) => d >= b.start && d <= b.end;
const approved = (db) =>
  (db.budgets || []).filter((b) => b.status === "Approved");
const category = (db, o) =>
  !committed(o)
    ? "reserved"
    : db.invoices.some((i) => i.po === o.id && i.status === "Paid")
      ? "paid"
      : "committed";
const active = (db) =>
  [...db.requests, ...db.orders].filter(
    (o) =>
      !["Converted", "Rejected", "Withdrawn", "Cancelled"].includes(o.status),
  );
const value = (db, o) =>
  committed(o)
    ? (db.invoices.find((i) => i.po === o.id && i.status === "Paid")?.payment
        ?.amount ??
      Math.round(payable(db, o).amount * 100) +
        (db.invoices.find((i) => i.po === o.id)?.tax?.amount || 0))
    : Math.round(total(o) * 100);
const funding = (db, code, due) =>
  approved(db).find(
    (b) => covers(b, due) && b.allocations.some((a) => a.code === code),
  );

// Derive balances from current documents so conversion, cancellation and credits
// do not require a second ledger of compensating transactions.
export function budgetProblem(db, o, replace = [], user) {
  if (!o.center)
    return db.enforceBudgets ? "Assign a cost center before spending." : "";
  const c = center(db, o.center);
  if (!c) return "Unknown cost center.";
  if (
    user &&
    user.role !== "Admin" &&
    user.id !== 0 &&
    c.buyers.length &&
    !c.buyers.includes(user.login)
  )
    return "You cannot charge this cost center.";
  const b = funding(db, o.center, o.due);
  if (!b) return "No approved budget for " + o.center + " on " + o.due + ".";
  let department = 0,
    local = 0;
  for (const entry of active(db)) {
    if (
      entry.id === o.id ||
      replace.includes(entry.id) ||
      !covers(b, entry.due) ||
      center(db, entry.center)?.department !== b.department
    )
      continue;
    const amount = value(db, entry);
    department += amount;
    if (entry.center === c.code) local += amount;
  }
  const cost = value(db, o);
  if (local + cost > b.allocations.find((a) => a.code === c.code).limit)
    return "Cost center " + c.code + " would exceed its budget.";
  if (department + cost > b.limit)
    return "Department " + b.department + " would exceed its budget.";
  return "";
}
export function checkBudget(db, o, replace, user) {
  const problem = budgetProblem(db, o, replace, user);
  check(!problem, problem);
}
export function budgetAction(db, user, c) {
  const v = c.data || {};
  db.centers ??= [];
  db.budgets ??= [];
  const review = ["approveBudget", "rejectBudget"].includes(c.type);
  check(
    user.role === "Admin" || user.role === (review ? "Approver" : "Finance"),
    "Your role cannot perform this action.",
    403,
  );
  if (c.type === "costCenter") {
    const code = name(v.code).toUpperCase(),
      prior = center(db, code);
    check(
      /^[A-Z0-9_-]{1,20}$/.test(code) &&
        (c.id ? c.id === code && prior : !prior),
      "Use a unique center code with up to 20 letters, numbers, underscores or hyphens.",
    );
    const department = name(v.department).toUpperCase();
    check(
      !prior || prior.department === department,
      "Department cannot be changed. Create a new center.",
    );
    const buyers = String(v.buyers || "")
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean);
    check(
      buyers.every((s) => /^[a-z0-9._@+-]{2,100}$/.test(s)),
      "Check the allowed logins.",
    );
    const data = { code, department, name: name(v.name), buyers };
    if (prior) Object.assign(prior, data);
    else db.centers.push(data);
    return code + " · Cost center saved · " + department;
  }
  if (c.type === "assignCenter") {
    const x = db.inventory.find((x) => x.id === c.id);
    check(
      x && (center(db, v.center) || v.center === ""),
      "Choose an item and a valid funding source.",
    );
    x.center = v.center;
    return x.id + " · Replenishment center · " + (x.center || "Unassigned");
  }
  if (c.type === "fundDocument") {
    const o = active(db).find((o) => o.id === c.id);
    check(
      o && !o.center && center(db, v.center),
      "Only an unassigned document can be allocated.",
    );
    check(
      !db.journals?.some((j) => j.po === o.id),
      "Cost center is locked after posting.",
    );
    checkBudget(db, { ...o, center: v.center });
    o.center = v.center;
    return o.id + " · Assigned to " + v.center;
  }
  if (c.type === "budgetControl") {
    check(
      user.role === "Admin" && typeof v.enabled === "boolean",
      "Only an Admin can change enforcement.",
      403,
    );
    check(!v.enabled || approved(db).length, "Approve a budget first.");
    db.enforceBudgets = v.enabled;
    return "Cost center required · " + (v.enabled ? "On" : "Off");
  }
  if (c.type === "proposeBudget") {
    const department = name(v.department).toUpperCase(),
      start = date(v.start),
      end = date(v.end),
      limit = cents(v.limit);
    const codes = db.centers.filter((z) => z.department === department);
    check(
      codes.length && start <= end && limit > 0,
      "Check department, dates and spending ceiling.",
    );
    const allocations = codes.map((z) => ({
      code: z.code,
      limit: cents(v.allocations?.[z.code] ?? 0),
    }));
    check(
      allocations.some((a) => a.limit > 0) &&
        allocations.every((a) => a.limit <= limit),
      "Assign at least one positive center limit within the department ceiling.",
    );
    const prior = approved(db).find((b) => b.id === c.id);
    check(
      !c.id ||
        (prior &&
          prior.department === department &&
          prior.start === start &&
          prior.end === end),
      "Revisions must retain the department and dates.",
    );
    check(
      !db.budgets.some(
        (b) =>
          b.id !== c.id &&
          b.department === department &&
          ["Approved", "Pending approval"].includes(b.status) &&
          b.start <= end &&
          b.end >= start,
      ),
      "Budget periods overlap. Revise the approved budget instead.",
    );
    const b = {
      id: "BUD-" + ++db.seq,
      department,
      start,
      end,
      limit,
      allocations,
      prior: prior?.id,
      reason: name(v.reason),
      status: "Pending approval",
      author: stamp(user),
    };
    db.budgets.unshift(b);
    return b.id + " · " + department + " · Submitted for approval";
  }
  const b = db.budgets.find((b) => b.id === c.id);
  check(review && b?.status === "Pending approval", "No pending budget.", 409);
  check(
    b.author.uid !== user.id || selfReview(db, user),
    "A different person must review this budget.",
    403,
  );
  const note = name(v.reason);
  if (c.type === "approveBudget") {
    const used = new Map();
    let sum = 0;
    for (const o of active(db)) {
      if (
        center(db, o.center)?.department !== b.department ||
        !covers(b, o.due)
      )
        continue;
      const amount = value(db, o);
      sum += amount;
      used.set(o.center, (used.get(o.center) || 0) + amount);
    }
    check(
      sum <= b.limit &&
        b.allocations.every((a) => a.limit >= (used.get(a.code) || 0)),
      "Limits cannot be below existing spend and reservations.",
    );
    if (b.prior) {
      const prior = approved(db).find((p) => p.id === b.prior);
      check(prior, "Prior budget changed.", 409);
      prior.status = "Superseded";
    }
    b.status = "Approved";
  } else b.status = "Rejected";
  b.review = { ...stamp(user), reason: note };
  return b.id + " · " + b.status + " · " + note;
}

export function budgetReport(db) {
  const entries = active(db).map((o) => ({
    id: o.id,
    center: o.center || "",
    due: o.due,
    supplier: o.supplier,
    stage: category(db, o),
    amount: value(db, o),
    budget: funding(db, o.center, o.due)?.id,
  }));
  const forecast = [];
  if (db.sync) {
    const pending = active(db).filter((o) => !committed(o));
    const eligible = new Set(
      db.warehouses.flatMap((w) =>
        w.bins.filter((b) => b.available).map((b) => w.code + "/" + b.code),
      ),
    );
    for (const [mode, options] of [
      ["base", {}],
      ["scenario", db.scenario],
    ]) {
      const plan = calculate(db.sync.plan, options);
      for (const m of plan.materials) {
        const x = db.inventory.find((x) => x.id === m.id);
        // Issued delivery schedules are already included in the synchronized plan.
        const receipts = pending
          .flatMap((o) =>
            o.lines
              .filter(
                (l) =>
                  l.sku === m.id &&
                  eligible.has(l.bin) &&
                  (!x.site || l.bin.startsWith(x.site + "/")),
              )
              .map((l) => ({ due: o.due, qty: l.qty })),
          )
          .sort((a, b) => a.due.localeCompare(b.due));
        let reserved = 0,
          index = 0;
        for (const b of m.buckets) {
          const end = shift(b.date, 6);
          while (index < receipts.length && receipts[index].due <= end)
            reserved += receipts[index++].qty;
          const covered = Math.min(reserved, b.proposed);
          reserved -= covered;
          const qty = b.proposed - covered;
          if (!qty) continue;
          forecast.push({
            mode,
            sku: x.id,
            center: x.center || "",
            due: b.date,
            qty,
            price: x.price,
            amount: qty * cents(x.price),
            budget: funding(db, x.center, b.date)?.id,
          });
        }
      }
    }
  }
  const balances = approved(db).map((b) => {
    const totals = { reserved: 0, committed: 0, paid: 0, base: 0, scenario: 0 };
    const allocations = b.allocations.map((a) => {
      const values = {
        reserved: 0,
        committed: 0,
        paid: 0,
        base: 0,
        scenario: 0,
      };
      for (const e of entries)
        if (e.budget === b.id && e.center === a.code)
          values[e.stage] += e.amount;
      for (const e of forecast)
        if (e.budget === b.id && e.center === a.code)
          values[e.mode] += e.amount;
      for (const k of Object.keys(values)) totals[k] += values[k];
      return {
        ...a,
        ...values,
        free: a.limit - values.reserved - values.committed - values.paid,
      };
    });
    return {
      id: b.id,
      department: b.department,
      start: b.start,
      end: b.end,
      limit: b.limit,
      ...totals,
      allocations,
      free: b.limit - totals.reserved - totals.committed - totals.paid,
    };
  });
  return { entries, forecast, balances };
}
