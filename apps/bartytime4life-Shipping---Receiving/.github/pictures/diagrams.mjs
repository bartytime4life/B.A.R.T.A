// The drawn pictures. Each is a piece of HTML that make.mjs turns into docs/images/<name>.png.
const paths = {
  box: "M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10",
  truck:
    "M2.5 6h11v10h-11zM13.5 9.5h4l4 3.5v3h-8zM5.2 18a1.9 1.9 0 1 0 3.8 0 1.9 1.9 0 1 0-3.8 0M15.2 18a1.9 1.9 0 1 0 3.8 0 1.9 1.9 0 1 0-3.8 0",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  calendar: "M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4",
  clipboard: "M6 5h12v16H6zM9 3h6v4H9zM9 12h6M9 16h4",
  book: "M6.500 4H18v17H6.500A1.500 1.500 0 0 1 5 19.500v-14A1.500 1.500 0 0 1 6.500 4zM5 18.500A1.500 1.500 0 0 1 6.500 17H18M9 8h5",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2.200 2.200L15.200 10",
  tasks:
    "M10 6h10M10 12h10M10 18h10M3.500 6l1.300 1.300L7 5M3.500 12l1.300 1.300L7 11M3.500 18l1.300 1.300L7 17",
  archive: "M4 5h16v4H4zM5.500 9v10.500h13V9M10 13h4",
  folder: "M3 6h6l2 2.200h10V19H3z",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3",
  printer: "M7 8V3h10v5M7 16H4V8h16v8h-3M7 13h10v8H7z",
  monitor: "M3 5h18v11H3zM9 20h6M12 16v4",
  refresh:
    "M19.500 9A8 8 0 0 0 5 7.500M5 3.500v4h4M4.500 15A8 8 0 0 0 19 16.500M19 20.500v-4h-4",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5",
  back: "M9 6 4 11l5 5M4 11h10.500a5 5 0 0 1 5 5v2",
  alert: "M12 4l9 16H3zM12 10v4.500M12 17.200v.1",
  person:
    "M8.500 8a3.500 3.500 0 1 0 7 0 3.500 3.500 0 1 0-7 0M5 20c.8-4 3.600-6 7-6s6.200 2 7 6",
  check: "M5 12.500l4.500 4.500L19 7",
  cross: "M6 6l12 12M18 6 6 18",
  download: "M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14",
  wrench:
    "M14.500 6.500a4 4 0 0 1 5-1l-2.500 2.500 1 2 2 .8 1-2.300a4 4 0 0 1-5.500 4.300L8 20.300 4.200 16.500l7.300-7.300",
  next: "M9 5l7 7-7 7",
  clock: "M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 7.500V12l3 2",
  pin: "M12 21c4-4.500 6-7.700 6-11a6 6 0 0 0-12 0c0 3.300 2 6.500 6 11zM9.800 10a2.200 2.200 0 1 0 4.400 0 2.200 2.200 0 1 0-4.400 0",
};
export const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
export const badge = (name, tone = "") =>
  `<span class="badge ${tone}">${icon(name)}</span>`;
export const chip = (text, tone = "") =>
  `<span class="chip ${tone}">${text}</span>`;
export const number = (text) => chip(text, "number");
const title = (text, lead) => `<h1>${text}</h1><p class="lead">${lead}</p>`;

const apps = {
  sales: ["Sales", "receipt"],
  desk: ["Production Demand Desk", "calendar"],
  purchasing: ["Purchasing Manager", "clipboard"],
  shipping: ["Shipping &amp; Receiving", "truck"],
  accounting: ["Accounting", "book"],
  operations: ["Operations", "shield"],
  workflow: ["Workflow", "tasks"],
  backup: ["Central Storage Backup", "archive"],
};

// Steps joined by chevrons. Steps this app does are dark.
function flow(steps, { gap = 22 } = {}) {
  const one = ({ app, icon: name, heading, text, end }) => {
    const ours = app === "shipping";
    return `<div class="card step ${ours ? "ours" : ""}">
      <div class="head">${badge(name ?? apps[app][1], ours ? "" : "sky")}</div>
      <div class="app">${apps[app]?.[0] ?? app}</div>
      <h2>${heading}</h2><p>${text}</p>
      ${end ? `<div class="end">${end}</div>` : ""}</div>`;
  };
  return `<div class="flow" style="margin-top:${gap}px">${steps
    .map(one)
    .join(`<div class="next">${icon("next")}</div>`)}</div>`;
}

const css = (text) => `<style>${text}</style>`;

const suiteMap = () => {
  const card = (app, text) => `<div class="card app-card">
    <div class="head">${badge(apps[app][1], "sky")}<h2>${apps[app][0]}</h2></div>
    <p class="muted small">${text}</p></div>`;
  const arrow = (text, tone = "") =>
    `<div class="arrow ${tone}">${text}<i></i></div>`;
  return `${css(`
    .map{display:grid;grid-template-columns:252px 154px 1fr 118px 218px;margin-top:24px;row-gap:16px;align-items:center}
    .app-card{padding:15px 16px;min-height:112px}.app-card h2{font-size:17px;line-height:1.2}.app-card p{margin-top:8px;line-height:1.32}
    .hub{grid-column:3;grid-row:1/4;align-self:stretch;display:flex;flex-direction:column;justify-content:center;gap:15px;padding:22px}
    .hub h2{font-size:23px;line-height:1.15}.hub ul{margin:0;padding:0;list-style:none;font-size:16px;color:#d5deea}
    .hub li{display:flex;gap:9px;align-items:center;margin:9px 0}.hub li svg{width:20px;height:20px;color:#5fd0bf}
    .links{display:grid;gap:12px;padding:0 6px}
    .base{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px}
    .base .card{display:flex;gap:14px;align-items:center;padding:14px 18px}.base .rest{grid-column:1/3}
    .base p{font-size:16px}`)}
    ${title("One dock, seven apps, no retyping", "What passes between Shipping &amp; Receiving and the rest of the suite")}
    <div class="map">
      ${card("purchasing", "Orders to vendors, and receipts into stock")}
      <div class="links">${arrow("orders to expect")}${arrow("what arrived", "back")}</div>
      <div class="card ours hub">${badge("truck")}<h2>Shipping &amp; Receiving</h2>
        <ul><li>${icon("check")}Counts what comes in</li><li>${icon("check")}Packs what goes out</li><li>${icon("check")}Records what comes back</li><li>${icon("check")}Flags what doesn’t match</li></ul></div>
      <div class="links">${arrow("shipped?", "quiet")}</div>
      ${card("sales", "Quotes and orders, with tracking for each")}
      ${card("desk", "Sales to ship, builds and finished stock")}
      <div class="links">${arrow("sales to ship")}${arrow("what left or returned", "back")}</div>
      <div class="links">${arrow("matches?", "quiet")}</div>
      ${card("operations", "Compares every record. Changes nothing")}
      ${card("accounting", "Customers, invoices, credits and bills")}
      <div class="links">${arrow("ship-to addresses")}${arrow("what to invoice", "back")}</div>
      <div class="links">${arrow("what’s next?", "quiet")}</div>
      ${card("workflow", "Turns open work into tasks for people")}
    </div>
    <div class="base">
      <div class="card">${badge("folder", "sand")}<p><b>Every arrow is a small checked file</b> in one shared folder. No app opens another’s database.</p></div>
      <div class="card">${badge("archive", "sand")}<p><b>Central Storage Backup</b> copies every app’s records each morning and at each start.</p></div>
      <div class="card rest">${badge("wrench", "sky")}<p><b>Four more come with the suite</b> and keep their own records: Maintenance, Compliance &amp; Safety, Continuing Education &amp; Training, and Payroll. They can send tasks to Workflow.</p></div>
    </div>`;
};

const journey = () => {
  const stop = ([app, chips, text]) => {
    const ours = app === "shipping";
    return `<div class="card step stop ${ours ? "ours" : ""}">
      <div class="app">${apps[app][0]}</div>
      <div class="numbers">${chips}</div><p>${text}</p></div>`;
  };
  const row = (stops, tone = "") =>
    `<div class="flow ${tone}">${stops.map(stop).join(`<div class="next">${icon("next")}</div>`)}</div>`;
  return `${css(`
    .stop{padding:14px;gap:8px}.stop p{font-size:15.500px;line-height:1.34}.stop .app{font-size:13.500px;line-height:1.2;min-height:33px}
    .next{flex-basis:22px}.next svg{width:18px;height:18px}
    .numbers{display:flex;flex-direction:column;gap:6px;align-items:flex-start;min-height:62px}
    .out .numbers{min-height:0}.out .app{min-height:0}
    .label{margin:22px 0 10px;font-weight:700;font-size:16px;color:var(--muted)}`)}
    ${title("One order, followed through every app", "Riverbend Bikes orders 4 bikes. Each app picks up where the last one left off")}
    <p class="label">The order comes in, and the missing parts arrive</p>
    ${row([
      [
        "sales",
        number("SO-1001"),
        "4 Trail 29 bikes at $1,150, sent with one click",
      ],
      [
        "desk",
        number("DS-0001") + number("MR-0001"),
        "Plans the build. 6 wheels are missing",
      ],
      [
        "purchasing",
        number("PR-1001") + number("PO-1002"),
        "Requested, approved and ordered",
      ],
      ["shipping", number("AV-0001"), "6 wheels counted at the dock"],
      ["purchasing", number("GR-1003"), "The receipt puts them in stock"],
    ])}
    <p class="label">The bikes go out, and the invoice follows</p>
    ${row(
      [
        ["desk", chip("4 built", "green"), "Finished bikes go into stock"],
        [
          "shipping",
          number("SH-0001"),
          "4 bikes packed and picked up, with a tracking number",
        ],
        [
          "desk",
          chip("4 of 4", "green"),
          "The shipment is counted. The sale is fulfilled",
        ],
        [
          "accounting",
          number("INV-1001"),
          "$4,600.00, filled in from the shipment",
        ],
      ],
      "out",
    )}
    <p class="note">These numbers come from running all seven apps together with made-up data on December 23, 2026.</p>`;
};

const quantities = () => {
  const bar = (heading, unit, parts) => `<div class="card count">
    <h2>${heading}</h2>
    <div class="bar">${parts.map(([n, tone]) => `<span class="${tone}" style="flex:${n} 1 0">${n}</span>`).join("")}</div>
    <div class="labels">${parts
      .map(
        ([n, tone, name, text]) =>
          `<div style="flex:${n} 1 0"><b><span class="key ${tone}"></span>${n} ${name}</b><p class="muted small">${text}</p></div>`,
      )
      .join("")}</div></div>`;
  return `${css(`
    .count{margin-top:20px;padding:20px 22px}.count .bar{margin:14px 0 12px}
    .labels{display:flex;gap:3px}.labels div{padding-right:14px;min-width:0}.labels b{font-size:16px}.labels p{margin-top:3px}`)}
    ${title("Every unit is in one place, and you can see which", "The two bars people check all day, with the numbers from the sample dock")}
    ${bar("Coming in: 60 brake sets ordered from Prairie Drivetrain", "sets", [
      [
        24,
        "done",
        "received",
        "Purchasing Manager posted the receipt. They are in stock.",
      ],
      [
        24,
        "waiting",
        "waiting to be posted",
        "Counted at the dock. The receipt comes next.",
      ],
      [12, "left", "still expected", "Not here yet."],
    ])}
    ${bar("Going out: 30 Trail 29 bikes sold to Riverbend Bikes", "bikes", [
      [12, "done", "fulfilled", "Picked up, and taken out of stock."],
      [6, "waiting", "packed", "Boxed, waiting for pickup."],
      [12, "left", "still to ship", "The app won’t let you pack a 13th."],
    ])}`;
};

const receiving = () => `
  ${title("Goods in", "From an order you placed to stock you can use")}
  ${flow([
    {
      app: "purchasing",
      heading: "Order issued",
      text: "The order shows up at the dock by itself, with the soonest due first.",
    },
    {
      app: "shipping",
      icon: "box",
      heading: "Count it in",
      text: "Enter what arrived and what was damaged. Add lots or serials when the item needs them.",
      end: chip("AV-0008", "number"),
    },
    {
      app: "purchasing",
      icon: "clipboard",
      heading: "Post the receipt",
      text: "The count is filled in, without the damaged units. Someone checks it and posts.",
      end: chip("GR-6005", "number"),
    },
    {
      app: "shipping",
      icon: "check",
      heading: "Posted",
      text: "The arrival turns green, and the order’s bar fills up.",
      end: chip("Posted as GR-6005", "green"),
    },
  ])}`;

const shipping = () => `
  ${title("Goods out", "From a sale to a tracking number and an invoice")}
  ${flow([
    {
      app: "desk",
      heading: "Sale to ship",
      text: "Customer, address and units left are already there.",
    },
    {
      app: "shipping",
      icon: "box",
      heading: "Pack",
      text: "Pick the quantity. Packed units are held for this shipment.",
      end: chip("SH-0007", "number"),
    },
    {
      app: "UPS or FedEx, optional",
      icon: "printer",
      heading: "Label",
      text: "The address goes to their program, and the tracking number comes back.",
    },
    {
      app: "shipping",
      icon: "truck",
      heading: "Pickup",
      text: "The app checks the sale again before the box can leave.",
      end: chip("Shipped", "green"),
    },
  ])}
  ${flow(
    [
      {
        app: "desk",
        heading: "Out of stock",
        text: "The shipment is counted once, and the sale moves towards fulfilled.",
      },
      {
        app: "accounting",
        heading: "Invoice",
        text: "The customer, units and prices are filled in from the shipment.",
      },
      {
        app: "shipping",
        icon: "pin",
        heading: "Delivered",
        text: "Mark it when it gets there. From then on it can’t be cancelled.",
        end: chip("Delivered", "green"),
      },
    ],
    { gap: 16 },
  )}`;

const returns = () => `
  ${title("Goods that come back, or go back", "Two directions, and neither one loses track of stock or money")}
  <p style="margin-top:22px;font-weight:700">A customer sends something back</p>
  ${flow(
    [
      {
        app: "shipping",
        icon: "back",
        heading: "Record the return",
        text: "Open the shipment and enter what came back and what is damaged.",
        end: chip("AV-0007", "number"),
      },
      {
        app: "desk",
        heading: "Refund or resend",
        text: "A person decides. Good units go back into stock.",
      },
      {
        app: "accounting",
        heading: "Credit",
        text: "If it was invoiced, the credit is filled in at the invoiced price.",
      },
    ],
    { gap: 10 },
  )}
  <p style="margin-top:22px;font-weight:700">You send something back to a vendor</p>
  ${flow(
    [
      {
        app: "shipping",
        icon: "back",
        heading: "Return to vendor",
        text: "Open the arrival and choose the units. The order and vendor are filled in.",
        end: chip("SH-0001", "number"),
      },
      {
        app: "shipping",
        icon: "truck",
        heading: "Pickup",
        text: "Carrier and tracking are kept with it, as for any shipment.",
      },
      {
        app: "purchasing",
        heading: "Out of stock",
        text: "One button takes the units out. Enter 0 for any that were never put in stock.",
      },
    ],
    { gap: 10 },
  )}`;

const ownership = () => {
  const columns = [
    "shipping",
    "purchasing",
    "desk",
    "accounting",
    "sales",
    "operations",
    "workflow",
  ];
  // K keeps the record. r reads it.
  const rows = [
    ["Arrivals and customer returns", "AV-", "K r r r r r r"],
    ["Shipments and vendor returns", "SH-", "K r r r r r r"],
    ["Items and vendors", "VEN-", "r K r r r r r"],
    ["Purchase orders", "PO-", "r K r r r r r"],
    ["Receipts into stock", "GR-", "r K . . r r r"],
    ["Sales to ship", "DS-", "r r K r r r r"],
    ["Parts needed for builds", "MR-", ". r K . r r r"],
    ["Customers and addresses", "CUS-", "r . r K r r r"],
    ["Vendor bills and payments", "VI- PAY-", ". r . K r r r"],
  ];
  const mark = {
    K: `<span class="keeps">Keeps</span>`,
    r: `<span class="reads"></span>`,
    ".": "",
  };
  return `${css(`
    table{width:100%;margin-top:20px;border-collapse:separate;border-spacing:0;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
    th,td{padding:11px 8px;text-align:center;border-top:1px solid #e6ecf2;font-size:16px}
    thead th{border-top:0;font-size:14.500px;line-height:1.2;vertical-align:bottom;height:78px;color:#3b4a61}
    thead svg{display:block;margin:0 auto 6px}
    th:first-child{text-align:left;padding-left:18px;font-weight:600;width:318px}tbody th code{color:var(--muted);font-weight:500;margin-left:6px;white-space:nowrap}
    .ours{background:#eefaf7}.keeps{display:inline-block;padding:3px 10px;border-radius:7px;background:var(--green);color:#fff;font-weight:700;font-size:14.500px}
    .reads{display:inline-block;width:12px;height:12px;border-radius:50%;background:#9fb2c8}`)}
    ${title("One app keeps each record. The others only read it", "So two screens never disagree about whose number is right")}
    <table><thead><tr><th>Record</th>${columns.map((c) => `<th class="${c === "shipping" ? "ours" : ""}">${icon(apps[c][1])}${apps[c][0].replace("Production Demand Desk", "Demand Desk")}</th>`).join("")}</tr></thead>
    <tbody>${rows
      .map(
        ([name, prefix, cells]) =>
          `<tr><th>${name}<code>${prefix}</code></th>${cells
            .split(" ")
            .map((c, i) => `<td class="${i ? "" : "ours"}">${mark[c]}</td>`)
            .join("")}</tr>`,
      )
      .join("")}</tbody></table>
    <p class="note"><span class="reads" style="margin-right:8px;vertical-align:0"></span>Reads it from the shared folder. An empty cell means the app doesn’t use that record.</p>`;
};

const sharedFiles = () => `${css(`
  .lane{display:grid;grid-template-columns:1fr 30px 1fr 30px 1fr;margin-top:22px;align-items:stretch}
  .lane .card{display:flex;flex-direction:column;gap:9px}.lane p{font-size:16px;color:#3b4a61}
  pre{margin:4px 0 0;background:var(--navy);color:#d9e4f2;border-radius:10px;padding:13px 14px;font:13.500px/1.5 "JetBrains Mono",Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
  .lane ul{list-style:none;margin:2px 0 0;padding:0;font-size:16px}.lane li{display:flex;gap:9px;align-items:center;margin:9px 0}.lane li svg{width:20px;height:20px;color:var(--green)}
  pre b{color:#7fe0cf;font-weight:500}pre em{color:#f2c27a;font-style:normal}
  .ends{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}.ends .card{display:flex;gap:14px;align-items:flex-start}.ends p{font-size:16px;color:#3b4a61;margin-top:2px}`)}
  ${title("How a change reaches the other apps", "Plain files with fingerprints, so a damaged or edited file is never believed")}
  <div class="lane">
    <div class="card"><div class="head">${badge("file")}<h2>1. A new file</h2></div><p>Each save adds one small file. Old files are never edited or deleted.</p>
<pre>{"module":"<b>shipping</b>",
 "type":"<b>arrival</b>",
 "id":"<b>AV-0001</b>","rev":1,
 "record":{"purchase_order":
  "<b>PO-1002</b>","lines":[{"item":
  "TRAIL-WHEEL","qty":<em>6</em>, …}]}}</pre></div>
    <div class="next">${icon("next")}</div>
    <div class="card"><div class="head">${badge("lock")}<h2>2. A fingerprint</h2></div><p>The list beside the files holds each one’s size and SHA-256 fingerprint.</p>
<pre>{"name":"<b>shipping.arrival.
   000001.jsonl</b>",
 "bytes":<em>472</em>,
 "sha256":"<b>98aa6cec30fa1c0b
   2c9f94cf634f1a5e…</b>",
 "records":<em>1</em>}</pre></div>
    <div class="next">${icon("next")}</div>
    <div class="card"><div class="head">${badge("shield")}<h2>3. A check</h2></div><p>Before an app uses anything, it checks every file against the list.</p>
      <ul><li>${icon("check")}None missing or out of order</li><li>${icon("check")}Size and fingerprint match</li><li>${icon("check")}Right company and version</li><li>${icon("check")}Every field makes sense</li></ul></div>
  </div>
  <div class="ends">
    <div class="card">${badge("check")}<div><h2>Everything matches</h2><p>The new records appear on screen, usually within seconds.</p></div></div>
    <div class="card">${badge("alert", "rose")}<div><h2>Something doesn’t</h2><p>The app keeps the last good copy and says which file to look at.</p></div></div>
  </div>
  <p class="note">The file and fingerprint above are real, from the made-up order in this guide.</p>`;

const backups = () => {
  const layer = (tone, name, heading, when, text) => `<div class="card layer">
    ${badge(name, tone)}<div><h2>${heading}</h2><p class="muted">${text}</p></div><div class="when">${when}</div></div>`;
  return `${css(`
    .layer{display:grid;grid-template-columns:42px 1fr 236px;gap:18px;align-items:center;margin-top:12px}
    .layer p{font-size:16px;margin-top:3px}.when{font-size:15px;font-weight:600;text-align:right;color:#3b4a61}
    .layers{margin-top:20px}.layer:nth-child(2){margin-left:0}`)}
    ${title("Four layers of backup, two of them automatic", "Each one covers a bigger accident than the one above it")}
    <div class="layers">
    ${layer("", "clock", "A copy for each day", "Refreshed every hour<br>Last 14 days kept", "In <code>snapshots\\shipping</code>, checked before it is kept. For a mistake you notice within two weeks.")}
    ${layer("", "download", "A copy when you ask", "<code>npm run backup</code><br>Never removed for you", "Before something risky, such as a move to another PC.")}
    ${layer("sky", "archive", "One ZIP of every app", "Every day at 9 AM<br>and when an app starts", "Central Storage Backup keeps the whole suite in your user folder, apart from the shared one.")}
    ${layer("sand", "folder", "A copy off this PC", "Up to you", "Google Drive if you connect it, or a drive you unplug. This is the one that survives a lost or broken PC.")}
    </div>
    <p class="note">The copies are not encrypted. Keep them where only the right people can open them.</p>`;
};

const onYourPc = () => {
  const place = (tone, name, heading, path, rows) => `<div class="card place">
    <div class="head">${badge(name, tone)}<div><h2>${heading}</h2><code class="muted">${path}</code></div></div>
    <ul>${rows.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join("")}</ul></div>`;
  return `${css(`
    .places{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:22px}
    .place code{font-size:13.500px;overflow-wrap:anywhere}.place ul{list-style:none;margin:13px 0 0;padding:0}
    .place li{display:flex;justify-content:space-between;gap:14px;border-top:1px solid #e6ecf2;padding:8px 0;font-size:16px}
    .place li:last-child{padding-bottom:0}
    .place li b{font-weight:600}.place li span{color:var(--muted);text-align:right}`)}
    ${title("What the suite puts on your PC", "Programs, records and backups live apart, so replacing one never touches the others")}
    <div class="places">
    ${place(
      "navy",
      "monitor",
      "Programs",
      "%LOCALAPPDATA%\\Programs\\Business Suite",
      [
        ["Shipping &amp; Receiving", "this app"],
        ["Ten sister apps", "one folder each"],
        ["Updates", "the updater and its status"],
      ],
    )}
    ${place(
      "",
      "folder",
      "Your records",
      "the shared folder, such as C:\\SiteData",
      [
        ["shipping", "this app’s database"],
        ["outbox", "files the apps share"],
        ["snapshots", "14 days of copies"],
      ],
    )}
    ${place(
      "sky",
      "archive",
      "Backups",
      "%USERPROFILE%\\Central Storage Backups",
      [
        ["Central-….zip", "one per backup"],
        ["Drafts", "unsaved forms"],
        ["status.json", "how the last one went"],
      ],
    )}
    ${place(
      "sand",
      "wrench",
      "Behind the scenes",
      "Task Scheduler, Start menu, %LOCALAPPDATA%",
      [
        ["Two scheduled tasks", "backups and updates"],
        ["Business Suite", "Start menu folder"],
        ["Node.js and Python", "private copies, if missing"],
      ],
    )}
    </div>
    <p class="note">Six apps keep their records in your user folder instead: Sales in <code>.sales</code>, Workflow in <code>.workflow</code>, Maintenance in <code>.maintenance-desk</code>, and Compliance &amp; Safety, Training and Payroll in <code>Business Suite Data</code>.</p>`;
};

const uninstall = () => {
  const step = (tone, name, heading, text, end) => `<div class="card layer">
    ${badge(name, tone)}<div><h2>${heading}</h2><p class="muted">${text}</p></div><div>${end}</div></div>`;
  const go = chip("Remove", "red");
  const keep = chip("Keep", "green");
  return `${css(`
    .layer{display:grid;grid-template-columns:42px 1fr auto;gap:18px;align-items:center;margin-top:12px;padding:15px 18px}.layer p{font-size:16px;margin-top:2px}
    .layers{margin-top:20px}`)}
    ${title("Taking it off a PC", "Work down the list. The programs go. Your records stay until you decide otherwise")}
    <div class="layers">
    ${step("sand", "download", "1. Make a last backup", "And copy it somewhere else, so you can always come back.", chip("First", "amber"))}
    ${step("rose", "cross", "2. Close the apps", "Close their windows, and run the Demand Desk’s own uninstall.cmd.", chip("Stop", "amber"))}
    ${step("rose", "clock", "3. Delete the two scheduled tasks", "Central Storage Backup and Business Suite Updates, in Task Scheduler.", go)}
    ${step("rose", "trash", "4. Delete the programs", "The Business Suite folder, the Start menu folder and the private Node.js and Python.", go)}
    ${step("rose", "wrench", "5. Clear the settings", "The variables you added for your account, such as SHIPPING_DATA_ROOT.", go)}
    ${step("", "folder", "6. Your records", "The shared folder, and the folders that six of the apps keep in your user folder.", keep)}
    ${step("", "archive", "7. Your backups", "Not encrypted. Keep them safe, or delete them once you’re sure.", keep)}
    </div>`;
};

const updates = () => `${flowCss}
  ${title("How an update reaches your PC", "By itself, after a good backup, and at a quiet moment")}
  ${flow([
    {
      app: "On GitHub",
      icon: "box",
      heading: "A new version",
      text: "Once an app’s tests pass, it’s packed with the others into one download. PCs see it once we’ve published it.",
    },
    {
      app: "Your PC",
      icon: "refresh",
      heading: "A quiet look",
      text: "At sign-in and every 15 minutes, the updater checks for one.",
    },
    {
      app: "Your PC",
      icon: "archive",
      heading: "Backup first",
      text: "No good backup, no update. Nothing changes until your records are safe.",
    },
    {
      app: "Your PC",
      icon: "download",
      heading: "Swap the files",
      text: "Only program files. Yours are left alone. If it’s interrupted, the old ones go back.",
    },
    {
      app: "Your PC",
      icon: "check",
      heading: "Restart",
      text: "An open app waits until all its pages are idle, then restarts by itself.",
    },
  ])}
  <div class="ends">
    <div class="card">${badge("wrench", "sand")}<p><b>Changed a program file yourself?</b> That app is left as it is and the status says so.</p></div>
    <div class="card">${badge("clock", "sand")}<p><b>Want to wait?</b> Disable the task in Task Scheduler. Enable it again when you’re ready.</p></div>
  </div>`;
const flowCss = css(`
  .step{padding:15px}.step p{font-size:15.500px;line-height:1.36}.next{flex-basis:24px}.next svg{width:19px;height:19px}
  .ends{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}.ends .card{display:flex;gap:14px;align-items:center}.ends p{font-size:16px;color:#3b4a61}`);

const carriers = () => `${flowCss}
  ${title("Labels without typing the address again", "Optional, and off until you turn it on in Settings")}
  ${flow([
    {
      app: "shipping",
      icon: "box",
      heading: "Pack a shipment",
      text: "Choose <b>Label with UPS WorldShip</b> or <b>FedEx Ship Manager</b>.",
      end: `<code>ToShip.csv</code>`,
    },
    {
      app: "Their program",
      icon: "printer",
      heading: "Print the label",
      text: "It reads the address from the file. You choose the service and weigh the box.",
    },
    {
      app: "Their program",
      icon: "file",
      heading: "Write it down",
      text: "It adds the shipment number and tracking number to a second file.",
      end: `<code>Shipped.csv</code>`,
    },
    {
      app: "shipping",
      icon: "check",
      heading: "Tracking appears",
      text: "The number shows up within seconds, as a link to the carrier.",
      end: chip("Label made", "green"),
    },
  ])}
  <p class="note">Files on your own PC. This app never contacts UPS or FedEx, and needs no account or key of theirs.</p>`;

// Counts read from the test files by make.mjs.
const tests = ({ counts }) => {
  const areas = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const most = areas[0][1];
  const all = areas.reduce((n, [, v]) => n + v, 0);
  return `${css(`
    .chart{margin-top:20px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px 24px}
    .line{display:grid;grid-template-columns:390px 1fr;align-items:center;gap:16px;margin:9px 0}
    .line .track{display:flex;align-items:center;gap:10px}.line i{display:block;height:18px;background:var(--green);border-radius:0 4px 4px 0}
    .line b{font-size:16px}.line span{font-size:16px}`)}
    ${title(`${all} automated tests, run on every change`, "What they cover, by number of tests")}
    <div class="chart">${areas
      .map(
        ([name, n]) =>
          `<div class="line"><span>${name}</span><div class="track"><i style="width:${(n / most) * 430}px"></i><b>${n}</b></div></div>`,
      )
      .join("")}</div>
    <p class="note">Browser tests also receive, ship and return goods in Chrome, Edge, Firefox and Safari, from phone to desktop.</p>`;
};

// Units by day, added up from the sample dock's own shared files.
const twoWeeks = ({ days }) => {
  const step = 69;
  const scale = 4;
  const zero = 176;
  const height = zero + 84;
  const bar = (x, n, up, fill) => {
    if (!n) return "";
    const h = n * scale;
    const y = up ? zero - h - 1 : zero + 1;
    const r = Math.min(4, h);
    const path = up
      ? `M${x} ${zero - 1}v${-(h - r)}q0 ${-r} ${r} ${-r}h${24 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`
      : `M${x} ${zero + 1}v${h - r}q0 ${r} ${r} ${r}h${24 - 2 * r}q${r} 0 ${r} ${-r}v${-(h - r)}z`;
    return `<path d="${path}" fill="${fill}"/><text x="${x + 12}" y="${up ? y - 7 : zero + h + 20}" text-anchor="middle" font-weight="700" font-size="15">${n}</text>`;
  };
  return `${css(`
    .chart{margin-top:20px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 24px 14px}
    svg text{fill:var(--ink);font-family:Inter,system-ui,sans-serif}.legend{display:flex;gap:26px;font-size:16px;font-weight:600}`)}
    ${title("Two weeks at the sample dock", "Units in and out each day, added up from the app’s shared files")}
    <div class="chart">
      <div class="legend"><span><span class="key" style="background:var(--green)"></span>Units that came in</span><span><span class="key" style="background:var(--blue)"></span>Units that went out</span></div>
      <svg width="918" height="${height + 26}" viewBox="0 0 918 ${height + 26}" style="display:block;margin-top:6px">
        <line x1="0" x2="918" y1="${zero}" y2="${zero}" stroke="#9fb0c3"/>
        ${days
          .map(({ day, came, went }, i) => {
            const x = 10 + i * step + (step - 24) / 2;
            return (
              bar(x, came, true, "#0b8a78") +
              bar(x, went, false, "#3f6fd8") +
              `<text x="${x + 12}" y="${height + 18}" text-anchor="middle" font-size="15" style="fill:#53627a">${day}</text>`
            );
          })
          .join("")}
      </svg></div>
    <p class="note">Made-up data for December 2026. The app doesn’t draw this chart. It shows what you can do with your own records, because they are plain files.</p>`;
};

const hero = ({ screens }) => `${css(`
  #picture{height:560px;padding:0;background:radial-gradient(900px 520px at 84% 12%,#14535a 0,#112c40 46%,#0e1a2d 100%);color:#fff;border-radius:22px}
  .lanes{position:absolute;inset:0;background:repeating-linear-gradient(115deg,transparent 0 58px,rgb(255 255 255/3%) 58px 60px)}
  .words{position:absolute;left:48px;top:62px;width:404px}
  .words h1{font-size:49px;line-height:1.04;letter-spacing:-.035em}.words .lead{text-wrap:balance;color:#c5d3e4;font-size:20.500px;line-height:1.42;margin-top:20px}
  .tag{display:inline-flex;align-items:center;gap:9px;padding:6px 13px 6px 10px;border-radius:30px;background:rgb(95 208 191/16%);color:#8fe6d8;font-weight:600;font-size:15px;margin-bottom:22px}
  .tag svg{width:20px;height:20px}
  .points{display:grid;gap:11px;margin-top:26px;font-size:17px;color:#e5edf6}.points div{display:flex;gap:11px;align-items:center}.points svg{color:#5fd0bf;width:21px;height:21px}
  .window{position:absolute;left:492px;top:58px;width:760px;border:0;border-radius:14px;box-shadow:0 26px 70px rgb(0 0 0/46%)}
  .phone{position:absolute;right:34px;bottom:-128px;width:216px;box-shadow:0 26px 60px rgb(0 0 0/55%);border-width:20px 7px 7px;border-radius:33px}.phone img{border-radius:0}`)}
  <div class="lanes"></div>
  <div class="words"><span class="tag">${icon("truck")}Shipping &amp; Receiving</span>
    <h1>Every box in. Every box out.</h1>
    <p class="lead">A dock app for small makers. See what’s coming, what’s here and what has to go out.</p>
    <div class="points"><div>${icon("check")}Runs on your own Windows PC</div><div>${icon("check")}Works on a phone at the dock door</div><div>${icon("check")}Ties into six sister apps</div></div></div>
  <div class="window"><img src="${screens.heroWindow}"></div>
  <div class="phone"><img src="${screens.heroPhone}"></div>`;

// GitHub shows this one, 1280 by 640, where people share a link to the repository.
const social = (data) =>
  hero(data) +
  css("#picture { zoom: 1.23077; height: 520px; border-radius: 0 }");

const phones = ({ screens }) => `${css(`
  #picture{background:linear-gradient(160deg,#11303f,#0f1b2e);color:#fff;padding-bottom:0;height:640px}
  .lead{color:#c5d3e4}.trio{display:grid;grid-template-columns:repeat(3,1fr);gap:34px;margin-top:26px;justify-items:center}
  .trio figure{margin:0;width:276px}.trio figcaption{font-weight:600;font-size:17px;margin-bottom:12px;text-align:center}
  .phone{box-shadow:0 20px 50px rgb(0 0 0/45%);border-radius:36px}`)}
  ${title("The same app at the dock door", "Big buttons, and nothing to install on the phone")}
  <div class="trio">
    <figure><figcaption>See what’s due</figcaption><div class="phone"><img src="${screens.phoneExpected}"></div></figure>
    <figure><figcaption>Count it in</figcaption><div class="phone"><img src="${screens.phoneArrival}"></div></figure>
    <figure><figcaption>Send it out</figcaption><div class="phone"><img src="${screens.phoneShip}"></div></figure>
  </div>`;

export const pictures = {
  hero,
  "social-preview": social,
  phones,
  "suite-map": suiteMap,
  "order-journey": journey,
  quantities,
  "goods-in": receiving,
  "goods-out": shipping,
  "goods-back": returns,
  "who-keeps-what": ownership,
  "shared-files": sharedFiles,
  "backup-layers": backups,
  "on-your-pc": onYourPc,
  uninstall,
  updates,
  "carrier-labels": carriers,
  tests,
  "two-weeks": twoWeeks,
};
