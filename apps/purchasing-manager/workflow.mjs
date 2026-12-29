import {
  blank,
  seed,
  day,
  total,
  requiredReviews,
  selfReview,
  exceedsLimit,
  open,
  committed,
  billed,
  delivered,
  invoiceStatus,
  match,
  parseCSV,
  merge,
} from "./model.mjs";
import { calculate, validate, shift } from "./desk/planning.mjs";
import {
  complianceActions,
  complianceAction,
  requireQualified,
} from "./compliance.mjs";
import { portalAction, updateOrder, priorBills } from "./portal.mjs";
import { treasuryAction } from "./treasury.mjs";
import { lockPrices, financeAction } from "./finance.mjs";
import { ledgerAction, postCharges } from "./ledger.mjs";
import { payableAction } from "./payables.mjs";
import { readFileSync } from "node:fs";
import {
  move,
  prepare,
  supply,
  recommendations,
  stock,
  configure,
  adjust,
  receiveUnits,
  returnUnits,
  stockLine,
  createLocation,
  transfer,
  removeItem,
  availability,
} from "./inventory.mjs";
import { lists, readList } from "./intake.mjs";
import { switchImport, switchUndo } from "./switching.mjs";
import { traceHold } from "./trace.mjs";
import { countAction } from "./counts.mjs";
import { cents } from "./costing.mjs";
import {
  continuityActions,
  continuityAction,
  linkRecovery,
} from "./continuity.mjs";
import { forecastActions, forecastAction, publishInto } from "./forecast.mjs";
import { towerActions, towerAction } from "./tower.mjs";
import { twinActions, twinAction } from "./twin-plans.mjs";
import { networkActions, changeNetwork } from "./network.mjs";
import { intelligenceActions, intelligenceAction } from "./intelligence.mjs";
import { developmentActions, develop } from "./development.mjs";
import { benchmark, scorecards } from "./performance.mjs";
import { qualityAction, receiveGoods } from "./quality.mjs";
import { contractAction, rfqAction, checkOrder } from "./sourcing.mjs";
import { budgetAction, budgetProblem, checkBudget } from "./budgets.mjs";
export const roles = [
  "Admin",
  "Buyer",
  "Requester",
  "Approver",
  "Receiver",
  "Quality",
  "Finance",
  "Planner",
  "Viewer",
  "Supplier",
];
export const demandKey = (a) => JSON.stringify([a.id, a.supplier, a.date]);
export function check(ok, message = "Invalid entry", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export function checkReceiptReturns(db, receipt) {
  check(
    !db.vendorReturns?.some((r) => r.receipt === receipt.id && !r.undone),
    "This receipt has an active vendor return. Resolve the return before undoing or unlinking the receipt.",
    409,
  );
}
export function requireRole(user, ...allowed) {
  check(
    user.role === "Admin" || allowed.includes(user.role),
    "Your role cannot perform this action.",
    403,
  );
}
const label = (v, optional = false) => {
  check(typeof v === "string" && v.length <= 1000 && (optional || v.trim()));
  return v.trim();
};
const num = (v, min = 0) => {
  check(
    Number.isFinite(v) && v >= min && v <= 1e10,
    "Invalid amount or quantity",
  );
  return v;
};
const date = (v) => {
  check(
    typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && shift(v, 0) === v,
    "Invalid date",
  );
  return v;
};
const decisions = [
  "Open",
  "Expedite",
  "Resequence",
  "Confirm inbound",
  "Plan PO",
  "Accept buffer risk",
];
export function initial(mode, legacy) {
  const db = mode === "demo" ? seed() : blank();
  if (mode === "demo")
    db.plan = JSON.parse(
      readFileSync(new URL("./desk/demo.json", import.meta.url)),
    );
  if (mode === "legacy") {
    check(
      legacy &&
        Object.keys(blank()).every((k) =>
          Array.isArray(db[k])
            ? Array.isArray(legacy[k])
            : typeof db[k] === typeof legacy[k],
        ),
      "Invalid legacy data",
    );
    check(
      Number.isSafeInteger(legacy.seq) && /^[A-Z]{3}$/.test(legacy.currency),
    );
    for (const o of [...legacy.orders, ...legacy.requests]) {
      check(
        typeof o.id === "string" &&
          o.lines?.length &&
          o.lines.every((l) =>
            [l.qty, l.price, l.received].every(Number.isFinite),
          ),
      );
      delete o.author;
      delete o.submittedBy;
      delete o.reviewedBy;
    }
    for (const k of Object.keys(db)) db[k] = legacy[k];
    if (legacy.plan) db.plan = validate(legacy.plan);
  }
  db.scenario = { uplift: 0, delay: 0 };
  db.decisions = {};
  db.planEpoch = 1;
  for (const a of db.demand) {
    if (a.link) {
      a.epoch = 1;
      a.original = a.proposed;
    }
    db.decisions[demandKey(a)] = a.decision || "Open";
  }
  reconcile(db);
  return db;
}
export function reconcile(db) {
  db.asOf = day();
  prepare(db);
  availability(db);
  if (!db.plan) {
    recommendations(db);
    return;
  }
  const { plan, included, skipped } = supply(db);
  publishInto(db, plan);
  const actions = calculate(plan, db.scenario).actions;
  const old = new Map(
    db.demand
      .filter((a) => a.live || a.epoch === db.planEpoch)
      .map((a) => [demandKey(a), a]),
  );
  const fresh = actions.map((a) => {
    const k = demandKey(a),
      prev = old.get(k);
    old.delete(k);
    return {
      ...a,
      live: true,
      epoch: db.planEpoch,
      decision: db.decisions[k] || "Open",
      link: prev?.link,
      original: prev?.original,
      revised:
        prev?.link && prev.original !== a.proposed ? a.proposed : undefined,
    };
  });
  const other = db.demand.filter(
    (a) =>
      !a.live &&
      a.epoch !== db.planEpoch &&
      !fresh.some((b) => demandKey(a) === demandKey(b)),
  );
  db.demand = [
    ...fresh,
    ...[...old.values()]
      .filter((a) => a.link)
      .map((a) => ({
        ...a,
        covered: true,
        revised: undefined,
        decision: db.decisions[demandKey(a)] || a.decision,
      })),
    ...other,
  ];
  db.sync = { plan, included, skipped };
  recommendations(db);
}
export function replenish(db) {
  const generated = [];
  for (const x of db.inventory) {
    const { qty, due, reason, waiting, hold } = x.summary;
    if (!x.auto || !qty || waiting || hold) continue;
    const file = db.continuity?.find((f) => f.id === x.id);
    if (
      file?.responses.some((r) => !r.closed) ||
      file?.incidents.some(
        (i) =>
          i.status !== "Resolved" &&
          i.severity === "Critical" &&
          i.supplier === x.supplier,
      )
    ) {
      x.summary.hold = "Continuity review";
      continue;
    }
    const c = {
      type: "document",
      kind: "PR",
      data: {
        category: "Materials",
        supplier: x.supplier,
        due,
        requester: "Automatic replenishment",
        center: x.center || "",
        notes:
          x.id +
          " · " +
          reason +
          " · Reorder point " +
          x.point +
          " · Target " +
          x.target,
        lines: [{ sku: x.id, item: x.name, qty, price: x.price, unit: x.unit }],
      },
    };
    const fundingIssue = budgetProblem(db, c.data);
    if (fundingIssue) {
      x.summary.hold = fundingIssue;
      continue;
    }
    apply(db, { id: 0, name: "Replenishment", role: "Buyer" }, c);
    const req = db.requests[0];
    req.automatic = true;
    const demand = db.demand.find(
      (a) => a.live && !a.covered && a.id === x.id && a.date === due && !a.link,
    );
    if (demand) {
      demand.link = req.id;
      demand.original = qty;
    }
    x.summary.waiting = req.id;
    generated.push(req.id + " · " + x.id + " × " + qty);
  }
  return generated;
}
export function apply(db, user, c) {
  if (forecastActions.includes(c.type)) return forecastAction(db, user, c);
  if (towerActions.includes(c.type)) return towerAction(db, user, c);
  if (twinActions.includes(c.type)) return twinAction(db, user, c);
  if (networkActions.includes(c.type)) return changeNetwork(db, user, c);
  if (intelligenceActions.includes(c.type))
    return intelligenceAction(db, user, c);
  if (continuityActions.includes(c.type)) return continuityAction(db, user, c);
  if (developmentActions.includes(c.type))
    return develop(db, user, c, scorecards);
  if (complianceActions.includes(c.type)) return complianceAction(db, user, c);
  if (
    user.role === "Supplier" ||
    ["reviewAck", "reviewBill", "portalMessage"].includes(c.type)
  )
    return portalAction(db, user, c);
  if (c.type === "invoice")
    check(
      !db.orders.some(
        (o) =>
          o.id === c.data?.po && o.portal?.bills[0]?.status === "Submitted",
      ),
      "Review the supplier submission first.",
    );
  const before = priorBills(db, c);
  const result = internalAction(db, user, c);
  updateOrder(db, c, before);
  return result;
}
function internalAction(db, user, c) {
  const allow = (...r) => requireRole(user, ...r),
    buyer = () => allow("Buyer");
  const byId = (list, id) => {
    const x = list.find((o) => o.id === id);
    check(x, "Record unavailable", 409);
    return x;
  };
  const next = (p) => p + "-" + ++db.seq;
  // Supplier names that differ only in case or spacing are the same supplier.
  const plainName = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const known = (name) =>
    db.suppliers.find((s) => s.name === name)?.name ??
    db.suppliers.find((s) => plainName(s.name) === plainName(name))?.name;
  const vendorName = (value, optional = false) => {
    const name = label(value, optional);
    return known(name) ?? name;
  };
  // One person who may review their own work can run every remaining step at
  // once. Each step still applies its own checks and is recorded separately.
  const place = (o) => {
    check(
      selfReview(db, user),
      "Only an Admin who can approve their own submissions can place an order in one step.",
      403,
    );
    check(
      db.orders.includes(o) &&
        ["Draft", "Pending approval", "Approved"].includes(o.status),
      "Only an order that has not been issued can be placed.",
      409,
    );
    const steps = ["Pending approval", "Approved", "Issued"];
    const from = steps.indexOf(o.status) + 1;
    c.steps = [
      ...(c.steps || []),
      ...steps
        .slice(from)
        .map((status) =>
          apply(db, user, { type: "transition", id: o.id, status }),
        ),
    ];
    c.result = o.id;
    return o.id + " · Order placed";
  };
  const pause = (o) => {
    const paused = [];
    for (const line of o.lines.filter((l) => l.sku)) {
      const x = stock(db, line.sku);
      if (x?.auto) {
        x.auto = false;
        paused.push(x.id);
      }
    }
    return paused.length
      ? " · Automatic requests paused for " + paused.join(", ")
      : "";
  };
  const ensure = (name, category = "General") => {
    if (name && !known(name))
      db.suppliers.push({ name, category, terms: "Net 30", email: "" });
  };
  const v = c.data || {},
    doc = () => byId([...db.orders, ...db.requests], c.id);
  switch (c.type) {
    case "costCenter":
    case "assignCenter":
    case "fundDocument":
    case "proposeBudget":
    case "approveBudget":
    case "rejectBudget":
    case "budgetControl":
      return budgetAction(db, user, c);
    case "openRFQ":
    case "cancelRFQ":
    case "bid":
    case "closeRFQ":
    case "awardRFQ":
      buyer();
      return rfqAction(db, user, c, ensure, (cmd) => apply(db, user, cmd));
    case "traceHold":
      allow("Receiver", "Planner");
      return traceHold(db, c, user);
    case "warehouse":
    case "bin":
      allow("Planner");
      return createLocation(db, c);
    case "transfer":
      allow("Receiver");
      return transfer(db, c, user);
    case "inventory":
      allow("Buyer", "Planner");
      if (typeof v.supplier === "string")
        v.supplier = vendorName(v.supplier, true);
      return configure(db, c, user);
    case "removeItem":
      allow("Buyer", "Planner");
      return removeItem(db, c);
    case "startCount":
    case "saveCount":
    case "submitCount":
    case "cancelCount":
    case "approveCount":
    case "rejectCount":
      return countAction(db, user, c);
    case "movement":
      if (v.kind === "Count") return countAction(db, user, c);
      allow("Receiver");
      return adjust(db, c, user);
    case "policy": {
      allow();
      function amount(value) {
        if (value === null) return null;
        check(
          typeof value === "number" &&
            value > 0 &&
            value <= 1e10 &&
            +value.toFixed(2) === value,
          "Enter positive amounts with up to two decimal places.",
        );
        return value;
      }
      const second = amount(v.second),
        maximum = amount(v.maximum);
      const solo = v.solo ?? false;
      check(typeof solo === "boolean", "Choose who approves submissions.");
      check(
        !solo || second === null,
        "Turn off the second approval before approving your own submissions.",
      );
      db.policy = { second, maximum, solo };
      return (
        "Approval rules · " +
        db.currency +
        " · Second review " +
        (second ?? "off") +
        " · PO maximum " +
        (maximum ?? "off") +
        " · Own approvals " +
        (solo ? "on" : "off")
      );
    }
    case "openingCost": {
      allow("Finance");
      const x = byId(db.inventory, c.id),
        cost = x.cost;
      check(
        x.onHand && !cost.active && !cost.confirmed,
        "Opening cost can only be confirmed once, before subsequent stock activity.",
      );
      const value = cents(v.price) * x.onHand;
      check(
        Number.isSafeInteger(value),
        "Opening value exceeds the supported range.",
      );
      const reason = label(v.reason),
        time = new Date().toISOString();
      const change = value - cost.average;
      move(
        db,
        x,
        0,
        "Opening valuation · " + reason,
        user.name,
        "",
        x.defaultBin,
        {
          cost: {
            average: change,
            fifo: change,
            averageBalance: value,
            fifoBalance: value,
          },
        },
      );
      cost.confirmed = true;
      cost.estimated = false;
      cost.zero = !value;
      cost.average = cost.fifo = value;
      cost.layers = [
        { qty: x.onHand, value, time, source: "Confirmed opening" },
      ];
      return (
        x.id +
        " · Opening value " +
        db.currency +
        " " +
        (value / 100).toFixed(2) +
        " · " +
        reason
      );
    }
    case "settings":
      allow();
      check(typeof v.currency === "string" && /^[A-Z]{3}$/.test(v.currency));
      check(
        v.currency === db.currency ||
          !db.inventory.some(
            (x) => x.cost?.active || x.cost?.confirmed || x.cost?.average,
          ),
        "Changing currency would relabel existing inventory values.",
      );
      check(
        v.currency === db.currency || !db.budgets?.length,
        "Budget currency cannot be relabeled.",
      );
      check(
        v.currency === db.currency ||
          (!db.suppliers.some((s) => s.compliance) &&
            !db.banks?.length &&
            !db.feed?.length &&
            !db.journals?.length &&
            !db.rates?.length &&
            !db.orders.length),
        "Currency is locked after adding rates, orders or journals.",
      );
      db.currency = v.currency;
      db.company = label(v.company);
      return "Workspace updated";
    case "document": {
      const po = c.kind === "PO";
      if (po) buyer();
      else allow("Buyer", "Requester");
      const list = po ? db.orders : db.requests;
      const prior = c.id ? byId(list, c.id) : null;
      if (prior) {
        check(["Draft", "Rejected"].includes(prior.status));
        if (user.role === "Requester")
          check(
            prior.author === user.id,
            "Only the author may edit this request",
            403,
          );
      }
      check(
        Array.isArray(v.lines) && v.lines.length > 0 && v.lines.length <= 250,
      );
      const lines = v.lines.map((l) => ({
        item: label(l.item),
        unit: label(l.unit),
        qty: num(l.qty, 0.001),
        price: num(l.price),
        received: 0,
      }));
      for (const l of v.lines)
        check(
          l.mr == null || /^MR-\d{4,9}$/.test(l.mr),
          "Check the production requirement.",
        );
      const parent =
        po && !prior && c.request
          ? db.requests.find((r) => r.id === c.request)
          : null;
      const demand =
        !po && c.demand
          ? db.demand.find((a) => demandKey(a) === c.demand && a.live)
          : null;
      lines.forEach((l, i) =>
        stockLine(
          db,
          l,
          v.lines[i].sku ||
            (!i && demand?.id) ||
            (prior || parent)?.lines[i]?.sku,
          v.lines[i].bin ?? (prior || parent)?.lines[i]?.bin,
        ),
      );
      // Keep the production requirement each stocked line was requested for.
      lines.forEach((l, i) => {
        const source = (prior || parent)?.lines.find((a) => a.sku === l.sku);
        const mr = v.lines[i].mr === undefined ? source?.mr : v.lines[i].mr;
        if (l.sku && mr) l.mr = mr;
      });
      // A line bought for production names its requirement. Any other line can
      // be marked, so Operations does not ask which requirement is missing.
      lines.forEach((l, i) => {
        const chosen = v.lines[i].nonProduction;
        check([undefined, true, false].includes(chosen));
        const source = (prior || parent)?.lines.find((a) =>
          l.sku ? a.sku === l.sku : !a.sku && a.item === l.item,
        );
        if (
          !l.mr &&
          (chosen ??
            source?.nonProduction ??
            (l.sku && stock(db, l.sku).nonProduction))
        )
          l.nonProduction = true;
      });
      for (const existing of (prior || parent)?.lines || []) {
        if (existing.sku)
          check(
            lines.some((l) => l.sku === existing.sku),
            "Keep the linked inventory SKU on the document.",
          );
      }
      check(
        lines.every(
          (l) => +l.qty.toFixed(3) === l.qty && +l.price.toFixed(2) === l.price,
        ),
        "Check quantity and price precision",
      );
      const o = {
        id: prior?.id || next(po ? "PO" : "PR"),
        author: prior?.author || user.id,
        editor: user.id,
        submittedBy: po ? null : user.id,
        reviewedBy: null,
        reviewer: null,
        reviewedAt: null,
        reviews: [],
        date: prior?.date || day(),
        status: po ? "Draft" : "Requested",
        supplier: vendorName(v.supplier, !po),
        category: label(v.category),
        due: date(v.due),
        requester: label(v.requester),
        project: label(v.project || "", true),
        notes: label(v.notes || "", true),
        lines,
        quotes: [],
      };
      if (po) lockPrices(db, o, v.currency);
      check(Number.isSafeInteger(Math.round(total(o) * 100)));
      const inherited = parent?.center || (prior?.request && prior.center);
      o.center = inherited || v.center || prior?.center || "";
      check(
        !inherited || !v.center || v.center === inherited,
        "Keep the approved cost center.",
      );
      checkBudget(
        db,
        o,
        parent ? [parent.id] : [],
        inherited ? undefined : user,
      );
      check(!prior?.award, "Cancel the awarded order before sourcing again.");
      if (po) {
        o.contract = v.contract || "";
        checkOrder(db, o);
      }
      if (parent?.rfq)
        check(
          ["Cancelled", "Awarded"].includes(parent.rfq.status),
          "Award or cancel the RFQ before converting this request.",
        );
      if (!po) o.requiredReviews = requiredReviews(db, o);
      if (!po && (prior?.recovery || c.recovery)) {
        buyer();
        check(!c.demand, "Select one request origin.");
        linkRecovery(db, o, prior?.recovery || c.recovery);
      }
      if (po && !prior && c.request) {
        const req = byId(db.requests, c.request);
        check(
          ["Approved", "Sourcing"].includes(req.status) && !req.link,
          "Request must be approved",
        );
        req.link = o.id;
        req.status = "Converted";
        o.request = req.id;
      }
      if (!po && !prior && c.demand) {
        const a = db.demand.find((a) => demandKey(a) === c.demand);
        check(a && !a.link && !a.covered, "Demand already linked");
        a.link = o.id;
        a.original = a.proposed;
      }
      if (prior) Object.assign(prior, o);
      else list.unshift(o);
      if (user.role !== "Requester") ensure(o.supplier, o.category);
      c.result = o.id;
      const saved = o.id + (po ? " draft saved" : " submitted");
      if (!c.place) return saved;
      c.steps = [saved];
      return place(prior || o);
    }
    case "placeOrder":
      return place(doc());
    // Only describes the lines, so it is allowed after approval and issue.
    case "productionUse": {
      buyer();
      const o = doc();
      check(
        Array.isArray(c.lines) &&
          c.lines.length === o.lines.length &&
          c.lines.every((n) => typeof n === "boolean"),
        "Choose the lines that are not for production.",
      );
      check(
        o.lines.every((l, i) => !l.mr || !c.lines[i]),
        "A line with a production requirement is for production.",
      );
      o.lines.forEach((l, i) => {
        if (c.lines[i]) l.nonProduction = true;
        else delete l.nonProduction;
      });
      const marked = c.lines.flatMap((n, i) => (n ? [i + 1] : []));
      return (
        o.id +
        " · Not for production: " +
        (marked.length ? "line " + marked.join(", ") : "no lines")
      );
    }
    case "transition": {
      const o = doc(),
        s = o.status,
        t = c.status;
      if (["Pending approval", "Approved", "Issued"].includes(t))
        checkBudget(db, o);
      if (
        db.orders.includes(o) &&
        ["Pending approval", "Approved", "Issued"].includes(t)
      ) {
        requireQualified(db, o.supplier);
        checkOrder(db, o);
        check(
          !exceedsLimit(db, o),
          "Order exceeds the current purchase order limit.",
        );
      }
      if (["Approved", "Rejected"].includes(t)) {
        allow("Approver");
        check(
          ["Requested", "Pending approval"].includes(s),
          "Already reviewed",
          409,
        );
        const alone = selfReview(db, user),
          own = [o.author, o.editor, o.submittedBy].includes(user.id);
        check(
          !own || alone,
          "Another person must review this submission.",
          403,
        );
        o.reviews ??= [];
        check(
          alone || !o.reviews.some((r) => r.id === user.id),
          "A different reviewer must make the next decision.",
          403,
        );
        o.reviews.push({
          id: user.id,
          name: user.name,
          decision: t,
          time: new Date().toISOString(),
        });
        if (
          t === "Approved" &&
          !alone &&
          o.reviews.length < (o.requiredReviews ?? 1)
        ) {
          return o.id + " · First approval recorded, second review required";
        }
        o.reviewedBy = user.id;
        o.reviewer = user.name;
        o.reviewedAt = new Date().toISOString();
      } else {
        buyer();
        check(db.orders.includes(o));
        const allowed = {
          Draft: ["Pending approval", "Approved"],
          "Pending approval": ["Draft"],
          Issued: ["Approved"],
          "In transit": ["Issued"],
          Cancelled: [
            "Draft",
            "Approved",
            "Pending approval",
            "Rejected",
            "Issued",
            "In transit",
          ],
        };
        check(
          Object.hasOwn(allowed, t) && allowed[t].includes(s),
          "Invalid order transition",
        );
        if (t === "Draft") {
          Object.assign(o, {
            reviews: [],
            reviewedBy: null,
            reviewer: null,
            reviewedAt: null,
            submittedBy: null,
            requiredReviews: null,
          });
        }
        if (t === "Pending approval") {
          o.submittedBy = user.id;
          o.requiredReviews = requiredReviews(db, o);
          o.reviews = [];
        }
        if (t === "Cancelled") check(!db.invoices.some((i) => i.po === o.id));
      }
      if (t === "Issued") benchmark(db, o);
      o.status = t;
      if (t === "Cancelled" && o.award) {
        const req = byId(db.requests, o.request);
        req.rfq.history ??= [];
        req.rfq.history.unshift({
          ...req.rfq.award,
          cancelled: new Date().toISOString(),
        });
        delete req.rfq.award;
        delete req.link;
        req.rfq.status = "Closed";
        req.status = "Sourcing";
        // A later purchase may already have used the savings from this award.
        // Allow cancellation without silently restoring a now-unfunded reservation.
        const hold = budgetProblem(db, req);
        if (hold) {
          req.status = "Rejected";
          req.rfq.status = "Cancelled";
          req.rfq.cancelled = {
            reason: hold,
            by: user.name,
            time: new Date().toISOString(),
          };
          return (
            o.id + " · Cancelled · " + req.id + " requires revision · " + hold
          );
        }
      }
      if (t === "Issued") o.issuedAt = new Date().toISOString();
      return (
        o.id +
        " · " +
        t +
        (["Cancelled", "Rejected"].includes(t) ? pause(o) : "")
      );
    }
    case "closeShort": {
      buyer();
      const o = byId(db.orders, c.id);
      check(
        o.status === "Partial",
        "Only a partly received order can be closed short.",
        409,
      );
      const reason = label(v.reason);
      // Keep the approved quantity in ordered. The received quantity becomes
      // final, so totals, invoice matching and incoming supply all follow it.
      const short = o.lines.filter((l) => l.received < l.qty);
      for (const l of short) {
        l.ordered = l.qty;
        l.qty = l.received;
      }
      o.closedShort = {
        id: user.id,
        name: user.name,
        reason,
        time: new Date().toISOString(),
      };
      o.status = "Received";
      // Let the remaining demand be requested again.
      for (const a of db.demand)
        if (a.link && a.link === o.request && short.some((l) => l.sku === a.id))
          delete a.link;
      return o.id + " · Closed short · " + reason;
    }
    case "withdraw": {
      allow("Buyer", "Requester");
      const req = byId(db.requests, c.id);
      check(
        user.role !== "Requester" || req.author === user.id,
        "Only the author may withdraw this request.",
        403,
      );
      check(
        ["Requested", "Rejected", "Approved", "Sourcing"].includes(req.status),
        "This request already has an order or was withdrawn.",
        409,
      );
      const reason = label(v.reason);
      req.status = "Withdrawn";
      req.withdrawn = {
        id: user.id,
        name: user.name,
        reason,
        time: new Date().toISOString(),
      };
      for (const a of db.demand) if (a.link === req.id) delete a.link;
      return req.id + " · Withdrawn · " + reason + pause(req);
    }
    case "undoReceipt": {
      allow("Receiver");
      const receipt = byId(db.receipts, c.id),
        o = byId(db.orders, receipt.po);
      check(!receipt.undone, "This receipt was already undone.", 409);
      checkReceiptReturns(db, receipt);
      check(
        receipt.lines,
        "This receipt was recorded before undo was available.",
      );
      check(!o.closedShort, "This order was closed short.");
      const reason = label(v.reason);
      receipt.lines.forEach((l, i) => {
        o.lines[i].received = +(o.lines[i].received - l.qty).toFixed(3);
      });
      const paid = db.invoices
        .filter((i) => i.po === o.id && i.status === "Paid")
        .reduce((s, i) => s + i.amount, 0);
      check(
        Math.round(paid * 100) <= Math.round(delivered(o) * 100),
        "An invoice covering this delivery is already paid.",
      );
      returnUnits(db, receipt, user, reason);
      receipt.undone = {
        id: user.id,
        name: user.name,
        reason,
        time: new Date().toISOString(),
      };
      o.status = o.lines.some((l) => l.received) ? "Partial" : "Issued";
      return (
        receipt.id + " undone · " + o.id + " · " + o.status + " · " + reason
      );
    }
    case "reopen": {
      buyer();
      const req = byId(db.requests, c.id);
      check(
        req.status === "Converted" &&
          db.orders.find((o) => o.id === req.link)?.status === "Cancelled",
        "Only a request with a cancelled order can be reopened.",
        409,
      );
      delete req.link;
      req.status = req.quotes?.length ? "Sourcing" : "Approved";
      return req.id + " · Reopened";
    }
    case "quote": {
      buyer();
      const o = byId(db.requests, c.id);
      check(["Approved", "Sourcing"].includes(o.status));
      check(
        !o.rfq || o.rfq.status === "Cancelled",
        "Use the current RFQ to record bids.",
      );
      const supplier = vendorName(v.supplier);
      ensure(supplier, o.category);
      o.quotes.push({
        supplier,
        lead: num(+v.lead),
        lines: o.lines.map((l, i) => ({ ...l, price: num(+v["p" + i]) })),
      });
      o.quotes.sort((a, b) => total(a) - total(b));
      o.status = "Sourcing";
      return o.id + " quote recorded";
    }
    case "inspect":
    case "authorizeReturn":
    case "shipReturn":
    case "vendorCredit":
    case "supplierResponse":
    case "verifyResponse":
      return qualityAction(db, user, c);
    case "receive": {
      allow("Receiver");
      const o = byId(db.orders, c.id);
      check(open(o));
      const receipt = next("GR");
      const charges = [];
      let n = 0;
      const items = o.lines
        .map((l, i) => {
          const q = num(+v["q" + i]);
          check(+q.toFixed(3) === q);
          if (l.sku)
            check(
              Number.isSafeInteger(q),
              "Inventory receipts require whole units.",
            );
          l.received = +(l.received + q).toFixed(3);
          check(l.received <= l.qty, "Receipt exceeds remaining quantity");
          const freight = cents(v["landed" + i] ?? 0),
            duty = cents(v["duty" + i] ?? 0),
            other = cents(v["other" + i] ?? 0);
          const landed = freight + duty + other;
          if (landed)
            charges.push({
              sku: l.sku,
              line: i + 1,
              qty: q,
              freight,
              duty,
              other,
            });
          check(
            !landed || (l.sku && q),
            "Allocate landed charges only to inventory received now.",
          );
          if (l.sku && q)
            receiveGoods(
              db,
              stock(db, l.sku),
              q,
              v["bin" + i] ?? l.bin,
              {
                inspect: v["inspect" + i] === "Inspect",
                lot: v["lot" + i],
                serials: v["serials" + i],
                expiry: v["expiry" + i],
                barcode: v["barcode" + i],
              },
              user,
              {
                kind: "PO",
                po: o.id,
                supplier: o.supplier,
                receipt,
                unitCents: cents(l.price),
                vendorCents: l.vendorCents,
                landed,
              },
              "Purchase receipt",
            );
          n += q;
          return (
            l.item +
            " × " +
            q +
            (l.sku && q
              ? (stock(db, l.sku).inspection || v["inspect" + i] === "Inspect"
                  ? " · Quarantine → "
                  : " → ") + (v["bin" + i] ?? l.bin)
              : "")
          );
        })
        .join(", ");
      check(n > 0, "Enter a quantity");
      postCharges(db, user, o, receipt, charges);
      db.receipts.unshift({
        id: receipt,
        ...(c.arrival ? { arrival: c.arrival } : {}),
        po: o.id,
        by: user.id,
        date: day(),
        items,
        lines: o.lines.map((l, i) => ({
          sku: l.sku,
          qty: +v["q" + i],
          bin: l.sku ? (v["bin" + i] ?? l.bin) : undefined,
        })),
      });
      o.status = o.lines.every((l) => l.received === l.qty)
        ? "Received"
        : "Partial";
      return o.id + " · " + o.status + (c.arrival ? " · " + c.arrival : "");
    }
    case "supplierRisk": {
      buyer();
      const name = label(c.id);
      check(
        db.suppliers.some((s) => s.name === name) ||
          db.inventory.some((x) => x.supplier === name) ||
          db.plan?.materials.some((m) => m.supplier === name) ||
          db.orders.some((o) => o.supplier === name),
        "Unknown supplier.",
      );
      check(
        ["High", "Watch", "Reviewed"].includes(v.level),
        "Choose a review level.",
      );
      const reason = label(v.reason),
        due = v.level === "Reviewed" ? "" : date(v.due);
      check(!due || due >= day(), "Select a follow-up date today or later.");
      ensure(name);
      const s = db.suppliers.find((s) => s.name === name);
      s.riskHistory ??= [];
      s.riskHistory.unshift({
        level: v.level,
        reason,
        due,
        by: user.name,
        uid: user.id,
        time: new Date().toISOString(),
      });
      return name + " · Risk review · " + v.level + (due ? " · " + due : "");
    }
    case "vendor": {
      buyer();
      const name = label(v.name),
        s = db.suppliers.find((s) => s.name === name);
      check(
        c.id ? s && name === c.id : !known(name),
        c.id
          ? "Check supplier name"
          : "This supplier is already saved as " + known(name) + ".",
      );
      const data = {
        name,
        category: label(v.category),
        terms: label(v.terms),
        email: label(v.email, true),
        contact: label(v.contact, true),
        notes: label(v.notes, true),
      };
      if (s) Object.assign(s, data);
      else db.suppliers.push(data);
      return name + " saved";
    }
    case "contract":
    case "submitContract":
    case "approveContract":
    case "rejectContract":
    case "signContract":
    case "terminateContract":
      return contractAction(db, user, c, ensure);
    case "approveRun":
      allow("Approver", "Finance");
      return treasuryAction(db, user, c);
    case "feed":
    case "bank":
    case "reserve":
    case "bankImport":
    case "bankMatch":
    case "bankUndo":
    case "createRun":
    case "cancelRun":
    case "settleRun":
      allow("Finance");
      return treasuryAction(db, user, c);
    case "rate":
    case "statement":
      allow("Finance");
      return financeAction(db, user, c);
    case "reverse":
    case "accounts":
    case "postInvoice":
    case "taxCode":
    case "closePeriod":
      allow("Finance");
      return ledgerAction(db, user, c);
    case "schedulePayment":
    case "scheduleBatch":
    case "unschedule":
      allow("Finance");
      return payableAction(db, user, c);
    case "switchImport":
      buyer();
      return switchImport(db, user, c, (step) => apply(db, user, step));
    case "switchUndo":
      buyer();
      return switchUndo(db, c, (step) => apply(db, user, step), c.accounts);
    case "importList": {
      check(Object.hasOwn(lists, c.kind), "Choose what to import.");
      const suppliers = c.kind === "suppliers";
      if (suppliers) buyer();
      else allow("Buyer", "Planner");
      let list;
      try {
        list = readList(c.kind, c.csv, db);
      } catch (e) {
        check(false, e.message);
      }
      check(!list.problems.length, list.problems[0]);
      check(list.add.length, "This file has nothing new to add.");
      for (const { row, data } of list.add)
        try {
          apply(db, user, {
            type: suppliers ? "vendor" : "inventory",
            data,
          });
        } catch (e) {
          e.message = "Row " + row + ": " + e.message;
          throw e;
        }
      return (
        "Imported " +
        lists[c.kind].title +
        " · " +
        list.add.length +
        " added" +
        (list.known ? " · " + list.known + " already here" : "")
      );
    }
    case "invoice": {
      allow("Finance");
      if (v.lines || db.invoices.find(i => i.id === c.id)?.lines) return payableAction(db, user, c);
      const o = byId(db.orders, v.po),
        i = c.id ? byId(db.invoices, c.id) : null;
      const data = {
        id: label(v.id),
        po: o.id,
        supplier: o.supplier,
        due: date(v.due),
        amount: num(+v.amount),
        extras: num(+(v.extras || 0)),
        status: "Unpaid",
      };
      check(
        [data.amount, data.extras].every((n) => +n.toFixed(2) === n) &&
          data.amount + data.extras > 0,
        "Enter an amount above zero with up to two decimal places.",
      );
      check(
        committed(o) && (!i || (i.po === o.id && i.status !== "Paid")),
        "Check the invoice and its order.",
      );
      check(
        !db.invoices.some((j) => j !== i && j.id === data.id),
        "That invoice number is already recorded.",
      );
      check(
        i || !data.amount || billed(db, o) < total(o),
        "Other invoices already cover every item on this order. Enter only extra charges.",
      );
      if (i) Object.assign(i, data);
      else db.invoices.unshift(data);
      return data.id + " " + invoiceStatus(db, i || data).toLowerCase();
    }
    case "pay": {
      allow("Finance");
      const i = byId(db.invoices, c.id);
      if (i.lines) return payableAction(db, user, c);
      check(
        i.status === "Unpaid" && match(db, i),
        "Receive the invoiced items before payment.",
      );
      i.status = "Paid";
      return i.id + " marked paid";
    }
    case "csv": {
      allow("Buyer", "Planner");
      const list = parseCSV(c.csv).filter(
        (a) => !db.demand.some((b) => b.live && demandKey(b) === demandKey(a)),
      );
      return merge(db, list) + " CSV actions added";
    }
    case "plan": {
      allow("Planner");
      const p = validate(c.plan);
      check(
        !p.products.some((x) => x.scheduledBuild !== undefined),
        "Load the original plan without an approved schedule.",
      );
      check(
        !p.purchasingOrders?.length,
        "Use the original base plan without exported purchase orders.",
      );
      if (db.plan && (db.plan.start !== p.start || db.plan.title !== p.title)) {
        db.planEpoch++;
        db.demand = db.demand.filter((a) => !a.live);
        db.decisions = {};
      }
      if (db.prediction) {
        delete db.prediction.live;
        delete db.prediction.centers;
        delete db.prediction.signals;
        for (const r of db.prediction.runs)
          if (r.status === "Pending") r.status = "Superseded";
      }
      db.plan = p;
      db.scenario = { uplift: 0, delay: 0 };
      return "Plan loaded · " + p.title;
    }
    case "clearPlan": {
      allow("Planner");
      check(db.plan, "There is no production plan to remove.", 409);
      const { title } = db.plan;
      db.planEpoch++;
      db.demand = db.demand.filter((a) => !a.live);
      db.decisions = {};
      db.scenario = { uplift: 0, delay: 0 };
      delete db.plan;
      delete db.sync;
      return "Plan removed · " + title;
    }
    case "scenario":
      allow("Planner");
      check(
        db.plan &&
          [0, 10, 25, 50].includes(c.uplift) &&
          [0, 1, 2].includes(c.delay),
      );
      db.scenario = { uplift: c.uplift, delay: c.delay };
      return "Forecast +" + c.uplift + "% · delay " + c.delay + " weeks";
    case "decision": {
      allow("Planner", "Buyer");
      const a = db.demand.find((a) => demandKey(a) === c.key);
      check(a && decisions.includes(c.value));
      a.decision = c.value;
      db.decisions[c.key] = c.value;
      return a.id + " · " + c.value;
    }
    default:
      check(false, "Unknown action");
  }
}
