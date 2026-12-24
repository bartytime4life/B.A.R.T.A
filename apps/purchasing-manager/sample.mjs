// A year at Smoky Hill Cycles, an invented bike maker, for trying the app and for the
// pictures in docs/. Every record goes through the app's own rules, on a clock that
// starts a year ago, so the sample can't show anything the app itself would refuse.
// The samples of Operations and Workflow tell the same story. All names are invented.
import { apply, initial, reconcile, replenish } from "./workflow.mjs";
import { day, open } from "./model.mjs";
import { shift } from "./desk/planning.mjs";
import { numberSuppliers, termsDays } from "./outbox.mjs";
import { checkArrival } from "./arrivals.mjs";
import { monitorTower } from "./tower.mjs";
import { monitorCompliance } from "./compliance.mjs";

export const site = {
  spec: "0.2.3",
  site: "smoky-hill-demo",
  name: "Smoky Hill Cycles",
  currency: "USD",
  time_zone: "America/Chicago",
  level: 1,
  suite: null,
  dropbox: { intake: false, exports: false, backup: false, bridge: false },
};

// Reads a table written as text: one row on each line, with cells between bars.
const table = (text) =>
  text
    .trim()
    .split("\n")
    .map((row) => row.split("|").map((cell) => cell.trim()));
const by = (list, key) => Object.fromEntries(list.map((x) => [x[key], x]));

// Name, role, the page to start on, what to try there, and the supplier a portal
// account belongs to.
export const people = table(`
  Riley Brooks | Admin     | Overview      | See everything. Start here.
  Jordan Ellis | Buyer     | Sourcing      | Compare quotes and place orders.
  Sam Okoye    | Approver  | Approvals     | Decide on what is waiting for review.
  Jo Park      | Receiver  | Receiving     | Book in the deliveries at the dock.
  Dana Reyes   | Planner   | Control tower | Work through shortages before they bite.
  Lee Novak    | Quality   | Quality       | Inspect new frames and chase a weld fault.
  Casey Quinn  | Finance   | Budgets       | Check budgets, stock value and bills.
  Morgan Hale  | Requester | Requisitions  | Ask for what the shop needs.
  Avery Stone  | Supplier  |               | See the portal from a supplier's side. | Tallgrass Fabrication
`).map(([name, role, page, tip, supplier = null], i) => {
  const login = name.split(" ")[0].toLowerCase();
  return { id: i + 1, name, login, role, page, tip, supplier };
});

// Name, category, terms, and how many days off its deliveries tend to be.
const suppliers = table(`
  Tallgrass Fabrication     | Frames        | Net 30 | 0 0 -1 0 0 1 0 0 0 -1
  Flint Hills Wheel Works   | Wheels        | Net 30 | 0 2 0 -1 0 0 3 0 0 0
  Prairie Drivetrain        | Drivetrain    | Net 45 | 0 0 0 -1 0 0 0 0 -1 0
  Cimarron Rubber           | Tires         | Net 30 | 0 0 2 0 -1 0 0 0 0 0
  Meadowlark E-Drive        | E-assist      | Net 45 | 0 4 0 0 5 0 -1 0 2 0
  Switchgrass Saddles       | Saddles       | Net 30 | 0 0 0 0 0 -1 0 0 1 0
  Cottonwood Carton         | Packaging     | Net 15 | 0 0 0 -1 0 0 0 0 0 0
  Post Rock Powder Coat     | Coatings      | Net 30 | 0 0 1 0 0 0 0 -1 0 0
  Limestone Fastener Supply | Hardware      | Net 30 | 0 0 0 0 0 0 0 2 0 0
  Dry Creek Linehaul        | Freight       | Net 15 | 0
  Wagon Wheel Shop Supply   | Shop supplies | Net 30 | 0 0 1 0 0
  Gypsum Hills Machine Care | Maintenance   | Net 30 | 0 0 0 2
  Big Bluestem Components   | Second source | Net 30 | 0
  Chisholm Trail Frameworks | Second source | Net 30 | 0
`).map(([name, category, terms, delays]) => ({
  name,
  category,
  terms,
  delays: delays.split(" ").map(Number),
}));
const vendor = by(suppliers, "name");

// Lead times are in weeks. "Auto" parts are requested when they run low.
const parts = table(`
  FRAME-27  | River step-through frame  | Tallgrass Fabrication     | ea   | 165  | 3 | 10 | 14 | A-01 | FRAMES
  FRAME-29  | Trail frame · 29 in       | Tallgrass Fabrication     | ea   | 182  | 3 | 10 | 12 | A-01 | FRAMES   | inspect
  FRAME-26  | Cargo frame · 26 in       | Tallgrass Fabrication     | ea   | 214  | 4 | 5  | 4  | A-02 | FRAMES
  FORK-26   | Cargo fork · 26 in        | Tallgrass Fabrication     | ea   | 69   | 3 | 5  | 4  | A-02 | FRAMES
  RACK-26   | Cargo rack · 26 in        | Tallgrass Fabrication     | ea   | 56   | 2 | 5  | 4  | A-02 | FRAMES
  BASKET-F  | Front market basket       | Tallgrass Fabrication     | ea   | 39   | 2 | 10 | 8  | A-02 | FRAMES
  WHEEL-29  | Trail wheel · 29 in       | Flint Hills Wheel Works   | ea   | 87   | 3 | 12 | 36 | B-01 | WHEELS
  WHEEL-26  | City wheel · 26 in        | Flint Hills Wheel Works   | ea   | 62   | 2 | 12 | 20 | B-01 | WHEELS
  TIRE-29   | Trail tire · 29 in        | Cimarron Rubber           | ea   | 38   | 2 | 20 | 36 | B-02 | WHEELS
  TIRE-26   | Reinforced cargo tire     | Cimarron Rubber           | ea   | 34   | 2 | 20 | 20 | B-02 | WHEELS
  GEAR-8    | Eight-speed cassette      | Prairie Drivetrain        | ea   | 27   | 3 | 20 | 24 | C-01 | DRIVE
  BRAKE-H   | Hydraulic brake set       | Prairie Drivetrain        | ea   | 42.5 | 4 | 20 | 40 | C-01 | DRIVE
  CHAIN-8   | Eight-speed chain         | Prairie Drivetrain        | ea   | 14.5 | 2 | 25 | 24 | C-01 | DRIVE    | auto
  SADDLE-C  | Comfort saddle            | Switchgrass Saddles       | ea   | 24   | 2 | 10 | 24 | C-02 | DRIVE
  BATT-500  | E-assist battery · 500 Wh | Meadowlark E-Drive        | ea   | 318  | 5 | 5  | 4  | C-02 | ELECTRIC | inspect Lot
  MOTOR-R   | Rear hub motor            | Meadowlark E-Drive        | ea   | 205  | 5 | 5  | 4  | C-02 | ELECTRIC | Serial
  BOX-BIKE  | Bike shipping carton      | Cottonwood Carton         | ea   | 9.8  | 1 | 25 | 30 | D-01 | SHIPPING | auto
  BOLT-M6   | M6 bolt pack              | Limestone Fastener Supply | pack | 6.4  | 1 | 20 | 20 | D-01 | DRIVE    | auto
  COAT-TEAL | Powder coat · teal        | Post Rock Powder Coat     | kg   | 18.5 | 2 | 20 | 15 | D-02 | FRAMES   | Lot
`).map(([id, name, supplier, unit, ...rest]) => {
  const [price, lead, multiple, safety] = rest.map(Number);
  const [, , , , bin, center, traits = ""] = rest;
  return {
    id,
    name,
    supplier,
    unit,
    price,
    lead,
    multiple,
    safety,
    center,
    defaultBin: "MAIN/" + bin,
    auto: traits === "auto",
    inspection: traits.startsWith("inspect"),
    tracking: traits.match(/Lot|Serial/)?.[0] ?? "Quantity",
    rotation: id === "COAT-TEAL" ? "FEFO" : "FIFO",
  };
});
const part = by(parts, "id");

// How many of each bike were built in a week a year ago, and what one is made from.
// Every bike also takes a cassette, two brakes, a chain, a saddle and a carton.
const bikes = table(`
  TRAIL-29  | Trail bike · 29 in   | 11 | FRAME-29 WHEEL-29*2 TIRE-29*2
  COMMUTE-8 | Commuter · 8-speed   | 9  | FRAME-27 WHEEL-29*2 TIRE-29*2
  RIVER-27  | River step-through   | 7  | FRAME-27 WHEEL-26*2 TIRE-26*2 BASKET-F
  CARGO-26  | Cargo e-bike · 26 in | 3  | FRAME-26 FORK-26 RACK-26 WHEEL-26*2 TIRE-26*2 BATT-500 MOTOR-R
`).map(([id, name, base, list], i) => ({
  id,
  name,
  base: Number(base),
  phase: i,
  bom: Object.fromEntries(
    (list + " GEAR-8 BRAKE-H*2 CHAIN-8 SADDLE-C BOX-BIKE")
      .split(" ")
      .map((item) => item.split("*"))
      .map(([item, count = 1]) => [item, Number(count)]),
  ),
}));

// Bikes built in week `w`, where this week is 0 and `date` is its Monday. Sales grow
// by a quarter over the year, peak in July and vary a little from week to week.
function built({ base, phase }, w, date) {
  const growth = 1 + (0.25 * (w + 52)) / 52;
  const yearday = (Date.parse(date) - Date.parse(date.slice(0, 4))) / 864e5;
  const season = 1 + 0.12 * Math.sin((2 * Math.PI * (yearday - 99)) / 365);
  const change = Math.sin(w * 2.4 + phase * 1.7) * Math.cos(w * 0.9 + phase);
  return Math.round(base * growth * season * (1 + 0.13 * change));
}

// A repeatable list of numbers from 0 to 1, so the sample is the same every time.
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The smallest file the qualification screen accepts as a PDF.
const paper = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n" +
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\n" +
    "trailer<</Root 1 0 R>>\n%%EOF\n",
);

// Returns the workspace, its activity log, the documents suppliers sent in, and
// what the other apps would have shared by now.
export function sample(now = Date.now()) {
  const Real = globalThis.Date;
  const clock = { now };
  // The rules read the time from Date. Move it for them, then put it back.
  globalThis.Date = class extends Real {
    constructor(...parts) {
      super(...(parts.length ? parts : [clock.now]));
    }
    static now() {
      return clock.now;
    }
  };
  try {
    return tell(now, Real, clock);
  } finally {
    globalThis.Date = Real;
  }
}

function tell(now, Real, clock) {
  // --- The calendar. Days are counted from today, so -7 is a week ago. ---
  let n = -364;
  const today = new Real(now);
  const midnight = (d) =>
    new Real(today.getFullYear(), today.getMonth(), today.getDate() + d);
  const weekday = (d) => midnight(d).getDay();
  const sinceMonday = (weekday(0) + 6) % 7;
  const week = (d) => Math.floor((d + sinceMonday) / 7);
  // The nearest working day before or after a day on a weekend.
  const before = (d) => d - ({ 0: 2, 6: 1 }[weekday(d)] ?? 0);
  const after = (d) => d + ({ 0: 1, 6: 2 }[weekday(d)] ?? 0);
  const yesterday = before(-1);
  const date = (d) => day(d - n);
  const monday = (w) => date(w * 7 - sinceMonday);
  // The first and last day of a quarter, where this one is 0.
  function quarter(q) {
    const month = (Math.floor(today.getMonth() / 3) + q) * 3;
    const first = (m) => new Real(Real.UTC(today.getFullYear(), m, 1));
    const last = new Real(first(month + 3) - 864e5);
    return [first(month), last].map((d) => d.toISOString().slice(0, 10));
  }
  const builds = (bike, w) => built(bike, w, monday(w));
  // How many of a part a week's builds take.
  const used = (id, w) =>
    ({ "BOLT-M6": 9, "COAT-TEAL": 7 })[id] ??
    bikes.reduce((n, b) => n + (b.bom[id] || 0) * builds(b, w), 0);
  const lately = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3];
  const rate = (id) =>
    Math.ceil(lately.reduce((n, w) => n + used(id, w), 0) / lately.length);
  function begin(d) {
    n = d;
    const opens = +midnight(d) + 7.5 * 36e5;
    // Nothing may be dated later than now, however early it is today.
    clock.now = d ? opens : Math.max(+midnight(0), Math.min(opens, now - 72e5));
  }
  // What happens on which day. Nothing happens on a weekend.
  const diary = new Map();
  function on(d, event) {
    const when = Math.max(before(d), n);
    if (when > 0) return;
    if (!diary.has(when)) diary.set(when, []);
    diary.get(when).push(event);
  }

  // --- The workspace ---
  const roll = dice(26);
  const db = initial("empty");
  const log = [];
  const evidence = [];
  const arrivals = [];
  const user = by(people, "login");
  const note = ({ id, name, login }, event) =>
    log.push({
      uid: id,
      actor: name + " (" + login + ")",
      event,
      stamp: new Date().toISOString(),
    });
  // One person does one thing. The rules check it like any other command.
  function as(login, type, id, data, more) {
    clock.now = Math.min(clock.now + (3 + Math.floor(roll() * 5)) * 6e4, now);
    const command = { type, id, data: structuredClone(data), ...more };
    if (command.arrival) checkArrival(db, command, arrivals);
    const message = apply(db, user[login], command);
    for (const step of command.steps || []) note(user[login], step);
    note(user[login], message);
    return command.result ?? message;
  }
  const move = (login, id, status) =>
    as(login, "transition", id, undefined, { status });
  const order = (id) => db.orders.find((o) => o.id === id);
  const request = (id) => db.requests.find((r) => r.id === id);
  const stock = (id) => db.inventory.find((x) => x.id === id);
  // The new record's number, from a message such as "CT-1137 · Draft".
  const number = (message) => message.match(/[A-Z]+-\d+/)[0];

  // --- Deliveries and inspections ---
  let serial = 40310;
  let batch = 118;
  const faulty = new Set();
  // Shipping & Receiving records what reached the dock.
  function dock(o, lines, damaged = 0) {
    const linehaul = roll() < 0.6;
    const stamp = new Date().toISOString();
    arrivals.push({
      id: "AV-" + String(arrivals.length + 1).padStart(4, "0"),
      status: "recorded",
      kind: "purchase",
      purchase_order: o.id,
      shipment: null,
      arrived_date: day(),
      carrier: linehaul ? "Dry Creek Linehaul" : "Supplier truck",
      tracking: linehaul ? "DCL-" + serial++ : null,
      lines: lines
        .filter((l) => l.qty)
        .map((l, i) => ({
          line: i + 1,
          po_line: l.index + 1,
          item: l.sku || null,
          qty: l.qty + (i ? 0 : damaged),
          damaged_qty: i ? 0 : damaged,
          lot: l.lot || null,
          serials: l.serials,
        })),
      updated_at: stamp,
      updated_by: "jo",
    });
    return arrivals.at(-1).id;
  }
  // The goods on the truck: what is still open on the order, or a share of it.
  const load = (o, share = 1) =>
    o.lines.map((l, index) => {
      const qty = Math.round((l.qty - l.received) * share);
      const tracking = l.sku && qty ? stock(l.sku).tracking : "";
      return {
        index,
        sku: l.sku,
        qty,
        lot: tracking === "Lot" ? l.sku.slice(0, 4) + "-" + batch++ : "",
        serials:
          tracking === "Serial"
            ? Array.from({ length: qty }, () => "RHM-" + serial++)
            : [],
      };
    });
  function arrive(id, share) {
    const o = order(id);
    if (!open(o)) return;
    const lines = load(o, share);
    const data = {};
    for (const l of lines) {
      data["q" + l.index] = l.qty;
      if (l.lot) data["lot" + l.index] = l.lot;
      if (l.lot && l.sku === "COAT-TEAL") data["expiry" + l.index] = day(75);
      if (l.serials.length) data["serials" + l.index] = l.serials.join(", ");
    }
    const known = new Set((db.quality || []).map((q) => q.id));
    const arrival = n > -30 ? dock(o, lines) : undefined;
    as("jo", "receive", id, data, { arrival });
    // Frames and batteries wait in quarantine until the next working day.
    if (n < yesterday)
      for (const q of (db.quality || []).filter((q) => !known.has(q.id)))
        on(after(n + 1), () => inspect(q));
  }
  let inspected = 0;
  function inspect(q) {
    const bad = faulty.has(q.po) ? 2 : ++inspected % 13 ? 0 : 1;
    as("lee", "inspect", q.id, {
      accepted: q.qty - bad,
      findings: bad
        ? "Weld porosity near the head tube"
        : "Dimensions and finish within limits",
    });
    if (!bad) return;
    const ref = q.rtv.slice(4);
    const later = (wait, login, type, data) =>
      on(n + wait, () => as(login, type, q.id, data));
    later(1, "jordan", "authorizeReturn", { reference: "RMA-" + ref });
    later(3, "jo", "shipReturn", { reference: "DCL-R" + ref });
    later(6, "lee", "supplierResponse", {
      cause: "Shielding gas ran low on one shift",
      action: "Gas pressure is now checked at the start of each shift",
    });
    later(20, "casey", "vendorCredit", { reference: "CM-" + ref });
    later(12, "lee", "verifyResponse", {
      evidence: "The next delivery was inspected with no porosity",
    });
  }

  // --- Requests and orders ---
  function approve(id) {
    move("sam", id, "Approved");
    const { status } = order(id) || request(id);
    // Larger orders need a second person.
    if (["Pending approval", "Requested"].includes(status))
      move("riley", id, "Approved");
  }
  const ask = (item, qty, price, lead, more) =>
    as(
      "morgan",
      "document",
      undefined,
      {
        supplier: "",
        category: "Shop supplies",
        due: date(after(n + lead)),
        requester: "Morgan Hale",
        project: "",
        notes: "",
        lines: [{ item, unit: "ea", qty, price }],
        ...more,
      },
      { kind: "PR" },
    );
  const line = (id, qty, price = part[id].price) => ({
    sku: id,
    item: part[id].name,
    unit: part[id].unit,
    qty,
    price,
  });
  const cost = (lines) => lines.reduce((s, l) => s + l.qty * l.price, 0);
  // The signed agreement that covers these goods, if there is money left on it.
  const agreement = (supplier, lines, due) =>
    db.contracts.find(
      (c) =>
        c.supplier === supplier &&
        c.status === "Signed" &&
        c.start <= day() &&
        c.due >= due &&
        c.value >
          db.orders
            .filter((o) => o.contract === c.id)
            .reduce((s, o) => s + cost(o.lines), cost(lines)),
    )?.id ?? "";
  // Writes an order due in `lead` days and takes it as far as `stop`. Unless `late`
  // says otherwise, the goods turn up when that supplier's goods tend to.
  function buy(supplier, lines, lead, center, more = {}) {
    const { stop, late, share, project = "", from } = more;
    const due = after(n + lead);
    const id = as(
      "jordan",
      "document",
      undefined,
      {
        supplier,
        lines,
        category: vendor[supplier].category,
        due: date(due),
        requester: "Jordan Ellis",
        project,
        notes: "",
        contract: agreement(supplier, lines, date(due)),
        // The first weeks may fall before the first budget.
        center: db.budgets?.some((b) => b.start <= date(due)) ? center : "",
      },
      { kind: "PO", request: from },
    );
    if (stop === "Draft") return id;
    move("jordan", id, "Pending approval");
    if (stop === "Pending approval") return id;
    if (stop === "One approval") {
      move("sam", id, "Approved");
      return id;
    }
    approve(id);
    if (stop === "Approved") return id;
    move("jordan", id, "Issued");
    if (vendor[supplier] === vendor["Tallgrass Fabrication"] && n > -90)
      portal(id, due);
    if (lead > 9)
      on(due - 4, () => {
        if (order(id).status === "Issued") move("jordan", id, "In transit");
      });
    if (late === Infinity) return id;
    const { delays } = vendor[supplier];
    const delay = late ?? delays[Math.floor(roll() * delays.length)];
    // The last days are told below, so nothing else may be late in them.
    const arrives = due + (due > -9 ? Math.min(0, delay) : delay);
    if (share) on(-1, () => arrive(id, share));
    else if (roll() < 0.06 && due < -14) {
      on(arrives, () => arrive(id, 0.6));
      on(arrives + 6, () => arrive(id));
    } else on(arrives, () => arrive(id));
    return id;
  }
  // The one supplier with a portal account confirms orders and announces trucks.
  function portal(id, due) {
    on(n + 1, () => {
      if (open(order(id)))
        as("avery", "acknowledge", id, { status: "Confirmed" });
    });
    on(due - 4, () => {
      const o = order(id);
      if (!open(o) || !o.portal.ack || o.due < day()) return;
      const data = { eta: o.due, carrier: "Dry Creek Linehaul" };
      data.tracking = "DCL-" + serial++;
      o.lines.forEach((l, i) => (data["q" + i] = l.qty - l.received));
      as("avery", "dispatch", id, data);
    });
  }
  const project = ({ id, center }) =>
    id.endsWith("-26") || center === "ELECTRIC"
      ? "E-cargo launch"
      : id.endsWith("-29")
        ? "Trail range"
        : "City range";
  // Most parts are bought at the usual price, some a little under or over it.
  const quoted = ({ price }) =>
    roll() < 0.3
      ? Math.round(price * (roll() < 0.6 ? 98.5 : 102)) / 100
      : price;

  // How much to order to bring a part back up to its target.
  const topUp = ({ id, multiple }) => {
    const { target, summary } = stock(id);
    return Math.ceil((target - summary.position) / multiple) * multiple;
  };
  // Orders what is at or below its reorder point, one order for each supplier.
  function restock() {
    reconcile(db);
    const lists = Object.groupBy(
      parts.filter((p) => {
        const { position, waiting } = stock(p.id).summary;
        // Something may already be on its way through approval.
        const asked = request(waiting) || (waiting && !open(order(waiting)));
        // The latest battery orders have their own story below.
        const own = p.center === "ELECTRIC" && n > -53;
        return position <= stock(p.id).point && !asked && !p.auto && !own;
      }),
      (p) => [p.supplier, p.center, p.lead].join("|"),
    );
    for (const list of Object.values(lists)) {
      const { supplier, center, lead } = list[0];
      const lines = list.map((p) => line(p.id, topUp(p), quoted(p)));
      buy(supplier, lines, lead * 7, center, { project: project(list[0]) });
    }
    // Small parts are requested automatically and reviewed like any request.
    for (const text of replenish(db))
      note(
        { id: 0, name: "Replenishment", login: "system" },
        "Daily stock review · " + text,
      );
    if (n > -6) return;
    for (const r of db.requests.filter(
      (r) => r.automatic && r.status === "Requested",
    )) {
      approve(r.id);
      const p = part[r.lines[0].sku];
      const lines = [
        { ...r.lines[0], qty: Math.max(r.lines[0].qty, topUp(p)) },
      ];
      buy(p.supplier, lines, p.lead * 7, p.center, { from: r.id });
    }
  }
  // Parts leave stock for the week's builds.
  function build() {
    for (const { id, defaultBin } of parts) {
      const qty = Math.min(
        stock(id).balances[defaultBin] || 0,
        used(id, week(n)),
      );
      if (qty)
        as("jo", "movement", id, {
          kind: "Issue",
          qty,
          bin: defaultBin,
          reason: "Weekly build",
          job: "BUILD-" + (260 + week(n)),
        });
    }
  }

  // --- A year ago: set up the workspace ---
  begin(-364);
  note(user.riley, "Workspace initialized · empty");
  for (const p of people.slice(1))
    note(user.riley, "Added " + p.login + " · " + p.role);
  as("riley", "settings", null, { company: site.name, currency: "USD" });
  as("riley", "policy", null, { second: 20000, maximum: 75000, solo: false });
  const addSupplier = (name, category, terms) =>
    as("jordan", "vendor", undefined, {
      name,
      category,
      terms,
      email:
        "orders@" + name.toLowerCase().replace(/[^a-z]+/g, "-") + ".example",
      contact: "555-01" + (10 + db.suppliers.length),
      notes: "",
    });
  for (const s of suppliers) addSupplier(s.name, s.category, s.terms);
  reconcile(db);
  const bin = (site, code, available = true) =>
    as("dana", "bin", undefined, { site, code, available });
  for (const aisle of ["A", "B", "C", "D"]) {
    bin("MAIN", aisle + "-01");
    bin("MAIN", aisle + "-02");
  }
  bin("MAIN", "HOLD", false);
  as("dana", "warehouse", undefined, { code: "SHOP", name: "Assembly shop" });
  bin("SHOP", "LINE-1");
  for (const { center, ...p } of parts) {
    const point = p.safety + rate(p.id) * Math.max(p.lead + 2, 5);
    const target = point + Math.max(p.multiple, Math.round(rate(p.id) * 2.2));
    // Lots and serial numbers only come in with a delivery.
    const onHand = p.tracking === "Quantity" ? point + used(p.id, -51) : 0;
    as("dana", "inventory", undefined, { ...p, point, target, onHand });
    if (onHand)
      as("casey", "openingCost", p.id, {
        price: p.price,
        reason: "Counted at start-up",
      });
  }
  for (const [code, department, name] of table(`
    FRAMES   | Production | Frames and paint
    WHEELS   | Production | Wheels and tires
    DRIVE    | Production | Drivetrain and hardware
    ELECTRIC | Production | E-assist
    SHIPPING | Operations | Packing and freight
    SHOP     | Operations | Shop floor and upkeep
  `))
    as("casey", "costCenter", null, { code, department, name, buyers: "" });
  for (const p of parts)
    as("casey", "assignCenter", p.id, { center: p.center });
  // What the build plan needs in a quarter, with some room for surprises.
  function budget(department, [start, end], extras) {
    const allocations = {};
    let all = 0;
    for (const [center, extra] of Object.entries(extras)) {
      let need = extra;
      for (let w = -66; w < 40; w++)
        if (start <= monday(w) && monday(w) <= end)
          for (const p of parts.filter((p) => p.center === center))
            need += used(p.id, w) * p.price;
      allocations[center] = Math.ceil((need * 1.12) / 2500) * 2500;
      all += allocations[center];
    }
    // The centers never all need their full share at once.
    const limit = Math.ceil((all * 0.95) / 5000) * 5000;
    const reason = "Quarterly plan";
    const data = { department, start, end, limit, allocations, reason };
    const id = number(as("casey", "proposeBudget", undefined, data));
    as("sam", "approveBudget", id, { reason: "Matches the build plan" });
  }
  // Each quarter's budgets are agreed about a quarter before it starts.
  for (const q of [-4, -3, -2, -1, 0, 1]) {
    const dates = quarter(q);
    const starts = Math.round(
      (Date.parse(dates[0]) - Date.parse(date(0))) / 864e5,
    );
    if (starts + 91 < n + 21) continue;
    on(starts - 100, () => {
      budget("Production", dates, {
        FRAMES: 26000,
        WHEELS: 15000,
        DRIVE: 10000,
        ELECTRIC: 24000,
      });
      budget("Operations", dates, { SHIPPING: 14500, SHOP: 21000 });
    });
  }

  // --- The rest of the year, by date ---
  on(-300, () => {
    for (const [name, supplier, value, ends] of table(`
      Frame supply agreement     | Tallgrass Fabrication   | 335000 | 24
      Wheel supply agreement     | Flint Hills Wheel Works | 340000 | 150
      Drivetrain price agreement | Prairie Drivetrain      | 330000 | 210
    `)) {
      const id = number(
        as("jordan", "contract", undefined, {
          name,
          supplier,
          value: Number(value),
          start: day(),
          due: date(Number(ends)),
          notes: "Prices fixed for the term",
        }),
      );
      as("jordan", "submitContract", id);
      as("sam", "approveContract", id);
      as("jordan", "signContract", id, { reason: "Signed copy filed" });
    }
  });
  // Asks a supplier for its papers and, unless they are still new, checks them.
  function enroll(supplier, certificates, ends, checked = true) {
    as("lee", "enrollSupplier", supplier, {
      certificates,
      documents: "",
      insurance: "General liability",
      minimum: 1000000,
    });
    as("jordan", "supplierProfile", supplier, {
      legal: supplier + " LLC",
      address: "100 Example Road",
      contact: "Order desk",
      email: "orders@supplier.example",
      registration: "SAMPLE-" + supplier.length,
    });
    for (const [key, issuer, limit, until] of [
      ["R1", "Sample Registrar", 0, ends],
      ["R2", "Sample Mutual", 2000000, ends + 40],
    ]) {
      const message = as("jordan", "supplierEvidence", supplier, {
        key,
        issuer,
        reference: "SAMPLE-" + key,
        start: day(-20),
        expiry: date(until),
        limit,
        file: paper.toString("base64"),
      });
      const document = message.match(/DOC-\d+/)[0];
      evidence.push({
        id: document,
        supplier,
        filename: document + ".pdf",
        bytes: paper,
      });
      if (checked)
        as("lee", "reviewEvidence", supplier, {
          document,
          state: "Verified",
          feedback: "Checked with the issuer",
          confirmation: "By phone",
          checked: day(),
        });
    }
    if (checked)
      as("sam", "supplierDecision", supplier, {
        status: "Qualified",
        reason: "Every requirement verified",
        until: date(ends - 5),
      });
  }
  on(-280, () => {
    enroll("Tallgrass Fabrication", "ISO 9001", 210);
    enroll("Flint Hills Wheel Works", "ISO 9001", 160);
    enroll("Meadowlark E-Drive", "Battery transport UN 38.3", 26);
  });
  // Freight, supplies and upkeep, which are not kept in stock.
  for (const [i, row] of table(`
    Dry Creek Linehaul        | Weekly linehaul       | load  | 620  | SHIPPING | 7
    Wagon Wheel Shop Supply   | Cut-resistant gloves  | box   | 46   | SHOP     | 45
    Gypsum Hills Machine Care | CNC spindle service   | visit | 1480 | SHOP     | 88  | Shop floor upgrade
    Wagon Wheel Shop Supply   | Torque wrench set     | set   | 312  | SHOP     | 120 | Shop floor upgrade
    Gypsum Hills Machine Care | Paint booth filters   | set   | 265  | SHOP     | 60
    Cottonwood Carton         | Printed parts bags    | case  | 88   | SHIPPING | 75
  `).entries()) {
    const [supplier, item, unit, price, center, every, project] = row;
    for (let d = -5 - i * 3; d > -340; d -= Number(every))
      on(d, () => {
        const qty = i ? 2 + Math.floor(roll() * 5) : roll() < 0.4 ? 2 : 1;
        const lines = [{ item, unit, price: Number(price), qty }];
        buy(supplier, lines, 5, center, { project });
      });
  }
  on(-150, () => move("sam", ask("Standing desk mat", 12, 64, 20), "Rejected"));
  on(-96, () =>
    as("morgan", "withdraw", ask("Label printer", 1, 420, 14), {
      reason: "Found a spare in the office",
    }),
  );
  // Asks for prices. Each quote is: day it came in, price, freight, lead time.
  function quotes(id, scope, closes, bids) {
    approve(id);
    as("jordan", "openRFQ", id, {
      suppliers: Object.keys(bids).join("\n"),
      scope,
      deadline: date(closes),
    });
    for (const [supplier, bid] of Object.entries(bids)) {
      if (!bid) continue;
      const [d, p0, freight, lead] = bid;
      on(d, () =>
        as("jordan", "bid", id, {
          supplier,
          p0,
          freight,
          lead,
          valid: day(45),
          terms: "Net 30",
          reference: "Q-" + Math.round(7000 + p0),
        }),
      );
    }
  }
  on(-74, () => {
    const id = ask("Assembly workstation", 4, 1850, 40, {
      project: "Shop floor upgrade",
    });
    quotes(id, "Height-adjustable, delivered and assembled", -67, {
      "Wagon Wheel Shop Supply": [-71, 1690, 240, 18],
      "Gypsum Hills Machine Care": [-70, 1745, 0, 25],
      "Cottonwood Carton": [-69, 1980, 310, 12],
    });
    on(-65, () => {
      as("jordan", "closeRFQ", id);
      const best = request(id).rfq.bids.find((b) =>
        b.supplier.startsWith("Wagon"),
      );
      const po = as("jordan", "awardRFQ", id, {
        bid: best.id,
        due: date(after(-45)),
        reason: "Lowest delivered cost with an acceptable lead time",
      });
      move("jordan", po, "Pending approval");
      approve(po);
      move("jordan", po, "Issued");
      on(-46, () => arrive(po));
    });
  });
  on(-60, () => {
    for (const [supplier, scores, notes] of table(`
      Tallgrass Fabrication   | 5 5 4 4 | Steady welds and good notice of changes
      Flint Hills Wheel Works | 4 3 4 4 | Two late deliveries this quarter
      Prairie Drivetrain      | 5 5 5 4 | No misses this quarter
      Meadowlark E-Drive      | 4 2 3 4 | Battery lead times keep slipping
      Cimarron Rubber         | 4 4 4 5 | Good value and quick replies
    `)) {
      const [quality, delivery, service, value] = scores.split(" ").map(Number);
      as("lee", "evaluateSupplier", supplier, {
        title: "Quarterly review",
        quality,
        delivery,
        service,
        value,
        notes,
        due: date(30),
      });
    }
    as("lee", "newGoal", "Flint Hills Wheel Works", {
      title: "Deliver wheels on time",
      metric: "On-time deliveries, percent",
      owner: "Order desk",
      baseline: 78,
      target: 95,
      due: date(60),
    });
    as("lee", "scheduleAudit", "Meadowlark E-Drive", {
      title: "Battery pack line audit",
      owner: "Lee Novak",
      due: date(18),
    });
  });
  // Counts a bin. `found` is how far each item was off the record.
  function count(location, found, reason, accept) {
    reconcile(db);
    const id = number(
      as("jo", "startCount", undefined, {
        kind: "Cycle count",
        sku: "",
        location,
        interval: 60,
      }),
    );
    const sheet = db.counts.find((a) => a.id === id);
    const values = sheet.lines.map((l) => l.expected + (found[l.sku] || 0));
    as("jo", "submitCount", id, { values, reason });
    if (accept) as("sam", "approveCount", id, { reason: accept });
  }
  on(-64, () => count("MAIN/C-01", {}, ""));
  on(-33, () => {
    const scrapped = "Two wheels scrapped after a drop";
    count("MAIN/B-01", { "WHEEL-26": -2 }, scrapped, "Recounted and agreed");
  });
  const batteries = (qty, price) => [
    line("BATT-500", qty, price),
    line("MOTOR-R", qty),
  ];
  on(-52, () =>
    buy("Meadowlark E-Drive", batteries(10), 28, "ELECTRIC", {
      project: "E-cargo launch",
      late: 2,
    }),
  );
  on(-45, () => {
    for (const [supplier, level, reason, due] of table(`
      Meadowlark E-Drive      | High     | Battery deliveries slipped three times | 14
      Flint Hills Wheel Works | Watch    | Rims come from one mill                | 30
      Tallgrass Fabrication   | Reviewed | Second welding cell now running
      Prairie Drivetrain      | Reviewed | Two warehouses and steady stock
      Cimarron Rubber         | Reviewed | Second rubber source confirmed
      Cottonwood Carton       | Reviewed | Local, with same-week deliveries
    `))
      as("jordan", "supplierRisk", supplier, {
        level,
        reason,
        due: due ? date(Number(due)) : "",
      });
  });

  // --- The last weeks: plan, forecast, supply network and backup sources ---
  const weeks = Array.from({ length: 6 }, (_, w) => w);
  function actuals(from, to) {
    const rows = ["Product,Week,Actual"];
    for (const b of bikes)
      for (let w = from; w <= to; w++)
        rows.push([b.id, monday(w), builds(b, w)].join(","));
    as("dana", "actualDemand", undefined, { csv: rows.join("\n") });
  }
  on(-34, () => {
    const plan = {
      title: "Winter build plan",
      start: monday(0),
      weeks: weeks.length,
      products: bikes.map((b) => ({
        id: b.id,
        name: b.name,
        bom: b.bom,
        forecast: weeks.map((w) => Math.round(builds(b, w) * 0.96)),
        orders: weeks.map((w) => Math.round(builds(b, w) * (0.9 - w * 0.14))),
      })),
      materials: parts
        .filter((p) => bikes.some((b) => b.bom[p.id]))
        .map(({ id, name, supplier, safety, lead, multiple }) => ({
          id,
          name,
          supplier,
          stock: 0,
          safety,
          lead,
          multiple,
          receipt: weeks.map(() => 0),
        })),
    };
    as("dana", "plan", undefined, undefined, { plan });
    reconcile(db);
    actuals(-44, week(n) - 1);
    // Minutes for one of each bike, and minutes in a week.
    for (const [name, rates, regular] of [
      ["Frame prep and paint", [38, 36, 36, 55], 1900],
      ["Wheel build and drivetrain", [44, 44, 42, 58], 2150],
      ["Final assembly", [52, 50, 48, 88], 2280],
    ])
      as("dana", "saveCenterCapacity", undefined, {
        name,
        rates,
        regular: weeks.map(() => regular),
        overtime: weeks.map(() => 360),
        downtime: weeks.map((w) => (w === 2 ? 240 : 0)),
      });
  });
  // Second sources first, because a facility is mapped to parts it may supply.
  on(-33, () => {
    const steps =
      "Confirm stock on hand. Release the recovery request. Move builds to models that don't need the part.";
    // Part, second source, its region, days to deliver, the most it can send and its
    // price. The last two are the quantity and the days a recovery plan counts on.
    for (const [id, supplier, region, ...rest] of table(`
      BATT-500 | Prairie Drivetrain        | Nebraska | 16 | 60  | 334  | 20 | 28
      WHEEL-29 | Big Bluestem Components   | Missouri | 18 | 160 | 93.5 | 48 | 24
      BRAKE-H  | Big Bluestem Components   | Missouri | 18 | 200 | 45   | 60 | 28
      FRAME-29 | Chisholm Trail Frameworks | Texas    | 24 | 40  | 196  | 20 | 30
      FRAME-27 | Chisholm Trail Frameworks | Texas    | 24 | 40  | 178
      GEAR-8   | Big Bluestem Components   | Missouri | 12 | 120 | 29.5
      SADDLE-C | Big Bluestem Components   | Missouri | 12 | 90  | 26
      CHAIN-8  | Big Bluestem Components   | Missouri | 12 | 200 | 15.8
      TIRE-29  | Big Bluestem Components   | Missouri | 14 | 160 | 41.5
    `)) {
      const [lead, capacity, estimate, qty, days] = rest.map(Number);
      as("jordan", "addSource", id, {
        supplier,
        region,
        lead,
        capacity,
        estimate,
        until: date(300),
      });
      as("sam", "reviewSource", id, {
        route: "ALT-1",
        status: "Approved",
        notes: "Capacity confirmed",
      });
      if (!qty) continue;
      as("dana", "writeContinuity", id, {
        owner: "Dana Reyes",
        qty,
        days,
        trigger: "The usual supplier misses two weekly deliveries",
        steps,
        review: date(150),
      });
      as("sam", "reviewContinuity", id, {
        plan: "BCP-1",
        status: "Approved",
        notes: "Checked with both suppliers",
      });
      as("dana", "exercisePlan", id, {
        result: "Pass",
        notes: "The alternate replied within a day",
      });
    }
  });
  const sites = {};
  on(-31, () => {
    for (const [name, supplier, region, lat, lon, skus] of table(`
      Salina frame plant    | Tallgrass Fabrication     | Kansas          | 38.84 | -97.61  | FRAME-27 FRAME-29 FRAME-26 FORK-26 RACK-26 BASKET-F
      Manhattan wheel plant | Flint Hills Wheel Works   | Kansas          | 39.18 | -96.57  | WHEEL-29 WHEEL-26
      Rim extrusion mill    | Ridge and Rail Extrusions | Ohio            | 41.08 | -81.52
      Enid tire plant       | Cimarron Rubber           | Oklahoma        | 36.40 | -97.88  | TIRE-29 TIRE-26
      Rubber processing     | Palmetto Latex Works      | Southeast Asia  | 8.43  | 99.96
      Battery assembly      | Meadowlark E-Drive        | Arkansas        | 34.75 | -92.29  | BATT-500
      Cell plant            | Harborlight Cells         | East Asia       | 36.35 | 127.38
      Motor winding         | Meadowlark E-Drive        | Tennessee       | 35.15 | -90.05  | MOTOR-R
      Cassette plant        | Prairie Drivetrain        | Nebraska        | 40.81 | -96.70  | GEAR-8 BRAKE-H CHAIN-8
      Brake casting         | Alto Norte Castings       | Northern Mexico | 25.68 | -100.31
      Wichita saddle shop   | Switchgrass Saddles       | Kansas          | 37.69 | -97.34  | SADDLE-C
      Emporia carton plant  | Cottonwood Carton         | Kansas          | 38.40 | -96.18  | BOX-BIKE
      Omaha kitting center  | Prairie Drivetrain        | Nebraska        | 41.26 | -95.93  | BATT-500
      Springfield warehouse | Big Bluestem Components   | Missouri        | 37.21 | -93.29  | WHEEL-29 GEAR-8 SADDLE-C CHAIN-8 TIRE-29 BRAKE-H
      Fort Worth frame shop | Chisholm Trail Frameworks | Texas           | 32.76 | -97.33  | FRAME-29 FRAME-27
    `)) {
      as("jordan", "addPlant", undefined, {
        name,
        supplier,
        region,
        lat: Number(lat),
        lon: Number(lon),
      });
      sites[name] = db.network.sites.find((s) => s.name === name).id;
      for (const sku of skus?.split(" ") || [])
        as("jordan", "plantSupply", sites[name], { sku });
    }
    for (const [from, to, share, buffer] of table(`
      Rim extrusion mill | Manhattan wheel plant | 80  | 14
      Rubber processing  | Enid tire plant       | 60  | 28
      Cell plant         | Battery assembly      | 100 | 10
      Brake casting      | Cassette plant        | 45  | 12
    `))
      as("jordan", "plantLink", sites[to], {
        from: sites[from],
        share: Number(share),
        buffer: Number(buffer),
      });
  });
  on(-20, () => {
    const id = number(as("dana", "submitForecast"));
    as("sam", "reviewForecast", id, {
      decision: "Publish",
      notes: "In line with dealer orders",
    });
  });

  // --- The story of the moment. Batteries are late, because a cell plant is. ---
  let late;
  on(-39, () => {
    late = buy("Meadowlark E-Drive", batteries(20), 35, "ELECTRIC", {
      project: "E-cargo launch",
      late: Infinity,
    });
  });
  on(-10, () =>
    as("jordan", "reportDisruption", "BATT-500", {
      severity: "Major",
      title: "Battery cells held at the port",
      due: date(9),
    }),
  );
  on(-9, () =>
    as("jordan", "plantLoss", sites["Cell plant"], {
      due: date(12),
      percent: 40,
      reason: "Coating line repair overran",
    }),
  );
  on(-8, () => {
    const id = number(
      as("dana", "saveTwin", undefined, {
        name: "Cell outage and a 20% rush",
        owner: "Dana Reyes",
        settings: {
          site: sites["Cell plant"],
          percent: 40,
          days: 21,
          uplift: 20,
        },
      }),
    );
    // A plan is approved on the figures it was made with, so the same day.
    as("sam", "reviewTwin", id, { status: "Approved", notes: "Go ahead" });
    on(-2, () => {
      const { tasks } = db.twinPlans.find((p) => p.id === id).result;
      for (const [index, { due }] of tasks.entries())
        if (due <= date(2))
          as("dana", "closeTwinTask", id, {
            index,
            notes: "Checked with the supplier",
          });
    });
  });
  // A frame delivery with weld faults went back. The credit is still to come.
  on(-37, () => {
    const lines = [line("FRAME-29", 10)];
    const more = { project: "Trail range", late: 0 };
    faulty.add(buy("Tallgrass Fabrication", lines, 21, "FRAMES", more));
  });
  // Frames that came in yesterday wait for inspection.
  on(-24, () =>
    buy(
      "Tallgrass Fabrication",
      [line("FRAME-29", 10)],
      yesterday - n,
      "FRAMES",
      { project: "Trail range", late: 0 },
    ),
  );
  // The portal shows one order on its way and one that still needs an answer.
  on(-20, () =>
    buy("Tallgrass Fabrication", [line("BASKET-F", 20)], 22, "FRAMES", {
      project: "City range",
      late: 0,
    }),
  );
  on(0, () =>
    buy(
      "Tallgrass Fabrication",
      [line("FORK-26", 10), line("RACK-26", 10)],
      21,
      "FRAMES",
      { project: "E-cargo launch" },
    ),
  );
  // Part of this order has come in.
  on(-16, () =>
    buy(
      "Prairie Drivetrain",
      [line("GEAR-8", 40), line("CHAIN-8", 50)],
      21,
      "DRIVE",
      { project: "City range", share: 0.6 },
    ),
  );
  // These two are at the dock now, waiting to be booked in.
  let tires, saddles;
  on(-14, () => {
    tires = buy(
      "Cimarron Rubber",
      [line("TIRE-29", 60), line("TIRE-26", 40)],
      14,
      "WHEELS",
      { project: "Trail range", late: Infinity },
    );
    saddles = buy("Switchgrass Saddles", [line("SADDLE-C", 30)], 15, "DRIVE", {
      project: "City range",
      late: Infinity,
    });
  });
  // One supplier has still to quote on this.
  on(-6, () => {
    const id = ask("Belt drive kit", 80, 96, 45, {
      category: "Drivetrain",
      project: "City range",
      notes: "Trial for a quieter commuter model",
    });
    quotes(id, "80 kits with tensioners, in two deliveries", 4, {
      "Prairie Drivetrain": [-4, 91.5, 180, 24],
      "Meadowlark E-Drive": [-3, 88, 420, 38],
      "Flint Hills Wheel Works": null,
    });
  });
  // A possible new supplier has sent its papers. It gets no orders until they pass.
  on(-4, () => {
    addSupplier("Chalk Bluff Composites", "Frames", "Net 30");
    enroll("Chalk Bluff Composites", "ISO 9001", 340, false);
  });
  on(-3, () => {
    approve(ask("Bike repair stand", 6, 145, 25));
    const frames = db.orders.find(
      (o) => open(o) && o.supplier === "Tallgrass Fabrication",
    );
    as("avery", "portalMessage", frames.id, {
      body: "The second welding cell is running again. We can bring this forward by two days if that helps.",
    });
    as("jordan", "portalMessage", frames.id, {
      body: "Yes please. The dock is free from 8 AM.",
    });
  });

  // --- This week: what is waiting for a decision ---
  on(-2, () => {
    const contract = (name, supplier, value, start) =>
      number(
        as("jordan", "contract", undefined, {
          name,
          supplier,
          value,
          start: date(start),
          due: date(start + 365),
          notes: "Holds today's prices for a year",
        }),
      );
    const id = contract("Tire supply agreement", "Cimarron Rubber", 180000, 7);
    as("jordan", "submitContract", id);
    contract("Carton rate card", "Cottonwood Carton", 40000, 20);
    buy("Post Rock Powder Coat", [line("COAT-TEAL", 40)], 14, "FRAMES", {
      project: "City range",
      stop: "Approved",
    });
    const next = db.budgets.find(
      (b) => b.department === "OPERATIONS" && b.start === quarter(1)[0],
    );
    const [shipping, shop] = next.allocations.map((a) => a.limit / 100);
    as("casey", "proposeBudget", next.id, {
      department: "Operations",
      start: next.start,
      end: next.end,
      limit: next.limit / 100 + 6000,
      allocations: { SHIPPING: shipping + 4000, SHOP: shop + 3000 },
      reason: "A second shift starts next quarter",
    });
  });
  on(-1, () => {
    buy("Flint Hills Wheel Works", [line("WHEEL-29", 96)], 21, "WHEELS", {
      project: "Trail range",
      stop: "Pending approval",
    });
    buy("Meadowlark E-Drive", batteries(40, 312), 35, "ELECTRIC", {
      project: "E-cargo launch",
      stop: "One approval",
    });
    as("dana", "submitForecast");
    const moved = { "TIRE-29": -3, "TIRE-26": 1 };
    count("MAIN/B-02", moved, "Some were on the wrong rack");
  });
  on(0, () => {
    ask("Shop vacuum with HEPA filter", 2, 389, 18);
    buy(
      "Gypsum Hills Machine Care",
      [
        {
          item: "Paint booth exhaust repair",
          unit: "job",
          qty: 1,
          price: 6900,
        },
      ],
      12,
      "SHOP",
      { project: "Shop floor upgrade", stop: "Pending approval" },
    );
    buy(
      "Wagon Wheel Shop Supply",
      [{ item: "Face shield", unit: "box", qty: 4, price: 74 }],
      9,
      "SHOP",
      { stop: "Draft" },
    );
    dock(order(saddles), load(order(saddles), 29 / 30), 1);
    dock(order(tires), load(order(tires)));
  });
  // Shortages are weeks ahead, so they may wait longer than other problems.
  on(-28, () =>
    as("riley", "setTowerRule", "Shortage", {
      team: "Planner",
      critical: 2,
      high: 7,
    }),
  );
  // Who has picked up what in the control tower.
  function pickUp(kind, ref, login, notes, accepted) {
    const c = db.tower.cases.find(
      (c) => !c.closed && c.kind === kind && (!ref || c.ref === ref),
    );
    if (c?.status !== "New") return;
    as(login, "claimException", c.id);
    if (notes) as(login, "respondException", c.id, { notes });
    if (accepted)
      as("sam", "reviewException", c.id, {
        decision: "Accept",
        notes: accepted,
      });
  }
  on(-6, () =>
    pickUp(
      "Outage",
      "",
      "jordan",
      "The plant expects full output again in two weeks. Buffer stock covers the gap.",
      "Agreed. Check again if the date moves.",
    ),
  );
  on(-2, () =>
    pickUp(
      "Disruption",
      "BATT-500",
      "dana",
      "Two weeks of cargo builds are covered. The approved alternate can ship 20 packs in 16 days.",
    ),
  );
  on(-1, () => pickUp("Inbound", late, "jordan"));
  // The planner answers every other shortage the next morning, and the approver looks
  // at the answer a day later. The rest wait for the next weekly order.
  function triage() {
    for (const c of db.tower.cases) {
      if (c.closed || c.kind !== "Shortage" || c.opened === day()) continue;
      if (Number(c.id.slice(3)) % 2) continue;
      if (c.status === "Review")
        as("sam", "reviewException", c.id, {
          decision: "Accept",
          notes: "Agreed",
        });
      if (c.status === "New") as("dana", "claimException", c.id);
      if (c.status === "Working")
        as("dana", "respondException", c.id, {
          notes: "Builds are covered until the next order lands.",
        });
    }
  }

  // --- Live through it, one day at a time ---
  for (let d = -364; d <= 0; d++) {
    if (d > -364) begin(d);
    if (weekday(d) === 1 && d > -34) actuals(week(d) - 1, week(d) - 1);
    if (weekday(d) === 2 && d < -1) restock();
    if (weekday(d) === 5 && d < 0) build();
    // An event can add another one to the same day.
    const list = diary.get(d) || [];
    for (let i = 0; i < list.length; i++) list[i]();
    if (d > -33) {
      reconcile(db);
      monitorTower(db);
      if (d < 0 && before(d) === d) triage();
    }
  }
  clock.now = now;
  numberSuppliers(db);
  monitorCompliance(db);
  reconcile(db);
  monitorTower(db);
  return { db, log, evidence, feeds: feeds(db, arrivals, late) };
}

// What the Demand Desk, Shipping & Receiving and Ledger would have shared by now.
function feeds(db, arrivals, late) {
  const updated_at = new Date().toISOString();
  const id = (prefix, i) => prefix + "-" + String(i + 1).padStart(4, "0");
  const supplier = by(db.suppliers, "name");

  const demand = table(`
    SO-1048 | CARGO-26  | 12 | 26
    SO-1051 | TRAIL-29  | 30 | 19
    SO-1053 | RIVER-27  | 24 | 33
    SO-1055 | COMMUTE-8 | 18 | 24
  `).map(([order_reference, item, qty, due], i) => ({
    id: id("DS", i),
    status: "confirmed",
    kind: "sale",
    item,
    description: bikes.find((b) => b.id === item).name,
    qty: Number(qty),
    due_date: day(Number(due)),
    order_reference,
    updated_at,
    updated_by: "desk",
  }));
  const needs = table(`
    WHEEL-26 | 72  | 24 | 0 2
    FRAME-27 | 40  | 26 | 2 3
    BRAKE-H  | 160 | 30 | 0 1 2 3
    SADDLE-C | 80  | 21 | 1 2 3
  `).map(([item, qty, due, from], i) => ({
    id: id("MR", i),
    status: "open",
    item,
    qty: Number(qty),
    need_date: day(Number(due)),
    release_date: day(Number(due) - part[item].lead * 7),
    sources: from.split(" ").map((s) => demand[s].id),
    stock_from: "purchasing",
    updated_at,
    updated_by: "desk",
  }));

  // Two wheels with loose spokes went back after they had been put away.
  const wheels = (l) => l.sku === "WHEEL-26";
  const source = db.orders.find(
    (o) => o.status === "Received" && o.lines.some(wheels),
  );
  const shipment = {
    id: "SH-0001",
    status: "shipped",
    kind: "vendor_return",
    customer: null,
    vendor: supplier[source.supplier].id,
    arrival: null,
    ship_to: { name: source.supplier, city: "Manhattan", region: "KS" },
    shipped_date: day(-1),
    carrier: "Dry Creek Linehaul",
    tracking: "DCL-R7",
    lines: [
      {
        line: 1,
        demand_signal: null,
        item: "WHEEL-26",
        description: part["WHEEL-26"].name,
        qty: 2,
        stock_module: "purchasing",
        purchase_order: source.id,
        po_line: source.lines.findIndex(wheels) + 1,
        lot: null,
        serials: [],
      },
    ],
    updated_at,
    updated_by: "jo",
  };

  // One bill for each order that has come in, paid by the time it falls due. The
  // supplier of the late batteries has already sent its bill.
  const billed = new Map([[late, day(-6)]]);
  for (const r of db.receipts)
    if (!r.undone && r.date >= day(-80)) billed.set(r.po, r.date);
  const due = (o, date) => shift(date, termsDays(supplier[o.supplier].terms));
  const bills = [...billed]
    .map(([po, date]) => ({ o: db.orders.find((o) => o.id === po), date }))
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.o.id.localeCompare(b.o.id),
    );
  const unpaid = bills.filter(
    ({ o, date }) => o.id !== late && due(o, date) > day(3),
  );
  const states = ["approved", "partially_paid", "matched", "on_hold"];
  const invoices = bills.map(({ o, date }, i) => {
    const place = unpaid.findIndex((b) => b.o === o);
    const status =
      o.id === late
        ? "awaiting_delivery"
        : place < 0
          ? "paid"
          : place === unpaid.length - 1
            ? "draft"
            : (states[place] ?? "matched");
    // The bill on hold asks for more than the order said.
    const over = status === "on_hold" ? 1.04 : 1;
    const lines = o.lines
      .map((l, i) => ({
        line: i + 1,
        description: l.item,
        qty: o.id === late ? l.qty : l.received,
        price: Math.round(l.price * over * 100),
        account: null,
        purchase_order: o.id,
        po_line: i + 1,
        mr: null,
      }))
      .filter((l) => l.qty);
    const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
    return {
      id: id("VI", i),
      status,
      vendor: supplier[o.supplier].id,
      vendor_number: o.supplier.replace(/[^A-Z]/g, "") + "-" + (20871 + i * 17),
      invoice_date: date,
      due_date: due(o, date),
      total,
      tax: 0,
      paid:
        status === "paid"
          ? total
          : status === "partially_paid"
            ? Math.round(total / 2)
            : 0,
      credited: 0,
      currency: "USD",
      lines,
      updated_at,
      updated_by: "casey",
    };
  });
  return {
    desk: { demand_signal: demand, material_requirement: needs },
    shipping: { arrival: arrivals, shipment: [shipment] },
    ledger: { vendor_invoice: invoices },
  };
}
