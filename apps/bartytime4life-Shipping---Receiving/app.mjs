const $ = (id) => document.getElementById(id);
// Builds an element. Text is always set as text, so names from files can't add markup.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props))
    if (v === undefined || v === false) continue;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  el.append(
    ...kids
      .flat(Infinity)
      .filter((k) => k !== null && k !== undefined && k !== false),
  );
  return el;
}
const number = (n) => n.toLocaleString();
const date = (s) =>
  new Date(s + "T00:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
async function call(path, body) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body && JSON.stringify(body),
  }).catch(() => {
    throw Error(
      "Can't reach the app. Check that it is running, then try again.",
    );
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(Error(data.error), { status: res.status });
  return data;
}

let state;
let view = "expected";
let form = null; // The order, sale or return being entered.
let search = "";
let told;
function toast(text) {
  $("toast").textContent = text;
  clearTimeout(told);
  told = setTimeout(() => ($("toast").textContent = ""), 5000);
}
// Use DOM methods supported by older embedded browsers too.
function replace(parent, ...kids) {
  parent.textContent = "";
  parent.append(...kids);
}
function show(...kids) {
  replace($("main"), ...kids.flat(Infinity).filter(Boolean));
}

const field = (label, name, props = {}) =>
  h("label", {}, label, h("input", { name, autocomplete: "off", ...props }));
const choose = (label, name, options, value) =>
  h(
    "label",
    {},
    label,
    h(
      "select",
      { name },
      options.map((o) => h("option", { selected: o === value }, o)),
    ),
  );
// A form that sends once, shows any problem beside its button and keeps what was typed.
function ask(button, kids, send, props = {}) {
  const error = h("p", { class: "error", role: "alert" });
  const go = h("button", { class: "primary" }, button);
  return h(
    "form",
    {
      ...props,
      async onsubmit(e) {
        e.preventDefault();
        error.textContent = "";
        go.disabled = true;
        try {
          const entered = !!state;
          await send(e.target.elements, e.target);
          if (entered) globalThis.suiteDrafts?.discard();
        } catch (problem) {
          if (problem.status === 401 && state) return start();
          error.textContent = problem.message;
        } finally {
          go.disabled = false;
        }
      },
    },
    kids,
    error,
    go,
  );
}
async function refresh() {
  state = await call("state");
  render();
  const owner = state.user.id;
  globalThis.suiteDrafts?.start(["Shipping",state.site,owner,state.user.role], {
    active: () => state?.user.id === owner,
    root: () => $("main"),
    context() {
      const kind = form && Object.keys(form)[0];
      return {view, kind, record:kind && form[kind], carrier:form?.carrier?.id, request:form?.key};
    },
    open(d) {
      if (!["expected","arrivals","ship","shipments","checks","settings"].includes(d.view)) return false;
      if (d.kind) {
        const list = {order:state.orders,sale:state.shipping.sales,label:state.shipping.shipments,
          customerReturn:state.shipping.shipments,vendorReturn:state.arrivals}[d.kind];
        const record = list?.find(row => row.id === d.record.id);
        if (!record || JSON.stringify(record) !== JSON.stringify(d.record)) return false;
        form = {[d.kind]:record,key:d.request};
        if (d.kind === "label") form.carrier = state.shipping.carriers.find(c => c.id === d.carrier);
      } else if (d.view !== "expected") return false;
      view = d.view;
      render();
      return true;
    },
    after() {
      if (!form && view === "expected") {
        search = $("main").querySelector("input")?.value || "";
        render();
      }
    },
  });
}

function door(first) {
  globalThis.suiteDrafts?.stop();
  state = undefined;
  replace($("nav"));
  $("site").textContent = "";
  show(
    h(
      "div",
      { class: "card narrow" },
      h("h1", {}, first ? "Create the first account" : "Sign in"),
      first &&
        h(
          "p",
          { class: "muted" },
          "It can receive and ship goods, and add other people.",
        ),
      ask(
        first ? "Create account" : "Sign in",
        [
          first &&
            field("Your name", "name", {
              required: true,
              autocomplete: "name",
            }),
          field("Login", "login", {
            required: true,
            autocomplete: "username",
            autocapitalize: "none",
          }),
          field(
            first ? "Password, at least 12 characters" : "Password",
            "password",
            {
              type: "password",
              required: true,
              minlength: first ? 12 : undefined,
              autocomplete: first ? "new-password" : "current-password",
            },
          ),
        ],
        async (f) => {
          await call(first ? "first" : "sign-in", {
            name: f.name?.value,
            login: f.login.value,
            password: f.password.value,
          });
          await refresh();
        },
      ),
      !first &&
        h("p", {}, h("button", { onclick: forgot }, "Forgot your password?")),
      h("p", {}, h("a", { href: "/help", target: "_blank" }, "Help")),
    ),
  );
}
function forgot() {
  show(
    h(
      "div",
      { class: "card narrow" },
      h("h1", {}, "Forgot your password?"),
      h(
        "p",
        { class: "muted" },
        "An Admin can give you a new one. An Admin with a recovery code can choose a new password here.",
      ),
      ask(
        "Save and sign in",
        [
          field("Login", "login", {
            required: true,
            autocomplete: "username",
            autocapitalize: "none",
          }),
          field("Recovery code", "code", {
            required: true,
            maxlength: 40,
            autocapitalize: "none",
            spellcheck: "false",
          }),
          field("New password, at least 12 characters", "password", {
            type: "password",
            required: true,
            minlength: 12,
            autocomplete: "new-password",
          }),
        ],
        async (f) => {
          await call("recover", {
            login: f.login.value,
            code: f.code.value,
            password: f.password.value,
          });
          await refresh();
          toast("Password changed. That recovery code no longer works");
        },
      ),
      h("p", {}, h("button", { onclick: () => door(false) }, "Back to sign-in")),
    ),
  );
}

// Only a second Admin or a recovery code helps an Admin who forgets the password.
const alone = () =>
  state.people &&
  !state.recovery &&
  state.people.filter((p) => p.active && p.role === "Admin").length === 1;
function recoveryCard() {
  const card = h(
    "section",
    { class: "card" },
    h("h2", {}, "Your recovery code"),
    h(
      "p",
      { class: "muted" },
      state.recovery
        ? `Made ${date(state.recovery.slice(0, 10))}. It lets you choose a new password once if you forget yours. A new code replaces it.`
        : "You have none yet. It lets you choose a new password if you forget yours.",
    ),
    ask(
      state.recovery ? "Make a new code" : "Make a code",
      [
        field("Your password", "current", {
          type: "password",
          required: true,
          autocomplete: "current-password",
        }),
      ],
      async (f) => {
        const { code } = await call("recovery", { current: f.current.value });
        replace(
          card,
          h("h2", {}, "Your recovery code"),
          h("p", { class: "code" }, code),
          h(
            "p",
            {},
            `Write it down with your login, ${state.user.login}, and lock it away. Anyone who has both can open Shipping & Receiving as you.`,
          ),
          h(
            "p",
            {},
            "It works once and is not shown again. Don’t keep it on this computer.",
          ),
          h("button", { class: "primary", onclick: refresh }, "I wrote it down"),
        );
      },
    ),
  );
  return card;
}

const canReceive = () =>
  ["Admin", "Receiver and shipper", "Receiver"].includes(state.user.role);
const canShip = () =>
  ["Admin", "Receiver and shipper", "Shipper"].includes(state.user.role);
function enter(what) {
  // Keep the same random key through retries of this form.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
  form = { ...what, key };
  render();
  scrollTo(0, 0);
}
function leave() {
  globalThis.suiteDrafts?.discard();
  form = null;
  render();
}
function expected() {
  const found = h("div");
  const list = () => {
    const q = search.trim().toLowerCase();
    const orders = state.orders.filter((o) =>
      [o.id, o.vendor, ...o.lines.flatMap((l) => [l.item ?? "", l.name])].some(
        (s) => s.toLowerCase().includes(q),
      ),
    );
    replace(
      found,
      ...(orders.length
        ? orders.map(orderCard)
        : [
            h(
              "p",
              { class: "card muted" },
              q
                ? "No open order matches."
                : "No orders are on their way. Orders appear here once they are issued in Purchasing Manager.",
            ),
          ]),
    );
  };
  list();
  return [
    h("h1", {}, "Expected"),
    h(
      "p",
      { class: "muted" },
      "Open orders from Purchasing Manager, soonest first.",
    ),
    h(
      "label",
      {},
      "Find an order, vendor or item",
      h("input", {
        type: "search",
        value: search,
        oninput: (e) => {
          search = e.target.value;
          list();
        },
      }),
    ),
    found,
  ];
}
// A bar split into what is done, waiting and left, with the figures under it.
function split(parts) {
  const bar = h("div", { class: "split", "aria-hidden": "true" });
  for (const [kind, n] of parts) {
    if (!n) continue;
    const part = h("span", { class: kind });
    // The page's security policy blocks style attributes, but not this.
    part.style.flexGrow = n;
    bar.append(part);
  }
  return [
    bar,
    h(
      "div",
      { class: "figures" },
      parts
        .filter(([kind, n]) => n || kind === "left")
        .map(([kind, n, words]) =>
          h("span", { class: kind }, number(n) + " " + words),
        ),
    ),
  ];
}
function orderCard(o) {
  return h(
    "section",
    { class: "card" },
    h(
      "div",
      { class: "row" },
      h("h2", {}, o.id + " · " + o.vendor),
      h(
        "span",
        { class: "tag" + (o.due < state.today ? " late" : "") },
        (o.due < state.today ? "Late, due " : "Due ") + date(o.due),
      ),
      canReceive() &&
        h(
          "button",
          {
            class: "primary end",
            onclick: () => enter({ order: o }),
          },
          "Record arrival",
        ),
    ),
    h(
      "ul",
      { class: "lines" },
      o.lines.map((l) =>
        h(
          "li",
          {},
          h("strong", {}, l.name),
          h(
            "span",
            { class: "muted" },
            [
              l.item && l.item !== l.name ? " " + l.item : "",
              // Kept on one line, so a phone doesn't split the number from its unit.
              `${number(l.ordered)} ${l.unit} ordered`.replaceAll(" ", "\u00a0"),
            ]
              .filter(Boolean)
              .join(" · "),
          ),
          split([
            ["done", l.received, "received"],
            ["waiting", l.docked, "waiting to be posted"],
            ["left", l.left, "still expected"],
          ]),
        ),
      ),
    ),
  );
}

const serials = (s) =>
  s
    .split(/[\s,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
function receive() {
  const { order: o, key } = form;
  return [
    h("button", { type: "button", onclick: leave }, "← Back"),
    h("h1", {}, "Record arrival"),
    h("p", { class: "muted" }, o.id + " · " + o.vendor),
    h(
      "div",
      { class: "card" },
      ask(
        "Save arrival",
        [
          h(
            "div",
            { class: "fields" },
            field("Date arrived", "date", {
              type: "date",
              required: true,
              value: state.today,
              max: state.today,
            }),
            field("Carrier", "carrier", { maxlength: 80 }),
            field("Tracking number", "tracking", { maxlength: 100 }),
          ),
          o.lines.map((l) =>
            h(
              "fieldset",
              {},
              h("legend", {}, l.name),
              h(
                "p",
                { class: "muted" },
                `${number(l.left)} ${l.unit} expected`,
              ),
              h(
                "div",
                { class: "fields" },
                field("Quantity arrived", "qty" + l.line, {
                  type: "number",
                  min: 0,
                  step: 1,
                  inputmode: "numeric",
                  placeholder: "0",
                }),
                field("Of those, damaged", "damaged" + l.line, {
                  type: "number",
                  min: 0,
                  step: 1,
                  inputmode: "numeric",
                  placeholder: "0",
                }),
                l.tracking.includes("lot") &&
                  field("Lot", "lot" + l.line, { maxlength: 60 }),
              ),
              l.tracking.includes("serial") &&
                h(
                  "label",
                  {},
                  "Serial numbers, one for each unit",
                  h("textarea", { name: "serials" + l.line, rows: 3 }),
                ),
            ),
          ),
          field("Note", "note", { maxlength: 500 }),
          h(
            "label",
            { class: "tick" },
            h("input", { type: "checkbox", name: "over" }),
            "More arrived than expected",
          ),
          h(
            "p",
            { class: "muted" },
            "Saving doesn't change stock. Someone still posts the receipt in Purchasing Manager.",
          ),
        ],
        async (f) => {
          const { id } = await call("arrival", {
            key,
            order: o.id,
            date: f.date.value,
            carrier: f.carrier.value,
            tracking: f.tracking.value,
            note: f.note.value,
            over: f.over.checked,
            lines: o.lines.map((l) => ({
              po_line: l.line,
              qty: Number(f["qty" + l.line].value),
              damaged_qty: Number(f["damaged" + l.line].value),
              lot: f["lot" + l.line]?.value,
              serials: f["serials" + l.line]
                ? serials(f["serials" + l.line].value)
                : [],
            })),
          });
          form = null;
          view = "arrivals";
          await refresh();
          toast(id + " saved");
        },
      ),
    ),
  ];
}

async function act(path, body, done) {
  try {
    await call(path, body);
    await refresh();
    toast(done);
  } catch (e) {
    toast(e.message);
  }
}
const status = {
  waiting: "Waiting to be posted",
  posted: "Posted",
  counted: "Counted in Production Demand Desk",
  cancelled: "Cancelled",
};
function arrivals() {
  return [
    h("h1", {}, "Arrivals"),
    h(
      "p",
      { class: "muted" },
      "Open Receiving in Purchasing Manager. If the delivery already has a receipt, use Link receipt there to avoid adding stock twice. A manual match here is visible only in Shipping.",
    ),
    !state.receiptsReady &&
      h(
        "p",
        { class: "notice" },
        "Receipt status may be out of date. Matching and cancellation of purchase arrivals are paused.",
      ),
    state.arrivals.length
      ? state.arrivals.map(arrivalCard)
      : h("p", { class: "card muted" }, "Nothing has been recorded yet."),
  ];
}
function arrivalCard(a) {
  const waiting = a.progress === "waiting";
  const back = a.kind === "customer_return";
  return h(
    "section",
    { class: "card", id: a.id, tabindex: -1 },
    h(
      "div",
      { class: "row" },
      h("h2", {}, [a.id, a.vendor ?? a.name].filter(Boolean).join(" · ")),
      h(
        "span",
        { class: "tag " + a.progress },
        back && waiting
          ? "Waiting for Production Demand Desk"
          : status[a.progress] + (a.receipt ? " as " + a.receipt : ""),
      ),
    ),
    h(
      "p",
      { class: "muted" },
      [
        back ? "Customer return from " + a.shipment : a.purchase_order,
        date(a.arrived_date),
        a.carrier,
        a.tracking,
        "recorded by " + a.by,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    h(
      "ul",
      { class: "lines" },
      a.lines.map((l, i) =>
        h(
          "li",
          {},
          h("strong", {}, number(l.qty) + " × " + a.names[i]),
          l.damaged_qty ? `, ${number(l.damaged_qty)} damaged` : "",
          !back && !l.item && a.status === "recorded" &&
            h(
              "div",
              { class: "muted" },
              "No item ID. Handle any vendor return for this line in Purchasing Manager.",
            ),
          l.lot && h("div", { class: "muted" }, "Lot " + l.lot),
          l.serials.length > 0 &&
            h("div", { class: "muted" }, "Serials " + l.serials.join(", ")),
        ),
      ),
    ),
    a.note && h("p", {}, "Note: " + a.note),
    a.reason && h("p", {}, "Cancelled: " + a.reason),
    back &&
      waiting &&
      h(
        "p",
        { class: "muted" },
        "Finish it under Sales & POS in the desk, which puts the good units back in stock.",
      ),
    canShip() &&
      a.returnable.length > 0 &&
      h(
        "button",
        { onclick: () => enter({ vendorReturn: a }) },
        "Return to vendor",
      ),
    canReceive() &&
      (back || state.receiptsReady) &&
      (waiting || a.progress === "counted") &&
      h(
        "div",
        { class: "row" },
        a.matches.map((r) =>
          h(
            "button",
            {
              onclick: () =>
                act(
                  "match",
                  { id: a.id, receipt: r.id },
                  a.id + " matched to " + r.id,
                ),
            },
            `Posted as ${r.id}` + (r.same ? "" : " (different quantities or items)"),
          ),
        ),
        h(
          "details",
          {},
          h("summary", {}, "Cancel this arrival"),
          ask(
            "Cancel arrival",
            [field("Reason", "reason", { required: true, maxlength: 250 })],
            async (f) => {
              await call("cancel", { id: a.id, reason: f.reason.value });
              await refresh();
              toast(a.id + " cancelled");
            },
          ),
        ),
      ),
    canReceive() &&
      state.receiptsReady &&
      a.manualReceipt &&
      h(
        "button",
        {
          onclick: () =>
            act(
              "match",
              { id: a.id, receipt: null },
              "Receipt removed from " + a.id,
            ),
        },
        "Remove manual match to " + a.manualReceipt,
      ),
  );
}

function hints() {
  const { deskReady } = state.shipping;
  const problems = [
    ...state.shipping.problems,
    ...state.shipping.carriers
      .filter((c) => c.problem)
      .map((c) => `Can't exchange files with ${c.program}: ${c.problem}`),
  ];
  return (
    (!deskReady || problems.length > 0) &&
    h(
      "div",
      { class: "notice" },
      problems.map((p) => h("p", {}, p)),
      !deskReady &&
        h(
          "p",
          {},
          "Packing, carrier labels and pickup for sales are paused until the desk shares complete sales files.",
        ),
    )
  );
}
const saleName = (g) =>
  [g.name ?? "No customer yet", g.reference].filter(Boolean).join(" · ");
function toShip() {
  const { sales } = state.shipping;
  return [
    h("h1", {}, "To ship"),
    h(
      "p",
      { class: "muted" },
      "Sales from Production Demand Desk with units still to send, soonest first.",
    ),
    hints(),
    sales.length
      ? sales.map(saleCard)
      : h("p", { class: "card muted" }, "Nothing is waiting to be shipped."),
  ];
}
function saleCard(g) {
  const late = g.due < state.today;
  return h(
    "section",
    { class: "card" },
    h(
      "div",
      { class: "row" },
      h("h2", {}, saleName(g)),
      h(
        "span",
        { class: "tag" + (late ? " late" : "") },
        (late ? "Late, due " : "Due ") + date(g.due),
      ),
      canShip() &&
        state.shipping.deskReady &&
        h(
          "button",
          {
            class: "primary end",
            onclick: () => enter({ sale: g }),
          },
          "Ship",
        ),
    ),
    h("p", { class: "address" }, g.ship_to || "Enter the address when shipping."),
    h(
      "ul",
      { class: "lines" },
      g.lines.map((l) =>
        h(
          "li",
          {},
          h("strong", {}, l.name),
          h(
            "span",
            { class: "muted" },
            ` ${l.demand_signal} · ${number(l.ordered)} sold`,
          ),
          split([
            ["done", l.ordered - l.left - l.packed, "fulfilled"],
            ["waiting", l.packed, "packed"],
            ["left", l.left, "still to ship"],
          ]),
        ),
      ),
    ),
  );
}

const carriage = (s = {}) => [
  field("Carrier", "carrier", {
    maxlength: 80,
    value: s.carrier ?? "",
    readonly: !!s.label,
  }),
  field("Tracking number", "tracking", {
    maxlength: 100,
    value: s.tracking ?? "",
  }),
];
const dateSent = (min) =>
  field("Date shipped", "date", {
    type: "date",
    required: true,
    value: state.today,
    min,
    max: state.today,
  });
function sending() {
  const { sale: g, key } = form;
  const { customers } = state.shipping;
  let autoFilled = false;
  const to = h(
    "textarea",
    {
      name: "to",
      rows: 3,
      required: true,
      maxlength: 300,
      oninput: () => {
        autoFilled = false;
      },
    },
    g.ship_to ?? "",
  );
  return [
    h("button", { type: "button", onclick: leave }, "← Back"),
    h("h1", {}, "Ship"),
    h("p", { class: "muted" }, saleName(g)),
    h(
      "div",
      { class: "card" },
      ask(
        "Save shipment",
        [
          !g.customer &&
            customers.length > 0 &&
            h(
              "label",
              {},
              "Customer",
              h(
                "select",
                {
                  name: "customer",
                  required: true,
                  onchange: (e) => {
                    // Keep a Desk address or an operator's edit across selections.
                    if (!autoFilled && to.value.trim()) return;
                    const c = customers.find((c) => c.id === e.target.value);
                    to.value = c?.address ?? "";
                    autoFilled = Boolean(to.value);
                  },
                },
                h("option", { value: "" }, "Choose…"),
                customers.map((c) => h("option", { value: c.id }, c.name)),
                h("option", { value: "unlisted" }, "Not in this list"),
              ),
              h(
                "small",
                { class: "muted" },
                "If the buyer isn't here, choose “Not in this list”. Accounting asks who they are when it invoices the shipment.",
              ),
            ),
          h("label", {}, "Ship to", to),
          g.lines.map((l) =>
            h(
              "fieldset",
              {},
              h("legend", {}, l.name),
              h("p", { class: "muted" }, `${number(l.left)} still to ship`),
              field("Quantity to ship", "qty" + l.demand_signal, {
                type: "number",
                min: 0,
                max: l.left,
                step: 1,
                inputmode: "numeric",
                value: l.left,
              }),
            ),
          ),
          h("div", { class: "fields" }, dateSent(), carriage()),
          field("Note", "note", { maxlength: 500 }),
          h(
            "label",
            { class: "tick" },
            h("input", { type: "checkbox", name: "packed" }),
            "Packed, but not picked up yet",
          ),
          h(
            "p",
            { class: "muted" },
            "Once it's shipped, the desk takes the units out of stock and Accounting can invoice them.",
          ),
        ],
        async (f) => {
          const { id } = await call("shipment", {
            key,
            sale: g.id,
            previousCustomer: g.customer,
            previousShipTo: g.ship_to,
            ...(f.customer?.value === "unlisted"
              ? { customer: null, unlisted: true }
              : { customer: f.customer?.value }),
            ship_to: f.to.value,
            sent: !f.packed.checked,
            date: f.date.value,
            carrier: f.carrier.value,
            tracking: f.tracking.value,
            note: f.note.value,
            lines: g.lines.map((l) => ({
              demand_signal: l.demand_signal,
              qty: Number(f["qty" + l.demand_signal].value),
            })),
          });
          form = null;
          view = "shipments";
          await refresh();
          toast(id + " saved");
        },
      ),
    ),
  ];
}

// Checks the address before UPS WorldShip or FedEx Ship Manager gets it.
function labelling() {
  const { label: s, carrier: c } = form;
  const a = s.address;
  const part = (label, name, maxlength, props = {}) =>
    field(label, name, { maxlength, value: a[name], ...props });
  return [
    h("button", { type: "button", onclick: leave }, "← Back"),
    h("h1", {}, "Label with " + c.program),
    h("p", { class: "muted" }, [s.id, s.name].filter(Boolean).join(" · ")),
    h("p", { class: "address" }, s.ship_to),
    h(
      "div",
      { class: "card" },
      ask(
        "Send to " + c.program,
        [
          h(
            "div",
            { class: "fields" },
            part("Company or name", "company", 35, { required: true }),
            part("Contact, if any", "contact", 35),
            part("Phone", "phone", 15, { type: "tel" }),
            part("Street address", "address1", 35, { required: true }),
            part("Suite or floor", "address2", 35),
            part("City", "city", 30, { required: true }),
            part("State", "state", 2, { required: true }),
            part("ZIP code", "postal", 10, { required: true }),
          ),
          h(
            "p",
            { class: "muted" },
            `Next, enter ${s.id} in ${c.program}. Weigh it and choose the service there.`,
          ),
        ],
        async (f) => {
          await call("label", {
            id: s.id,
            carrier: c.id,
            ...Object.fromEntries(Object.keys(a).map((k) => [k, f[k].value])),
          });
          form = null;
          await refresh();
          toast(`${s.id} is ready in ${c.program}`);
        },
      ),
    ),
  ];
}
function labels(s) {
  const { carriers, deskReady } = state.shipping;
  if (s.status !== "packed" || !canShip()) return null;
  const mine = carriers.find((c) => c.id === s.label?.carrier);
  const ready = s.kind !== "sale" || deskReady;
  if (!s.label && !ready) return null;
  const open = (c, text) =>
    ready && h("button", { onclick: () => enter({ label: s, carrier: c }) }, text);
  if (!s.label)
    return h(
      "div",
      { class: "row" },
      carriers.map((c) => open(c, "Label with " + c.program)),
    );
  const program = mine?.program ?? s.carrier;
  let message = `Enter ${s.id} in ${program} to make the label. The tracking number then shows here.`;
  if (s.tracking)
    message = s.label.tracking
      ? `Label made in ${program}. Mark it as shipped once it is picked up.`
      : "A tracking number was entered by hand. Check it against the label at pickup.";
  if (!mine) message = `${program} is off. Verify the tracking number before pickup.`;
  if (!ready) message = "Check the sale before printing a label or handing over the package.";
  return [
    h("p", {}, message),
    h(
      "div",
      { class: "row" },
      mine && open(mine, "Change address"),
      h(
        "button",
        {
          onclick: () =>
            act("label", { id: s.id, carrier: null }, s.id + " taken back"),
        },
        "Don't use " + program,
      ),
    ),
  ];
}
// Links each tracking number to the carrier's own page.
function trackingLinks(s) {
  const page = /\bups\b/i.test(s.carrier)
    ? "https://www.ups.com/track?tracknum="
    : /\bfed\s?ex\b/i.test(s.carrier)
      ? "https://www.fedex.com/fedextrack/?trknbr="
      : null;
  if (!page || !s.tracking) return s.tracking;
  return s.tracking.split(/,\s*/).flatMap((n, i) => [
    i ? ", " : "",
    h(
      "a",
      {
        href: page + encodeURIComponent(n),
        target: "_blank",
        rel: "noreferrer",
      },
      n,
    ),
  ]);
}
const dotted = (parts) =>
  parts.filter(Boolean).flatMap((p, i) => (i ? [" · ", p] : [p]));

const stage = {
  packed: "Packed, waiting for pickup",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
function shipments() {
  const list = state.shipping.shipments;
  const dates = new Map(state.arrivals.map((a) => [a.id, a.arrived_date]));
  return [
    h("h1", {}, "Shipments"),
    hints(),
    list.length
      ? list.map((s) => shipmentCard(s, dates.get(s.arrival)))
      : h("p", { class: "card muted" }, "Nothing has been shipped yet."),
  ];
}
function shipmentCard(s, arrived) {
  const out = ["shipped", "delivered"].includes(s.status);
  const back = s.kind === "vendor_return";
  return h(
    "section",
    { class: "card", id: s.id, tabindex: -1 },
    h(
      "div",
      { class: "row" },
      h("h2", {}, [s.id, s.name].filter(Boolean).join(" · ")),
      h("span", { class: "tag " + s.status }, stage[s.status]),
    ),
    h(
      "p",
      { class: "muted" },
      dotted([
        s.reference,
        s.shipped_date && date(s.shipped_date),
        s.carrier,
        trackingLinks(s),
        "recorded by " + s.by,
      ]),
    ),
    back &&
      h("p", { class: "muted" }, "Return to the vendor, from " + s.arrival),
    h("p", { class: "address" }, s.ship_to),
    h(
      "ul",
      { class: "lines" },
      s.lines.map((l) =>
        h(
          "li",
          {},
          h("strong", {}, number(l.qty) + " × " + l.description),
          h(
            "div",
            { class: "muted" },
            [
              l.demand_signal ?? l.purchase_order,
              l.lot && "Lot " + l.lot,
              l.serials?.length > 0 && "Serials " + l.serials.join(", "),
              l.returned > 0 && number(l.returned) + " came back",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        ),
      ),
    ),
    s.note && h("p", {}, "Note: " + s.note),
    s.reason && h("p", {}, "Cancelled: " + s.reason),
    out &&
      h(
        "p",
        { class: "muted" },
        back
          ? "Take the units out of stock in Purchasing Manager, under Receiving."
          : s.counted
            ? "Taken out of stock in Production Demand Desk."
            : "Not taken out of stock in Production Demand Desk yet.",
      ),
    labels(s),
    canReceive() &&
      out &&
      !back &&
      s.lines.some((l) => l.returned < l.qty) &&
      h(
        "button",
        { onclick: () => enter({ customerReturn: s }) },
        "Customer returned goods",
      ),
    canShip() &&
      ["packed", "shipped"].includes(s.status) &&
      h(
        "div",
        { class: "row" },
        s.status === "packed"
          ? (back || state.shipping.deskReady) && h(
              "details",
              {},
              h("summary", {}, "Mark as shipped"),
              ask("Mark as shipped", [dateSent(arrived), carriage(s)], async (f) => {
                await call("send", {
                  id: s.id,
                  date: f.date.value,
                  carrier: f.carrier.value,
                  tracking: f.tracking.value,
                  previousTracking: s.tracking,
                  previousCarrier: s.carrier,
                });
                await refresh();
                toast(s.id + " shipped");
              }),
            )
          : h(
              "button",
              {
                onclick: () =>
                  act("delivered", { id: s.id }, s.id + " delivered"),
              },
              "Mark as delivered",
            ),
        h(
          "details",
          {},
          h("summary", {}, "Cancel this shipment"),
          ask(
            "Cancel shipment",
            [
              s.label &&
                s.tracking &&
                h(
                  "p",
                  { class: "muted" },
                  "Void the label in the carrier's program too, or you may be charged for it.",
                ),
              s.status === "shipped" &&
                h(
                  "p",
                  { class: "muted" },
                  back
                    ? "Use this for a mistake. If the units were taken out of stock in Purchasing Manager, it asks to put them back."
                    : "Use this for a mistake. The desk puts the units back in stock. If Accounting already invoiced it, void that invoice there.",
                ),
              field("Reason", "reason", { required: true, maxlength: 250 }),
            ],
            async (f) => {
              await call("unship", { id: s.id, reason: f.reason.value });
              await refresh();
              toast(s.id + " cancelled");
            },
          ),
        ),
      ),
  );
}

// Goods coming back from a customer. Good and damaged units are counted apart.
function takingBack() {
  const { customerReturn: s, key } = form;
  const lines = s.lines
    .map((l) => ({ ...l, left: l.qty - l.returned }))
    .filter((l) => l.left > 0);
  return [
    h("button", { type: "button", onclick: leave }, "← Back"),
    h("h1", {}, "Customer return"),
    h(
      "p",
      { class: "muted" },
      [s.id, s.name, s.reference].filter(Boolean).join(" · "),
    ),
    h(
      "div",
      { class: "card" },
      ask(
        "Save return",
        [
          lines.map((l) =>
            h(
              "fieldset",
              {},
              h("legend", {}, l.description),
              h(
                "p",
                { class: "muted" },
                `${number(l.left)} of ${number(l.qty)} still with the customer`,
              ),
              h(
                "div",
                { class: "fields" },
                field("Quantity returned", "qty" + l.line, {
                  type: "number",
                  min: 0,
                  max: l.left,
                  step: 1,
                  inputmode: "numeric",
                  placeholder: "0",
                }),
                field("Of those, damaged", "damaged" + l.line, {
                  type: "number",
                  min: 0,
                  step: 1,
                  inputmode: "numeric",
                  placeholder: "0",
                }),
              ),
            ),
          ),
          h(
            "div",
            { class: "fields" },
            field("Date returned", "date", {
              type: "date",
              required: true,
              value: state.today,
              min: s.shipped_date,
              max: state.today,
            }),
            carriage(),
          ),
          field("Note", "note", { maxlength: 500 }),
          h(
            "p",
            { class: "muted" },
            "The desk then asks whether the units are refunded or still owed, and Accounting shows what to credit.",
          ),
        ],
        async (f) => {
          const { id } = await call("customerReturn", {
            key,
            shipment: s.id,
            date: f.date.value,
            carrier: f.carrier.value,
            tracking: f.tracking.value,
            note: f.note.value,
            lines: lines.map((l) => ({
              line: l.line,
              qty: Number(f["qty" + l.line].value),
              damaged_qty: Number(f["damaged" + l.line].value),
            })),
          });
          form = null;
          view = "arrivals";
          await refresh();
          toast(id + " saved");
        },
      ),
    ),
  ];
}
// Goods going back to the vendor they came from.
function sendingBack() {
  const { vendorReturn: a, key } = form;
  return [
    h("button", { type: "button", onclick: leave }, "← Back"),
    h("h1", {}, "Return to vendor"),
    h("p", { class: "muted" }, [a.id, a.vendor, a.purchase_order].join(" · ")),
    h(
      "div",
      { class: "card" },
      ask(
        "Save shipment",
        [
          h(
            "label",
            {},
            "Ship to",
            h("textarea", {
              name: "to",
              rows: 3,
              required: true,
              maxlength: 300,
            }),
          ),
          a.returnable.map((l) =>
            h(
              "fieldset",
              {},
              h("legend", {}, l.name),
              h(
                "p",
                { class: "muted" },
                `${number(l.left)} can go back` +
                  (l.damaged ? `, ${number(l.damaged)} arrived damaged` : ""),
              ),
              l.serials.length
                ? l.serials.map((s) =>
                    h(
                      "label",
                      { class: "tick" },
                      h("input", {
                        type: "checkbox",
                        name: "serial" + l.line,
                        value: s,
                      }),
                      s,
                    ),
                  )
                : field("Quantity to return", "qty" + l.line, {
                    type: "number",
                    min: 0,
                    max: l.left,
                    step: 1,
                    inputmode: "numeric",
                    placeholder: "0",
                  }),
            ),
          ),
          h("div", { class: "fields" }, dateSent(a.arrived_date), carriage()),
          field("Note", "note", { maxlength: 500 }),
          h(
            "label",
            { class: "tick" },
            h("input", { type: "checkbox", name: "packed" }),
            "Packed, but not picked up yet",
          ),
          h(
            "p",
            { class: "muted" },
            "Once it's shipped, Purchasing Manager asks which units to take out of stock.",
          ),
        ],
        async (f) => {
          const { id } = await call("vendorReturn", {
            key,
            arrival: a.id,
            ship_to: f.to.value,
            sent: !f.packed.checked,
            date: f.date.value,
            carrier: f.carrier.value,
            tracking: f.tracking.value,
            note: f.note.value,
            lines: a.returnable.map((l) => {
              const serials = [...document.getElementsByName("serial" + l.line)]
                .filter((x) => x.checked)
                .map((x) => x.value);
              return {
                line: l.line,
                qty: l.serials.length
                  ? serials.length
                  : Number(f["qty" + l.line].value),
                serials,
              };
            }),
          });
          form = null;
          view = "shipments";
          await refresh();
          toast(id + " saved");
        },
      ),
    ),
  ];
}

function openRecord(id) {
  view = id.startsWith("AV-") ? "arrivals" : "shipments";
  render();
  const record = $(id);
  record.focus({ preventScroll: true });
  record.scrollIntoView({ block: "center" });
}

const openChecks = () => state.checks.filter((c) => !c.closed);
function reviewing() {
  const open = openChecks();
  const closed = state.checks.filter((c) => c.closed);
  const card = (c) =>
    h(
      "section",
      { class: "card check" + (c.closed ? "" : " review") },
      h(
        "div",
        { class: "row" },
        h("span", { class: "tag" + (c.closed ? "" : " waiting") }, c.code),
        h("h2", {}, {
          R15: "Waiting for a receipt",
          R16: "Receipt quantities differ",
          R18: "Shipped above sale quantity",
        }[c.code]),
      ),
      h("p", {}, c.text),
      h(
        "div",
        { class: "row" },
        c.records.map((id) =>
          h("button", { onclick: () => openRecord(id) }, "Open " + id),
        ),
      ),
      c.closed
        ? h(
            "p",
            { class: "muted" },
            `Closed by ${c.closed.name}: ${c.closed.reason}`,
          )
        : (c.code === "R18" ? canShip() : canReceive()) &&
            h(
              "details",
              {},
              h("summary", {}, "Close with a reason"),
              ask(
                "Close",
                [field("Reason", "reason", { required: true, maxlength: 250 })],
                async (f) => {
                  await call("close", { key: c.key, reason: f.reason.value });
                  await refresh();
                  toast("Closed");
                },
              ),
            ),
    );
  return [
    h(
      "div",
      { class: "row" },
      h("h1", {}, "Checks"),
      h(
        "button",
        {
          class: "primary end",
          async onclick() {
            this.disabled = true;
            try {
              await refresh();
              toast("Checks updated");
            } catch (e) {
              if (e.status === 401) return start();
              toast(e.message);
            } finally {
              this.disabled = false;
            }
          },
        },
        "Check again",
      ),
    ),
    h(
      "p",
      { class: "muted" },
      `Site date ${date(state.today)} · Checks use the latest shared files. Review missing invoices (R17) in Accounting.`,
    ),
    state.checkNotes.length > 0 &&
      h(
        "div",
        { class: "notice", role: "status" },
        state.checkNotes.map((note) => h("p", {}, note)),
      ),
    open.length
      ? open.map(card)
      : h(
          "p",
          { class: "card muted" },
          state.checkNotes.length
            ? "Some checks are incomplete. No open issues in the records compared."
            : closed.length
              ? "No open checks. See the decisions below."
              : "No differences found.",
        ),
    closed.length > 0 &&
      h(
        "details",
        {},
        h("summary", {}, `Closed with a reason (${number(closed.length)})`),
        closed.map(card),
      ),
  ];
}

function settings() {
  return [
    h("h1", {}, "Settings"),
    h(
      "section",
      { class: "card" },
      h("h2", {}, "Your password"),
      ask(
        "Change password",
        [
          field("Current password", "current", {
            type: "password",
            required: true,
            autocomplete: "current-password",
          }),
          field("New password, at least 12 characters", "password", {
            type: "password",
            required: true,
            minlength: 12,
            autocomplete: "new-password",
          }),
        ],
        async (f, el) => {
          await call("password", {
            current: f.current.value,
            password: f.password.value,
          });
          el.reset();
          toast("Password changed");
        },
      ),
    ),
    state.people && recoveryCard(),
    state.people && [
      h(
        "section",
        { class: "card" },
        h("h2", {}, "People"),
        h(
          "p",
          { class: "muted" },
          "Receivers record arrivals, and shippers record shipments. Viewers only look.",
        ),
        state.people
          .filter((p) => p.id !== state.user.id)
          .map((p) =>
            h(
              "details",
              {},
              h(
                "summary",
                {},
                `${p.name} (${p.login}), ${p.active ? p.role : "turned off"}`,
              ),
              ask(
                "Save",
                [
                  choose("Role", "role", state.roles, p.role),
                  field("New password, if they need one", "password", {
                    type: "password",
                    minlength: 12,
                    autocomplete: "new-password",
                  }),
                  h(
                    "label",
                    { class: "tick" },
                    h("input", {
                      type: "checkbox",
                      name: "active",
                      checked: !!p.active,
                    }),
                    "Can sign in",
                  ),
                ],
                async (f) => {
                  await call("account", {
                    id: p.id,
                    role: f.role.value,
                    active: f.active.checked,
                    password: f.password.value,
                  });
                  await refresh();
                  toast("Saved");
                },
              ),
            ),
          ),
        h(
          "details",
          {},
          h("summary", {}, "Add a person"),
          ask(
            "Add person",
            [
              field("Name", "name", { required: true, maxlength: 80 }),
              field("Login", "login", {
                required: true,
                autocapitalize: "none",
              }),
              choose("Role", "role", state.roles, "Receiver and shipper"),
              field("Password, at least 12 characters", "password", {
                type: "password",
                required: true,
                minlength: 12,
                autocomplete: "new-password",
              }),
            ],
            async (f) => {
              await call("person", {
                name: f.name.value,
                login: f.login.value,
                role: f.role.value,
                password: f.password.value,
              });
              await refresh();
              toast("Added");
            },
          ),
        ),
      ),
      h(
        "section",
        { class: "card" },
        h("h2", {}, "Carrier software"),
        h(
          "p",
          { class: "muted" },
          "Optional. Sends packed shipments to a program on this computer, and brings the tracking numbers back. Connect it once, as described in docs/carriers.md.",
        ),
        ask(
          "Save",
          state.carriers.map((c) => [
            h(
              "label",
              { class: "tick" },
              h("input", { type: "checkbox", name: c.id, checked: c.on }),
              c.program,
            ),
            c.on && h("p", { class: "muted path" }, "Files in " + c.folder),
          ]),
          async (f) => {
            await call(
              "carriers",
              Object.fromEntries(
                state.carriers.map((c) => [c.id, f[c.id].checked]),
              ),
            );
            await refresh();
            toast("Saved");
          },
        ),
      ),
      h(
        "section",
        { class: "card" },
        h("h2", {}, "Backup"),
        h(
          "p",
          { class: "path" },
          state.backup?.error
            ? "The last backup failed: " + state.backup.error
            : state.backup
              ? "Last saved " +
                new Date(state.backup.time).toLocaleString() +
                " in " +
                state.backup.file
              : "None yet.",
        ),
      ),
      h(
        "section",
        { class: "card" },
        h("h2", {}, "Changes"),
        h(
          "ul",
          { class: "lines" },
          state.changes.map((c) =>
            h(
              "li",
              {},
              c.event,
              h(
                "div",
                { class: "muted" },
                c.name + ", " + new Date(c.at).toLocaleString(),
              ),
            ),
          ),
        ),
      ),
    ],
  ];
}

function render() {
  $("site").textContent = state.site ?? "";
  const open = openChecks().length;
  const tabs = {
    expected: "Expected",
    arrivals: "Arrivals",
    ship: "To ship",
    shipments: "Shipments",
    checks: "Checks" + (open ? ` (${number(open)})` : ""),
    settings: "Settings",
  };
  replace(
    $("nav"),
    ...Object.entries(tabs).map(([id, name]) =>
      h(
        "button",
        {
          "aria-current": id === view && "page",
          onclick: () => {
            globalThis.suiteDrafts?.discard();
            view = id;
            form = null;
            render();
          },
        },
        name,
      ),
    ),
    // In its own tab, so a form that is being filled in stays open.
    h("a", { href: "/help", target: "_blank" }, "Help"),
    h(
      "button",
      {
        onclick: async () => {
          await call("sign-out", {}).catch(() => {});
          start();
        },
      },
      "Sign out",
    ),
  );
  const notices = [
    state.setup,
    ...(form?.sale || view === "ship" || view === "shipments"
      ? []
      : state.problems),
    ...(view === "checks" && !state.shipping.deskReady ? state.shipping.problems : []),
    state.sharing && "Your records are saved, but not shared: " + state.sharing,
  ].filter(Boolean);
  show(
    notices.length > 0 &&
      h(
        "div",
        { class: "notice", role: "alert" },
        notices.map((n) => h("p", {}, n)),
      ),
    alone() &&
      !form &&
      view !== "settings" &&
      h(
        "div",
        { class: "notice" },
        h(
          "p",
          {},
          "You are the only Admin. Make a recovery code under Settings, in case you forget your password.",
        ),
      ),
    form
      ? form.sale
        ? sending()
        : form.customerReturn
          ? takingBack()
          : form.vendorReturn
            ? sendingBack()
            : form.label
              ? labelling()
              : receive()
      : {
          expected,
          arrivals,
          ship: toShip,
          shipments,
          checks: reviewing,
          settings,
        }[view](),
  );
}
async function start() {
  form = null;
  try {
    const { first, signedIn } = await call("session");
    if (signedIn) await refresh();
    else door(first);
  } catch (e) {
    show(h("p", { class: "card error" }, e.message));
  }
}
// Picks up new orders and receipts, but never while someone is typing.
setInterval(async () => {
  if (!state || form || document.hidden || view === "settings") return;
  if (
    document.querySelector("details[open]") ||
    document.activeElement?.matches("input,textarea,select")
  )
    return;
  try {
    const next = await call("state");
    if (form || !state || document.querySelector("details[open]")) return;
    if (JSON.stringify(next) !== JSON.stringify(state)) {
      state = next;
      render();
    }
  } catch (e) {
    if (e.status === 401) start();
  }
}, 15000);
start();
