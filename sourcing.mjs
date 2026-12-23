import { day, total, committed, selfReview } from "./model.mjs";
import { shift } from "./desk/planning.mjs";
import { cents } from "./costing.mjs";

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function text(v) {
  check(
    typeof v === "string" && v.trim() && v.length <= 1000,
    "Enter the required details (up to 1,000 characters).",
  );
  return v.trim();
}
function date(v) {
  check(
    typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && shift(v, 0) === v,
    "Enter a valid date.",
  );
  return v;
}
const stamp = (u) => ({
  by: u.name,
  uid: u.id,
  time: new Date().toISOString(),
});
const amount = (o) => Math.round(total(o) * 100);
export function agreement(db, c) {
  const state = c.status || "Signed";
  const status =
    state !== "Signed"
      ? state
      : c.due < day()
        ? "Expired"
        : c.start > day()
          ? "Scheduled"
          : c.due <= day(30)
            ? "Expiring"
            : "Active";
  const orders = db.orders.filter((o) => o.contract === c.id);
  const used = orders.filter(committed).reduce((s, o) => s + amount(o), 0);
  const reserved = orders
    .filter((o) => ["Pending approval", "Approved"].includes(o.status))
    .reduce((s, o) => s + amount(o), 0);
  return {
    status,
    used,
    reserved,
    remaining: Math.round(c.value * 100) - used - reserved,
  };
}
import { requireQualified } from "./compliance.mjs";
export function checkOrder(db, o) {
  if (o.award)
    check(
      o.award.valid >= day(),
      "Awarded quote has expired. Obtain a new offer before issue.",
    );
  if (!o.contract) return;
  const c = db.contracts.find((c) => c.id === o.contract);
  check(c && c.supplier === o.supplier, "Select a contract for this supplier.");
  const summary = agreement(db, c);
  check(
    ["Active", "Expiring"].includes(summary.status) &&
      o.due <= c.due &&
      (!c.start || o.due >= c.start),
    "Contract must cover issue and delivery dates.",
  );
  const reserved = db.orders.some(
    (p) => p.id === o.id && ["Pending approval", "Approved"].includes(p.status),
  );
  check(
    summary.remaining >= (reserved ? 0 : amount(o)),
    "Order exceeds the remaining contract ceiling.",
  );
}
export function contractAction(db, u, c, ensure) {
  const v = c.data || {};
  const review = ["approveContract", "rejectContract"].includes(c.type);
  check(
    u.role === "Admin" || u.role === (review ? "Approver" : "Buyer"),
    "Your role cannot perform this action.",
    403,
  );
  let a = db.contracts.find((t) => t.id === c.id);
  if (c.type === "contract") {
    check(!c.id || a?.status === "Draft", "Only drafts can be edited.");
    const terms = {
      name: text(v.name),
      supplier: text(v.supplier),
      value: cents(v.value) / 100,
      start: date(v.start || day()),
      due: date(v.due),
      notes: v.notes ? text(v.notes) : "",
    };
    check(
      terms.value > 0 && terms.due >= terms.start && terms.due >= day(),
      "Enter a positive ceiling and valid term.",
    );
    if (!a) {
      a = { id: "CT-" + ++db.seq, status: "Draft", authors: [], history: [] };
      if (v.renew) {
        const old = db.contracts.find((t) => t.id === v.renew);
        check(
          old && (!old.status || old.status === "Signed") && !old.successor,
          "A renewal already exists or this agreement is not signed.",
        );
        old.successor = a.id;
        a.renew = old.id;
      }
      db.contracts.unshift(a);
    }
    if (a.renew) {
      const prior = db.contracts.find((t) => t.id === a.renew);
      check(
        terms.supplier === prior.supplier && terms.start > prior.due,
        "Renewals must retain the supplier and start after the prior term.",
      );
    }
    ensure(terms.supplier);
    Object.assign(a, terms);
    if (!a.authors.includes(u.id)) a.authors.push(u.id);
  } else {
    check(a, "Contract unavailable.");
    if (c.type === "submitContract") {
      check(
        a.status === "Draft" && a.due >= day(),
        "Review the draft and expiry date.",
      );
      a.status = "Pending approval";
      a.submittedBy = u.id;
    } else if (review) {
      check(a.status === "Pending approval", "No review pending.");
      check(
        (!a.authors.includes(u.id) && a.submittedBy !== u.id) ||
          selfReview(db, u),
        "A different person must review this contract.",
        403,
      );
      a.status = c.type === "approveContract" ? "Approved" : "Draft";
    } else if (c.type === "signContract") {
      check(
        a.status === "Approved" && a.due >= day(),
        "Approval and a valid term are required.",
      );
      requireQualified(db, a.supplier);
      a.status = "Signed";
    } else if (c.type === "terminateContract") {
      check(
        !a.status || a.status === "Signed",
        "Only a signed agreement can be terminated.",
      );
      a.status = "Terminated";
    } else check(false, "Unknown contract action.");
  }
  a.history ??= [];
  const note = ["signContract", "terminateContract", "rejectContract"].includes(
    c.type,
  )
    ? text(v.reason)
    : "";
  a.history.unshift({
    ...stamp(u),
    action: c.type,
    status: a.status,
    note,
    ...(c.type === "contract"
      ? {
          terms: {
            name: a.name,
            supplier: a.supplier,
            start: a.start,
            due: a.due,
            value: a.value,
            notes: a.notes,
          },
        }
      : {}),
  });
  return a.id + " · " + a.status + (note ? " · " + note : "");
}

export function rfqAction(db, u, c, ensure, create) {
  const r = db.requests.find((t) => t.id === c.id),
    v = c.data || {};
  check(
    r && !r.link && ["Approved", "Sourcing"].includes(r.status),
    "Choose an approved, unconverted request.",
  );
  const f = r.rfq;
  if (c.type === "openRFQ") {
    check(!f || f.status === "Cancelled", "This request already has an RFQ.");
    const names = text(v.suppliers)
      .split(/\r?\n/)
      .filter((s) => s.trim())
      .map(text);
    check(
      names.length >= 2 &&
        new Set(names.map((s) => s.toLowerCase())).size === names.length,
      "Invite at least two distinct suppliers, one per line.",
    );
    check(date(v.deadline) >= day(), "Set a current or future closing date.");
    if (f) (r.previousRFQs ??= []).push(f);
    names.forEach((name) => ensure(name, r.category));
    r.rfq = {
      id: "RFQ-" + ++db.seq,
      status: "Open",
      deadline: v.deadline,
      scope: text(v.scope),
      suppliers: names,
      bids: [],
      opened: stamp(u),
    };
    r.status = "Sourcing";
    return r.rfq.id + " · Open · " + r.id;
  }
  check(f && ["Open", "Closed"].includes(f.status), "No current RFQ.");
  if (c.type === "bid") {
    check(f.status === "Open" && day() <= f.deadline, "Bidding has closed.");
    check(f.suppliers.includes(v.supplier), "Choose an invited supplier.");
    const lead = Number(v.lead);
    check(
      Number.isInteger(lead) &&
        lead >= 0 &&
        lead <= 3650 &&
        String(v.lead).trim() &&
        date(v.valid) >= f.deadline,
      "Check lead days and quote validity.",
    );
    const lines = r.lines.map((l, i) => ({
      ...l,
      price: cents(v["p" + i]) / 100,
    }));
    const bid = {
      id: "BID-" + ++db.seq,
      supplier: v.supplier,
      lines,
      lead,
      freight: cents(v.freight) / 100,
      terms: text(v.terms),
      valid: v.valid,
      reference: text(v.reference),
      ...stamp(u),
    };
    check(
      Number.isSafeInteger(amount(bid) + cents(bid.freight)),
      "Check the bid total.",
    );
    for (const prior of f.bids.filter(
      (b) => b.supplier === v.supplier && !b.replaced,
    ))
      prior.replaced = bid.id;
    f.bids.unshift(bid);
    return f.id + " · " + bid.id + " · " + bid.supplier;
  }
  if (c.type === "cancelRFQ") {
    f.cancelled = { ...stamp(u), reason: text(v.reason) };
    f.status = "Cancelled";
    r.status = "Approved";
  } else if (c.type === "closeRFQ") {
    check(f.status === "Open", "Already closed.");
    check(
      day() >= f.deadline ||
        f.suppliers.every((name) => f.bids.some((b) => b.supplier === name)),
      "Wait for all suppliers or the closing date.",
    );
    f.status = "Closed";
    f.closed = stamp(u);
  } else if (c.type === "awardRFQ") {
    const bid = f.bids.find((b) => b.id === v.bid && !b.replaced);
    check(
      f.status === "Closed" && bid && bid.valid >= day(),
      "Close bidding and select a valid current offer.",
    );
    requireQualified(db, bid.supplier);
    const lines = structuredClone(bid.lines);
    if (bid.freight)
      lines.push({
        item: "Quoted freight",
        qty: 1,
        unit: "shipment",
        price: bid.freight,
      });
    const due = date(v.due);
    check(due >= day(bid.lead), "Delivery precedes the supplier lead time.");
    const award = {
      ...stamp(u),
      bid: bid.id,
      rfq: f.id,
      valid: bid.valid,
      reason: text(v.reason),
    };
    const cmd = {
      type: "document",
      kind: "PO",
      request: r.id,
      data: {
        supplier: bid.supplier,
        lines,
        due,
        category: r.category,
        requester: db.company,
        project: r.project || "",
        notes: bid.terms,
        contract: v.contract || "",
      },
    };
    f.status = "Awarded";
    create(cmd);
    const po = db.orders.find((o) => o.id === cmd.result);
    po.award = award;
    f.award = { ...award, po: po.id };
    c.result = po.id;
    return (
      f.id + " · " + bid.id + " awarded to " + bid.supplier + " · " + po.id
    );
  } else check(false, "Unknown bidding action.");
  return f.id + " · " + f.status;
}
