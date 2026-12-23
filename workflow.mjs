import {
  blank,
  seed,
  day,
  total,
  requiredReviews,
  exceedsLimit,
  open,
  committed,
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
  stockLine,
  createLocation,
  transfer,
  availability,
} from "./inventory.mjs";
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
  const ensure = (name, category = "General") => {
    if (name && !db.suppliers.some((s) => s.name === name))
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
      return configure(db, c, user);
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
      db.policy = { second, maximum };
      return (
        "Approval rules · " +
        db.currency +
        " · Second review " +
        (second ?? "off") +
        " · PO maximum " +
        (maximum ?? "off")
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
        supplier: label(v.supplier, !po),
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
      return o.id + (po ? " draft saved" : " submitted");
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
        check(
          ![o.author, o.editor, o.submittedBy].includes(user.id),
          "Another person must review this submission.",
          403,
        );
        o.reviews ??= [];
        check(
          !o.reviews.some((r) => r.id === user.id),
          "A different reviewer must make the next decision.",
          403,
        );
        o.reviews.push({
          id: user.id,
          name: user.name,
          decision: t,
          time: new Date().toISOString(),
        });
        if (t === "Approved" && o.reviews.length < (o.requiredReviews ?? 1)) {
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
      if (["Cancelled", "Rejected"].includes(t)) {
        const paused = [];
        for (const line of o.lines.filter((l) => l.sku)) {
          const x = stock(db, line.sku);
          if (x?.auto) {
            x.auto = false;
            paused.push(x.id);
          }
        }
        if (paused.length)
          return (
            o.id +
            " · " +
            t +
            " · Automatic requests paused for " +
            paused.join(", ")
          );
      }
      return o.id + " · " + t;
    }
    case "quote": {
      buyer();
      const o = byId(db.requests, c.id);
      check(["Approved", "Sourcing"].includes(o.status));
      check(
        !o.rfq || o.rfq.status === "Cancelled",
        "Use the current RFQ to record bids.",
      );
      const supplier = label(v.supplier);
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
      db.receipts.unshift({ id: receipt, po: o.id, date: day(), items });
      o.status = o.lines.every((l) => l.received === l.qty)
        ? "Received"
        : "Partial";
      return o.id + " · " + o.status;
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
      check(c.id ? s && name === c.id : !s, "Check supplier name");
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
    case "invoice":
    case "schedulePayment":
    case "scheduleBatch":
    case "unschedule":
    case "pay":
      allow("Finance");
      return payableAction(db, user, c);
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
