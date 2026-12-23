import { day, selfReview } from "./model.mjs";
import { shift } from "./desk/planning.mjs";
import { cents } from "./costing.mjs";

export function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export function text(value, max = 200) {
  check(
    typeof value === "string" && value.trim() && value.length <= max,
    "Enter a value of up to " + max + " characters.",
  );
  return value.trim();
}
export function date(value) {
  check(
    typeof value === "string" &&
      /^20\d\d-\d\d-\d\d$/.test(value) &&
      shift(value, 0) === value,
    "Check the date.",
  );
  return value;
}
export const stamp = (user) => ({
  by: user.name,
  uid: user.id,
  time: new Date().toISOString(),
});
export const reviewers = ["Admin", "Buyer", "Quality", "Approver"];
export const submissions = ["supplierProfile", "supplierEvidence"];
export const complianceActions = [
  ...submissions,
  "enrollSupplier",
  "reviewEvidence",
  "supplierDecision",
  "requireQualification",
];
function note(file, body) {
  file.notices.unshift({ body, time: new Date().toISOString() });
}
function names(v) {
  check(
    typeof v === "string" && v.length <= 1500,
    "Enter one requirement per line.",
  );
  return v
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => text(x, 80));
}
export function assessment(s, required = false, today = day()) {
  const f = s?.compliance;
  if (!f)
    return {
      status: "Not enrolled",
      blocked: required,
      reasons: required ? ["Onboarding required"] : [],
      checks: [],
    };
  const checks = f.requirements.map((req) => {
    const docs = f.documents.filter((d) => d.key === req.key);
    const verified = docs.find(
      (d) =>
        d.state === "Verified" &&
        d.start <= today &&
        (!d.expiry || d.expiry >= today),
    );
    const pending = docs.find((d) => d.state === "Submitted");
    const prior = docs.find((d) => d.state === "Verified" && d.start <= today);
    const expiry = verified?.expiry || prior?.expiry || "";
    const soon = !!verified && !!expiry && expiry <= shift(today, 30);
    const state = verified
      ? soon
        ? "Expiring"
        : "Current"
      : prior
        ? "Expired"
        : pending
          ? "Submitted"
          : docs[0]?.state === "Verified"
            ? "Future"
            : docs[0]?.state || "Missing";
    return {
      ...req,
      state,
      expiry,
      valid: !!verified,
      current: verified?.id,
      pending: pending?.id,
    };
  });
  const decision = f.decisions[0];
  const reasons = checks
    .filter((c) => !c.valid)
    .map((c) => c.label + " · " + c.state);
  if (!f.profile) reasons.unshift("Profile required");
  const ready = !reasons.length;
  let status = ready ? "Ready for approval" : "Onboarding";
  if (decision?.status === "Suspended") status = "Suspended";
  else if (decision?.status === "Rejected") status = "Rejected";
  else if (decision?.status === "Qualified") {
    if (decision.until < today || !ready) status = "Lapsed";
    else status = "Qualified";
  }
  if (status === "Lapsed" && decision.until < today)
    reasons.push("Qualification expired");
  if (["Suspended", "Rejected"].includes(status)) reasons.push(status);
  const expiries = checks
    .filter((c) => c.valid && c.expiry)
    .map((c) => c.expiry);
  if (status === "Qualified") expiries.push(decision.until);
  const next = expiries.sort()[0] || "";
  const warning = !!next && next <= shift(today, 30);
  return {
    status,
    blocked: status !== "Qualified",
    ready,
    checks,
    reasons,
    next,
    warning,
    until: decision?.until,
  };
}
export function requireQualified(db, name) {
  const result = assessment(
    db.suppliers.find((s) => s.name === name),
    !!db.requireQualification,
  );
  check(
    !result.blocked,
    name +
      " · " +
      result.status +
      ". Review supplier qualification before committing.",
  );
}
export function supplierCompliance(db, name) {
  const s = db.suppliers.find((s) => s.name === name),
    file = s?.compliance;
  if (!file) return null;
  return {
    profile: file.profile,
    notices: file.notices,
    summary: assessment(s),
    documents: file.documents.map(
      ({
        id,
        key,
        filename,
        reference,
        issuer,
        start,
        expiry,
        limit,
        state,
        feedback,
      }) => ({
        id,
        key,
        filename,
        reference,
        issuer,
        start,
        expiry,
        limit,
        state,
        feedback,
      }),
    ),
  };
}
export function complianceAction(db, user, c) {
  const allow = (...roles) =>
    check(
      user.role === "Admin" || roles.includes(user.role),
      "Access denied.",
      403,
    );
  const v = c.data || {};
  if (c.type === "requireQualification") {
    allow();
    check(typeof v.enabled === "boolean", "Choose a policy.");
    db.requireQualification = v.enabled;
    return (
      "Qualification required for " +
      (v.enabled ? "all suppliers" : "enrolled suppliers")
    );
  }
  if (user.role === "Supplier")
    check(
      user.supplier === c.id && submissions.includes(c.type),
      "Access denied.",
      403,
    );
  else allow("Buyer", "Approver", "Quality");
  const s = db.suppliers.find((s) => s.name === c.id);
  check(s, "Select a registered supplier.");
  if (c.type === "enrollSupplier") {
    allow("Buyer", "Quality");
    check(!s.compliance, "Already enrolled.");
    const requirements = [];
    const add = (kind, label, minimum = 0) =>
      requirements.push({
        key: "R" + (requirements.length + 1),
        kind,
        label,
        minimum,
      });
    for (const label of names(v.certificates || "")) add("Certificate", label);
    for (const label of names(v.documents || "")) add("Document", label);
    if (v.insurance?.trim())
      add("Insurance", text(v.insurance, 80), cents(v.minimum));
    else check(!Number(v.minimum), "Name the required insurance coverage.");
    check(
      requirements.length <= 20 &&
        requirements.length &&
        new Set(requirements.map((x) => x.label.toLowerCase())).size ===
          requirements.length,
      "Choose 1–20 distinct requirements.",
    );
    s.compliance = {
      riskLog: s.development?.riskLog || [],
      ...stamp(user),
      requirements,
      documents: [],
      decisions: [],
      notices: [],
    };
    if (s.development) delete s.development.riskLog;
    note(
      s.compliance,
      "Onboarding started. Complete your business profile and submit the requested documents.",
    );
    return s.name + " · Onboarding started";
  }
  const file = s.compliance;
  check(file, "Start onboarding first.");
  if (c.type === "supplierProfile") {
    allow("Supplier", "Buyer");
    check(
      !file.profile || file.decisions[0]?.status !== "Qualified",
      "Suspend qualification before replacing an approved profile.",
    );
    const email = text(v.email);
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Check contact email.");
    const profile = {
      legal: text(v.legal),
      address: text(v.address, 400),
      contact: text(v.contact),
      email,
      registration: text(v.registration),
      ...stamp(user),
    };
    if (file.profile) {
      const old = file.profile;
      (file.previousProfiles ??= []).push(old);
      if (
        old.legal !== profile.legal ||
        old.registration !== profile.registration
      ) {
        for (const d of file.documents.filter((x) =>
          ["Submitted", "Verified"].includes(x.state),
        )) {
          d.state = "Superseded";
          d.feedback = "Business identity changed. Submit current evidence.";
          (d.history ??= []).unshift({
            ...stamp(user),
            state: d.state,
            feedback: d.feedback,
          });
        }
        note(file, "Business identity changed. Resubmit supporting documents.");
      }
    }
    file.profile = profile;
    return s.name + " · Profile submitted";
  }
  if (c.type === "supplierEvidence") {
    allow("Supplier", "Buyer");
    const req = file.requirements.find((r) => r.key === v.key);
    check(req && file.profile, "Submit the profile and choose a requirement.");
    check(
      !file.documents.some((d) => d.key === req.key && d.state === "Submitted"),
      "A document is already awaiting review.",
    );
    const start = date(v.start),
      expiry = req.kind === "Document" && !v.expiry ? "" : date(v.expiry);
    check(
      !expiry || (expiry >= start && expiry >= day()),
      "Check effective and expiration dates.",
    );
    check(
      typeof v.file === "string" &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(v.file) &&
        v.file.length <= 4194304,
      "Attach a PDF, PNG or JPEG up to 3 MiB.",
    );
    const bytes = Buffer.from(v.file, "base64");
    const ext =
      bytes.subarray(0, 5).toString() === "%PDF-"
        ? "pdf"
        : bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
          ? "png"
          : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
            ? "jpg"
            : "";
    check(
      ext && bytes.toString("base64") === v.file,
      "Unsupported attachment.",
    );
    const id = "DOC-" + ++db.seq;
    file.documents.unshift({
      id,
      key: req.key,
      submitted: day(),
      filename: id + "." + ext,
      issuer: text(v.issuer),
      reference: text(v.reference),
      start,
      expiry,
      limit: req.kind === "Insurance" ? cents(v.limit) : 0,
      state: "Submitted",
      ...stamp(user),
    });
    return s.name + " · " + id + " submitted";
  }
  if (c.type === "reviewEvidence") {
    allow("Quality");
    const d = file.documents.find((d) => d.id === v.document);
    check(
      d && ["Submitted", "Verified"].includes(d.state),
      "Select active evidence.",
    );
    check(
      d.uid !== user.id || selfReview(db, user),
      "Another person must review evidence.",
    );
    const req = file.requirements.find((r) => r.key === d.key);
    const state = v.state;
    check(
      d.state === "Verified"
        ? state === "Revoked"
        : ["Verified", "Returned"].includes(state),
      "Invalid review.",
    );
    const feedback = text(v.feedback, 400);
    const review = { ...stamp(user), state, feedback };
    if (state === "Verified") {
      check(!d.expiry || d.expiry >= day(), "Return expired evidence.");
      if (req.kind === "Insurance") {
        check(
          d.limit > 0 && d.limit >= req.minimum,
          "Coverage is below the required minimum.",
        );
        review.confirmation = text(v.confirmation);
        review.checked = date(v.checked);
        check(
          review.checked <= day() && review.checked >= d.submitted,
          "Confirm insurance after submission and through today.",
        );
      }
    }
    (d.history ??= []).unshift(review);
    d.state = state;
    d.feedback = feedback;
    note(file, req.label + " · " + state + " · " + feedback);
    return s.name + " · " + d.id + " " + state;
  }
  check(c.type === "supplierDecision", "Unknown compliance action.");
  allow("Approver");
  const result = assessment(s);
  check(
    ["Qualified", "Rejected", "Suspended"].includes(v.status),
    "Choose a decision.",
  );
  const decision = {
    ...stamp(user),
    status: v.status,
    reason: text(v.reason, 400),
  };
  if (v.status === "Qualified") {
    check(result.ready, "Verify every requirement first.");
    check(
      selfReview(db, user) ||
        (file.profile.uid !== user.id &&
          !file.documents.some(
            (d) =>
              result.checks.some((x) => x.current === d.id) &&
              d.uid === user.id,
          )),
      "An independent approver is required.",
    );
    decision.until = date(v.until);
    check(decision.until > day(), "Choose a future review date.");
    decision.evidence = result.checks.map((c) => c.current);
  }
  file.decisions.unshift(decision);
  note(file, decision.status + " · " + decision.reason);
  return s.name + " · " + decision.status;
}

export function monitorCompliance(db, today = day()) {
  let changed = 0;
  for (const s of db.suppliers) {
    const file = s.compliance;
    if (!file) continue;
    const result = assessment(s, false, today);
    const dates = result.checks
      .filter((c) => c.expiry)
      .map((c) => [c.label, c.expiry]);
    if (result.until) dates.push(["Qualification", result.until]);
    for (const [label, expiry] of dates) {
      const threshold = [-1, 0, 7, 30].find((n) => expiry <= shift(today, n));
      if (threshold == null) continue;
      const key = JSON.stringify([label, expiry, threshold]);
      if (file.notices.some((m) => m.key === key)) continue;
      note(
        file,
        label +
          " · " +
          (threshold < 0 ? "Expired " : "Expires ") +
          expiry +
          ". Review renewal.",
      );
      file.notices[0].key = key;
      changed++;
    }
  }
  return changed;
}
