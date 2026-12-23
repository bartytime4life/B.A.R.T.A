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
let form = null; // The order being received.
let search = "";
let told;
function toast(text) {
  $("toast").textContent = text;
  clearTimeout(told);
  told = setTimeout(() => ($("toast").textContent = ""), 5000);
}
function show(...kids) {
  $("main").replaceChildren(...kids.flat(Infinity).filter(Boolean));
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
          await send(e.target.elements, e.target);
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
}

function door(first) {
  state = undefined;
  $("nav").replaceChildren();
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
          "It can receive goods and add other people.",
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
    ),
  );
}

const canReceive = () => state.user.role !== "Viewer";
function expected() {
  const found = h("div");
  const list = () => {
    const q = search.trim().toLowerCase();
    const orders = state.orders.filter((o) =>
      [o.id, o.vendor, ...o.lines.flatMap((l) => [l.item ?? "", l.name])].some(
        (s) => s.toLowerCase().includes(q),
      ),
    );
    found.replaceChildren(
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
            onclick: () => {
              form = { order: o, key: crypto.randomUUID() };
              render();
              scrollTo(0, 0);
            },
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
          l.item && l.item !== l.name ? " " + l.item : "",
          h(
            "div",
            { class: "muted" },
            `${number(l.left)} of ${number(l.ordered)} ${l.unit} still expected` +
              (l.docked ? `, ${number(l.docked)} waiting to be posted` : ""),
          ),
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
  const back = () => {
    form = null;
    render();
  };
  return [
    h("button", { type: "button", onclick: back }, "← Back"),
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

const status = {
  waiting: "Waiting to be posted",
  posted: "Posted",
  cancelled: "Cancelled",
};
function arrivals() {
  return [
    h("h1", {}, "Arrivals"),
    h(
      "p",
      { class: "muted" },
      "Post each one from Arrivals to post, under Receiving in Purchasing Manager. If it was received there another way, choose its receipt here.",
    ),
    state.arrivals.length
      ? state.arrivals.map(arrivalCard)
      : h("p", { class: "card muted" }, "Nothing has been recorded yet."),
  ];
}
function arrivalCard(a) {
  const act = async (path, body, done) => {
    try {
      await call(path, body);
      await refresh();
      toast(done);
    } catch (e) {
      toast(e.message);
    }
  };
  const waiting = a.progress === "waiting";
  return h(
    "section",
    { class: "card" },
    h(
      "div",
      { class: "row" },
      h("h2", {}, a.id + " · " + a.vendor),
      h(
        "span",
        { class: "tag " + a.progress },
        status[a.progress] + (a.receipt ? " as " + a.receipt : ""),
      ),
    ),
    h(
      "p",
      { class: "muted" },
      [
        a.purchase_order,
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
          l.lot && h("div", { class: "muted" }, "Lot " + l.lot),
          l.serials.length > 0 &&
            h("div", { class: "muted" }, "Serials " + l.serials.join(", ")),
        ),
      ),
    ),
    a.note && h("p", {}, "Note: " + a.note),
    a.reason && h("p", {}, "Cancelled: " + a.reason),
    canReceive() &&
      waiting &&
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
            `Posted as ${r.id}` + (r.same ? "" : " (different quantities)"),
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
      a.progress === "posted" &&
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
        "Wrong receipt",
      ),
  );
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
    state.people && [
      h(
        "section",
        { class: "card" },
        h("h2", {}, "People"),
        h(
          "p",
          { class: "muted" },
          "Receivers record arrivals. Viewers only look.",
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
              choose("Role", "role", state.roles, "Receiver"),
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
        h("h2", {}, "Backup"),
        h(
          "p",
          {},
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
  const tabs = {
    expected: "Expected",
    arrivals: "Arrivals",
    settings: "Settings",
  };
  $("nav").replaceChildren(
    ...Object.entries(tabs).map(([id, name]) =>
      h(
        "button",
        {
          "aria-current": id === view && "page",
          onclick: () => {
            view = id;
            form = null;
            render();
          },
        },
        name,
      ),
    ),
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
    ...state.problems,
    state.sharing && "Arrivals are saved, but not shared: " + state.sharing,
  ].filter(Boolean);
  show(
    notices.length > 0 &&
      h(
        "div",
        { class: "notice", role: "alert" },
        notices.map((n) => h("p", {}, n)),
      ),
    form ? receive() : { expected, arrivals, settings }[view](),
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
