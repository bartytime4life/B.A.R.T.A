// A made-up bike maker to try the app with. Run "node demo.mjs", or Demo.cmd on Windows.
// Everything is in a temporary folder that is deleted when the demo stops. The demo also plays
// Purchasing Manager and Production Demand Desk, so what you save is posted a few seconds later.
import { spawn } from "node:child_process";
import { hash, randomUUID } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "./server.mjs";
import { place } from "./snapshot.mjs";
import { createStore } from "./store.mjs";

export const password = "sample-dock-2026";
const spec = "0.2.3";
const site = {
  spec,
  site: "smoky-hill-demo",
  name: "Smoky Hill Cycles · sample data",
  currency: "USD",
  time_zone: "America/Chicago",
  level: 1,
  suite: null,
  dropbox: { intake: false, exports: false, backup: false, bridge: false },
};
const people = [
  ["Alex Morgan", "alex", "Admin"],
  ["Sam Rivera", "sam", "Receiver"],
  ["Lee Carter", "lee", "Shipper"],
  ["Jordan Kim", "jordan", "Viewer"],
];
const vendors = {
  "VEN-3001": "Tallgrass Fabrication",
  "VEN-3002": "Flint Hills Wheel Works",
  "VEN-3003": "Prairie Drivetrain",
  "VEN-3004": "Cimarron Rubber",
  "VEN-3005": "Solomon Motor Works",
};
// Vendor, name, unit, how it is tracked and price in cents.
const items = {
  "RACK-26": ["VEN-3001", "Cargo rack · 26 in", "pcs", "quantity", 5600],
  "FRAME-27": [
    "VEN-3001",
    "River step-through frame",
    "pcs",
    "quantity",
    16500,
  ],
  "BASKET-F": ["VEN-3001", "Front market basket", "pcs", "quantity", 3900],
  "WHEEL-29": ["VEN-3002", "Trail wheel · 29 in", "pcs", "quantity", 8700],
  "BRAKE-H": ["VEN-3003", "Hydraulic brake set", "sets", "quantity", 4250],
  "GEAR-8": ["VEN-3003", "Eight-speed cassette", "pcs", "quantity", 2700],
  "TIRE-26": ["VEN-3004", "Reinforced cargo tire", "pcs", "quantity", 3400],
  "SEALANT-1L": ["VEN-3004", "Tire sealant · 1 L", "bottles", "lot", 1250],
  "MOTOR-500": ["VEN-3005", "Hub motor · 500 W", "pcs", "serial", 21500],
};
// Vendor, days until due, and the quantity of each item.
const orders = {
  "PO-4001": ["VEN-3001", -12, { "RACK-26": 12 }],
  "PO-4002": ["VEN-3002", -5, { "WHEEL-29": 48 }],
  "PO-4003": ["VEN-3001", 5, { "FRAME-27": 8, "BASKET-F": 8 }],
  "PO-4004": ["VEN-3004", 1, { "TIRE-26": 60, "SEALANT-1L": 24 }],
  "PO-4005": ["VEN-3003", 6, { "BRAKE-H": 60, "GEAR-8": 40 }],
  "PO-4006": ["VEN-3005", 8, { "MOTOR-500": 10 }],
};
const customers = {
  "CUS-0001": ["Riverbend Bikes", "410 Example Avenue\nSalina, KS 67401"],
  "CUS-0002": ["Wheatland Rentals", "22 Sample Street\nEmporia, KS 66801"],
  "CUS-0003": ["Cedar Creek Cycles", "118 Example Street\nLawrence, KS 66044"],
  "CUS-0004": ["Summit Trail Co.", "7 Sample Court\nManhattan, KS 66502"],
  "CUS-0005": ["Tallgrass Tours", "64 Example Road\nAbilene, KS 67410"],
};
// Customer, reference, product, quantity, days until due and price in cents.
const sales = {
  "DS-2001": ["CUS-0001", "SO-1002-5e1f0a02", "TRAIL-29", 30, 2, 92000],
  "DS-2002": ["CUS-0001", "SO-1002-5e1f0a02", "RIVER-27", 8, 2, 78000],
  "DS-2003": ["CUS-0003", "PO 7781", "COMMUTER-8", 18, -1, 64500],
  "DS-2004": ["CUS-0004", "SO-1004-81c3d7f4", "CARGO-26", 4, -3, 149000],
  "DS-2005": ["CUS-0005", "SO-1005-29ab6e10", "RIVER-27", 6, -1, 78000],
  "DS-2006": ["CUS-0002", "PO 5514", "CARGO-26", 10, 5, 149000],
  "DS-2007": [null, "SO-1009-7c2b1e44", "COMMUTER-8", 2, 8, 64500],
};
const products = {
  "TRAIL-29": "Trail 29 bike",
  "RIVER-27": "River 27 step-through",
  "COMMUTER-8": "Commuter 8 bike",
  "CARGO-26": "Cargo 26 bike",
};
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

// Shares records the way the other apps do: a checksummed file for each batch, then the list.
function publisher(root, module) {
  const folder = join(root, "outbox", module);
  const files = [];
  const revisions = new Map();
  mkdirSync(folder, { recursive: true });
  return (type, records) => {
    const at = new Date().toISOString();
    const by = "demo";
    const lines = records.map((r) => {
      const rev = (revisions.get(r.id) ?? 0) + 1;
      revisions.set(r.id, rev);
      const record = { ...r, updated_at: at, updated_by: by };
      return {
        spec,
        site: site.site,
        module,
        type,
        id: r.id,
        rev,
        at,
        by,
        record,
      };
    });
    const start = `${module}.${type}.`;
    const seq = files.filter((f) => f.name.startsWith(start)).length + 1;
    const name = start + String(seq).padStart(6, "0") + ".jsonl";
    const body = lines.map((l) => JSON.stringify(l) + "\n").join("");
    writeFileSync(join(folder, name), body);
    files.push({
      name,
      bytes: Buffer.byteLength(body),
      sha256: hash("sha256", body),
      records: lines.length,
    });
    writeFileSync(
      join(folder, "manifest.json"),
      JSON.stringify({ spec, site: site.site, module, files }) + "\n",
    );
  };
}

export function createDemo() {
  const root = mkdtempSync(join(tmpdir(), "shipping-demo-"));
  writeFileSync(join(root, "site.json"), JSON.stringify(site));
  const purchasing = publisher(root, "purchasing");
  const desk = publisher(root, "desk");
  const ledger = publisher(root, "ledger");

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: site.time_zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const day = (n) =>
    new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);

  purchasing(
    "vendor",
    Object.entries(vendors).map(([id, name]) => ({
      id,
      status: "active",
      name,
      terms_days: 30,
    })),
  );
  purchasing(
    "item",
    Object.entries(items).map(([id, [vendor, name, unit, tracking, cost]]) => ({
      id,
      status: "active",
      name,
      base_unit: unit,
      tracking,
      default_vendor: vendor,
      standard_cost: cost,
      currency: "USD",
    })),
  );
  const bought = new Map(
    Object.entries(orders).map(([id, [vendor, due, lines]]) => [
      id,
      {
        id,
        status: "issued",
        vendor,
        requisition: null,
        author: "u-3",
        approvers: ["u-4"],
        due_date: day(due),
        lines: Object.entries(lines).map(([item, qty], i) => ({
          line: i + 1,
          item,
          description: items[item][1],
          unit: items[item][2],
          qty,
          price: items[item][4],
          currency: "USD",
          mr: null,
          received_qty: 0,
        })),
      },
    ]),
  );
  purchasing("purchase_order", [...bought.values()]);
  ledger(
    "customer",
    Object.entries(customers).map(([id, [name, address]]) => ({
      id,
      status: "active",
      name,
      address,
      terms_days: 30,
    })),
  );
  const sold = new Map(
    Object.entries(sales).map(
      ([id, [customer, reference, item, qty, due, price]]) => [
        id,
        {
          id,
          status: "confirmed",
          kind: "sale",
          item,
          description: products[item],
          qty,
          due_date: day(due),
          customer,
          ship_to: customer
            ? customers[customer][1]
            : "9 Sample Lane\nMcPherson, KS 67460",
          order_reference: reference,
          price,
          currency: "USD",
          fulfilled_qty: 0,
          shipments: [],
          returns: [],
        },
      ],
    ),
  );
  desk("demand_signal", [...sold.values()]);

  const store = createStore(place({ SHIPPING_DATA_ROOT: root }));
  const token = store.first({
    name: people[0][0],
    login: people[0][1],
    password,
  });
  const admin = store.who(token);
  for (const [name, login, role] of people.slice(1))
    store.act(admin, "person", { name, login, role, password });
  const [, receiver, shipper] = people.map(([, login]) =>
    store.state(admin).people.find((p) => p.login === login),
  );
  const record = (user, type, v) =>
    store.act(user, type, { key: randomUUID(), ...v }).id;

  // Posts an arrival, as someone would in Purchasing Manager.
  let receipts = 0;
  function post(a, counted = (l) => l.qty) {
    const order = bought.get(a.purchase_order);
    const lines = a.lines.map((l) => ({ ...l, qty: counted(l) }));
    for (const { po_line, qty } of lines)
      order.lines.find((l) => l.line === po_line).received_qty += qty;
    order.status = order.lines.every((l) => l.received_qty >= l.qty)
      ? "received"
      : "partially_received";
    purchasing("purchase_order", [order]);
    purchasing("receipt", [
      {
        id: "GR-" + (6000 + ++receipts),
        status: "posted",
        purchase_order: a.purchase_order,
        arrival: a.id,
        received_date: a.arrived_date,
        received_by: "u-3",
        lines: lines.map(({ po_line, item, qty }) => ({
          po_line,
          item,
          qty,
          bin: "MAIN/DOCK",
        })),
      },
    ]);
  }
  // Records left as they are, so the sample shows what waiting looks like.
  const waiting = new Set();
  // Counts shipments and returns on their sales, as Production Demand Desk does.
  // A returned unit is still owed, so it goes back on the list to ship.
  function count({ shipping, arrivals }) {
    const units = (list, id) =>
      sum(list, (r) =>
        sum(r.lines, (l) => (l.demand_signal === id ? l.qty : 0)),
      );
    const about = (list, id) =>
      list.filter(
        (r) =>
          !waiting.has(r.id) && r.lines.some((l) => l.demand_signal === id),
      );
    const out = shipping.shipments.filter((s) =>
      ["shipped", "delivered"].includes(s.status),
    );
    const back = arrivals.filter(
      (a) => a.kind === "customer_return" && a.status === "recorded",
    );
    for (const sale of sold.values()) {
      const shipments = about(out, sale.id);
      const returns = about(back, sale.id);
      const ids = (list) => list.map((r) => r.id).sort();
      const next = {
        ...sale,
        shipments: ids(shipments),
        returns: ids(returns),
        fulfilled_qty: units(shipments, sale.id) - units(returns, sale.id),
      };
      next.status = next.fulfilled_qty >= sale.qty ? "fulfilled" : "confirmed";
      if (JSON.stringify(next) === JSON.stringify(sale)) continue;
      sold.set(sale.id, next);
      desk("demand_signal", [next]);
    }
  }
  function catchUp() {
    const state = store.state(admin);
    for (const a of state.arrivals.toReversed())
      if (
        a.kind === "purchase" &&
        a.progress === "waiting" &&
        !waiting.has(a.id)
      )
        post(a);
    count(state);
  }

  // Two weeks at the dock, oldest first.
  const freight = (tracking) => ({
    carrier: "Central Plains Freight",
    tracking,
  });
  function arrive(order, ago, lines, more) {
    return record(receiver, "arrival", {
      order,
      date: day(-ago),
      lines: lines.map(([po_line, qty, damaged_qty = 0, extra]) => ({
        po_line,
        qty,
        damaged_qty,
        ...extra,
      })),
      ...more,
    });
  }
  function ship(signal, qty, ago, more) {
    const { sales: open } = store.state(shipper).shipping;
    const sale = open.find((g) =>
      g.lines.some((l) => l.demand_signal === signal),
    );
    return record(shipper, "shipment", {
      sale: sale.id,
      ship_to: sale.ship_to,
      sent: true,
      date: day(-ago),
      lines: [{ demand_signal: signal, qty }],
      ...more,
    });
  }
  const racks = arrive("PO-4001", 12, [[1, 12, 2]], freight("CPF-61887"));
  catchUp();
  record(shipper, "vendorReturn", {
    arrival: racks,
    ship_to: "Tallgrass Fabrication\n300 Example Road, Hays, KS 67601",
    sent: true,
    date: day(-10),
    ...freight("CPF-61902"),
    note: "Two bent in transit. The vendor is sending a credit.",
    lines: [{ line: 1, qty: 2 }],
  });
  const trail = ship("DS-2001", 12, 6, {
    carrier: "UPS",
    tracking: "1Z999AA10123456784",
  });
  const commuters = ship("DS-2003", 10, 5, freight("CPF-61955"));
  for (const id of [trail, commuters]) store.act(shipper, "delivered", { id });
  arrive("PO-4002", 6, [[1, 36]], freight("CPF-61941"));
  catchUp();
  // Nobody posts this one, so R15 asks about it.
  waiting.add(arrive("PO-4003", 5, [[1, 8]], freight("CPF-61960")));
  // Counted 22 at the dock and posted as 24, so R16 asks about it.
  const short = arrive("PO-4005", 4, [[1, 22]], freight("CPF-61978"));
  post(
    store.state(admin).arrivals.find((a) => a.id === short),
    () => 24,
  );
  ship("DS-2004", 4, 3, freight("CPF-61990"));
  arrive(
    "PO-4006",
    2,
    [
      [
        1,
        4,
        0,
        { serials: ["SMW-20418", "SMW-20419", "SMW-20420", "SMW-20421"] },
      ],
    ],
    { carrier: "FedEx", tracking: "123456789012" },
  );
  ship("DS-2005", 6, 1, freight("CPF-62017"));
  record(receiver, "customerReturn", {
    shipment: commuters,
    date: day(-1),
    note: "Wrong frame size. They want two mediums instead.",
    lines: [{ line: 1, qty: 2, damaged_qty: 1 }],
  });
  catchUp();
  // The customer cut the order after it left, so R18 asked about it and someone answered.
  const cut = { ...sold.get("DS-2004"), qty: 3, fulfilled_qty: 4 };
  sold.set(cut.id, cut);
  desk("demand_signal", [cut]);
  store.act(shipper, "close", {
    key: store.state(admin).checks.find((c) => c.code === "R18").key,
    reason: "They kept the extra bike. SO-1011 covers it.",
  });

  waiting.add(ship("DS-2006", 5, 0, freight("CPF-62040")));
  store.act(admin, "carriers", { ups: true, fedex: false });
  const labelled = ship("DS-2001", 6, 0, { sent: false });
  const { address } = store
    .state(shipper)
    .shipping.shipments.find((s) => s.id === labelled);
  store.act(shipper, "label", { id: labelled, carrier: "ups", ...address });
  // The row UPS WorldShip would add after printing the label. Nothing is sent to UPS.
  appendFileSync(
    join(root, "shipping", "ups", "Shipped.csv"),
    `"${labelled}","1Z999AA10123456793","N"\r\n`,
  );
  ship("DS-2003", 3, 0, { sent: false, carrier: "Central Plains Freight" });
  waiting.add(
    record(receiver, "customerReturn", {
      shipment: trail,
      date: day(0),
      note: "Rear wheel out of true.",
      lines: [{ line: 1, qty: 1, damaged_qty: 1 }],
    }),
  );
  waiting.add(
    arrive("PO-4005", 0, [[1, 24, 1]], {
      ...freight("CPF-62044"),
      note: "One box crushed on the corner.",
    }),
  );

  const timer = setInterval(catchUp, 8000);
  timer.unref();
  return {
    root,
    store,
    token,
    catchUp,
    close() {
      clearInterval(timer);
      store.close();
      rmSync(root, { recursive: true, force: true, maxRetries: 4 });
    },
  };
}

// The app's own server, opened already signed in. Sign out to see its sign-in page.
export function serve({ store, token }) {
  const server = createServer(store, undefined, true);
  const [app] = server.listeners("request");
  server.removeAllListeners("request");
  server.on("request", (req, res) => {
    if (!/\bsr_session=/.test(req.headers.cookie))
      req.headers.cookie = "sr_session=" + token;
    app(req, res);
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.DEMO_PORT || 4341);
  const url = "http://127.0.0.1:" + port;
  const demo = createDemo();
  const server = serve(demo);
  process.once("exit", demo.close);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.once(signal, () => process.exit());
  server.once("error", (e) => {
    console.error(
      e.code === "EADDRINUSE"
        ? `The sample dock is already running. Open ${url}`
        : e.message,
    );
    process.exit(1);
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Sample dock: ${url}
Made-up data. Everything resets when you stop it with Ctrl+C.
Sign out to try another role: ${people.map(([, login, role]) => `${login} (${role})`).join(", ")}.
Password for each: ${password}`);
    if (!process.argv.includes("--open")) return;
    // Opens the browser. If there is none, the address above still works.
    const [command, ...args] = {
      win32: ["rundll32.exe", "url.dll,FileProtocolHandler"],
      darwin: ["open"],
    }[process.platform] ?? ["xdg-open"];
    spawn(command, [...args, url], { stdio: "ignore" })
      .on("error", () => {})
      .unref();
  });
}
