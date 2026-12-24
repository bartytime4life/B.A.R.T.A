import {
  mkdirSync, utimesSync, mkdtempSync,
  rmSync,
  readdirSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { applyRates, fetchRates } from "./providers.mjs";
import { treasuryReport } from "./treasury.mjs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import { cashReport } from "./payables.mjs";
import { ledgerView, ledgerReport } from "./ledger.mjs";
import { connectors, deliver } from "./connectors.mjs";
import { DatabaseSync } from "node:sqlite";
import { supplierView, reminders, supplierSummary } from "./portal.mjs";
import { supplierNotifications } from "./notifications.mjs";
import { day, lineage, invoiceStatus, match, payable } from "./model.mjs";
import { receiveUnits } from "./inventory.mjs";
import {
  fetchSignals,
  mergeSignals,
  activeSignals,
  feedState,
  forecasts,
} from "./intelligence.mjs";
import { monitorTower } from "./tower.mjs";
import { twin } from "./assets/twin.mjs";
import { cascade } from "./assets/cascade.mjs";
import { networkSummary } from "./network.mjs";
import { exposure } from "./continuity.mjs";
import { portalDevelopment } from "./development.mjs";
import { scorecards, benchmark, monitorRisk } from "./performance.mjs";
import {
  assessment,
  monitorCompliance,
  requireQualified,
  supplierCompliance,
} from "./compliance.mjs";
import { budgetReport } from "./budgets.mjs";
import { agreement } from "./sourcing.mjs";
import { cents } from "./costing.mjs";
import { calculate, shift } from "./desk/planning.mjs";
import { outlook, accuracy } from "./forecast.mjs";
import { dailyBackup } from "./snapshot.mjs";
import assert from "node:assert/strict";
import {
  initial,
  apply,
  reconcile,
  demandKey,
  replenish,
} from "./workflow.mjs";
if (!process.argv[2]) {
  const root = mkdtempSync(join(tmpdir(), "pm-test-"));
  try {
    const env = {
      ...process.env,
      PURCHASING_DB: join(root, "test.sqlite"),
      PASS: randomUUID(),
      PUBLIC_ORIGIN: "",
    };
    for (const stage of ["create", "restart", "backup"]) {
      if (stage === "backup") {
        const backup = spawnSync(process.execPath, ["backup.mjs"], {
          env,
          stdio: "inherit",
        });
        assert.equal(backup.status, 0);
        env.PURCHASING_DB = join(
          root,
          readdirSync(root).find((f) => /^test\.sqlite\.\d+\.sqlite$/.test(f)),
        );
      }
      const r = spawnSync(process.execPath, [process.argv[1], stage], {
        env,
        stdio: "inherit",
      });
      if (r.error) throw r.error;
      assert.equal(r.status, 0);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  const a = { id: 1, role: "Buyer" },
    b = { id: 2, role: "Approver" },
    r = { id: 3, role: "Requester" },
    p = { id: 4, role: "Planner" },
    w = { id: 5, role: "Receiver" },
    f = { id: 6, role: "Finance" };
  // With single-user approvals on, an Admin may review their own submission.
  // Anyone else who submitted it is still refused.
  const approvesOwn = (state, user, command, role = "Approver") => {
    const alone = structuredClone(state);
    alone.policy = { second: null, maximum: null, solo: true };
    assert.throws(
      () => apply(structuredClone(alone), { ...user, role }, command),
      /[Ii]ndependent|different person|Another person/,
    );
    apply(alone, { ...user, role: "Admin" }, command);
    return alone;
  };
  const db = initial("demo");
  const independent = initial("empty");
  {
    const db = initial("empty");
    const monday = day(
      7 - ((new Date(day() + "T00:00:00Z").getUTCDay() + 6) % 7),
    );
    db.plan = {
      title: "Capacity trial",
      start: monday,
      weeks: 3,
      products: [
        {
          id: "A",
          name: "Kit",
          bom: { X: 2 },
          forecast: [2, 4, 12],
          orders: [1, 2, 5],
        },
        {
          id: "B",
          name: "Part",
          bom: { X: 1 },
          forecast: [0, 1, 1],
          orders: [0, 1, 1],
        },
      ],
      materials: [
        {
          id: "X",
          name: "Tube",
          supplier: "Mill",
          stock: 0,
          safety: 0,
          multiple: 1,
          lead: 1,
          receipt: [0, 0, 0],
        },
      ],
    };
    reconcile(db);
    const original = structuredClone(db.sync.plan);
    const act = (type, id, data, user = p) =>
      apply(db, user, { type, id, data });
    const make = (
      name,
      rates,
      regular,
      downtime = [0, 0, 0],
      overtime = [0, 0, 0],
    ) => ({ name, rates, regular, downtime, overtime });
    const assembly = make(
      "Assembly",
      [10, 10],
      [50, 90, 90],
      [0, 0, 10],
      [0, 0, 10],
    );
    const finish = make("Finish", [5, 0], [30, 25, 60]);
    const save = (data, id, user) => act("saveCenterCapacity", id, data, user);
    assert.equal(outlook(db).capacity, null);
    assert.throws(() => save(assembly, undefined, a), /denied/);
    assert.throws(() => save({ ...assembly, rates: [0, 0] }), /Assign/);
    assert.throws(
      () => save({ ...assembly, downtime: [51, 0, 0] }),
      /Downtime/,
    );
    assert.throws(() => save({ ...assembly, overtime: [0, -1, 0] }), /minutes/);
    save(assembly);
    assert.throws(() => save(assembly), /unique/);
    save(finish);
    const snap = JSON.stringify(db);
    const result = outlook(db),
      cap = result.capacity;
    assert.equal(JSON.stringify(db), snap);
    assert.deepEqual(cap.schedule[0].build, [5, 5, 8]);
    assert.equal(cap.extra, 10);
    assert.equal(cap.over, 0);
    assert.deepEqual(
      cap.moves.map((m) => m.qty),
      [1, 3],
    );
    assert.deepEqual(
      result.materials[0].weeks.map((w) => w.demand),
      [10, 11, 17],
    );
    assert.deepEqual(
      cap.changes.map((w) => w.priorLot),
      [4, 9, 25],
    );
    assert.deepEqual(db.sync.plan, original);
    const submit = () => act("submitForecast");
    const approve = (id) =>
      act(
        "reviewForecast",
        id,
        { decision: "Publish", notes: "Reviewed schedule" },
        b,
      );
    submit();
    save({ ...assembly, regular: [50, 90, 50] }, "WC-1");
    assert.throws(() => approve("FC-1"), /Inputs changed/);
    const overloaded = outlook(db).capacity;
    assert.ok(overloaded.over > 0);
    assert.ok(overloaded.schedule[0].build[2] >= 5);
    assert.equal(overloaded.resources[0].weeks[2].firm, 60);
    assert.throws(submit, /overload/);
    save(assembly, "WC-1");
    submit();
    approve("FC-2");
    reconcile(db);
    assert.deepEqual(calculate(db.sync.plan).products[0].build, [5, 5, 8]);
    assert.deepEqual(db.sync.plan.products[0].forecast, [2, 4, 12]);
    assert.deepEqual(
      calculate(db.sync.plan, { uplift: 50 }).products[0].build,
      [6, 7, 14],
    );
    assert.deepEqual(db.plan.products[0].forecast, [2, 4, 12]);
    assert.deepEqual(outlook(db).capacity.schedule[0].build, [5, 5, 8]);
    const rolled = outlook(db, shift(monday, 7)).capacity;
    assert.deepEqual(rolled.schedule[0].build, [5, 5, 8]);
    assert.equal(rolled.moves.filter((m) => m.frozen).length, 1);
    act("removeCenterCapacity", "WC-2");
    assert.equal(db.prediction.live.capacity.resources.length, 2);
    assert.equal(outlook(db).capacity.resources.length, 1);
    act("restoreForecast");
    reconcile(db);
    assert.deepEqual(db.sync.plan, original);
    apply(db, p, { type: "plan", plan: db.plan });
    assert.equal(outlook(db).capacity, null);
    // The first product could consume the only early slot, but the second
    // also needs a specialist center that is offline in week two.
    for (const product of db.plan.products) {
      product.forecast = [0, 1, 0];
      product.orders = [0, 0, 0];
    }
    reconcile(db);
    save(make("Shared", [1, 1], [1, 1, 0]));
    save(make("Specialist", [0, 1], [1, 0, 0]));
    const best = outlook(db).capacity;
    assert.equal(best.trials, 2);
    assert.equal(best.over, 0);
    assert.equal(best.moves[0].id, "B");
    assert.deepEqual(best.schedule[0].build, [0, 1, 0]);
    assert.deepEqual(best.schedule[1].build, [1, 0, 0]);
    console.log(
      "Capacity routing, weekly limits, frozen advances, material changes and approved publication passed",
    );
  }
  {
    const db = initial("empty");
    const monday = day(-((new Date(day() + "T00:00:00Z").getUTCDay() + 6) % 7));
    db.plan = {
      title: "Forecast trial",
      start: monday,
      weeks: 4,
      products: [
        {
          id: "P",
          name: "Part",
          bom: { X: 2 },
          forecast: [10, 10, 10, 10],
          orders: [150, 0, 0, 0],
        },
      ],
      materials: [
        {
          id: "X",
          name: "Material",
          supplier: "Mill",
          stock: 25,
          safety: 2,
          multiple: 10,
          lead: 2,
          receipt: [0, 50, 0, 0],
        },
      ],
    };
    reconcile(db);
    db.inventory[0].price = 3;
    const baseline = structuredClone(db.plan);
    const act = (type, data, user = p, id) =>
      apply(db, user, { type, data, id });
    const upload = (csv, user = p) => act("actualDemand", { csv }, user);
    const history = Array.from({ length: 32 }, (_, i) =>
      [
        '"P"',
        '"' + shift(monday, -7 * (32 - i)) + '"',
        '"' + (20 + i + [0, 3, 7, 1][i % 4]) + '"',
      ].join(","),
    );
    assert.equal(
      outlook(db).products[0].reason,
      "Need 12 consecutive completed weeks",
    );
    assert.throws(() => act("submitForecast"), /Import/);
    const signal = (delta, user = p) =>
      act(
        "demandSignal",
        { id: "P", week: monday, delta, notes: "Extra shift" },
        user,
      );
    assert.throws(() => signal(50, a), /denied/);
    assert.throws(() => signal(0.5), /whole/);
    signal(200);
    assert.equal(outlook(db).products[0].forecast[0], 210);
    signal(-200);
    assert.equal(outlook(db).products[0].forecast[0], 150);
    signal(0);
    assert.equal(outlook(db).products[0].signals.length, 0);
    assert.throws(() => upload(history[0], a), /denied/);
    assert.throws(() => upload("P," + monday + ",4"), /completed/);
    assert.throws(() => upload(history[0] + "\n" + history[0]), /Duplicate/);
    assert.throws(
      () => upload("Z," + shift(monday, -7) + ",4"),
      /Expected product/,
    );
    assert.throws(
      () => upload("P," + shift(monday, -7) + ",-1"),
      /Expected product/,
    );
    upload('"Product","Week","Actual"\r\n' + history.join("\r\n"));
    upload(history[0]);
    assert.equal(db.prediction.history.P.length, 32);
    const before = JSON.stringify(db);
    const projection = outlook(db),
      product = projection.products[0],
      m = projection.materials[0];
    assert.equal(JSON.stringify(db), before);
    assert.equal(product.count, 32);
    assert.equal(product.errors.length, 16);
    assert.equal(product.scores.length, 4);
    assert.equal(product.scores[0].name, product.model);
    assert.ok(product.scores.every((x) => x.mae >= product.scores[0].mae));
    assert.equal(product.forecast[0], 150);
    assert.ok(product.forecast[1] > 10);
    assert.ok(m.safety >= 2);
    assert.equal(m.windows, 15);
    assert.equal(m.weeks[0].demand, 300);
    assert.equal(m.weeks[1].receipt, 50);
    assert.ok(m.weeks.every((x) => x.proposed % 10 === 0));
    assert.equal(m.release, shift(monday, -14));
    db.enforceBudgets = true;
    assert.match(outlook(db).materials[0].hold, /cost center/);
    db.enforceBudgets = false;
    db.scenario = { uplift: 50, delay: 1 };
    assert.deepEqual(outlook(db), projection);
    act("submitForecast");
    const review = (id, user = b, decision = "Publish") =>
      act("reviewForecast", { decision, notes: "Reviewed" }, user, id);
    assert.throws(() => review("FC-1", { ...p, role: "Admin" }), /Independent/);
    assert.equal(
      approvesOwn(db, p, {
        type: "reviewForecast",
        id: "FC-1",
        data: { decision: "Publish", notes: "Reviewed" },
      }).prediction.live.id,
      "FC-1",
    );
    assert.throws(() => review("FC-1", a), /denied/);
    act("forecastPolicy", { weight: 100, service: 99 });
    assert.throws(() => review("FC-1"), /Inputs changed/);
    review("FC-1", b, "Return");
    assert.equal(db.prediction.runs[0].status, "Returned");
    act("submitForecast");
    review("FC-2");
    reconcile(db);
    assert.equal(db.prediction.live.id, "FC-2");
    assert.deepEqual(db.plan, baseline);
    assert.equal(
      calculate(db.sync.plan, db.scenario).products[0].build[0],
      150,
    );
    assert.equal(
      db.sync.plan.materials[0].safety,
      db.prediction.runs[0].result.materials[0].safety,
    );
    assert.equal(db.requests.length, 0);
    const forecast = db.sync.plan.products[0].forecast.slice();
    reconcile(db);
    assert.deepEqual(db.sync.plan.products[0].forecast, forecast);
    assert.deepEqual(outlook(db).products[0].unconstrained, forecast);
    const run = db.prediction.runs[0];
    const future = structuredClone(db.prediction);
    future.history.P.push(
      { week: monday, qty: 100 },
      { week: shift(monday, 7), qty: 0 },
    );
    const metrics = accuracy(future, { ...run, review: { date: monday } })[0];
    assert.equal(metrics.count, 2);
    assert.equal(metrics.bias, (50 + forecast[1]) / 2);
    assert.equal(metrics.wape, 50 + forecast[1]);
    assert.equal(
      accuracy(future, { ...run, review: { date: shift(monday, 1) } })[0].wape,
      null,
    );
    db.inventory[0].auto = true;
    assert.equal(replenish(db).length, 1);
    assert.equal(db.requests[0].status, "Requested");
    reconcile(db);
    assert.equal(replenish(db).length, 0);
    assert.equal(outlook(db).materials[0].waiting, db.requests[0].id);
    act("restoreForecast");
    reconcile(db);
    assert.deepEqual(db.sync.plan.products, baseline.products);
    assert.equal(db.sync.plan.materials[0].safety, 2);
    assert.equal(db.requests.length, 1);
    assert.equal(db.orders.length, 0);
    act("submitForecast");
    apply(db, p, { type: "plan", plan: baseline });
    assert.equal(db.prediction.runs[0].status, "Superseded");
    db.prediction.history.P.splice(-4, 1);
    assert.equal(outlook(db).products[0].count, 3);
    assert.equal(outlook(db).materials[0].safety, 2);
    console.log(
      "Forecast validation, rolling tests, order floor, policy, holds, accuracy, publication and duplicate prevention passed",
    );
  }
  {
    const db = initial("demo"),
      before = JSON.stringify(db.orders);
    const tower = monitorTower(db);
    const c = tower.cases.find((c) => c.kind === "Inbound");
    assert.ok(c);
    const id = c.id;
    const count = tower.cases.length;
    const rule = {
      type: "setTowerRule",
      id: "Inbound",
      data: { team: "Quality", critical: 0, high: 2 },
    };
    const admin = { ...a, role: "Admin", name: "Admin" };
    assert.throws(() => apply(db, p, rule), /denied/);
    assert.throws(
      () =>
        apply(db, admin, {
          ...rule,
          data: { team: "Quality", critical: 3, high: 2 },
        }),
      /Critical/,
    );
    apply(db, admin, rule);
    assert.equal(c.team, "Buyer");
    assert.equal(c.due, day(1));
    const act = (user, type, data) => apply(db, user, { id, type, data });
    const snapshot = JSON.stringify(tower);
    db.scenario = { delay: 4, uplift: 100 };
    assert.equal(JSON.stringify(monitorTower(db)), snapshot);
    assert.throws(() => act(r, "claimException"), /denied/);
    assert.throws(() => act(b, "claimException"), /denied/);
    act(a, "claimException");
    assert.throws(() => act(p, "claimException"), /Already/);
    assert.throws(() => act(p, "respondException", { notes: "No" }), /owner/);
    act(a, "releaseException", { notes: "Coverage change" });
    act(p, "claimException");
    const submit = () =>
      act(p, "respondException", { notes: "Confirmed with team" });
    submit();
    const ok = { decision: "Accept", notes: "Evidence checked" };
    assert.throws(
      () => act({ ...p, role: "Admin" }, "reviewException", ok),
      /Independent/,
    );
    approvesOwn(db, p, { type: "reviewException", id, data: ok });
    act(b, "reviewException", { ...ok, decision: "Return" });
    assert.equal(c.status, "Working");
    submit();
    act(b, "reviewException", ok);
    assert.equal(c.status, "Monitoring");
    assert.equal(JSON.stringify(db.orders), before);
    const order = db.orders.find((o) => o.id === c.ref);
    order.due = day(-9);
    monitorTower(db);
    assert.equal(c.status, "Working");
    assert.equal(tower.cases.length, count);
    assert.equal(tower.daily.length, 1);
    monitorTower(db, day(2));
    monitorTower(db, day(2));
    assert.equal(
      c.log.filter((e) => e.event.startsWith("Escalated")).length,
      1,
    );
    assert.equal(c.escalated, day(2));
    order.status = "Received";
    monitorTower(db, day(3));
    assert.equal(c.status, "Cleared");
    assert.throws(() => act(a, "claimException"), /no longer/);
    order.status = "Issued";
    monitorTower(db, day(4));
    const fresh = tower.cases.find((x) => x.key === c.key && !x.closed);
    assert.equal(fresh.team, "Quality");
    assert.equal(fresh.due, day(4));
    assert.equal(tower.cases.filter((x) => x.key === c.key).length, 2);
    assert.equal(
      tower.cases.filter((x) => x.key === c.key && !x.closed).length,
      1,
    );
    for (let n = 5; n <= 35; n++) monitorTower(db, day(n));
    assert.equal(tower.daily.length, 30);
    const empty = initial("empty");
    assert.equal(monitorTower(empty).daily[0].active, 0);
    empty.quality = [
      {
        id: "QC-1",
        supplier: "Mill",
        sku: "X",
        scar: { id: "SCAR-1", due: day(-1), status: "Open" },
      },
    ];
    empty.twinPlans = [
      {
        id: "TWIN-1",
        name: "Alternate supply",
        owner: "Planner",
        status: "Approved",
        result: { tasks: [{ due: day(-1) }] },
        done: [],
      },
    ];
    empty.watches = [
      { id: "W-1", place: "Port", signals: [{ id: "A", current: true }] },
    ];
    assert.deepEqual(
      monitorTower(empty)
        .cases.map((c) => c.kind)
        .sort(),
      ["Contingency", "Intelligence", "Quality"],
    );
    empty.quality[0].scar.status = "Closed";
    empty.twinPlans[0].done.push({ index: 0 });
    empty.watches[0].signals[0].review = {};
    assert.equal(monitorTower(empty).daily[0].active, 0);
    console.log(
      "Tower isolation, permissions, review, reassignment, escalation, auto-clear, recurrence and trend retention passed",
    );
  }
  {
    const db = initial("empty");
    const start = day(
      14 - ((new Date(day() + "T00:00:00Z").getUTCDay() + 6) % 7),
    );
    const skus = ["X", "Y"];
    db.plan = {
      title: "Capacity trial",
      start,
      weeks: 2,
      products: [
        {
          id: "P",
          name: "Widget",
          forecast: [10, 10],
          orders: [0, 0],
          bom: { X: 1, Y: 1 },
        },
      ],
      materials: skus.map((id) => ({
        id,
        name: id,
        stock: 0,
        safety: 5,
        multiple: 5,
        lead: 1,
        supplier: "Mill",
        receipt: [10, 10],
      })),
    };
    db.suppliers = [{ name: "Mill" }, { name: "Foundry" }];
    reconcile(db);
    const cmd = (type, id, data, user = a) =>
      apply(db, user, { type, id, data });
    for (const supplier of ["Mill", "Foundry"])
      cmd("addPlant", null, {
        name: supplier,
        supplier,
        lat: 20,
        lon: 60,
        region: supplier,
      });
    for (const sku of skus) {
      cmd("addSource", sku, {
        supplier: "Foundry",
        region: "Foundry",
        estimate: sku === "X" ? 3 : 1,
        capacity: 30,
        lead: 2,
        until: day(60),
      });
      cmd(
        "reviewSource",
        sku,
        { route: "ALT-1", status: "Approved", notes: "Verified" },
        b,
      );
      cmd("plantSupply", "SITE-1", { sku });
      cmd("plantSupply", "SITE-2", { sku });
    }
    const run = (settings) => twin(db, exposure(db), settings, day());
    const before = JSON.stringify(db);
    const loss = { blocked: "Mill" };
    const t = run(loss);
    assert.equal(t.base.score, 90);
    assert.equal(t.stress.score, 20);
    assert.equal(t.metrics.score, 90);
    assert.equal(t.spent, 8000);
    assert.equal(t.rows[0].allocations[0].qty, 20);
    assert.equal(run({ delay: 1 }).stress.peak, 20);
    assert.equal(run({ uplift: 50 }).stress.peak, 20);
    assert.equal(run({ site: "SITE-1", percent: 50, days: 7 }).stress.peak, 10);
    assert.equal(run({ site: "SITE-2", ...loss }).spent, 0);
    assert.equal(run({ ...loss, premium: 25 }).spent, 10000);
    db.continuity[0].sources[0].estimate = 0.57;
    assert.equal(
      run({ ...loss, premium: 50 }).rows.find(
        (r) => r.id === db.continuity[0].id,
      ).allocations[0].cents,
      86,
    );
    db.continuity[0].sources[0].estimate = db.continuity[0].id === "X" ? 3 : 1;
    const limited = run({ ...loss, cap: 17 });
    assert.equal(
      limited.rows.flatMap((r) => r.allocations).reduce((n, a) => n + a.qty, 0),
      15,
    );
    assert.equal(run({ ...loss, budget: 1999 }).spent, 1500);
    assert.equal(run({ ...loss, budget: 0 }).spent, 0);
    assert.equal(run({ buffer: true }).spent, 2000);
    assert.equal(JSON.stringify(db), before);
    db.continuity[0].sources[0].estimate = 0;
    assert.equal(run({ ...loss, budget: 100000 }).metrics.peak, 20);
    assert.equal(run(loss).unpriced, 20);
    db.continuity[0].sources[0].estimate = 3;
    const save = { name: "Loss", owner: "Planning", settings: loss };
    assert.throws(() => cmd("saveTwin", null, save, r), /denied/);
    assert.throws(
      () => cmd("saveTwin", null, { ...save, settings: { budget: -1 } }),
      /limit/,
    );
    cmd("saveTwin", null, save);
    const approve = { status: "Approved", notes: "Checked" };
    assert.throws(
      () => cmd("reviewTwin", "TWIN-1", approve, { ...a, role: "Admin" }),
      /Independent/,
    );
    approvesOwn(db, a, { type: "reviewTwin", id: "TWIN-1", data: approve });
    db.sync.plan.materials[0].stock = 12;
    assert.throws(
      () => cmd("reviewTwin", "TWIN-1", approve, b),
      /Inputs changed/,
    );
    db.sync.plan.materials[0].stock = 0;
    cmd("reviewTwin", "TWIN-1", approve, b);
    cmd("closeTwinTask", "TWIN-1", { notes: "Confirmed", index: 0 }, p);
    assert.throws(
      () => cmd("closeTwinTask", "TWIN-1", { notes: "Duplicate", index: 0 }),
      /open approved/,
    );
    assert.equal(db.orders.length, 0);
    assert.equal(db.requests.length, 0);
    cmd("plantLink", "SITE-2", { from: "SITE-1", share: 100, buffer: 0 });
    assert.equal(run(loss).metrics.backup, 0);
    console.log(
      "Twin constraints, cost, resilience, source independence, approval and stale scenario checks passed",
    );
  }

  {
    const db = initial("demo"),
      today = "2027-01-04";
    const save = (type, id, data, user = a) =>
      apply(db, user, { type, id, data });
    const site = (name, supplier = name, region = "North") =>
      save("addPlant", undefined, { name, supplier, region, lat: 30, lon: 15 });
    assert.throws(() => save("addPlant", undefined, {}, p), /denied/);
    assert.throws(
      () =>
        save(
          "plantLoss",
          "SITE-1",
          {},
          { role: "Supplier", supplier: "Prairie Metals" },
        ),
      /denied/,
    );
    assert.throws(
      () =>
        save("addPlant", undefined, {
          name: "Site",
          supplier: "A",
          lat: 200,
          lon: 30,
          region: "Region",
        }),
      /measurements/,
    );
    site("Mill", "Prairie Metals", "South");
    site("Process A");
    site("Process B");
    site("Shared mine");
    site("Other vendor", "Apex Industrial", "Coast");
    site("Independent", "Backup", "East");
    const link = (from, to, share = 100, buffer = 0) =>
      save("plantLink", "SITE-" + to, { from: "SITE-" + from, share, buffer });
    link(2, 1, 60);
    link(3, 1, 40);
    link(4, 2, 100, 7);
    link(4, 3);
    link(4, 5);
    assert.throws(() => link(1, 4), /cycle/);
    assert.throws(() => link(5, 1), /exceed/);
    assert.throws(() => link(6, 6), /different/);
    save("plantSupply", "SITE-1", { sku: "STEEL" });
    assert.throws(
      () => save("plantSupply", "SITE-1", { sku: "STEEL" }),
      /already/,
    );
    assert.throws(
      () => save("plantSupply", "SITE-1", { sku: "BRKT" }),
      /primary/,
    );
    save("addSource", "STEEL", {
      supplier: "Apex Industrial",
      capacity: 500,
      lead: 1,
      until: day(100),
      region: "Coast",
    });
    save(
      "reviewSource",
      "STEEL",
      { route: "ALT-1", status: "Approved", notes: "Checked" },
      b,
    );
    save("plantSupply", "SITE-5", { sku: "STEEL" });
    const net = db.network;
    net.bindings.push({ site: "SITE-6", sku: "STEEL", supplier: "Backup" });
    const risk = {
      id: "STEEL",
      primary: "Prairie Metals",
      state: "Approved",
      routes: [
        { supplier: "Apex Industrial", lead: 0, capacity: 500 },
        { supplier: "Backup", lead: 0, capacity: 500 },
      ],
    };
    const plan = structuredClone(db.plan);
    const steel = plan.materials.find((m) => m.id === "STEEL");
    steel.stock = 0;
    steel.receipt = [100, 100, 100, 100];
    for (const product of plan.products) product.bom.STEEL = 10;
    const shock = { site: "SITE-4", percent: 50, days: 14 };
    const simulate = (s = shock, orders = []) =>
      cascade(net, [risk], plan, today, s, orders).rows[0];
    const original = JSON.stringify(net);
    const hit = simulate();
    assert.equal(hit.depth, 3);
    assert.deepEqual(hit.products, ["FRAME", "DECK"]);
    assert.deepEqual(
      hit.weeks.map((w) => w.lost),
      [20, 50, 0, 0],
    );
    assert.equal(hit.extra, 70);
    assert.deepEqual(hit.shared, ["Shared mine"]);
    assert.match(hit.advice, /Backup/);
    assert.equal(JSON.stringify(net), original);
    const linked = [
      { material: "STEEL", date: today, supplier: "Backup", qty: 50 },
    ];
    assert.equal(simulate(shock, linked).missed, 60);
    const regional = simulate({ ...shock, regional: true });
    assert.equal(regional.share, 60);
    assert.equal(regional.missed, 135);
    assert.equal(simulate(null).missed, 0);
    assert.equal(
      simulate(null).dependencies.find((d) => d.id === "SITE-4").tier,
      3,
    );
    net.sites[5].alerts = 1;
    assert.doesNotMatch(simulate().advice, /Check Backup/);
    net.sites[5].alerts = 0;
    const now = Date.now();
    db.watches = [
      {
        id: "demo",
        feeds: { news: { success: now } },
        signals: [{ feed: "news", until: now + 10000 }],
      },
    ];
    const mine = net.sites[3];
    save("editPlant", mine.id, { ...mine, watch: "demo" });
    const warningCards = exposure(db);
    networkSummary(db, warningCards);
    const warning = warningCards.find((r) => r.id === "STEEL");
    assert.ok(warning.signals.includes("Upstream location warning"));
    assert.equal(warning.network.missed, 0);
    assert.equal(net.events.length, 0);
    db.watches[0].stopped = { time: now };
    networkSummary(db, exposure(db));
    assert.equal(mine.alerts, 0);
    assert.equal(cascade(net, [risk], null, today, shock).rows[0].extra, null);
    save(
      "plantLoss",
      "SITE-4",
      { percent: 100, due: day(60), reason: "Storm" },
      p,
    );
    assert.throws(
      () =>
        save("plantLoss", "SITE-4", {
          percent: 100,
          due: day(60),
          reason: "Repeat",
        }),
      /Resolve/,
    );
    const cards = exposure(db);
    const sites = networkSummary(db, cards);
    assert.equal(sites.find((s) => s.name === "Shared mine").tier, 3);
    assert.ok(
      cards
        .find((x) => x.id === "STEEL")
        .signals.includes("Upstream disruption"),
    );
    save("restorePlant", "SITE-4", { notes: "Restored" }, p);
    assert.equal(simulate(null).affected.length, 0);
    save("unlinkPlant", "SITE-5", { from: "SITE-4" });
    assert.equal(simulate().shared.length, 0);
    assert.equal(net.removed.length, 1);
    assert.throws(() => save("archivePlant", "SITE-1", {}), /remove links/);
    site("Temporary plant");
    save("archivePlant", "SITE-7", {});
    site("Replacement");
    assert.equal(net.sites.at(-1).id, "SITE-8");
    assert.equal(net.archived[0].id, "SITE-7");
    console.log(
      "Tier mapping, roles, cycles, shared dependencies, buffers, regional cascades and alternate receipts passed",
    );
  }

  {
    const db = initial("demo"),
      admin = { role: "Admin", name: "Owner", id: 501 };
    const now = Date.parse("2026-11-01T12:00:00Z"),
      today = "2026-11-01";
    const watch = { place: "Panama", lat: 9, lon: -79, skus: "STEEL" };
    const start = (user, data) => apply(db, user, { type: "watchSite", data });
    assert.throws(() => start(a, watch), /denied/);
    assert.throws(() => start(admin, { ...watch, lat: 92 }), /coordinates/);
    assert.throws(
      () => start(admin, { ...watch, skus: "MISSING" }),
      /inventory/,
    );
    start(admin, watch);
    assert.throws(() => start(admin, watch), /Duplicate/);
    const site = db.watches[0];
    const dayList = Array.from({ length: 7 }, (_, i) =>
      new Date(now + 86400000 * i).toISOString().slice(0, 10),
    );
    const daily = {
      time: dayList,
      precipitation_sum: [0, 50, 0, 0, 0, 0, 0],
      wind_gusts_10m_max: [80, 0, 0, 0, 0, 0, 0],
    };
    const article = {
      title: "Panama sanctions affect trade",
      url: "https://example.org/story?utm_source=sample",
      seendate: "20261101T113000Z",
      publishedAt: "2026-11-01T11:30:00Z",
    };
    const articles = [
      article,
      { ...article, url: "https://example.org/story" },
      { ...article, title: "Local sports", url: "https://example.org/sports" },
      { ...article, title: "Port shutdown", url: "https://example.org/port" },
      { ...article, url: "javascript:bad" },
      {
        ...article,
        url: "https://example.org/old",
        seendate: "20261011T113000Z",
      },
    ];
    const requests = [];
    const fetcher = async (url, options) => {
      requests.push({ url: String(url), headers: options.headers });
      return Response.json(
        url.hostname === "www.gov.uk"
          ? { results: [] }
          : url.hostname.includes("open-meteo")
            ? { daily }
            : { articles },
      );
    };
    const gov = await fetchSignals(site, now, {}, async () =>
      Response.json({
        results: [
          {
            title: "Panama sanctions update",
            public_timestamp: article.publishedAt,
            link: "/government/news/panama-update",
          },
          {
            title: "Elsewhere trade deal",
            public_timestamp: article.publishedAt,
            link: "/government/news/other",
          },
        ],
      }),
    );
    assert.equal(gov.find((f) => f.feed === "government").events.length, 1);
    const feeds = await fetchSignals(
      site,
      now,
      { RISK_WEATHER_MODE: "noncommercial" },
      fetcher,
    );
    assert.equal(mergeSignals(site, feeds, now), 4);
    assert.equal(mergeSignals(site, feeds, now), 0);
    assert.ok(requests.every((r) => !r.url.includes("STEEL")));
    assert.equal(activeSignals(site, now).length, 4);
    assert.equal(activeSignals(site, now + 46 * 60000).length, 0);
    assert.equal(feedState(site, "news", now + 46 * 60000), "Stale");
    const event = site.signals.find((e) => e.kind === "Geopolitical");
    const review = {
      type: "reviewSignal",
      id: site.id,
      data: { signal: event.id, status: "Dismissed", notes: "Unrelated" },
    };
    assert.throws(() => apply(db, { role: "Supplier" }, review), /denied/);
    apply(db, p, review);
    assert.throws(() => apply(db, p, review), /unreviewed/);
    assert.equal(mergeSignals(site, feeds, now), 0);
    assert.equal(activeSignals(site, now).length, 3);
    const prediction = () => forecasts(db, today, now).get("STEEL");
    assert.equal(prediction().alerts, 3);
    assert.equal(forecasts(db, today, now).get("BRKT").alerts, 0);
    const failed = await fetchSignals(
      site,
      now,
      {},
      async () => new Response("", { status: 429 }),
    );
    mergeSignals(site, failed, now);
    assert.equal(site.feeds.news.error, "HTTP 429");
    assert.equal(site.feeds.weather.error, "Weather setup required");
    assert.equal(site.feeds.news.success, now);
    assert.equal(site.signals.length, 4);
    assert.equal(prediction().alerts, 0);
    assert.equal(prediction().degraded, true);
    const paid = await fetchSignals(
      site,
      now,
      { NEWS_API_KEY: "test-news", OPEN_METEO_API_KEY: "test-weather" },
      fetcher,
    );
    assert.ok(
      requests.some(
        (r) =>
          r.headers["X-Api-Key"] === "test-news" &&
          r.url.startsWith("https://newsapi.org/"),
      ),
    );
    assert.ok(
      requests.some((r) =>
        r.url.startsWith("https://customer-api.open-meteo.com/"),
      ),
    );
    assert.ok(paid.every((f) => !f.error));
    assert.ok(!JSON.stringify(paid).includes("test-weather"));
    mergeSignals(
      site,
      [{ feed: "weather", provider: "Open-Meteo", events: [] }],
      now,
    );
    assert.equal(site.signals.filter((e) => e.withdrawn).length, 2);
    assert.equal(
      mergeSignals(site, [feeds.find((f) => f.feed === "weather")], now),
      2,
    );
    apply(db, admin, { type: "stopWatch", id: site.id });
    assert.equal(prediction().sites, 0);
    assert.equal(prediction().alerts, 0);
    db.orders = [];
    db.receipts = [];
    for (let i = 0; i < 5; i++) {
      db.orders.push({
        id: String(i),
        due: "2026-10-01",
        status: "Received",
        lines: [{ sku: "STEEL" }, { sku: "STEEL" }],
      });
      db.receipts.push({
        po: String(i),
        date: i < 2 ? "2026-10-15" : "2026-10-01",
      });
      if (i < 4) assert.equal(prediction().rate, null);
    }
    const m = db.sync.plan.materials.find((m) => m.id === "STEEL");
    m.stock = 0;
    m.receipt = [100, 100, 100, 100];
    const deficits = [0, 1, 2].map((delay) =>
      Math.max(
        0,
        ...calculate(db.sync.plan, { delay })
          .materials.find((x) => x.id === "STEEL")
          .buckets.map((b) => -b.baseline),
      ),
    );
    const result = prediction();
    assert.equal(result.sample, 5);
    assert.equal(result.rate, 43);
    assert.equal(
      result.weighted,
      Math.round(((deficits[1] + 2 * deficits[2] - 3 * deficits[0]) * 10) / 7) /
        10,
    );
    assert.equal(result.predictive, true);
    console.log(
      "News, geopolitical and weather parsing, outages, privacy, deduplication, review and historical delay projections passed",
    );
  }

  {
    const db = initial("demo"),
      item = db.inventory.find((x) => x.id === "STEEL");
    const primary = db.plan.materials.find((m) => m.id === item.id).supplier;
    const alt = "Apex Industrial";
    const save = (user, type, data) =>
      apply(db, user, { type, id: item.id, data });
    const risk = (d = 0) =>
      exposure(db, scorecards(db, day(d)), day(d)).find(
        (x) => x.id === item.id,
      );
    const admin = { id: 1, role: "Admin", name: "Admin" };
    const candidate = {
      supplier: alt,
      lead: 4,
      capacity: 120,
      region: "West",
      until: day(60),
    };
    const incident = {
      supplier: primary,
      title: "Storm closure",
      severity: "Critical",
      due: day(2),
    };
    const approved = { status: "Approved", notes: "Validated" };
    const route = { route: "ALT-1", notes: "Bridge supply" };
    const plan = {
      days: 7,
      qty: 100,
      trigger: "Mill closed",
      owner: "Ops",
      steps: "Call supplier",
      review: day(90),
    };
    assert.throws(
      () =>
        save({ role: "Supplier", supplier: alt }, "reportDisruption", incident),
      /denied/,
    );
    assert.throws(() => save(p, "addSource", candidate), /denied/);
    assert.throws(
      () => save(a, "addSource", { ...candidate, supplier: primary }),
      /alternate/,
    );
    save(p, "reportDisruption", incident);
    assert.equal(risk().risk, "High");
    assert.ok(risk(3).signals.includes("Recovery overdue"));
    assert.equal(scorecards(db).find((s) => s.name === primary).risk, "High");
    const holds = structuredClone(db),
      stock = holds.inventory.find((x) => x.id === item.id);
    stock.auto = true;
    stock.summary = { qty: 100, due: day(7) };
    replenish(holds);
    assert.equal(stock.summary.hold, "Continuity review");
    save(a, "addSource", candidate);
    assert.throws(
      () => save(admin, "reviewSource", { ...approved, ...route }),
      /Independent/,
    );
    approvesOwn(db, a, {
      type: "reviewSource",
      id: item.id,
      data: { ...approved, ...route },
    });
    save(b, "reviewSource", { ...approved, ...route });
    save(a, "writeContinuity", plan);
    assert.throws(() => save(a, "activatePlan", route), /ready alternate/);
    approvesOwn(db, a, {
      type: "reviewContinuity",
      id: item.id,
      data: { ...approved, plan: "BCP-1" },
    });
    save(b, "reviewContinuity", { ...approved, plan: "BCP-1" });
    assert.equal(risk().ready, 1);
    assert.equal(risk(61).ready, 0);
    assert.equal(risk(91).state, "Review overdue");
    assert.equal(risk().routes[0].projectedShare != null, true);
    db.requireQualification = true;
    assert.equal(risk().ready, 0);
    db.requireQualification = false;
    const f = db.continuity[0];
    f.sources[0].capacity = 99;
    assert.equal(risk().ready, 0);
    f.sources[0].capacity = 120;
    save(p, "exercisePlan", { result: "Fail", notes: "No carrier" });
    assert.throws(() => save(p, "activatePlan", route), /ready alternate/);
    save(p, "exercisePlan", { result: "Pass", notes: "Replacement carrier" });
    const onHand = item.onHand;
    save(p, "activatePlan", route);
    assert.equal(risk().active, alt);
    assert.equal(item.onHand, onHand);
    assert.throws(() => save(p, "activatePlan", route), /ready alternate/);
    const request = {
      type: "document",
      kind: "PR",
      recovery: { sku: item.id, response: "REC-1" },
      data: {
        supplier: alt,
        category: "Materials",
        requester: "Ops",
        due: day(7),
        lines: [
          {
            sku: item.id,
            item: item.name,
            qty: 100,
            unit: item.unit,
            price: 2,
          },
        ],
      },
    };
    const submit = (cmd) => apply(db, a, structuredClone(cmd));
    assert.throws(
      () => submit({ ...request, data: { ...request.data, due: day(1) } }),
      /lead time/,
    );
    save(p, "reportDisruption", { ...incident, supplier: alt });
    assert.ok(risk().signals.includes("Active alternate at risk"));
    assert.throws(() => submit(request), /unavailable/);
    save(p, "updateDisruption", {
      incident: "INC-2",
      status: "Resolved",
      notes: "Open",
    });
    submit(request);
    assert.equal(db.requests[0].status, "Requested");
    assert.equal(f.responses[0].request, db.requests[0].id);
    assert.throws(() => submit(request), /already exists/);
    save(p, "recoverPlan", { notes: "Normal supply" });
    save(p, "updateDisruption", {
      incident: "INC-1",
      status: "Resolved",
      notes: "Restored",
    });
    assert.equal(risk().incidents, 0);
    assert.equal(risk().active, undefined);
    const order = (supplier, qty, date = day()) => ({
      supplier,
      lines: [{ sku: item.id, qty, received: 0 }],
      date,
      status: "Issued",
      due: day(4),
    });
    db.orders = [
      order(primary, 80),
      order(alt, 20),
      order(alt, 100, day(-365)),
      { ...order(alt, 500), status: "Cancelled" },
    ];
    const directory = [primary, alt].map((name) => ({
      name,
      risk: "Reviewed",
      qualification: { blocked: false },
    }));
    const summary = () => exposure(db, directory).find((x) => x.id === item.id);
    assert.equal(summary().share, 80);
    assert.equal(summary().routes[0].projectedShare, 60);
    db.orders[1].portal = {
      shipments: [{ eta: day(6), status: "In transit", remaining: [20] }],
    };
    assert.equal(summary().ready, 0);
    db.orders[1].portal.shipments[0].status = "Withdrawn";
    assert.equal(summary().ready, 1);
    db.orders = [];
    assert.equal(summary().share, null);
    assert.equal(summary().vendors, 0);
    assert.deepEqual(summary().allocation, []);
    console.log(
      "Disruptions, concentration, alternate readiness, plan drills, approval and recovery requests passed",
    );
  }

  {
    const store = initial("empty"),
      mill = { name: "Mill" };
    store.suppliers.push(mill);
    const quality = { id: 31, role: "Quality", name: "Reviewer" };
    const vendor = {
      id: 32,
      role: "Supplier",
      name: "Shipping",
      supplier: "Mill",
    };
    const save = (user, type, data) =>
      apply(store, user, { type, id: "Mill", data });
    const summary = (n = 0) => scorecards(store, day(n))[0];
    const work = { title: "Labeling", owner: "Shipping", due: day(3) };
    const get = (id) => mill.development.records.find((x) => x.id === id);
    assert.throws(() => save(vendor, "scheduleAudit", work), /denied/);
    save(a, "scheduleAudit", work);
    assert.equal(summary(4).risk, "Watch");
    const finding = {
      ...work,
      record: "AUD-1",
      notes: "Private inspection",
      outcome: "Finding",
      severity: "Critical",
      due: day(10),
    };
    assert.throws(() => save(a, "auditResult", finding), /denied/);
    save(quality, "auditResult", finding);
    assert.throws(() => save(quality, "auditResult", finding), /scheduled/);
    assert.equal(summary().risk, "High");
    assert.equal(summary().development.next, day(10));
    assert.equal(summary(11).development.overdue, 1);
    assert.equal(summary().qualification.blocked, false);
    assert.equal(monitorRisk(store), 1);
    {
      const multi = structuredClone(store);
      const act = (user, type, data) =>
        apply(multi, user, { type, id: "Mill", data });
      act(quality, "newPlan", { ...finding, title: "Additional finding" });
      for (const record of ["PLA-2", "PLA-3"]) {
        act(vendor, "planResponse", {
          record,
          cause: "Testing",
          action: "Replaced",
          prevention: "Inspection",
          notes: "Report",
        });
        act(quality, "verifyImprovement", {
          record,
          status: "Closed",
          notes: "Confirmed",
        });
        assert.equal(
          scorecards(multi)[0].development.audits,
          record === "PLA-2" ? 1 : 0,
        );
      }
    }
    const response = {
      record: "PLA-2",
      cause: "Template",
      action: "Replaced",
      prevention: "Inspection",
      notes: "Test",
    };
    assert.throws(
      () => save({ ...vendor, supplier: "Other" }, "planResponse", response),
      /denied/,
    );
    save(vendor, "planResponse", response);
    const close = { record: "PLA-2", status: "Closed", notes: "Confirmed" };
    assert.throws(() => save(a, "verifyImprovement", close), /denied/);
    save(quality, "verifyImprovement", { ...close, status: "Returned" });
    assert.equal(get("AUD-1").status, "Follow-up");
    save(quality, "planResponse", response);
    assert.throws(
      () => save(quality, "verifyImprovement", close),
      /Another person/,
    );
    approvesOwn(
      store,
      quality,
      { type: "verifyImprovement", id: "Mill", data: close },
      "Quality",
    );
    save({ ...quality, id: 33 }, "verifyImprovement", close);
    assert.equal(get("AUD-1").status, "Closed");
    assert.equal(summary().corrective, 0);
    assert.equal(get("PLA-2").events.length, 4);
    assert.throws(() => save(vendor, "planResponse", response), /open plan/);
    const review = {
      title: "Q1",
      quality: 3,
      delivery: 3,
      service: 3,
      value: 3,
      notes: "Internal remarks",
      due: day(10),
    };
    assert.throws(
      () => save(a, "evaluateSupplier", { ...review, quality: 6 }),
      /Rate/,
    );
    save(a, "evaluateSupplier", review);
    assert.equal(summary().risk, "Watch");
    save(a, "evaluateSupplier", {
      ...review,
      title: "Q2",
      quality: 5,
      delivery: 5,
      due: day(90),
    });
    assert.equal(summary().development.delta, 20);
    assert.equal(summary(11).development.overdue, 0);
    assert.equal(summary(91).development.overdue, 1);
    save(a, "newGoal", {
      ...work,
      record: "EVA-4",
      metric: "Defects per batch",
      baseline: 12,
      target: 3,
    });
    const progress = { record: "GOA-5", value: 7, notes: "Report" };
    save(vendor, "goalProgress", progress);
    assert.equal(get("GOA-5").status, "Active");
    assert.throws(
      () =>
        save(quality, "verifyImprovement", {
          ...close,
          record: progress.record,
        }),
      /verification/,
    );
    save(vendor, "goalProgress", { ...progress, value: 2 });
    assert.equal(summary().development.achieved, 0);
    save(quality, "verifyImprovement", { ...close, record: progress.record });
    assert.equal(summary().development.achieved, 1);
    assert.equal(summary().development.next, day(90));
    const shared = portalDevelopment(store, "Mill");
    assert.deepEqual(
      shared.map((x) => x.kind),
      ["Goal", "Plan"],
    );
    assert.doesNotMatch(
      JSON.stringify(shared),
      /Private inspection|Internal remarks|uid/,
    );
    assert.equal(portalDevelopment(store, "Other"), undefined);
    console.log(
      "Supplier audits, corrective plans, evaluations, internal notes and independently verified goals passed",
    );
  }

  {
    const store = initial("empty"),
      supplier = { name: "Mill" };
    store.suppliers.push(supplier);
    const vendor = {
      role: "Supplier",
      name: "Shipping",
      supplier: "Mill",
      id: 31,
    };
    const quality = { role: "Quality", name: "Quality", id: 32 };
    const admin = { role: "Admin", name: "Admin", id: 33 };
    const save = (user, type, data) =>
      apply(store, user, { type, id: "Mill", data });
    const summary = (d = day()) => assessment(supplier, false, d);
    requireQualified(store, "Mill");
    save(admin, "requireQualification", { enabled: true });
    assert.throws(() => requireQualified(store, "Other"), /Not enrolled/);
    save(a, "enrollSupplier", {
      certificates: "Safety",
      insurance: "Liability",
      minimum: 2000,
    });
    store.orders.push({
      id: "PO-1",
      status: "Draft",
      supplier: "Mill",
      lines: [{ item: "X", qty: 1, price: 1 }],
    });
    assert.throws(
      () =>
        apply(store, a, {
          type: "transition",
          id: "PO-1",
          status: "Pending approval",
        }),
      /qualification/,
    );
    store.orders.pop();
    const profile = {
      legal: "Mill",
      registration: "A",
      contact: "Pat",
      email: "pat@example.invalid",
      address: "Test",
    };
    assert.throws(
      () => save({ ...vendor, supplier: "Other" }, "supplierProfile", profile),
      /denied/,
    );
    save(vendor, "supplierProfile", profile);
    const doc = {
      key: "R1",
      start: day(),
      expiry: day(30),
      issuer: "Test",
      reference: "C1",
      file: Buffer.from("%PDF-1.4 test").toString("base64"),
    };
    assert.throws(
      () => save(vendor, "supplierEvidence", { ...doc, file: "bad" }),
      /attachment/,
    );
    save(vendor, "supplierEvidence", doc);
    const review = (state, extra = {}) =>
      save(quality, "reviewEvidence", {
        state,
        feedback: "Reviewed",
        document: supplier.compliance.documents[0].id,
        ...extra,
      });
    assert.throws(
      () =>
        save({ ...vendor, role: "Admin" }, "reviewEvidence", {
          document: supplier.compliance.documents[0].id,
          state: "Verified",
        }),
      /Another person/,
    );
    approvesOwn(
      store,
      { id: vendor.id, name: "Owner" },
      {
        type: "reviewEvidence",
        id: "Mill",
        data: {
          document: supplier.compliance.documents[0].id,
          state: "Verified",
          feedback: "Reviewed",
        },
      },
      "Quality",
    );
    review("Verified");
    const insurance = { ...doc, key: "R2", expiry: day(120), limit: 1000 };
    save(vendor, "supplierEvidence", insurance);
    assert.throws(() => review("Verified"), /minimum/);
    review("Returned");
    save(vendor, "supplierEvidence", { ...insurance, limit: 2000 });
    assert.throws(() => review("Verified"), /Enter a value/);
    review("Verified", { checked: day(), confirmation: "internal source" });
    assert.ok(
      !JSON.stringify(supplierCompliance(store, "Mill")).includes(
        "internal source",
      ),
    );
    assert.equal(summary().status, "Ready for approval");
    assert.throws(() => requireQualified(store, "Mill"), /qualification/);
    const approve = { status: "Qualified", reason: "Verified", until: day(90) };
    assert.throws(
      () => save({ ...vendor, role: "Approver" }, "supplierDecision", approve),
      /independent/,
    );
    requireQualified(
      approvesOwn(
        store,
        { id: vendor.id, name: "Owner" },
        { type: "supplierDecision", id: "Mill", data: approve },
      ),
      "Mill",
    );
    save(b, "supplierDecision", approve);
    requireQualified(store, "Mill");
    const revoked = structuredClone(store);
    apply(revoked, quality, {
      type: "reviewEvidence",
      id: "Mill",
      data: {
        document: supplier.compliance.documents[0].id,
        state: "Revoked",
        feedback: "Policy withdrawn",
      },
    });
    assert.throws(() => requireQualified(revoked, "Mill"), /Lapsed/);
    assert.equal(monitorCompliance(store), 1);
    assert.equal(monitorCompliance(store), 0);
    assert.equal(monitorCompliance(store, day(23)), 1);
    assert.equal(summary(day(30)).blocked, false);
    assert.equal(summary(day(31)).status, "Lapsed");
    assert.equal(monitorRisk(store), 1);
    assert.equal(monitorRisk(store), 0);
    assert.equal(monitorRisk(store, day(31)), 1);
    assert.equal(supplier.compliance.riskLog[0].item.risk, "High");
    save(vendor, "supplierEvidence", { ...doc, expiry: day(150) });
    assert.equal(summary().status, "Qualified");
    assert.equal(summary(day(31)).blocked, true);
    review("Verified");
    assert.equal(summary(day(31)).blocked, false);
    assert.equal(summary(day(91)).blocked, true);
    save(b, "supplierDecision", { status: "Suspended", reason: "Review" });
    assert.throws(() => requireQualified(store, "Mill"), /Suspended/);
    save(vendor, "supplierProfile", { ...profile, registration: "Changed" });
    assert.equal(summary().ready, false);
    console.log(
      "Onboarding, insurance limits, independent review, renewal warnings, expiry and risk history passed",
    );
  }
  {
    const store = initial("empty");
    const post = (type, data = {}, id, actor = f) =>
      apply(store, actor, { type, data, id, kind: "PO" });
    const rate = {
      currency: "EUR",
      date: day(-2),
      rate: "1.2",
      source: "Test bank",
    };
    assert.throws(() => post("rate", rate, null, a), /role/);
    post("rate", rate);
    assert.throws(() => post("rate", rate), /already/);
    const lines = [{ item: "Sheet", qty: 2, price: 50, unit: "ea" }];
    const order = {
      currency: "EUR",
      supplier: "Mill",
      category: "Paper",
      requester: "Buyer",
      due: day(),
      lines,
    };
    assert.throws(
      () => post("document", { ...order, currency: "CAD" }, null, a),
      /rate/,
    );
    post("document", order, null, a);
    const o = store.orders[0];
    assert.equal(o.lines[0].price, 60);
    o.status = "Received";
    o.lines[0].received = 2;
    const bill = {
      po: o.id,
      id: "F-1",
      lines,
      amount: 100,
      invoiceDate: day(),
      due: day(),
    };
    post("invoice", { ...bill, amount: 120 });
    assert.throws(() => post("postInvoice", {}, bill.id), /matched/);
    post("invoice", bill, bill.id);
    post("postInvoice", {}, bill.id);
    post("rate", { ...rate, rate: 1.25, date: day() });
    assert.equal(store.invoices[0].amount, 120);
    assert.equal(cashReport(store, budgetReport(store)).rows[0].amount, 12500);
    {
      const team = structuredClone(store);
      const action = (type, data = {}, id, actor = f) =>
        apply(team, actor, { type, data, id });
      const plan = () =>
        treasuryReport(team, cashReport(team, budgetReport(team)));
      const bank = "Operating";
      action("bank", { name: bank, date: day(-1), balance: 150, reserve: 40 });
      action("schedulePayment", { date: day() }, bill.id);
      action("createRun", { date: day(), ids: [bill.id], bank });
      assert.throws(() => action("unschedule", {}, bill.id), /run/);
      assert.throws(() => action("approveRun", {}, "RUN-1"), /independent/);
      assert.throws(() => action("approveRun", {}, "RUN-1", b), /reserve/);
      action("reserve", { bank, reserve: 10 });
      approvesOwn(team, f, { type: "approveRun", id: "RUN-1" }, "Finance");
      action("approveRun", {}, "RUN-1", b);
      assert.equal(plan().headroom, 1500);
      assert.equal(plan().approved, 12500);
      action("settleRun", { reference: "batch", actual: [124.55] }, "RUN-1");
      assert.equal(plan().outstanding, 12455);
      assert.equal(plan().headroom, 1545);
      const statement = {
        bank,
        through: day(),
        rows: day() + ",Tx1,-124.55",
        closing: 25.45,
      };
      assert.throws(
        () => action("bankImport", { ...statement, closing: 999 }),
        /balance/,
      );
      action("bankImport", statement);
      const match = { bank, ref: "Tx1", journal: "GL-2" };
      action("bankMatch", match);
      assert.equal(plan().headroom, 1545);
      assert.equal(plan().exceptions, 0);
      assert.throws(() => action("bankMatch", match), /Already/);
      assert.throws(
        () => action("reverse", { reason: "Test" }, "GL-2"),
        /bank match/,
      );
      action("bankUndo", match);
      assert.equal(plan().unmatched, 1);
      const grouped = structuredClone(team);
      grouped.runs[0].items.push({ ...grouped.runs[0].items[0], id: "F-2" });
      const second = structuredClone(grouped.invoices[0]);
      second.id = "F-2";
      second.payment.journal = "GL-4";
      second.payment.amount = 345;
      grouped.invoices.push(second);
      grouped.banks[0].rows[0].amount = -12800;
      apply(grouped, f, {
        type: "bankMatch",
        data: { bank, ref: "Tx1", batch: "RUN-1" },
      });
      assert.equal(treasuryReport(grouped, { rows: [] }).unmatched, 0);
      assert.throws(
        () =>
          apply(grouped, f, {
            type: "reverse",
            id: "GL-2",
            data: { reason: "Review" },
          }),
        /bank match/,
      );
      action("feed", { codes: "EUR GBP" });
      const feed = await fetchRates(
        async () =>
          new Response(
            "<Cube time='" +
              day() +
              "'><Cube currency='USD' rate='1.20'/><Cube currency='GBP' rate='0.80'/></Cube>",
          ),
      );
      assert.equal(applyRates(team, feed), 1);
      assert.equal(team.rates[0].rate, 1500000);
      assert.equal(applyRates(team, feed), 0);
      assert.equal(team.rates.find((r) => r.currency === "EUR").rate, 1250000);
      await assert.rejects(
        fetchRates(async () => new Response("<Cube time='" + day(-10) + "'/>")),
        /Stale/,
      );
      console.log(
        "Independent run approval, reserve controls, bank reconciliation and ECB cross rates passed",
      );
    }
    const statement = {
      reference: "May",
      supplier: "Mill",
      currency: "EUR",
      rows: "f-1,100.00\nOther\t1.25",
    };
    post("statement", statement);
    assert.equal(store.statements[0].exceptions, 1);
    assert.equal(store.statements[0].lines[0].status, "Matched");
    assert.throws(
      () => post("statement", { ...statement, rows: "f-1,1\nF-1,2" }),
      /Duplicate/,
    );
    post("statement", { ...statement, rows: "" });
    assert.equal(store.statements[0].lines[0].status, "Books only");
    post("pay", { amount: 100, date: day(), reference: "Payment" }, bill.id);
    assert.equal(ledgerReport(store).months[0].fx, 500);
    assert.equal(store.invoices[0].payment.amount, 12500);
    const reversal = { reason: "Correction" };
    assert.throws(() => post("reverse", reversal, "GL-1"), /before/);
    post("reverse", reversal, "GL-2");
    assert.equal(ledgerReport(store).months[0].ap, 12000);
    assert.equal(store.invoices[0].status, "Unpaid");
    assert.throws(() => post("reverse", reversal, "GL-2"), /current/);
    post("reverse", reversal, "GL-1");
    assert.equal(store.invoices[0].journal, undefined);
    const month = ledgerReport(store).months[0];
    assert.deepEqual(
      [month.paid, month.ap, month.fx, month.purchases, month.reversals],
      [0, 0, 0, 0, 2],
    );
    const dir = mkdtempSync(join(tmpdir(), "pm-ledger-"));
    try {
      const env = {
        ACCOUNTING_ENTITY: "TEST",
        ACCOUNTING_SQLITE: join(dir, "ledger.sqlite"),
        ACCOUNTING_URL: "https://example.invalid/entries",
        ACCOUNTING_TOKEN: "test",
      };
      const [local, remote] = connectors(env);
      const accounts = JSON.stringify({ 5000: "41", 2100: "42" });
      const oauth = join(dir, "test.json");
      writeFileSync(oauth, JSON.stringify({ refresh_token: "simulated" }));
      const provider = {
        ACCOUNTING_ENTITY: "Book",
        QBO_REALM: "123",
        QBO_CLIENT_ID: "test",
        QBO_CLIENT_SECRET: "test",
        QBO_OAUTH_FILE: oauth,
        QBO_ACCOUNTS: accounts,
        QBO_CURRENCY: "USD",
        QBO_VENDORS: '{"Mill":"11"}',
        XERO_TENANT: "test",
        XERO_TOKEN: "test",
        XERO_CURRENCY: "USD",
        XERO_ACCOUNTS: accounts,
      };
      const [qb, xero] = connectors(provider);
      const sent = await deliver(
        store,
        qb.id,
        provider,
        async (url, request) => {
          if (url.includes("oauth.platform"))
            return Response.json({
              access_token: "sample",
              expires_in: 3600,
              refresh_token: "rotated",
            });
          assert.ok(
            url.startsWith(
              "https://sandbox-quickbooks.api.intuit.com/v3/company/123/journalentry?requestid=",
            ),
          );
          const body = JSON.parse(request.body);
          assert.equal(
            body.Line[1].JournalEntryLineDetail.Entity.EntityRef.value,
            "11",
          );
          assert.equal(body.Line[0].Amount, 120);
          assert.equal(
            body.Line[0].JournalEntryLineDetail.PostingType,
            "Debit",
          );
          return Response.json({ JournalEntry: { Id: "abc" } });
        },
      );
      assert.equal(sent[0].remote, "abc");
      assert.equal(JSON.parse(readFileSync(oauth)).refresh_token, "rotated");
      await deliver(store, xero.id, provider, async (url, request) => {
        assert.ok(url.endsWith("/ManualJournals"));
        assert.ok(request.headers["Idempotency-Key"]);
        const body = JSON.parse(request.body).ManualJournals[0];
        assert.equal(body.Status, "DRAFT");
        assert.deepEqual(
          body.JournalLines.map((l) => l.LineAmount),
          [120, -120],
        );
        return Response.json({ ManualJournals: [{ ManualJournalID: "x1" }] });
      });
      await assert.rejects(
        deliver(store, xero.id, provider, async () =>
          Response.json({ ManualJournals: [{ HasErrors: true }] }),
        ),
        /Unconfirmed/,
      );
      console.log(
        "QuickBooks and Xero journal payloads, OAuth rotation and failed acknowledgments passed",
      );
      await deliver(store, local.id, env);
      await deliver(store, local.id, env);
      const sql = new DatabaseSync(env.ACCOUNTING_SQLITE);
      assert.equal(
        sql.prepare("SELECT COUNT(*) AS n FROM purchasing_journals").get().n,
        4,
      );
      sql.close();
      await assert.rejects(
        deliver(store, remote.id, env, async () =>
          Response.json({ accepted: [] }),
        ),
        /acknowledgement/,
      );
      const ids = await deliver(store, remote.id, env, async (url, req) => {
        const keys = JSON.parse(req.body).entries.map((e) => e.key);
        assert.equal(keys[0], "TEST-GL-1");
        return Response.json({ accepted: keys });
      });
      assert.equal(ids.length, 4);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    console.log(
      "Currency snapshots, statement exceptions, FX settlement, reversal order and connector retries passed",
    );
  }
  {
    const store = initial("empty");
    const post = (type, data = {}, id, actor = f) =>
      run(store, actor, { type, data, id });
    const date = day(-45),
      month = date.slice(0, 7);
    const close = { month, reason: "Statement reconciled" };
    const tax = { code: "TEST", rate: 7.5, treatment: "Recoverable" };
    assert.throws(() => post("taxCode", tax, null, w), /role/);
    post("taxCode", tax);
    assert.throws(() => post("taxCode", tax), /new tax code/);
    const mapping = { ...ledgerView(store).accounts, purchases: "EXP-01" };
    post("accounts", mapping);
    const bill = {
      po: "PO-GL",
      id: "B-1",
      lines: [{ qty: 1, price: 10.2 }],
      amount: 10.97,
      taxCode: "TEST",
      invoiceDate: date,
      due: day(),
    };
    store.orders.push({
      id: bill.po,
      supplier: "Mill",
      status: "Received",
      due: day(),
      lines: [{ ...bill.lines[0], received: 1, item: "Test" }],
    });
    post("invoice", { ...bill, amount: 10.2 });
    assert.throws(() => post("postInvoice", {}, bill.id), /matched/);
    assert.throws(() => post("closePeriod", close), /post invoices/);
    post("invoice", bill, bill.id);
    post("postInvoice", {}, bill.id);
    assert.equal(store.journals[0].lines[0].account, "EXP-01");
    assert.deepEqual(
      store.journals[0].lines.map((l) => l.value),
      [1020, 77, -1097],
    );
    assert.throws(() => post("accounts", mapping), /locked/);
    assert.throws(() => post("postInvoice", {}, bill.id), /unposted/);
    assert.throws(() => post("invoice", bill, bill.id), /Posted/);
    assert.throws(() => post("closePeriod", close, null, a), /role/);
    assert.throws(
      () => post("closePeriod", { ...close, month: day().slice(0, 7) }),
      /completed/,
    );
    post("closePeriod", close);
    assert.equal(store.closes[0].debit, 1097);
    assert.throws(() => post("closePeriod", close), /completed/);
    const settlement = { date, reference: "Bank-1", amount: 10.97 };
    assert.throws(() => post("pay", settlement, bill.id), /closed/);
    post("pay", { ...settlement, date: day() }, bill.id);
    const report = ledgerReport(store);
    assert.equal(report.months[1].closed, true);
    assert.equal(report.months[1].tax, 77);
    assert.equal(report.months[0].ap, -1097);
    assert.equal(report.months[0].paid, 1097);
    assert.equal(store.journals.length, 2);
    store.orders.push({ ...store.orders[0], id: "PO-2" });
    assert.throws(
      () => post("invoice", { ...bill, id: "B-2", po: "PO-2" }),
      /closed/,
    );
    post("invoice", { ...bill, id: "B-2", po: "PO-2", postingDate: day() });
    post("postInvoice", {}, "B-2");
    assert.equal(store.journals[2].date, day());
    assert.equal(store.journals[2].invoiceDate, date);
    console.log(
      "Ledger mapping, tax rounding, invoice locks, close and subsequent settlement passed",
    );
  }
  function run(store, user, command) {
    apply(store, user, command);
    reconcile(store);
    return replenish(store);
  }
  const part = {
    id: "P-100",
    name: "Gaskets",
    unit: "ea",
    supplier: "Supplier",
    price: 4,
    lead: 2,
    point: 10,
    safety: 5,
    target: 35,
    multiple: 10,
    onHand: 11,
    auto: true,
  };
  const config = { type: "inventory", data: part };
  {
    const store = initial("empty");
    const post = (type, id, data = {}, actor = f) =>
      run(store, actor, { type, id, data });
    const forecast = (today = day()) =>
      cashReport(store, budgetReport(store), today);
    const order = {
      id: "PO-AP",
      supplier: "Paper",
      due: day(),
      status: "Received",
      lines: [
        { item: "A", qty: 1, received: 1, price: 60 },
        { item: "B", qty: 2, received: 2, price: 20 },
      ],
    };
    store.orders.push(order);
    store.suppliers.push({ name: "Paper", terms: "Net 15" });
    assert.equal(forecast().rows[0].date, day(15));
    assert.equal(forecast().rows[0].amount, 10000);
    const inv = {
      id: "PAP-1",
      po: order.id,
      amount: 100,
      invoiceDate: day(-2),
      due: day(15),
      discount: 2,
      discountBy: day(),
      lines: [
        { qty: 1, price: 60 },
        { qty: 2, price: 20 },
      ],
    };
    post("invoice", null, {
      ...inv,
      lines: [
        { qty: 1, price: 40 },
        { qty: 2, price: 30 },
      ],
    });
    assert.equal(forecast().rows[0].stage, "held");
    assert.equal(forecast().rows[0].issues.length, 2);
    assert.throws(
      () => post("schedulePayment", inv.id, { date: day() }),
      /hold/,
    );
    post("invoice", inv.id, inv);
    assert.throws(() => post("invoice", null, inv), /Duplicate/);
    assert.throws(() => post("scheduleBatch", null, {}, w), /role/);
    assert.throws(
      () => post("schedulePayment", inv.id, { date: day(-1) }),
      /today/,
    );
    post("scheduleBatch");
    assert.equal(forecast().rows[0].amount, 9800);
    assert.equal(forecast(day(1)).rows[0].amount, 10000);
    assert.equal(forecast().rows[0].stage, "scheduled");
    assert.equal(store.invoices[0].status, "Unpaid");
    post("unschedule", inv.id);
    assert.equal(forecast().rows[0].stage, "ready");
    post("schedulePayment", inv.id, { date: day(1) });
    assert.equal(forecast().rows[0].amount, 10000);
    post("invoice", inv.id, { ...inv, discountBy: day(-1) });
    assert.equal(store.invoices[0].scheduled, "");
    const payment = { date: day(), reference: "External", amount: 98 };
    assert.throws(() => post("pay", inv.id, payment), /exact/);
    post("invoice", inv.id, inv);
    assert.throws(
      () => post("pay", inv.id, { ...payment, date: day(1) }),
      /today/,
    );
    post("pay", inv.id, payment);
    assert.equal(forecast().months[0].paid, 9800);
    assert.equal(forecast().months[0].scheduled, 0);
    assert.equal(forecast().rows[0].discount, 200);
    assert.equal(budgetReport(store).entries[0].amount, 9800);
    assert.throws(() => post("pay", inv.id, payment), /unpaid/);
    assert.throws(() => post("invoice", inv.id, inv), /unpaid/);
    console.log(
      "Invoice line checks, payment scheduling, discount expiry, duplicate protection and cash projection passed",
    );
  }
  {
    const store = initial("empty"),
      admin = { id: 10, role: "Admin", name: "Admin" };
    const save = (user, type, data, id, extra = {}) => {
      const command = { type, id, data, ...extra };
      run(store, user, command);
      return command.result;
    };
    const ops = {
      department: "Ops",
      code: "FAB",
      name: "Production",
      buyers: "fab.manager",
    };
    assert.throws(() => save(a, "costCenter", ops), /role/);
    save(f, "costCenter", ops);
    save(f, "costCenter", {
      ...ops,
      code: "WH",
      name: "Warehouse",
      buyers: "",
    });
    const limits = {
      department: "OPS",
      limit: 100,
      start: day(-30),
      end: day(90),
      allocations: { FAB: 90, WH: 50 },
      reason: "Annual budget",
    };
    save(f, "proposeBudget", limits);
    const id = store.budgets[0].id,
      review = { reason: "Checked" };
    assert.throws(
      () => save({ ...f, role: "Admin" }, "approveBudget", review, id),
      /different/,
    );
    approvesOwn(store, f, { type: "approveBudget", id, data: review });
    save(b, "approveBudget", review, id);
    assert.throws(() => save(f, "proposeBudget", limits), /overlap/);
    save(admin, "budgetControl", { enabled: true });
    const doc = {
      supplier: "Gasket Co",
      requester: "Staff",
      category: "Parts",
      due: day(10),
      lines: [{ item: "Part", qty: 1, unit: "ea", price: 80 }],
    };
    const pr = (u, center, price) =>
      save(
        u,
        "document",
        { ...doc, center, lines: [{ ...doc.lines[0], price }] },
        null,
        { kind: "PR" },
      );
    assert.throws(() => pr(r, "", 5), /Assign/);
    assert.throws(() => pr(r, "FAB", 5), /cannot charge/);
    assert.throws(() => pr(r, "WH", 51), /Cost center/);
    const request = pr({ ...r, login: "fab.manager" }, "FAB", 80);
    const summary = () => budgetReport(store).balances[0];
    assert.equal(summary().free, 2000);
    const dropped = structuredClone(store);
    run(dropped, r, {
      type: "withdraw",
      id: request,
      data: { reason: "No longer needed" },
    });
    assert.equal(budgetReport(dropped).balances[0].free, 10000);
    assert.throws(() => pr(a, "WH", 21), /Department/);
    const transition = (u, id, status) =>
      save(u, "transition", {}, id, { status });
    transition(b, request, "Approved");
    const po = save(a, "document", doc, null, { kind: "PO", request });
    assert.equal(summary().reserved, 8000);
    transition(a, po, "Pending approval");
    transition(b, po, "Approved");
    transition(a, po, "Issued");
    assert.equal(summary().reserved, 0);
    assert.equal(summary().committed, 8000);
    const released = structuredClone(store);
    run(released, a, { type: "transition", id: po, status: "Cancelled" });
    assert.equal(budgetReport(released).balances[0].free, 10000);
    const credited = structuredClone(store);
    credited.quality = [{ po, status: "Credited", credit: { cents: 1750 } }];
    assert.equal(budgetReport(credited).balances[0].committed, 6250);
    assert.equal(budgetReport(credited).balances[0].free, 3750);
    save(
      f,
      "proposeBudget",
      { ...limits, allocations: { FAB: 70, WH: 50 } },
      id,
    );
    const revision = store.budgets[0].id;
    assert.throws(() => save(b, "approveBudget", review, revision), /below/);
    save(b, "rejectBudget", review, revision);
    save(w, "receive", { q0: 1 }, po);
    save(f, "invoice", {
      id: "BILL",
      po,
      amount: 80,
      due: day(15),
      invoiceDate: day(),
      lines: [{ qty: 1, price: 80 }],
    });
    save(
      f,
      "pay",
      { date: day(), amount: 80, reference: "Bill reference" },
      "BILL",
    );
    assert.equal(summary().paid, 8000);
    assert.equal(summary().committed, 0);
    assert.equal(summary().free, 2000);
    save(p, "inventory", { ...part, onHand: 0 });
    assert.match(store.inventory[0].summary.hold, /Assign/);
    save(f, "assignCenter", { center: "WH" }, part.id);
    assert.match(store.inventory[0].summary.hold, /exceed/);
    save(
      f,
      "proposeBudget",
      { ...limits, limit: 300, allocations: { FAB: 90, WH: 200 } },
      id,
    );
    save(b, "approveBudget", review, store.budgets[0].id);
    assert.equal(store.requests[0].center, "WH");
    assert.equal(summary().reserved, 16000);
    const planned = initial("demo");
    for (const x of planned.inventory) x.price = 2;
    const estimate = (mode) =>
      budgetReport(planned)
        .forecast.filter((e) => e.mode === mode)
        .reduce((n, e) => n + e.amount, 0);
    const base = estimate("base");
    assert.ok(base > 0);
    planned.scenario = { uplift: 25, delay: 1 };
    assert.equal(estimate("base"), base);
    assert.ok(estimate("scenario") > base);
    const need = budgetReport(planned).forecast.find((e) => e.mode === "base");
    planned.requests.push({
      id: "PR-T",
      status: "Requested",
      due: "2099-12-31",
      lines: [{ sku: need.sku, bin: "MAIN/GENERAL", qty: 1, price: 2 }],
    });
    assert.equal(estimate("base"), base);
    planned.requests.at(-1).due = need.due;
    assert.equal(estimate("base"), base - 200);
    console.log(
      "Department and center limits, funding approvals, commitments, payments and scenario forecasts passed",
    );
  }
  {
    const sourcing = initial("empty");
    const org = { name: "Buyer", id: 11, role: "Buyer" };
    const reviewer = { name: "Independent", id: 12, role: "Approver" };
    function sourceAction(type, id, data = {}, user = org, extra = {}) {
      const command = { type, id, data, ...extra };
      run(sourcing, user, command);
      return command.result;
    }
    const contractTerms = {
      name: "Castings",
      supplier: "Mill",
      value: 100,
      start: day(),
      due: day(45),
      notes: "Terms",
    };
    sourceAction("contract", null, contractTerms);
    const agreementRecord = sourcing.contracts[0],
      ct = agreementRecord.id;
    sourceAction("submitContract", ct);
    assert.throws(
      () => sourceAction("approveContract", ct, {}, { ...org, role: "Admin" }),
      /different person/,
    );
    approvesOwn(sourcing, org, { type: "approveContract", id: ct });
    sourceAction("rejectContract", ct, { reason: "Revise terms" }, reviewer);
    sourceAction("contract", ct, contractTerms);
    sourceAction("submitContract", ct);
    sourceAction("approveContract", ct, {}, reviewer);
    sourceAction("signContract", ct, { reason: "Signed #1" });
    const terms = {
      supplier: "Mill",
      category: "Parts",
      requester: "Buyer",
      due: day(10),
      lines: [{ item: "Part", qty: 2, unit: "ea", price: 40 }],
    };
    const reqId = sourceAction("document", null, terms, org, { kind: "PR" });
    const changeStatus = (id, status, user = org) =>
      sourceAction("transition", id, {}, user, { status });
    changeStatus(reqId, "Approved", reviewer);
    const requestForQuote = {
      suppliers: "Mill\nFoundry",
      scope: "Drawing A",
      deadline: day(2),
    };
    assert.throws(
      () => sourceAction("openRFQ", reqId, requestForQuote, w),
      /role/,
    );
    sourceAction("openRFQ", reqId, requestForQuote);
    const event = sourcing.requests[0].rfq;
    assert.throws(
      () =>
        sourceAction("document", null, terms, org, {
          kind: "PO",
          request: reqId,
        }),
      /Award/,
    );
    const offer = {
      supplier: "Mill",
      valid: day(20),
      lead: 3,
      freight: 4,
      terms: "Net 30",
      reference: "A",
      p0: 42,
    };
    assert.throws(
      () => sourceAction("bid", reqId, { ...offer, supplier: "Outside" }),
      /invited/,
    );
    sourceAction("bid", reqId, offer);
    const oldOffer = event.bids[0];
    assert.throws(() => sourceAction("closeRFQ", reqId), /Wait/);
    sourceAction("bid", reqId, { ...offer, p0: 40, reference: "A2" });
    const best = event.bids[0];
    assert.equal(oldOffer.replaced, best.id);
    sourceAction("bid", reqId, { ...offer, supplier: "Foundry" });
    sourceAction("closeRFQ", reqId);
    assert.throws(() => sourceAction("bid", reqId, offer), /closed/);
    const decision = {
      bid: best.id,
      due: day(8),
      contract: ct,
      reason: "Price",
    };
    assert.throws(
      () => sourceAction("awardRFQ", reqId, { ...decision, bid: oldOffer.id }),
      /valid/,
    );
    const awarded = sourceAction("awardRFQ", reqId, decision);
    assert.equal(sourcing.orders[0].status, "Draft");
    assert.equal(sourcing.orders[0].lines[1].price, 4);
    assert.throws(
      () => sourceAction("awardRFQ", reqId, decision),
      /unconverted/,
    );
    assert.throws(
      () => sourceAction("document", awarded, terms, org, { kind: "PO" }),
      /Cancel/,
    );
    changeStatus(awarded, "Pending approval");
    assert.equal(agreement(sourcing, agreementRecord).reserved, 8400);
    assert.throws(
      () =>
        sourceAction("document", null, { ...terms, contract: ct }, org, {
          kind: "PO",
        }),
      /ceiling/,
    );
    changeStatus(awarded, "Approved", reviewer);
    changeStatus(awarded, "Issued");
    assert.equal(agreement(sourcing, agreementRecord).used, 8400);
    sourceAction("contract", null, {
      ...contractTerms,
      renew: ct,
      start: day(46),
      due: day(90),
    });
    assert.equal(sourcing.contracts[0].renew, ct);
    changeStatus(awarded, "Cancelled");
    assert.equal(event.status, "Closed");
    assert.equal(agreement(sourcing, agreementRecord).remaining, 10000);
    sourceAction("terminateContract", ct, { reason: "Retired" });
    assert.throws(
      () =>
        sourceAction("document", null, { ...terms, contract: ct }, org, {
          kind: "PO",
        }),
      /cover/,
    );
    console.log(
      "Competitive bidding, award controls, contract reservations, renewal and termination passed",
    );
  }
  const ratings = initial("empty");
  const vendorName = "Supplier A";
  const mk = (id, status, due, received) => ({
    id,
    status,
    due,
    supplier: vendorName,
    lines: [{ sku: "A", unit: "ea", price: 6, qty: 4, received }],
  });
  ratings.inventory = [{ id: "A", price: 5, supplier: vendorName }];
  ratings.orders = [
    mk("1", "Received", day(), 4),
    mk("2", "Partial", day(-1), 2),
    mk("3", "Received", day(-2), 4),
    mk("4", "Received", day(-5), 4),
    mk("5", "Cancelled", day(-5), 0),
    mk("6", "Issued", day(1), 0),
  ];
  ratings.receipts = [
    { po: "1", date: day() },
    { po: "3", date: day(-4) },
    { po: "3", date: day(-1) },
  ];
  for (const o of ratings.orders.slice(0, 3)) benchmark(ratings, o);
  ratings.inventory[0].price = 9;
  const rate = () => scorecards(ratings)[0];
  assert.equal(rate().rate, 33.3);
  assert.equal(rate().unknown, 1);
  assert.equal(rate().missing, 1);
  assert.equal(rate().ppv, 1000);
  assert.equal(rate().risk, "Watch");
  const reviewRisk = {
    type: "supplierRisk",
    id: vendorName,
    data: { level: "High", due: day(), reason: "Capacity" },
  };
  assert.throws(() => apply(ratings, w, reviewRisk), /role/);
  apply(ratings, a, reviewRisk);
  assert.equal(rate().risk, "High");
  assert.equal(rate().reviewDue, true);
  apply(ratings, a, {
    ...reviewRisk,
    data: { level: "Reviewed", reason: "Resolved" },
  });
  assert.equal(rate().risk, "Watch");
  assert.equal(ratings.suppliers[0].riskHistory.length, 2);
  const service = {
    item: "Freight",
    unit: "trip",
    qty: 2,
    received: 1.5,
    price: 3.99,
  };
  const linked = {
    id: "PO-7",
    request: "PR-7",
    supplier: vendorName,
    status: "Partial",
    due: day(),
    lines: [service],
  };
  ratings.requests.push({
    id: "PR-7",
    link: "PO-7",
    status: "Converted",
    lines: [{ ...service, price: 4 }],
  });
  ratings.orders.push(linked);
  benchmark(ratings, linked);
  assert.equal(service.benchmark.source, "PR-7");
  assert.equal(rate().ppv, 998);
  ratings.requests[0].lines.push({ ...service, price: 8 });
  benchmark(ratings, linked);
  assert.equal(service.benchmark, undefined);
  assert.equal(rate().ppv, 1000);
  console.log(
    "Partial and missing receipts, on-time rates, frozen price variances and supplier reviews passed",
  );
  const priced = initial("empty");
  run(priced, p, { ...config, data: { ...part, auto: false, onHand: 10 } });
  const pricedItem = priced.inventory[0];
  const priceOpening = {
    type: "openingCost",
    id: pricedItem.id,
    data: { price: "5.00", reason: "Opening sheet" },
  };
  assert.throws(() => run(priced, w, priceOpening), /role/);
  run(priced, f, priceOpening);
  assert.throws(() => run(priced, f, priceOpening), /only/);
  assert.equal(pricedItem.cost.fifo, 5000);
  run(priced, p, {
    ...config,
    id: pricedItem.id,
    data: { ...part, price: 9, auto: false },
  });
  assert.equal(pricedItem.cost.average, 5000);
  const adjustValue = (kind, qty) =>
    run(priced, w, {
      type: "movement",
      id: pricedItem.id,
      data: { kind, qty, reason: "Test" },
    });
  adjustValue("Add", 10);
  adjustValue("Issue", 5);
  assert.equal(pricedItem.cost.average, 10500);
  assert.equal(pricedItem.cost.fifo, 11500);
  adjustValue("Count", 12);
  assert.equal(pricedItem.cost.average, 10500);
  run(priced, b, {
    type: "approveCount",
    id: priced.counts[0].id,
    data: { reason: "Confirmed" },
  });
  assert.equal(pricedItem.cost.average, 8400);
  assert.equal(pricedItem.cost.fifo, 10000);
  adjustValue("Issue", 12);
  assert.equal(pricedItem.cost.average, 0);
  assert.equal(pricedItem.cost.fifo, 0);
  assert.deepEqual(pricedItem.cost.layers, []);
  for (const key of ["fifo", "average"])
    assert.equal(
      priced.movements.reduce((s, m) => s + (m.cost?.[key] || 0), 0),
      0,
    );
  console.log(
    "Opening costs, average, FIFO, adjustment approval and full depletion passed",
  );
  const tracked = initial("empty");
  const batch = {
    ...part,
    onHand: 0,
    auto: false,
    tracking: "Lot",
    rotation: "FEFO",
  };
  run(tracked, p, { type: "inventory", data: batch });
  const x = tracked.inventory[0];
  const postTrace = (kind, qty, extra = {}) =>
    run(tracked, w, {
      type: "movement",
      id: x.id,
      data: { kind, qty, reason: "test", ...extra },
    });
  postTrace("Add", 4, { lot: "A", expiry: day(50) });
  postTrace("Add", 3, { lot: "B", expiry: day(10) });
  postTrace("Add", 2, { lot: "C", expiry: day(-1) });
  assert.equal(x.expiring, 3);
  assert.equal(x.expired, 2);
  assert.equal(x.available, 7);
  assert.throws(() => postTrace("Issue", 1, { trace: x.lots[0].id }), /FEFO/);
  assert.throws(() => postTrace("Issue", 8), /Insufficient/);
  postTrace("Issue", 4, { job: "BUILD-1" });
  assert.deepEqual(
    x.lots.map((l) => l.bins["MAIN/GENERAL"]),
    [3, 0, 2],
  );
  assert.equal(tracked.movements.filter((m) => m.job === "BUILD-1").length, 2);
  run(tracked, p, {
    type: "inventory",
    id: x.id,
    data: { ...batch, rotation: "FIFO" },
  });
  postTrace("Add", 2, { lot: "D", expiry: day(1) });
  postTrace("Issue", 1);
  assert.equal(tracked.movements[0].lot, "A");
  postTrace("Dispose", 2, { trace: x.lots[2].id });
  assert.equal(x.expired, 0);
  run(tracked, p, {
    type: "inventory",
    data: { ...batch, id: "OUT", tracking: "Lot + serial" },
  });
  const y = tracked.inventory[1];
  const serialized = structuredClone(tracked);
  const serialItem = serialized.inventory[1];
  receiveUnits(
    serialized,
    serialItem,
    3,
    "MAIN/GENERAL",
    { lot: "L1", serials: "A1,A2,A3" },
    w,
    { kind: "PO", po: "PO-1", receipt: "GR-1", unitCents: 500, landed: 101 },
    "Purchase receipt",
  );
  assert.equal(serialItem.cost.average, 1601);
  assert.equal(serialItem.cost.fifo, 1601);
  assert.equal(
    serialized.movements.slice(0, 3).reduce((s, m) => s + m.landed, 0),
    101,
  );
  for (const invalid of ["-1", "0.001", Infinity, "abc"])
    assert.throws(() => cents(invalid), /nonnegative/);
  assert.throws(
    () =>
      run(
        serialized,
        { role: "Admin" },
        { type: "settings", data: { currency: "EUR", company: "Test" } },
      ),
    /relabel/,
  );
  const produced = {
    type: "movement",
    id: "OUT",
    data: {
      kind: "Add",
      reason: "Build",
      job: "BUILD-1",
      qty: 2,
      lot: "FIN",
      serials: "S1,S2",
    },
  };
  run(tracked, w, produced);
  assert.throws(() => run(tracked, w, produced), /already used/);
  assert.throws(
    () =>
      run(tracked, w, {
        ...produced,
        data: { ...produced.data, serials: "S3" },
      }),
    /one unique/,
  );
  const recall = {
    type: "traceHold",
    id: "OUT",
    trace: y.lots[1].id,
    reason: "Supplier recall",
    hold: true,
  };
  run(tracked, p, recall);
  assert.equal(y.available, 0);
  assert.equal(y.blocked, 2);
  run(tracked, p, { ...recall, hold: false });
  assert.equal(y.available, 2);
  run(tracked, p, {
    type: "warehouse",
    data: { code: "NORTH", name: "North" },
  });
  run(tracked, w, {
    type: "transfer",
    id: "OUT",
    data: {
      from: "MAIN/GENERAL",
      to: "NORTH/GENERAL",
      qty: 1,
      trace: y.lots[1].id,
      reason: "Dispatch",
    },
  });
  assert.equal(y.lots[1].bins["NORTH/GENERAL"], 1);
  assert.equal(y.lots[1].job, "BUILD-1");
  assert.ok(lineage(tracked, y.lots[1].id).components.has(x.lots[1].id));
  assert.ok(lineage(tracked, x.lots[1].id).products.has(y.lots[0].id));
  assert.equal(tracked.movements[0].trace, y.lots[1].id);
  const audit = structuredClone(tracked);
  const auditRun = (type, data = {}, user = w) =>
    run(audit, user, { type, id: audit.counts?.[0]?.id, data });
  auditRun("startCount", { kind: "Physical audit" });
  const full = audit.counts[0];
  const quantities = full.lines.map((l) => l.expected);
  const serial = full.lines.findIndex((l) => l.serial === "S2");
  assert.equal(full.lines[serial].bin, "NORTH/GENERAL");
  const submit = () =>
    auditRun("submitCount", { values: quantities, reason: "Missing serial" });
  quantities[serial] = 2;
  assert.throws(submit, /Serial/);
  quantities[serial] = 0;
  submit();
  assert.equal(full.lines[serial].cents, -400);
  assert.equal(audit.inventory[1].onHand, 2);
  auditRun("approveCount", { reason: "Rechecked" }, b);
  assert.equal(audit.inventory[1].onHand, 1);
  assert.equal(audit.inventory[1].lots[1].status, "Depleted");
  assert.equal(audit.movements[0].serial, "S2");
  const startCycle = () =>
    auditRun("startCount", {
      kind: "Cycle count",
      sku: x.id,
      location: "MAIN/GENERAL",
      interval: 30,
    });
  startCycle();
  const cycle = audit.counts[0];
  const values = cycle.lines.map((l) => l.expected);
  auditRun("saveCount", { values: values.map(() => null) });
  auditRun("submitCount", { values, reason: "Matched" });
  assert.equal(cycle.next, day(30));
  assert.equal(cycle.status, "Matched");
  startCycle();
  values[0]++;
  auditRun("submitCount", { values, reason: "Found extra" });
  run(audit, w, {
    type: "movement",
    id: x.id,
    data: { kind: "Issue", qty: 1, reason: "Build" },
  });
  const priorCount = audit.inventory[0].onHand;
  assert.throws(
    () => auditRun("approveCount", { reason: "Reviewed" }, b),
    /changed/,
  );
  auditRun("rejectCount", { reason: "Recount" }, b);
  assert.equal(audit.inventory[0].onHand, priorCount);
  startCycle();
  auditRun("cancelCount", { reason: "Shift end" });
  assert.equal(audit.counts[0].status, "Cancelled");
  console.log(
    "Physical audits, serial losses, cycles, stale adjustments and rejections passed",
  );
  const forecastCase = initial("demo").plan;
  const material = forecastCase.materials[0];
  material.stock = 500;
  material.layers = [{ qty: 500, expiry: forecastCase.start }];
  const buckets = calculate(forecastCase).materials[0].buckets;
  assert.equal(buckets[1].expired, 500 - buckets[0].demand);
  assert.equal(buckets[2].expired, 0);
  console.log(
    "FEFO, FIFO, expiration, serial uniqueness, lot holds and trace references passed",
  );
  const facilities = initial("demo");
  const itemAt = facilities.inventory[0];
  const original = itemAt.onHand;
  const west = {
    type: "warehouse",
    data: { code: "WEST", name: "Western depot" },
  };
  const holdBin = {
    type: "bin",
    data: { site: "WEST", code: "QA", available: false },
  };
  const transfer = (from, to, qty) => ({
    type: "transfer",
    id: itemAt.id,
    data: { from, to, qty, reason: "Relocation" },
  });
  const main = "MAIN/GENERAL",
    westBin = "WEST/GENERAL",
    qa = "WEST/QA";
  assert.throws(
    () => run(facilities, w, west),
    (e) => e.status === 403,
  );
  run(facilities, p, west);
  run(facilities, p, holdBin);
  assert.throws(() => run(facilities, p, holdBin), /unique bin/);
  assert.throws(
    () => run(facilities, p, transfer(main, qa, 1)),
    (e) => e.status === 403,
  );
  run(facilities, w, transfer(main, westBin, 20));
  assert.equal(itemAt.onHand, original);
  assert.equal(facilities.sync.plan.materials[0].stock, original);
  assert.equal(
    facilities.movements[0].reference,
    facilities.movements[1].reference,
  );
  const priorMoves = facilities.movements.length;
  assert.throws(
    () => run(facilities, w, transfer(westBin, main, 21)),
    /Insufficient/,
  );
  assert.throws(() => run(facilities, w, transfer(main, main, 1)), /different/);
  assert.throws(
    () => run(facilities, w, transfer(main, "WEST/NONE", 1)),
    /Unknown/,
  );
  assert.equal(facilities.movements.length, priorMoves);
  run(facilities, w, transfer(westBin, qa, 5));
  assert.equal(facilities.sync.plan.materials[0].stock, original - 5);
  run(facilities, w, {
    type: "movement",
    id: itemAt.id,
    data: { bin: westBin, kind: "Count", qty: 12, reason: "Cycle count" },
  });
  const adjustment = facilities.counts[0];
  assert.equal(itemAt.onHand, original);
  assert.equal(facilities.sync.plan.materials[0].stock, original - 5);
  const approve = {
    type: "approveCount",
    id: adjustment.id,
    data: { reason: "Verified" },
  };
  assert.throws(
    () => run(facilities, { ...w, role: "Admin" }, approve),
    /different person/,
  );
  assert.throws(() => run(facilities, p, approve), /role/);
  run(facilities, b, approve);
  assert.throws(() => run(facilities, b, approve), /no longer/);
  assert.equal(facilities.movements[0].reference, adjustment.id);
  assert.equal(itemAt.onHand, original - 3);
  assert.equal(itemAt.balances[main], original - 20);
  run(facilities, p, {
    type: "inventory",
    id: itemAt.id,
    data: { ...itemAt, site: "WEST", defaultBin: westBin },
  });
  assert.equal(facilities.sync.plan.materials[0].stock, 12);
  assert.equal(itemAt.held, 5);
  assert.equal(itemAt.elsewhere, original - 20);
  run(facilities, w, transfer(qa, westBin, 5));
  assert.equal(facilities.sync.plan.materials[0].stock, 17);
  const pooled = initial("empty");
  run(pooled, p, west);
  run(pooled, p, { ...config, data: { ...part, onHand: 50, site: "MAIN" } });
  const relocation = transfer(main, westBin, 50);
  relocation.id = part.id;
  assert.equal(run(pooled, w, relocation).length, 0);
  assert.equal(pooled.inventory[0].cost.fifo, 20000);
  assert.equal(pooled.inventory[0].cost.layers.length, 1);
  assert.equal(pooled.inventory[0].summary.hold, "Transfer available");
  run(pooled, w, {
    type: "movement",
    id: part.id,
    data: { kind: "Issue", bin: westBin, qty: 50, reason: "Dispatch" },
  });
  assert.equal(pooled.requests[0].lines[0].bin, main);
  const migration = initial("demo");
  delete migration.warehouses;
  delete migration.inventory[0].cost;
  migration.inventory[0].price = 3;
  for (const x of migration.inventory) {
    delete x.balances;
    delete x.defaultBin;
    delete x.site;
  }
  reconcile(migration);
  reconcile(migration);
  assert.equal(migration.inventory[0].cost.average, original * 300);
  assert.equal(migration.inventory[0].cost.layers.length, 1);
  assert.deepEqual(migration.inventory[0].balances, { [main]: original });
  console.log(
    "Warehouse migration, hold bins, transfers, location counts and scoped planning passed",
  );
  assert.throws(
    () => run(independent, w, config),
    (e) => e.status === 403,
  );
  assert.equal(run(independent, p, config).length, 0);
  const issue = {
    type: "movement",
    id: part.id,
    data: { kind: "Issue", qty: 1, reason: "Assembly" },
  };
  assert.throws(
    () => run(independent, p, issue),
    (e) => e.status === 403,
  );
  assert.equal(run(independent, w, issue).length, 1);
  const generated = independent.requests[0];
  assert.equal(generated.status, "Requested");
  assert.equal(generated.lines[0].qty, 30);
  assert.equal(run(independent, w, issue).length, 0);
  assert.equal(independent.requests.length, 1);
  assert.throws(
    () => run(independent, w, { ...issue, data: { ...issue.data, qty: 10 } }),
    /Insufficient/,
  );
  run(independent, b, {
    type: "transition",
    id: generated.id,
    status: "Rejected",
  });
  assert.equal(independent.inventory[0].auto, false);
  assert.equal(independent.requests.length, 1);
  const buyerAdmin = { id: 99, role: "Admin", name: "Morgan" };
  run(independent, buyerAdmin, {
    type: "policy",
    data: { second: 100, maximum: 110 },
  });
  run(independent, p, { ...config, id: part.id });
  assert.equal(independent.inventory[0].summary.hold, "Over order limit");
  assert.equal(independent.requests.length, 1);
  run(independent, buyerAdmin, {
    type: "policy",
    data: { second: 100, maximum: 120 },
  });
  assert.equal(independent.requests[0].requiredReviews, 2);
  assert.equal(independent.requests.length, 2);
  const mixed = initial("demo");
  const tracks = mixed.inventory.slice(0, 2);
  run(mixed, p, {
    type: "inventory",
    id: tracks[0].id,
    data: { ...tracks[0], tracking: "Lot" },
  });
  run(mixed, w, {
    type: "movement",
    id: tracks[0].id,
    data: {
      kind: "Identify",
      lot: "INITIAL",
      qty: tracks[0].onHand,
      reason: "Initialize",
    },
  });
  const before = tracks.map((x) => x.onHand);
  const draft = {
    type: "document",
    kind: "PO",
    data: {
      supplier: "Test vendor",
      category: "Materials",
      requester: "Dock",
      due: mixed.plan.start,
      lines: tracks.map((x) => ({
        sku: x.id,
        item: x.name,
        qty: 8,
        unit: x.unit,
        price: 2,
      })),
    },
  };
  run(mixed, a, draft);
  for (const [actor, status] of [
    [a, "Pending approval"],
    [b, "Approved"],
    [a, "Issued"],
  ])
    run(mixed, actor, { type: "transition", id: draft.result, status });
  {
    const portal = structuredClone(mixed),
      id = draft.result;
    const vendor = {
      id: 40,
      role: "Supplier",
      supplier: "Test vendor",
      name: "Shipping",
    };
    const command = (type, data, actor = vendor) =>
      run(portal, actor, { type, id, data });
    const order = portal.orders.find((o) => o.id === id);
    portal.plan.start = day(-((new Date(day()).getUTCDay() + 6) % 7));
    const view = supplierView(portal, vendor.supplier);
    assert.deepEqual(
      view.orders.map((o) => o.id),
      [id],
    );
    assert.equal(view.orders[0].lines[0].bin, undefined);
    assert.throws(
      () =>
        command(
          "portalMessage",
          { body: "Hello" },
          { ...vendor, supplier: "Other" },
        ),
      /unavailable/,
    );
    assert.throws(() => command("receive", { q0: 1, q1: 0 }), /denied/);
    order.portal.messages[0].time = "2020-01-01";
    assert.equal(reminders(portal), 1);
    assert.equal(reminders(portal), 0);
    command("acknowledge", {
      status: "Change requested",
      date: day(8),
      reason: "Lead time",
    });
    assert.throws(() => command("reviewAck", { accept: true }), /denied/);
    command("reviewAck", { accept: true }, a);
    assert.equal(portal.sync.included[0].date, day(8));
    const shipment = {
      carrier: "Courier",
      tracking: "SHIP1",
      eta: day(2),
      q0: 3,
      q1: 0,
    };
    command("dispatch", shipment);
    assert.deepEqual(
      portal.sync.included.map((l) => l.qty),
      [3, 5, 8],
    );
    assert.equal(
      supplierSummary(portal).find((o) => o.po === id).shipments[0].eta,
      day(2),
    );
    assert.equal(portal.inventory[0].onHand, before[0]);
    assert.throws(
      () => command("dispatch", { ...shipment, q0: 6, tracking: "SHIP2" }),
      /quantities/,
    );
    command("receive", { asn: "ASN-1", q0: 1, q1: 0, lot0: "SPLIT" }, w);
    assert.deepEqual(
      portal.sync.included.map((l) => l.qty),
      [2, 5, 8],
    );
    assert.throws(
      () => command("withdrawASN", { asn: "ASN-1", reason: "Test" }),
      /received/,
    );
    const invoice = {
      id: "VBILL",
      invoiceDate: day(),
      due: day(15),
      amount: 32,
      qty0: 8,
      qty1: 8,
      price0: 2,
      price1: 2,
    };
    command("submitBill", invoice);
    assert.ok(!portal.invoices.some((i) => i.po === id));
    assert.throws(() => command("reviewBill", { accept: true }, a), /denied/);
    command("reviewBill", { reason: "Correct invoice number" }, f);
    command("submitBill", { ...invoice, id: "VBILL2" });
    command("reviewBill", { accept: true }, f);
    assert.equal(portal.invoices[0].id, "VBILL2");
    assert.equal(match(portal, portal.invoices[0]), false);
    const sql = new DatabaseSync(":memory:");
    sql.exec(
      "CREATE TABLE users(role,supplier,active); INSERT INTO users VALUES('Supplier','Test vendor',1)",
    );
    const keys = [];
    const queue = supplierNotifications(
      sql,
      {
        SUPPLIER_WEBHOOK_URL: "https://example.invalid/",
        SUPPLIER_WEBHOOK_TOKEN: "test",
      },
      async (url, req) => {
        keys.push(req.headers["Idempotency-Key"]);
        assert.equal(JSON.parse(req.body).order, id);
        return { ok: keys.length > 1 };
      },
    );
    const save = queue.watch(portal);
    command("portalMessage", { body: "Thanks" }, a);
    save();
    await queue.flush();
    assert.equal(queue.status().pending, 1);
    sql.exec("UPDATE supplier_events SET due=0");
    await queue.flush();
    assert.equal(queue.status().pending, 0);
    assert.equal(keys[0], keys[1]);
    sql.close();
    console.log(
      "Supplier isolation, responses, split shipment planning, invoice review and notification retries passed",
    );
  }
  const qaDb = structuredClone(mixed),
    inspector = { id: 99, name: "Inspector", role: "Quality" };
  const serialQA = structuredClone(mixed);
  const serialSKU = serialQA.inventory[1];
  run(serialQA, p, {
    type: "inventory",
    id: serialSKU.id,
    data: { ...serialSKU, tracking: "Serial" },
  });
  run(serialQA, w, {
    type: "receive",
    id: draft.result,
    data: {
      q0: 0,
      q1: 2,
      inspect1: "Inspect",
      serials1: "QC-A,QC-B",
      landed1: "0.01",
    },
  });
  assert.equal(serialQA.quality.length, 2);
  for (const row of serialQA.quality) {
    run(serialQA, inspector, {
      type: "inspect",
      id: row.id,
      data: {
        accepted: row.serial === "QC-A" ? 1 : 0,
        findings: "Serial inspection",
      },
    });
  }
  assert.equal(serialSKU.available, 1);
  assert.equal(serialSKU.held, 1);
  assert.equal(serialSKU.lots.find((l) => l.serial === "QC-A").bins[main], 1);
  assert.equal(
    serialSKU.lots.find((l) => l.serial === "QC-B").bins[
      serialQA.quality[0].path
    ],
    1,
  );
  const checkedItem = qaDb.inventory[0];
  run(qaDb, p, {
    type: "inventory",
    id: checkedItem.id,
    data: { ...checkedItem, inspection: true },
  });
  run(qaDb, w, {
    type: "receive",
    id: draft.result,
    data: { q0: 8, q1: 8, inspect0: "Direct", lot0: "INSPECT" },
  });
  const qc = qaDb.quality[0],
    po = qaDb.orders.find((o) => o.id === qc.po);
  const qcRun = (actor, type, data = { reference: "123" }) =>
    run(qaDb, actor, { type, id: qc.id, data });
  assert.equal(checkedItem.available, before[0]);
  assert.equal(qaDb.sync.plan.materials[0].stock, before[0]);
  assert.equal(checkedItem.held, 8);
  assert.equal(match(qaDb, { po: qc.po, amount: 32 }), false);
  assert.throws(
    () =>
      run(structuredClone(qaDb), w, {
        type: "transfer",
        id: qc.sku,
        data: {
          from: qc.path,
          to: main,
          qty: 1,
          trace: qc.trace,
          reason: "Move",
        },
      }),
    /quarantined/,
  );
  assert.throws(
    () => qcRun(w, "inspect", { accepted: 8, findings: "OK" }),
    /role/,
  );
  assert.throws(
    () => qcRun(inspector, "inspect", { accepted: 9, findings: "OK" }),
    /quantity/,
  );
  const priorValue = checkedItem.cost.fifo;
  qcRun(inspector, "inspect", { accepted: 5, findings: "Three damaged" });
  assert.equal(checkedItem.cost.fifo, priorValue);
  assert.equal(checkedItem.held, 3);
  assert.equal(qaDb.sync.plan.materials[0].stock, before[0] + 5);
  assert.equal(
    scorecards(qaDb).find((s) => s.name === qc.supplier).corrective,
    1,
  );
  assert.throws(() => qcRun(w, "shipReturn"), /advanced/);
  qcRun(a, "authorizeReturn");
  qcRun(w, "shipReturn");
  assert.throws(() => qcRun(w, "shipReturn"), /advanced/);
  assert.equal(checkedItem.onHand, before[0] + 5);
  assert.equal(checkedItem.lots.at(-1).bins[qc.path], 0);
  assert.equal(checkedItem.lots.at(-1).bins[main], 5);
  assert.equal(qaDb.movements[0].reference, qc.rtv);
  assert.equal(payable(qaDb, po).hold, true);
  qcRun(f, "vendorCredit");
  assert.equal(
    match(qaDb, {
      po: qc.po,
      amount: 26,
      supplier: po.supplier,
      lines: po.lines,
    }),
    true,
  );
  assert.equal(match(qaDb, { po: qc.po, amount: 32 }), false);
  qcRun(a, "supplierResponse", { cause: "Packaging", action: "Change liner" });
  qcRun(inspector, "verifyResponse", { evidence: "Audit passed" });
  assert.equal(
    scorecards(qaDb).find((s) => s.name === qc.supplier).corrective,
    0,
  );
  console.log(
    "Quarantine, partial acceptance, protected bins, returns, credits and corrective actions passed",
  );
  run(mixed, w, {
    type: "receive",
    id: draft.result,
    data: {
      q0: 2,
      q1: 5,
      lot0: "INBOUND",
      landed0: "2.01",
      duty0: "0.75",
      other0: "0.25",
      landed1: "1.50",
    },
  });
  assert.equal(mixed.journals.at(-1).charges[0].duty, 75);
  assert.deepEqual(
    mixed.journals.at(-1).lines.map((l) => l.value),
    [451, -451],
  );
  assert.equal(tracks[0].cost.layers.at(-1).value, 701);
  assert.equal(tracks[1].cost.layers.at(-1).value, 1150);
  assert.equal(tracks[0].lots[1].source.receipt, mixed.receipts[0].id);
  assert.equal(tracks[0].lots[1].source.po, draft.result);
  assert.deepEqual(
    tracks.map((x) => x.onHand),
    [before[0] + 2, before[1] + 5],
  );
  assert.deepEqual(
    mixed.sync.included.map((l) => l.qty),
    [6, 3],
  );
  assert.deepEqual(mixed.sync.plan.purchasingOrders, [draft.result]);
  run(mixed, p, west);
  run(mixed, p, holdBin);
  run(mixed, w, {
    type: "receive",
    id: draft.result,
    data: { q0: 3, q1: 0, bin0: qa, lot0: "QA-BATCH" },
  });
  assert.equal(tracks[0].balances[qa], 3);
  assert.equal(tracks[0].summary.byBin[main], 3);
  assert.equal(mixed.sync.plan.materials[0].stock, before[0] + 2);
  assert.equal(mixed.sync.included[0].qty, 3);
  console.log(
    "Inventory, automatic requests, mixed receipts and order limits passed",
  );
  const planned = initial("demo"),
    m = planned.inventory[0];
  const forecast = m.summary.qty;
  assert.ok(forecast > 0);
  run(planned, p, { type: "scenario", delay: 2, uplift: 50 });
  assert.equal(m.summary.qty, forecast);
  run(planned, w, { ...issue, id: m.id });
  const balance = m.onHand;
  run(planned, p, { type: "plan", plan: structuredClone(planned.plan) });
  assert.equal(planned.sync.plan.materials[0].stock, balance);
  assert.equal(
    run(planned, p, {
      type: "inventory",
      id: m.id,
      data: { ...m, price: 2, auto: true },
    }).length,
    1,
  );
  assert.equal(
    run(planned, p, { type: "plan", plan: structuredClone(planned.plan) })
      .length,
    0,
  );
  assert.equal(planned.requests.filter((q) => q.automatic).length, 1);
  assert.equal(planned.sync.plan.materials[0].stock, balance);
  const action = db.demand[0];
  const cmd = (u, type, data = {}) => {
    const c = { type, ...data };
    apply(db, u, c);
    reconcile(db);
    return c.result;
  };
  const data = {
    supplier: action.supplier,
    category: "Test",
    requester: "User",
    due: action.date,
    lines: [{ item: action.name, qty: action.proposed, unit: "ea", price: 3 }],
  };
  const request = cmd(r, "document", {
    kind: "PR",
    data,
    demand: demandKey(action),
  });
  const transition = (u, id, status) => cmd(u, "transition", { id, status });
  assert.throws(() => transition(a, request, "Approved"));
  transition(b, request, "Rejected");
  cmd(r, "document", { id: request, kind: "PR", data });
  transition(b, request, "Approved");
  assert.throws(() => cmd(r, "document", { kind: "PO", data }));
  const make = () => cmd(a, "document", { kind: "PO", data, request });
  const id = make();
  assert.throws(() => transition(a, id, "Issued"));
  transition(a, id, "Pending approval");
  assert.throws(() => transition({ ...a, role: "Admin" }, id, "Approved"));
  transition(b, id, "Approved");
  transition(a, id, "Issued");
  assert.equal(db.sync.included.length, 1);
  const snapshot = structuredClone(db.sync);
  reconcile(db);
  assert.deepEqual(db.sync, snapshot);
  assert.throws(() => cmd(a, "receive", { id, data: { q0: 1 } }));
  const bill = cmd(f, "invoice", {
    data: {
      id: "SAMPLE",
      amount: action.proposed * 3,
      po: id,
      invoiceDate: day(),
      lines: [{ qty: action.proposed, price: 3 }],
      due: day(30),
    },
  });
  assert.throws(() => cmd(f, "pay", { id: "SAMPLE" }));
  cmd(w, "receive", { id, data: { q0: 1 } });
  const item = db.inventory.find((x) => x.id === action.id);
  assert.equal(
    item.onHand,
    db.plan.materials.find((x) => x.id === action.id).stock + 1,
  );
  assert.equal(item.summary.incoming, action.proposed - 1);
  assert.equal(db.sync.included[0].qty, action.proposed - 1);
  cmd(w, "receive", { id, data: { q0: action.proposed - 1 } });
  assert.equal(db.sync.included[0].qty, 0);
  assert.equal(item.summary.incoming, 0);
  assert.equal(db.movements.filter((m) => m.reference === id).length, 2);
  const old = structuredClone(db);
  delete old.inventory;
  delete old.movements;
  for (const doc of [...old.requests, ...old.orders])
    for (const line of doc.lines) delete line.sku;
  reconcile(old);
  reconcile(old);
  assert.equal(
    old.inventory.find((x) => x.id === action.id).onHand,
    item.onHand,
  );
  cmd(f, "pay", {
    id: "SAMPLE",
    data: {
      date: day(),
      amount: action.proposed * 3,
      reference: "Sample payment",
    },
  });
  assert.equal(db.invoices[0].status, "Paid");
  {
  const billing = initial("empty");
  const billingAct = (u, type, rest = {}) => {
    const c = { type, ...rest };
    apply(billing, u, c);
    return c.result;
  };
  const po = billingAct(a, "document", {
    kind: "PO",
    data: { ...data, lines: [{ item: "Bolt", unit: "ea", qty: 10, price: 5 }] },
  });
  for (const [u, status] of [
    [a, "Pending approval"],
    [b, "Approved"],
    [a, "Issued"],
  ])
    billingAct(u, "transition", { id: po, status });
  const invoice = (number, amount, extras, edit) =>
    billingAct(f, "invoice", {
      id: edit,
      data: { id: number, amount, extras, po, due: action.date },
    });
  const pay = (number) => billingAct(f, "pay", { id: number });
  invoice("I-1", 40, 8);
  assert.throws(() => pay("I-1"), /Receive/);
  billingAct(w, "receive", { id: po, data: { q0: 8 } });
  invoice("I-2", 10, 0);
  assert.throws(() => pay("I-2"), /Receive/);
  assert.throws(() => invoice("I-3", 1, 0), /every item/);
  assert.throws(() => invoice("I-2", 0, 5), /already recorded/);
  assert.throws(() => invoice("I-3", 0, 0), /above zero/);
  assert.throws(() => invoice("I-3", 0, 1.234), /two decimal/);
  invoice("I-3", 0, 5);
  pay("I-3");
  pay("I-1");
  assert.throws(() => invoice("I-1", 1, 0, "I-1"), /Check the invoice/);
  billingAct(w, "receive", { id: po, data: { q0: 2 } });
  invoice("I-2", 10.01, 0, "I-2");
  assert.throws(() => pay("I-2"), /Receive/);
  invoice("I-2", 10, 0, "I-2");
  pay("I-2");
  assert.ok(billing.invoices.every((i) => i.status === "Paid"));
  console.log("Partial, separate and extra charge invoices passed");
  cmd(p, "scenario", { uplift: 10, delay: 1 });
  const admin = { id: 7, role: "Admin", name: "Taylor" };
  const policy = (second, maximum) =>
    cmd(admin, "policy", { data: { second, maximum } });
  assert.throws(() => policy(-1, null));
  policy(100, 500);
  const create = (price, kind = "PO") =>
    cmd(a, "document", {
      kind,
      data: { ...data, lines: [{ item: "Test", unit: "ea", qty: 1, price }] },
    });
  const high = create(500.01);
  assert.throws(() => transition(a, high, "Pending approval"), /exceeds/);
  const edge = create(500);
  transition(a, edge, "Pending approval");
  transition(b, edge, "Approved");
  assert.equal(db.orders[0].status, "Pending approval");
  assert.throws(() => transition(b, edge, "Approved"), /different reviewer/);
  assert.throws(() => transition(a, edge, "Issued"));
  transition(admin, edge, "Approved");
  policy(null, 499);
  assert.throws(() => transition(a, edge, "Issued"), /exceeds/);
  transition(a, edge, "Draft");
  assert.deepEqual(db.orders[0].reviews, []);
  policy(100, 500);
  const at = create(100, "PR");
  policy(null, null);
  transition(b, at, "Approved");
  assert.equal(db.requests[0].status, "Requested");
  transition(admin, at, "Rejected");
  assert.equal(db.requests[0].status, "Rejected");
  policy(100, 500);
  const low = create(99.99, "PR");
  transition(b, low, "Approved");
  assert.equal(db.requests[0].status, "Approved");
  for (const type of [
    "inventory",
    "bin",
    "warehouse",
    "transfer",
    "traceHold",
    "startCount",
    "saveCount",
    "cancelCount",
    "submitCount",
    "approveCount",
    "rejectCount",
    "movement",
    "policy",
    "settings",
    "scenario",
    "document",
    "transition",
    "pay",
    "plan",
    "decision",
    "contract",
    "vendor",
    "receive",
    "closeShort",
    "reopen",
    "withdraw",
    "undoReceipt",
    "quote",
    "invoice",
    "csv",
  ])
    assert.throws(
      () => cmd({ role: "Viewer" }, type, { id, status: "Issued" }),
      (e) => e.status === 403,
    );
  policy(null, null);
  }
  const recovery = initial("demo");
  const act = (u, type, rest = {}) => {
    const c = { type, ...rest };
    apply(recovery, u, c);
    reconcile(recovery);
    return c.result;
  };
  const move = (u, id, status) => act(u, "transition", { id, status });
  const need = recovery.demand.find((d) => d.proposed > 1);
  const wanted = {
    ...data,
    supplier: need.supplier,
    due: need.date,
    lines: [{ item: need.name, qty: need.proposed, unit: "ea", price: 3 }],
  };
  const ask = act(r, "document", {
    kind: "PR",
    data: wanted,
    demand: demandKey(need),
  });
  move(b, ask, "Approved");
  const orderIt = () =>
    act(a, "document", { kind: "PO", data: wanted, request: ask });
  const dropped = orderIt();
  assert.throws(() => act(a, "reopen", { id: ask }), /cancelled order/);
  move(a, dropped, "Cancelled");
  assert.throws(orderIt, /approved/);
  act(a, "reopen", { id: ask });
  assert.equal(recovery.requests[0].status, "Approved");
  assert.throws(() => act(a, "reopen", { id: ask }), /cancelled order/);
  const short = orderIt();
  move(a, short, "Pending approval");
  move(b, short, "Approved");
  move(a, short, "Issued");
  const close = (u, reason = "Discontinued") =>
    act(u, "closeShort", { id: short, data: { reason } });
  assert.throws(() => close(a), /partly received/);
  act(w, "receive", { id: short, data: { q0: 1 } });
  assert.throws(
    () => close(w),
    (e) => e.status === 403,
  );
  assert.throws(() => close(a, " "));
  const linkedDemand = () => recovery.demand.filter((d) => d.link === ask);
  assert.equal(linkedDemand().length, 1);
  close(a);
  const closed = recovery.orders[0];
  assert.equal(closed.status, "Received");
  assert.equal(closed.lines[0].qty, 1);
  assert.equal(closed.lines[0].ordered, need.proposed);
  assert.equal(closed.closedShort.reason, "Discontinued");
  assert.equal(linkedDemand().length, 0);
  assert.equal(
    recovery.inventory.find((i) => i.id === need.id).summary.incoming,
    0,
  );
  act(f, "invoice", {
    data: { id: "SHORT", amount: 3, po: short, due: need.date },
  });
  act(f, "pay", { id: "SHORT" });
  assert.equal(recovery.invoices[0].status, "Paid");
  assert.throws(() => close(a), /partly received/);
  console.log("Short closing and cancelled order recovery passed");
  const undoing = initial("empty");
  const go = (u, type, rest = {}) => {
    const c = { type, ...rest };
    run(undoing, u, c);
    return c.result;
  };
  for (const [sku, tracking] of [
    ["PLAIN", "Quantity"],
    ["TRACED", "Lot + serial"],
  ])
    go(p, "inventory", {
      data: { ...part, id: sku, name: sku, tracking, onHand: 0, auto: false },
    });
  const goods = {
    ...data,
    supplier: "  supplier ",
    lines: ["PLAIN", "TRACED"].map((sku) => ({
      sku,
      item: sku,
      qty: 2,
      unit: "ea",
      price: 5,
    })),
  };
  const addVendor = (name) =>
    go(a, "vendor", {
      data: {
        name,
        category: "Parts",
        terms: "Net 30",
        email: "",
        contact: "",
        notes: "",
      },
    });
  addVendor("Supplier");
  const buy = go(a, "document", { kind: "PO", data: goods });
  assert.equal(undoing.orders[0].supplier, "Supplier");
  assert.equal(undoing.suppliers.length, 1);
  assert.throws(() => addVendor("SUPPLIER"), /already saved as Supplier/);
  for (const [u, status] of [
    [a, "Pending approval"],
    [b, "Approved"],
    [a, "Issued"],
  ])
    go(u, "transition", { id: buy, status });
  const bills = (number, amount) =>
    go(f, "invoice", {
      data: { id: number, amount, po: buy, due: action.date },
    });
  bills("U-1", 20);
  assert.equal(
    invoiceStatus(undoing, undoing.invoices[0]),
    "Awaiting delivery",
  );
  go(f, "invoice", {
    id: "U-1",
    data: { id: "U-1", amount: 20.01, po: buy, due: action.date },
  });
  assert.equal(invoiceStatus(undoing, undoing.invoices[0]), "On hold");
  go(f, "invoice", {
    id: "U-1",
    data: { id: "U-1", amount: 20, po: buy, due: action.date },
  });
  const deliverGoods = () => {
    go(w, "receive", {
      id: buy,
      data: { q0: 2, q1: 2, lot1: "L1", serials1: "A,B" },
    });
    return undoing.receipts[0].id;
  };
  const undo = (id, u = w) =>
    go(u, "undoReceipt", { id, data: { reason: "Wrong order" } });
  // The server rolls back a refused command. Mirror that for direct calls.
  const refuse = (fn, error) => {
    const before = structuredClone(undoing);
    assert.throws(fn, error);
    for (const k of Object.keys(undoing)) delete undoing[k];
    Object.assign(undoing, before);
  };
  const first = deliverGoods();
  refuse(
    () => undo(first, a),
    (e) => e.status === 403,
  );
  undo(first);
  assert.equal(undoing.orders[0].status, "Issued");
  assert.deepEqual(
    undoing.inventory.map((i) => [i.onHand, i.lots.length, i.summary.incoming]),
    [
      [0, 0, 2],
      [0, 0, 2],
    ],
  );
  refuse(() => undo(first), /already undone/);
  const again = deliverGoods();
  go(w, "movement", {
    id: "TRACED",
    data: { kind: "Issue", qty: 1, reason: "Used" },
  });
  refuse(() => undo(again), /used, moved or adjusted/);
  assert.equal(undoing.inventory[0].onHand, 2);
  const switched = structuredClone(undoing);
  switched.inventory[1].lots = [];
  switched.movements = switched.movements.filter((m) => !m.trace);
  assert.throws(
    () =>
      apply(switched, w, {
        type: "undoReceipt",
        id: again,
        data: { reason: "Tracking came later" },
      }),
    /used, moved or adjusted/,
  );
  go(f, "pay", { id: "U-1" });
  refuse(() => undo(again), /already paid/);
  const wish = (u) =>
    go(u, "document", {
      kind: "PR",
      data: { ...goods, lines: [{ ...goods.lines[0], sku: "" }] },
    });
  const withdraw = (u, id) =>
    go(u, "withdraw", { id, data: { reason: "Not needed" } });
  const mine = wish(r);
  assert.throws(
    () => withdraw({ ...r, id: 99 }, mine),
    (e) => e.status === 403,
  );
  withdraw(r, mine);
  assert.equal(undoing.requests[0].status, "Withdrawn");
  assert.throws(() => withdraw(r, mine), /withdrawn/);
  assert.throws(() => go(b, "transition", { id: mine, status: "Approved" }));
  go(p, "inventory", {
    id: "PLAIN",
    data: { ...undoing.inventory[0], auto: true },
  });
  const automatic = undoing.requests[0];
  assert.ok(automatic.automatic);
  withdraw(a, automatic.id);
  assert.equal(undoing.inventory[0].auto, false);
  assert.equal(undoing.requests[0].id, automatic.id);
  assert.equal(undoing.inventory[0].summary.waiting, undefined);
  console.log("Withdrawn requests, undone receipts and supplier names passed");
  const single = initial("empty");
  const owner = { id: 1, role: "Admin", name: "Sole user" };
  const by = (u, type, rest = {}) => {
    const c = { type, ...rest };
    run(single, u, c);
    return c.result;
  };
  const rules = (rest) =>
    by(owner, "policy", { data: { second: null, maximum: null, ...rest } });
  const plain = {
    ...data,
    lines: [{ item: "Desk", unit: "ea", qty: 1, price: 50 }],
  };
  const own = by(owner, "document", { kind: "PR", data: plain });
  const accept = (id, u = owner) =>
    by(u, "transition", { id, status: "Approved" });
  assert.throws(() => accept(own), /Another person/);
  assert.throws(() => rules({ solo: true, second: 10 }), /second approval/);
  assert.throws(() => rules({ solo: "yes" }), /Choose/);
  rules({ second: 10 });
  const two = by(owner, "document", { kind: "PR", data: plain });
  rules({ solo: true });
  accept(own);
  accept(two);
  assert.ok(single.requests.every((q) => q.status === "Approved"));
  const both = { id: 8, role: "Approver", name: "Approver" };
  single.requests[0].status = "Requested";
  single.requests[0].author = both.id;
  assert.throws(() => accept(two, both), /Another person/);
  accept(two);
  const solo = by(owner, "document", { kind: "PO", data: plain, request: own });
  by(owner, "transition", { id: solo, status: "Pending approval" });
  accept(solo);
  by(owner, "transition", { id: solo, status: "Issued" });
  by(owner, "receive", { id: solo, data: { q0: 1 } });
  by(owner, "invoice", {
    data: { id: "ONE", amount: 50, extras: 4, po: solo, due: action.date },
  });
  by(owner, "pay", { id: "ONE" });
  assert.equal(single.invoices[0].status, "Paid");
  const quick = { type: "document", kind: "PO", data: plain, place: true };
  apply(single, owner, quick);
  const placed = single.orders.find((o) => o.id === quick.result);
  assert.equal(placed.status, "Issued");
  assert.equal(placed.reviewedBy, owner.id);
  assert.equal(placed.reviews.length, 1);
  assert.equal(quick.steps.length, 4);
  assert.throws(
    () => by(owner, "placeOrder", { id: placed.id }),
    /not been issued/,
  );
  for (const status of ["Draft", "Pending approval", "Approved"]) {
    const id = by(owner, "document", { kind: "PO", data: plain });
    if (status !== "Draft")
      by(owner, "transition", { id, status: "Pending approval" });
    if (status === "Approved") accept(id);
    by(owner, "placeOrder", { id });
    assert.equal(single.orders.find((o) => o.id === id).status, "Issued");
  }
  const buyer = { id: 9, role: "Buyer", name: "Buyer" };
  assert.throws(
    () => apply(structuredClone(single), buyer, { ...quick }),
    /in one step/,
  );
  rules({ solo: true, maximum: 1 });
  assert.throws(
    () => apply(structuredClone(single), owner, { ...quick }),
    /limit/,
  );
  rules({ solo: false });
  assert.throws(
    () => apply(structuredClone(single), owner, { ...quick }),
    /in one step/,
  );
  rules({ solo: true });
  by(owner, "inventory", { data: { ...part, auto: false } });
  by(owner, "movement", {
    id: part.id,
    data: { kind: "Count", qty: 9, reason: "Recount" },
  });
  const approveOwn = () =>
    by(owner, "approveCount", {
      id: single.counts[0].id,
      data: { reason: "Checked" },
    });
  rules({ solo: false });
  assert.throws(approveOwn, /different person/);
  rules({ solo: true });
  approveOwn();
  assert.equal(single.inventory[0].onHand, 9);
  console.log("Single-user approvals passed");
  {
    const shop = initial("empty");
    const boss = { id: 1, name: "Owner", role: "Admin" };
    const does = (type, more = {}) => {
      const c = { type, ...more };
      const message = apply(shop, boss, c);
      reconcile(shop);
      return message;
    };
    const sku = (id) => shop.inventory.find((x) => x.id === id);
    const adds = (id, more = {}) =>
      does("inventory", {
        data: { ...part, id, name: id, onHand: 0, auto: false, ...more },
      });
    const moves = (id, kind, qty, more = {}) =>
      does("movement", {
        id,
        data: { kind, qty, reason: "Test", bin: main, ...more },
      });
    adds("BOLT", { onHand: 9 });
    adds("GLUE", { tracking: "Lot" });
    adds("KIT", { tracking: "Serial" });
    // Lot numbers and build IDs match whatever their case.
    moves("GLUE", "Add", 3, { lot: "L1", expiry: "2099-01-01" });
    assert.throws(
      () => moves("GLUE", "Add", 1, { lot: "l1", expiry: "2099-02-01" }),
      /different expiration/,
    );
    moves("GLUE", "Add", 2, { lot: "l1", expiry: "2099-01-01" });
    assert.deepEqual(
      sku("GLUE").lots.map((l) => l.lot),
      ["L1", "L1"],
    );
    moves("GLUE", "Issue", 1, { job: "JOB-1" });
    moves("KIT", "Add", 1, { serials: "S1", job: "job-1" });
    assert.deepEqual(
      [...lineage(shop, sku("KIT").lots[0].id).components],
      [sku("GLUE").lots[0].id],
    );
    // Lots saved by earlier versions can still differ in case.
    sku("GLUE").lots[1].lot = "l1";
    const hold = (hold) =>
      does("traceHold", {
        id: "GLUE",
        trace: sku("GLUE").lots[0].id,
        hold,
        reason: "Check",
      });
    hold(true);
    assert.ok(sku("GLUE").lots.every((l) => l.hold));
    moves("GLUE", "Add", 1, { lot: "L1", expiry: "2099-01-01" });
    assert.ok(sku("GLUE").lots[2].hold);
    hold(false);
    // Hold bins stop issues for quantity-only stock too.
    does("bin", { data: { site: "MAIN", code: "HOLD", available: false } });
    does("transfer", {
      id: "BOLT",
      data: { from: main, to: "MAIN/HOLD", qty: 4, reason: "Inspect" },
    });
    assert.throws(
      () => moves("BOLT", "Issue", 1, { bin: "MAIN/HOLD" }),
      /hold bin/,
    );
    moves("BOLT", "Issue", 1);
    // A clean count needs no note. A difference does.
    const audits = (change) => {
      does("startCount", { data: { kind: "Physical audit" } });
      const count = shop.counts[0];
      const values = count.lines.map((l) => l.expected);
      values[0] += change;
      return [count, { id: count.id, data: { values, reason: "" } }];
    };
    const [clean, exact] = audits(0);
    assert.match(does("submitCount", exact), /Matched · 0 variances/);
    assert.equal(clean.status, "Matched");
    const [off, differs] = audits(-1);
    assert.throws(() => does("submitCount", differs), /Give a reason/);
    does("cancelCount", { id: off.id, data: { reason: "Test" } });
    // Remove mistakes, but keep anything with history.
    adds("TYPO", { onHand: 5 });
    does("startCount", { data: { kind: "Cycle count", sku: "BOLT" } });
    assert.throws(
      () => does("removeItem", { id: "TYPO" }),
      /open stock counts/,
    );
    does("cancelCount", { id: shop.counts[0].id, data: { reason: "Test" } });
    does("removeItem", { id: "TYPO" });
    assert.equal(sku("TYPO"), undefined);
    assert.ok(!shop.movements.some((m) => m.sku === "TYPO"));
    adds("TYPO");
    for (const id of ["BOLT", "GLUE"])
      assert.throws(() => does("removeItem", { id }), /stays in the history/);
    assert.throws(() => does("removeItem", { id: "NONE" }), /Choose/);
    assert.throws(
      () => apply(shop, w, { type: "removeItem", id: "TYPO" }),
      /role/,
    );
    // The demo plan can be taken out again.
    assert.throws(() => does("clearPlan"), /no production plan/);
    does("plan", { plan: structuredClone(initial("demo").plan) });
    const wanted = shop.demand[0];
    assert.throws(
      () => does("removeItem", { id: wanted.id }),
      /Remove the plan/,
    );
    does("document", {
      kind: "PR",
      demand: demandKey(wanted),
      data: {
        supplier: wanted.supplier,
        category: "Materials",
        requester: "Owner",
        due: wanted.date,
        lines: [
          {
            sku: wanted.id,
            item: wanted.id,
            qty: wanted.proposed,
            unit: "ea",
            price: 1,
          },
        ],
      },
    });
    assert.throws(() => apply(shop, a, { type: "clearPlan" }), /role/);
    does("clearPlan");
    assert.equal(shop.plan ?? shop.sync, undefined);
    assert.deepEqual(shop.demand, []);
    assert.equal(shop.requests.length, 1);
    assert.throws(
      () => does("removeItem", { id: wanted.id }),
      /stays in the history/,
    );
    for (const m of initial("demo").plan.materials)
      if (m.id !== wanted.id) does("removeItem", { id: m.id });
    assert.equal(shop.inventory.length, 5);
    console.log("Tracking case, hold bins, clean counts and removal passed");
  }
  console.log(
    "Role, approval, receipt, payment and reconciliation checks passed",
  );
  const place = mkdtempSync(join(tmpdir(), "pm-backup-"));
  try {
    const source = join(place, "live.sqlite");
    const live = new DatabaseSync(source);
    live.exec(
      "CREATE TABLE sessions(token TEXT); INSERT INTO sessions VALUES('x'); CREATE TABLE note(n INTEGER); INSERT INTO note VALUES(1)",
    );
    const folder = join(place, "backups");
    const files = () => readdirSync(folder).sort();
    const count = (file, table) => {
      const copy = new DatabaseSync(file, { readOnly: true });
      const { n } = copy.prepare("SELECT COUNT(*) AS n FROM " + table).get();
      copy.close();
      return n;
    };
    const first = dailyBackup(source, "2026-01-01");
    assert.equal(count(first.file, "note"), 1);
    assert.equal(count(first.file, "sessions"), 0);
    assert.equal(count(source, "sessions"), 1);
    live.exec("INSERT INTO note VALUES(2)");
    dailyBackup(source, "2026-01-01");
    assert.equal(count(first.file, "note"), 1);
    const past = new Date(Date.now() - 2 * 3600000);
    utimesSync(first.file, past, past);
    dailyBackup(source, "2026-01-01");
    assert.equal(count(first.file, "note"), 2);
    // Only this database's dated copies are cleared out.
    const others = ["live.sqlite.123.sqlite", "other.sqlite.2020-01-01.sqlite"];
    for (const name of others) writeFileSync(join(folder, name), "");
    for (let d = 2; d <= 16; d++)
      dailyBackup(source, "2026-01-" + String(d).padStart(2, "0"));
    const dated = files().filter((f) => !others.includes(f));
    assert.equal(dated.length, 14);
    assert.equal(dated[0], "live.sqlite.2026-01-03.sqlite");
    assert.ok(others.every((f) => files().includes(f)));
    assert.equal(dailyBackup(":memory:"), null);
    // Databases with the same name can share a chosen folder.
    const twin = join(place, "twin", "live.sqlite");
    mkdirSync(join(place, "twin"));
    live.prepare("VACUUM INTO ?").run(twin);
    process.env.PURCHASING_BACKUPS = join(place, "shared");
    try {
      const copies = [source, twin].map((f) => dailyBackup(f, "2026-01-01"));
      assert.ok(copies.every((c) => c.fresh));
      assert.notEqual(copies[0].file, copies[1].file);
      assert.equal(dailyBackup(source, "2026-01-01").fresh, false);
    } finally {
      delete process.env.PURCHASING_BACKUPS;
    }
    live.close();
    writeFileSync(source, "not a database, just text that is long enough");
    assert.throws(() => dailyBackup(source, "2026-02-01"));
    assert.equal(files().length, 16);
  } finally {
    rmSync(place, { recursive: true, force: true });
  }
  console.log("Daily backups, refresh and clean-up passed");
} else {
  const { api } = await import("./api.mjs");
  let cookie = "";
  async function call(path, v) {
    const req = Readable.from(v ? [Buffer.from(JSON.stringify(v))] : []);
    req.headers = {
      cookie,
      origin: "http://127.0.0.1:4320",
      host: "127.0.0.1:4320",
      "content-type": "application/json",
    };
    req.method = v ? "POST" : "GET";
    let code, body;
    const res = {
      setHeader(k, value) {
        if (k === "Set-Cookie") cookie = value.split(";")[0];
      },
      writeHead(n) {
        code = n;
      },
      end(s) {
        body = JSON.parse(s);
      },
    };
    await api(req, res, "/api/" + path);
    assert.equal(code, 200, body.error);
    return body;
  }
  const auth = { login: "admin", password: process.env.PASS };
  if (process.argv[2] === "create") {
    const st = await call("setup", { ...auth, mode: "empty", name: "Admin" });
    await call("change", {
      type: "vendor",
      data: {
        name: "Persistent Vendor",
        terms: "Net 30",
        category: "IT",
        email: "",
        contact: "",
        notes: "",
      },
      revision: st.revision,
      uid: st.user.id,
    });
    let revision = 2;
    for (const command of [
      { type: "warehouse", data: { code: "WEST", name: "West" } },
      {
        type: "inventory",
        data: {
          id: "BOX",
          name: "Box",
          unit: "ea",
          supplier: "Persistent Vendor",
          onHand: 10,
          point: 2,
          safety: 1,
          target: 12,
          lead: 1,
          multiple: 1,
          price: 2,
          auto: false,
        },
      },
      {
        type: "transfer",
        id: "BOX",
        data: {
          from: "MAIN/GENERAL",
          to: "WEST/GENERAL",
          qty: 6,
          reason: "Restock",
        },
      },
      {
        type: "movement",
        id: "BOX",
        data: {
          kind: "Count",
          bin: "WEST/GENERAL",
          qty: 5,
          reason: "Missing box",
        },
      },
      {
        type: "supplierRisk",
        id: "Persistent Vendor",
        data: { level: "Watch", reason: "Verify capacity", due: day(7) },
      },
      {
        type: "costCenter",
        data: { code: "OPS", department: "Operations", name: "Delivery" },
      },
      {
        type: "proposeBudget",
        data: {
          department: "Operations",
          limit: 100,
          start: day(),
          end: day(60),
          reason: "Buy boxes",
          allocations: { OPS: 80 },
        },
      },
    ])
      await call("change", {
        ...command,
        revision: revision++,
        uid: st.user.id,
      });
  } else {
    const st = await call("login", auth);
    assert.equal(st.db.suppliers[0].name, "Persistent Vendor");
    assert.equal(st.revision, 9);
    assert.equal(st.db.history.length, 9);
    assert.equal(st.db.budgets[0].allocations[0].limit, 8000);
    assert.equal(st.db.budgets[0].status, "Pending approval");
    assert.equal(st.db.scorecards[0].risk, "Watch");
    assert.equal(st.db.suppliers[0].riskHistory[0].reason, "Verify capacity");
    assert.equal(st.db.inventory[0].cost.fifo, 2000);
    assert.equal(st.db.inventory[0].cost.average, 2000);
    assert.equal(st.db.counts[0].status, "Pending approval");
    assert.equal(st.db.counts[0].lines[0].cents, -200);
    assert.deepEqual(st.db.inventory[0].balances, {
      "MAIN/GENERAL": 4,
      "WEST/GENERAL": 6,
    });
    assert.equal(st.db.movements[0].reference, st.db.movements[1].reference);
    console.log("Accounts, records and activity survived a database restart");
  }
}
