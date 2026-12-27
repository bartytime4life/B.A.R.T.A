// The drawings in docs/images. scripts/pictures.mjs opens each one in Chrome, with the
// app's own font and icons, and takes its picture. `uses` names pictures of the app that
// a drawing puts in a frame. A drawing with `paper` becomes a PDF.
const logo =
  '<svg class="logo" viewBox="0 0 36 39"><path fill="#36d6bc" d="M1 10 18 1l17 9-17 9z"/><path fill="#14ad9d" d="M1 14l17 9 17-9v6l-17 9-17-9z"/><path fill="#83f1d6" d="M1 24l17 9 17-9v5l-17 9-17-9z"/></svg>';
const icon = (name) => `<i data-lucide="${name}"></i>`;
const repeat = (count, text) => Array(count).fill(text).join("");

const base = `
  @font-face { font-family: Inter; src: url(/assets/inter.woff2); font-weight: 100 900; }
  * { box-sizing: border-box; margin: 0; }
  html { background: none; }
  body { font: 15px/1.45 Inter; color: #182438; background: none; -webkit-font-smoothing: antialiased; }
  .sheet { position: relative; overflow: hidden; border-radius: 18px; background: #f3f6fa; }
  h2 { font-size: 23px; line-height: 1.25; letter-spacing: -0.02em; }
  h3 { font-size: 17px; line-height: 1.25; letter-spacing: -0.01em; }
  .soft { color: #5b6a80; }
  .card { background: #fff; border: 1px solid #e1e7ee; border-radius: 13px; box-shadow: 0 2px 5px #1f334a0a; }
  .tile { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 11px; color: #078877; background: #e0f4f0; }
  .tile svg { width: 21px; height: 21px; }
  .navy { color: #fff; background: linear-gradient(140deg, #101e32, #193850 62%, #0d605b); border: 0; }
  code { font: 500 13px/1.4 ui-monospace, "DejaVu Sans Mono", monospace; letter-spacing: -0.02em; }
  svg.lines { position: absolute; inset: 0; pointer-events: none; }
`;
const page = (width, height, style, body) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>Purchasing Manager</title><style>${base}
  .sheet { width: ${width}px; height: ${height}px; }
  ${style}</style><div class="sheet">${body}</div>`;

// One order of 40 brackets, of which 24 have come. The same story opens the README.
const flow = [
  {
    name: "Need",
    who: "Planner",
    icon: "trending-down",
    show: `<div class="stock"><b>6 left</b><div class="track"><s></s><u></u></div><span>reorder at 20</span></div>`,
    text: "Stock runs low, or the plan needs more.",
  },
  {
    name: "Request",
    who: "Requester",
    icon: "clipboard-list",
    show: `<div class="boxes">${repeat(40, "<b></b>")}</div>`,
    text: "40 brackets, by a date, for a project.",
  },
  {
    name: "Approval",
    who: "Approver",
    icon: "badge-check",
    show: `<div class="pair"><b>MH</b>${icon("arrow-right")}<b class="yes">SO${icon("check")}</b></div><span class="note">a second pair of eyes</span>`,
    text: "Someone else says yes, or you, if you work alone.",
  },
  {
    name: "Order",
    who: "Buyer",
    icon: "shopping-cart",
    show: `<div class="boxes">${repeat(40, '<b class="due"></b>')}</div>`,
    text: "Sent with the agreed price and date.",
  },
  {
    name: "Delivery",
    who: "Receiver",
    icon: "package-check",
    show: `<div class="boxes">${repeat(24, '<b class="in"></b>')}${repeat(16, '<b class="due"></b>')}</div>`,
    text: "24 arrive and go into stock. 16 stay open.",
  },
  {
    name: "Bill",
    who: "Finance",
    icon: "receipt-text",
    show: `<dl><dt>Ordered</dt><dd>40</dd><dt>Received</dt><dd>24</dd><dt>Billed</dt><dd>40</dd></dl><span class="note stop">${icon("pause")}payment waits</span>`,
    text: "Ledger pays once the goods are here.",
  },
];

// The sister apps, in the order that a customer's order goes through them.
const apps = [
  {
    name: "Sales",
    icon: "handshake",
    text: "Quotes and customer orders",
    gives: "Reads only",
    quiet: true,
  },
  {
    name: "Production Demand Desk",
    icon: "calendar-range",
    text: "What to build, and the parts that takes",
    gives: "Demand, parts needed",
  },
  {
    name: "Purchasing Manager",
    text: "Requests, approvals, orders, stock",
    gives: "Orders, receipts, stock",
    main: true,
  },
  {
    name: "Shipping & Receiving",
    icon: "truck",
    text: "What reaches and leaves the dock",
    gives: "Arrivals, returns",
  },
  {
    name: "Ledger",
    icon: "landmark",
    text: "Bills, payments and the books",
    gives: "Bills, payments",
  },
];

export const drawings = {
  "purchase-flow": {
    width: 1000,
    height: 424,
    html: () =>
      page(
        1000,
        424,
        `
        header { display: flex; justify-content: space-between; align-items: center; padding: 26px 28px 0; }
        .key { display: flex; gap: 17px; font-size: 14px; color: #5b6a80; }
        .key span { display: flex; align-items: center; gap: 7px; }
        .key b, .boxes b { width: 12px; height: 12px; border-radius: 3.5px; border: 1.5px dashed #9cadc0; }
        b.due { border: 0 !important; background: #8ad3c6; }
        b.in { border: 0 !important; background: #078877; }
        ol { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; padding: 0; margin: 27px 28px 0; list-style: none; }
        li { position: relative; text-align: center; }
        li .tile { position: relative; z-index: 1; width: 52px; height: 52px; margin: 0 auto 11px; border-radius: 50%; color: #fff; background: #0b7f73; border: 5px solid #f3f6fa; }
        li:nth-child(6) .tile { background: #b7680b; }
        li:not(:last-child)::after { content: ""; position: absolute; top: 25px; left: calc(50% + 27px); width: calc(100% - 44px); height: 2px; background: #a9d9d1; }
        li:not(:last-child)::before { content: ""; position: absolute; top: 21px; left: calc(100% - 1px); width: 8px; height: 8px; border: solid #58b3a5; border-width: 2px 2px 0 0; rotate: 45deg; z-index: 1; background: none; }
        .who { font-size: 13.5px; color: #5b6a80; margin: 2px 0 12px; }
        .card { height: 124px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 9px; }
        li p { font-size: 14px; line-height: 1.42; margin-top: 12px; color: #3c4a5f; padding: 0 1px; }
        .boxes { display: grid; grid-template-columns: repeat(8, 12px); gap: 4px; }
        .stock { width: 112px; text-align: left; font-size: 13.5px; color: #5b6a80; }
        .stock b { font-size: 17px; color: #182438; }
        .track { position: relative; height: 10px; border-radius: 5px; background: #e6ebf1; margin: 7px 0 11px; }
        .track u { position: absolute; inset: 0 auto 0 0; width: 21%; border-radius: 5px 2px 2px 5px; background: #cf4a43; }
        .track s { position: absolute; left: 66%; top: -4px; width: 2.5px; height: 18px; border-radius: 2px; background: #182438; }
        .pair { display: flex; align-items: center; gap: 7px; color: #7c8ba0; }
        .pair > svg { width: 17px; }
        .pair b { position: relative; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; font-size: 13px; color: #44546b; background: #e8edf3; }
        .pair .yes { color: #066c5f; background: #d3f1ea; }
        .yes svg { position: absolute; right: -5px; bottom: -4px; width: 18px; height: 18px; padding: 3px; border-radius: 50%; color: #fff; background: #078877; border: 2px solid #fff; stroke-width: 4; }
        .note { display: flex; align-items: center; gap: 5px; font-size: 12.5px; color: #5b6a80; white-space: nowrap; }
        .stop { color: #9a5503; font-weight: 600; }
        .stop svg { width: 14px; height: 14px; }
        dl { display: grid; grid-template-columns: auto auto; gap: 2px 16px; font-size: 13.5px; text-align: left; color: #5b6a80; }
        dd { font-weight: 650; color: #182438; text-align: right; font-variant-numeric: tabular-nums; }`,
        `<header><h2>One order for 40 brackets</h2><div class="key"><span><b></b>requested</span><span><b class="due"></b>on order</span><span><b class="in"></b>in stock</span></div></header>
        <ol>${flow
          .map(
            (step) =>
              `<li><div class="tile">${icon(step.icon)}</div><h3>${step.name}</h3><div class="who">${step.who}</div><div class="card">${step.show}</div><p>${step.text}</p></li>`,
          )
          .join("")}</ol>`,
      ),
  },

  "suite-map": {
    width: 1000,
    height: 626,
    html: () =>
      page(
        1000,
        626,
        `
        .row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 18px; margin: 26px 26px 0; }
        .app { position: relative; padding: 17px 15px 15px; height: 178px; }
        .app h3 { font-size: 16.5px; margin: 12px 0 5px; }
        .app p { font-size: 14px; line-height: 1.4; color: #5b6a80; }
        .app .logo { display: block; width: 39px; height: 42px; }
        .navy p { color: #c4d8df; }
        .row.top .app:not(:last-child)::after { content: ""; position: absolute; top: 32px; right: -14px; width: 9px; height: 9px; border: solid #7d90a7; border-width: 2.5px 2.5px 0 0; rotate: 45deg; }
        .links { display: grid; grid-template-columns: repeat(5, 1fr); gap: 18px; margin: 0 26px; height: 92px; }
        .links div { position: relative; display: flex; justify-content: center; align-items: center; }
        .links div::before { content: ""; position: absolute; inset: 0 auto 0 calc(50% - 1px); width: 2px; background: #a5b4c6; }
        .links span { position: relative; padding: 5px 11px; border-radius: 20px; font-size: 13px; font-weight: 550; color: #066c5f; background: #dff4ef; box-shadow: 0 0 0 4px #f3f6fa; white-space: nowrap; }
        .links .quiet span { color: #526279; background: #e5ebf2; }
        .links div::after, .links .both i { content: ""; position: absolute; left: calc(50% - 5px); width: 10px; height: 10px; border: solid #8295ab; border-width: 2px 0 0 2px; }
        .links div::after { top: 5px; rotate: 45deg; }
        .links .both i { bottom: 6px; rotate: 225deg; }
        .folder { display: flex; align-items: center; gap: 19px; margin: 0 26px; padding: 0 26px; height: 104px; border-radius: 15px; }
        .folder .tile { width: 54px; height: 54px; color: #83f1d6; background: #ffffff17; }
        .folder .tile svg { width: 27px; height: 27px; }
        .folder h2 { font-size: 21px; }
        .folder p { color: #c4d8df; margin-top: 3px; }
        .down { height: 48px; position: relative; margin: 0 26px; }
        .down i { position: absolute; top: 0; bottom: 0; width: 2px; background: #a5b4c6; }
        .down i::after { content: ""; position: absolute; left: -4px; bottom: 6px; width: 10px; height: 10px; border: solid #8295ab; border-width: 0 2px 2px 0; rotate: 45deg; }
        .row.low { grid-template-columns: repeat(4, 1fr); margin-top: 0; }
        .low .app { display: grid; grid-template-columns: 42px 1fr; gap: 0 13px; height: 150px; align-content: start; padding: 17px 14px; }
        .low h3 { margin: 0; align-self: center; font-size: 16px; }
        .low p { grid-column: 1 / 3; margin-top: 12px; }
        .extra { background: none; border: 1.5px dashed #a9b8c9; box-shadow: none; }
        .extra .tile { color: #526279; background: #e5ebf2; }`,
        `<div class="row top">${apps
          .map(
            (app) =>
              `<div class="card app${app.main ? " navy" : ""}">${app.main ? logo : `<div class="tile">${icon(app.icon)}</div>`}<h3>${app.name}</h3><p>${app.text}</p></div>`,
          )
          .join("")}</div>
        <div class="links">${apps.map((app) => `<div class="${app.quiet ? "quiet" : "both"}"><i></i><span>${app.gives}</span></div>`).join("")}</div>
        <div class="folder navy"><div class="tile">${icon("folder-sync")}</div><div><h2>One shared folder on the PC’s own disk</h2><p>Each app adds files of its own and reads the others’. No app can change another’s records.</p></div></div>
        <div class="down"><i style="left:calc(12.5% - 8px)"></i><i style="left:calc(37.5% - 4px)"></i><i style="left:calc(62.5% + 3px)"></i></div>
        <div class="row low">
          <div class="card app"><div class="tile">${icon("scan-search")}</div><h3>Operations</h3><p>Compares the apps and lists whatever doesn’t agree.</p></div>
          <div class="card app"><div class="tile">${icon("list-checks")}</div><h3>Workflow</h3><p>Turns open work into tasks for each person.</p></div>
          <div class="card app"><div class="tile">${icon("archive-restore")}</div><h3>Central Storage Backup</h3><p>Copies every app’s records each day and brings updates.</p></div>
          <div class="card app extra"><div class="tile">${icon("wrench")}</div><h3>Maintenance</h3><p>Separate and optional. Low spare parts reach the buyer as a task in Workflow.</p></div>
        </div>`,
      ),
  },

  "install-map": {
    width: 1000,
    height: 470,
    html: () =>
      page(
        1000,
        470,
        `
        .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; margin: 104px 28px 0; }
        .card { position: relative; padding: 21px 20px 0; height: 334px; }
        .head { display: flex; align-items: center; gap: 13px; }
        .card p { margin-top: 14px; color: #3c4a5f; }
        code { display: block; margin-top: 14px; padding: 9px 11px; border-radius: 8px; color: #2b3a50; background: #f0f4f8; overflow-wrap: anywhere; }
        .end { position: absolute; left: 20px; right: 20px; bottom: 17px; padding-top: 13px; border-top: 1px solid #e6ebf1; display: flex; align-items: center; gap: 9px; font-size: 14px; color: #3c4a5f; }
        .end svg { width: 17px; height: 17px; flex: none; color: #5b6a80; }
        .records { border: 2px solid #0b9484; padding: 20px 19px 0; }
        .above { position: absolute; top: 24px; left: 28px; right: 28px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; justify-items: center; }
        .from { display: flex; align-items: center; gap: 9px; height: 40px; padding: 0 15px; border-radius: 20px; font-size: 14.5px; font-weight: 600; background: #fff; border: 1px solid #dbe3ec; }
        .from svg { width: 18px; height: 18px; color: #078877; }
        .guard { color: #066c5f; background: #dff4ef; border-color: #b6e2d9; }`,
        `<svg class="lines" width="1000" height="470" fill="none" stroke="#8295ab" stroke-width="2">
          <path d="M174 64v34m-5-6 5 6 5-6"/><path d="M826 64v34m-5-6 5 6 5-6"/>
        </svg>
        <div class="above">
          <div class="from">${icon("refresh-cw")}Updates replace this</div>
          <div class="from guard">${icon("shield-check")}Updates never touch this</div>
          <div class="from">${icon("copy")}A new copy every day</div>
        </div>
        <div class="row">
          <div class="card"><div class="head"><div class="tile">${icon("app-window")}</div><h3>The program</h3></div><p>The files you download. They are the same for everyone and hold nobody’s records.</p><code>%LOCALAPPDATA%\\Programs\\<br>Business Suite\\<br>Purchasing Manager</code><div class="end">${icon("trash-2")}Uninstalling removes it</div></div>
          <div class="card records"><div class="head"><div class="tile">${icon("database")}</div><h3>Your records</h3></div><p>One file with all orders and stock. It is in the shared folder, or beside the program if there is none.</p><code>C:\\SiteData\\<br>purchasing\\<br>purchasing.sqlite</code><div class="end">${icon("save")}Save a copy before you uninstall</div></div>
          <div class="card"><div class="head"><div class="tile">${icon("archive")}</div><h3>The backups</h3></div><p>Everything needed to start again on another PC, also from before each update.</p><code>%USERPROFILE%\\<br>Central Storage Backups</code><div class="end">${icon("hand")}Stay until you delete them</div></div>
        </div>`,
      ),
  },

  architecture: {
    width: 1000,
    height: 528,
    html: () =>
      page(
        1000,
        528,
        `
        .col { position: absolute; }
        .label { font-size: 13px; font-weight: 600; color: #5b6a80; margin-bottom: 10px; }
        .device { display: flex; align-items: center; gap: 13px; padding: 14px; width: 226px; height: 88px; }
        .device + .device { margin-top: 13px; }
        .device p { font-size: 13.5px; line-height: 1.35; color: #5b6a80; margin-top: 2px; }
        .device h3 { font-size: 15.5px; }
        .device .tile { flex: none; }
        .server { left: 336px; top: 28px; width: 328px; height: 472px; border-radius: 17px; padding: 22px 21px; }
        .server header { display: flex; align-items: center; gap: 13px; margin-bottom: 19px; }
        .server .logo { width: 34px; }
        .server header p { font-size: 13.5px; color: #b9ced6; }
        .step { display: grid; grid-template-columns: 30px 1fr; gap: 0 12px; padding: 12px 13px; border-radius: 11px; background: #ffffff12; }
        .step + .step { margin-top: 10px; }
        .step b { grid-row: 1 / 3; display: grid; place-items: center; width: 28px; height: 28px; margin-top: 1px; border-radius: 50%; font-size: 13.5px; color: #0e2f3f; background: #83f1d6; }
        .step h3 { font-size: 15.5px; }
        .step p { font-size: 13.5px; line-height: 1.38; color: #c4d8df; margin-top: 2px; }
        .right { left: 774px; width: 198px; }
        .file { padding: 17px 16px; }
        .file h3 { font-size: 15.5px; margin: 11px 0 3px; }
        .file p { font-size: 13.5px; line-height: 1.38; color: #5b6a80; }
        .say { position: absolute; font-size: 13px; line-height: 1.3; color: #526279; text-align: center; }`,
        `<svg class="lines" width="1000" height="528" fill="none" stroke="#8295ab" stroke-width="2">
          <path d="M262 251h66m-6-5 6 5-6 5"/><path d="M328 281h-66m6-5-6 5 6 5"/>
          <path d="M671 104h95m-6-5 6 5-6 5"/>
          <path d="M873 185v29m-5-6 5 6 5-6"/>
          <path d="M671 407h95m-6-5 6 5-6 5"/><path d="M766 437h-95m6-5-6 5 6 5"/>
        </svg>
        <div class="col" style="left:28px;top:92px"><div class="label">The browsers</div>
          <div class="card device"><div class="tile">${icon("monitor")}</div><div><h3>This PC</h3><p>Always, with or without internet</p></div></div>
          <div class="card device"><div class="tile">${icon("tablet-smartphone")}</div><div><h3>Your team</h3><p>Over HTTPS, if you turn that on</p></div></div>
          <div class="card device"><div class="tile">${icon("package")}</div><div><h3>Suppliers</h3><p>Only their own orders</p></div></div>
        </div>
        <div class="say" style="left:257px;top:223px;width:76px">a command</div><div class="say" style="left:257px;top:292px;width:76px">the result</div>
        <div class="col server navy"><header>${logo}<div><h2 style="font-size:19px">One Node.js server</h2><p>Four steps for every change</p></div></header>
          <div class="step"><b>1</b><h3>Who is asking?</h3><p>Sign-in, role and the version they last saw</p></div>
          <div class="step"><b>2</b><h3>Is it allowed?</h3><p>Rules, limits and a second person where needed</p></div>
          <div class="step"><b>3</b><h3>Save all of it or nothing</h3><p>Stock, alerts and the activity record in one go</p></div>
          <div class="step"><b>4</b><h3>Tell the others</h3><p>Open pages follow within 1.3 seconds</p></div>
        </div>
        <div class="col right" style="top:28px"><div class="card file"><div class="tile">${icon("database")}</div><h3>One SQLite file</h3><p>All of your records, on your own disk</p></div></div>
        <div class="col right" style="top:222px"><div class="card file" style="padding:13px 16px"><h3 style="margin:0 0 2px">A copy every day</h3><p>Kept for 14 days</p></div></div>
        <div class="say" style="left:668px;top:379px;width:100px">orders, stock</div><div class="say" style="left:668px;top:447px;width:100px">needs, bills</div>
        <div class="col right" style="top:350px"><div class="card file"><div class="tile">${icon("folder-sync")}</div><h3>The shared folder</h3><p>Files for the other apps, and theirs for this one</p></div></div>`,
      ),
  },

  phones: {
    width: 1000,
    height: 640,
    uses: ["phone-overview", "phone-order", "phone-receiving"],
    html: (shown) =>
      page(
        1000,
        640,
        `
        .sheet { background: linear-gradient(140deg, #101e32, #193850 62%, #0d605b); }
        .phone { position: absolute; width: 268px; border-radius: 38px; padding: 9px; background: #0a1422; box-shadow: 0 26px 60px #0000006b, inset 0 0 0 1.5px #4b5f77; }
        .phone img { display: block; width: 100%; border-radius: 30px; }`,
        ["phone-overview", "phone-order", "phone-receiving"]
          .map(
            (name, i) =>
              `<div class="phone" style="left:${58 + i * 308}px;top:${i === 1 ? 32 : 66}px"><img src="${shown[name]}"></div>`,
          )
          .join(""),
      ),
  },

  // The app in its window, for the front page.
  hero: {
    width: 1200,
    height: 810,
    scale: 1.5,
    uses: ["screen"],
    html: (shown) =>
      page(
        1200,
        810,
        `
        .sheet { background: linear-gradient(150deg, #dfeaf1, #d5efe9); }
        .frame { position: absolute; inset: 38px 44px auto; border-radius: 13px; overflow: hidden; box-shadow: 0 30px 70px #17324b3d, 0 0 0 1px #17324b1c; }
        .bar { display: flex; gap: 8px; align-items: center; height: 32px; padding: 0 14px; background: #e9eef4; }
        .bar i { width: 11px; height: 11px; border-radius: 50%; background: #bccadb; }
        .bar span { margin: 0 auto; transform: translateX(-28px); font-size: 12.5px; color: #5b6a80; }
        img { display: block; width: 100%; }`,
        `<div class="frame"><div class="bar"><i></i><i></i><i></i><span>127.0.0.1:4321</span></div><img src="${shown.screen}"></div>`,
      ),
  },

  // One page to pass on, on US Letter.
  brief: {
    width: 816,
    height: 1056,
    paper: true,
    uses: ["paper"],
    html: (shown) =>
      page(
        816,
        1056,
        `
        .sheet { border-radius: 0; background: #fff; font-size: 13.5px; }
        header { display: flex; gap: 44px; height: 318px; padding: 34px 48px 0; color: #fff; background: linear-gradient(140deg, #101e32, #193850 62%, #0d605b); }
        .brand { display: flex; align-items: center; gap: 11px; font-size: 18px; font-weight: 650; letter-spacing: -0.01em; }
        .brand .logo { width: 29px; }
        h1 { margin: 19px 0 12px; font-size: 36px; line-height: 1.1; letter-spacing: -0.035em; }
        h1 em { font-style: normal; color: #7be3d0; }
        header p { font-size: 14.5px; line-height: 1.5; color: #d2e2e8; }
        .order { flex: none; width: 236px; height: 184px; margin-top: 8px; padding: 17px 20px; border-radius: 13px; color: #182438; background: #fff; }
        .order h3 { display: flex; justify-content: space-between; align-items: center; font-size: 14.5px; }
        .order h3 span { padding: 0 9px; border-radius: 9px; font-size: 11.5px; line-height: 19px; font-weight: 600; color: #8a4b00; background: #fff0d6; }
        .boxes { display: grid; grid-template-columns: repeat(8, 17px); justify-content: space-between; gap: 6px 0; margin: 15px 0 14px; }
        .boxes b, .key b { width: 17px; height: 13px; border-radius: 3.5px; background: #078877; }
        .boxes .open, .key .open { border: 1.4px dashed #c47710; background: #fff8ec; }
        .key { display: flex; justify-content: space-between; font-size: 12.5px; color: #44546b; }
        .key span { display: flex; align-items: center; gap: 6px; }
        .key b { width: 12px; height: 12px; }
        .shot { position: relative; width: 720px; height: 391px; margin: -56px 48px 0; overflow: hidden; border: 1px solid #c9d4e0; border-radius: 12px; background: #fff; }
        .shot div { display: flex; gap: 6px; height: 23px; padding: 7px 12px; background: #e9eef4; }
        .shot div i { width: 9px; height: 9px; border-radius: 50%; background: #bccadb; }
        .shot img { display: block; width: 100%; }
        .three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 27px; margin: 21px 48px 0; }
        .three p, .facts li, .facts p { margin-top: 5px; color: #44546b; line-height: 1.47; }
        .tile { width: 34px; height: 34px; margin-bottom: 9px; border-radius: 9px; }
        .tile svg { width: 18px; height: 18px; }
        h3 { font-size: 15px; }
        .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 27px; margin: 17px 48px 0; padding-top: 15px; border-top: 1px solid #dfe6ee; font-size: 13px; }
        .facts ul { padding: 0; list-style: none; }
        .facts li { display: flex; gap: 7px; }
        .facts svg { flex: none; width: 13px; height: 13px; margin-top: 3px; color: #078877; stroke-width: 3; }
        a { font-weight: 600; color: #066c5f; text-decoration: none; }
        footer { position: absolute; inset: auto 48px 26px; }
        footer div { display: flex; align-items: center; justify-content: space-between; gap: 30px; padding: 14px 20px; border-radius: 12px; background: #e3f4f0; }
        footer small { display: block; margin-top: 10px; font-size: 11px; color: #5b6a80; }`,
        `<header><div><div class="brand">${logo}Purchasing Manager</div><h1>You ordered 40.<br><em>The truck brings 24.</em></h1>
          <p>Production needs to know what it can build. The buyer has to chase the rest. Finance wonders why the bill says 40. Here, all of them look at the same order.</p></div>
          <section class="order"><h3>Rack bracket<span>Partial</span></h3><div class="boxes">${repeat(24, "<b></b>")}${repeat(16, '<b class="open"></b>')}</div><div class="key"><span><b></b>24 are here</span><span><b class="open"></b>16 to come</span></div></section></header>
        <div class="shot"><div><i></i><i></i><i></i></div><img src="${shown.paper}" alt="The overview of the app, with spend, open orders, approvals and late deliveries"></div>
        <main><section class="three">
          <div><div class="tile">${icon("badge-check")}</div><h3>Every order has a yes behind it</h3><p>Approvals follow the amount and the budget. Each step keeps a name and a time.</p></div>
          <div><div class="tile">${icon("package-check")}</div><h3>What is missing stays visible</h3><p>Book in what really came. The rest stays open until it arrives or you close it.</p></div>
          <div><div class="tile">${icon("bell-ring")}</div><h3>Problems find an owner</h3><p>Late, short or failed goods land on one list, each with a name and a date.</p></div></section>
        <section class="facts">
          <div><h3>What you need</h3><ul>${["One PC with Windows 10 or 11", "A browser on every other device", "No cloud account needed"].map((line) => `<li>${icon("check")}${line}</li>`).join("")}</ul></div>
          <div><h3>Alone or connected</h3><p>It works by itself, or passes orders along with its sister apps for sales, production, shipping and the books.</p></div>
          <div><h3>Try it in two minutes</h3><p>A made-up bike maker with a year of purchasing comes with it. <a href="https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager#see-it-in-two-minutes">Download it from GitHub</a></p></div></section></main>
        <footer><div><p><b>Planning a pilot?</b> Bring one example order, one delivery that went wrong and the names of the teams involved.</p><a href="https://bartaaisolutions.com/#contact">bartaaisolutions.com</a></div>
          <small>Every record on this page is made up. github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager</small></footer>`,
      ),
  },

  // What GitHub and chat apps show with a link to this repository.
  "social-preview": {
    width: 1280,
    height: 640,
    scale: 1,
    uses: ["screen"],
    html: (shown) =>
      page(
        1280,
        640,
        `
        .sheet { border-radius: 0; color: #fff; background: linear-gradient(135deg, #0c182a, #17354c 58%, #0d605b); }
        .words { position: absolute; left: 70px; top: 108px; width: 500px; }
        .words .logo { width: 62px; }
        h1 { font-size: 64px; line-height: 1.06; letter-spacing: -0.035em; margin: 26px 0 20px; }
        .words p { font-size: 27px; line-height: 1.38; color: #cfe1e6; }
        .words ul { display: flex; gap: 10px; padding: 0; margin-top: 34px; list-style: none; }
        .words li { padding: 9px 17px; border-radius: 30px; font-size: 18px; font-weight: 550; color: #a8f3e0; background: #ffffff14; }
        .shot { position: absolute; left: 632px; top: 82px; width: 960px; border-radius: 14px; overflow: hidden; box-shadow: 0 40px 90px #00000073, 0 0 0 1px #ffffff2b; transform: perspective(2200px) rotateY(-13deg) rotateX(3deg); transform-origin: left center; }
        .shot img { display: block; width: 100%; }`,
        `<div class="words">${logo}<h1>Purchasing Manager</h1><p>Know what’s approved, what’s on order and what actually arrived.</p><ul><li>Orders</li><li>Stock</li><li>Suppliers</li></ul></div><div class="shot"><img src="${shown.screen}"></div>`,
      ),
  },
};
