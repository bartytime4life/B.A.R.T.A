// Charts for the app's own screens. They are plain HTML, so they stretch with the page
// and print like text. Every number a chart shows is also written in a label, a table
// or a tip. Names are escaped here. Ready-made HTML is passed in as `attrs` or `html`.
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt() + ";");
const percent = (part, whole) =>
  (whole > 0 ? Math.min(100, Math.max(0, (100 * part) / whole)) : 0).toFixed(
    2,
  ) + "%";

// Five gridline values from the top down, in steps that are easy to read.
export function scale(max, whole = false) {
  const rough = Math.max(max > 0 ? max / 4 : 1, whole ? 1 : 0);
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((n) => n * unit)
    .find((n) => n >= rough && (!whole || Number.isInteger(n)));
  return [4, 3, 2, 1, 0].map((n) => Number((n * step).toPrecision(12)));
}

// Cuts `days` into even parts, as [first, last] counted from 0. A year becomes twelve
// months or so, and a quarter thirteen weeks.
export function spans(days) {
  const parts = { 7: 7, 30: 10, 90: 13, 365: 12 }[days] ?? Math.min(days, 12);
  return Array.from({ length: parts }, (_, i) => [
    Math.round((i * days) / parts),
    Math.round(((i + 1) * days) / parts) - 1,
  ]);
}

export const key = (names) =>
  '<div class="key">' +
  names
    .map(([name, kind = ""]) => `<span class="${kind}">${esc(name)}</span>`)
    .join("") +
  "</div>";

// The frame columns stand in: gridlines, a tip and an axis label for each. `draw` gives
// the marks, the value and the other facts of one column. Arrow keys move along.
function plot(list, lines, short, title, draw) {
  const every = Math.ceil(list.length / 7);
  const rule = (n, i) =>
    `<div class="rule" style="top:${25 * i}%"><small>${esc(short(n))}</small></div>`;
  const column = (c, i) => {
    const { marks, value, facts } = draw(c);
    const text = [c.name + ": " + value, ...facts].join(". ");
    const side =
      i < list.length / 4 ? "start" : i >= (list.length * 3) / 4 ? "end" : "";
    return (
      `<div class="column" role="img" tabindex="${i ? -1 : 0}" aria-label="${esc(text)}">` +
      marks +
      (i % every ? "" : `<small>${esc(c.label)}</small>`) +
      `<span class="tip ${side}"><strong>${esc(value)}</strong>` +
      [c.name, ...facts].map((s) => `<span>${esc(s)}</span>`).join("") +
      "</span></div>"
    );
  };
  return (
    `<div class="columns" role="group" aria-label="${esc(title)}">` +
    lines.map(rule).join("") +
    list.map(column).join("") +
    "</div>"
  );
}

// Columns over time. Each has a name for its tip, a short label for the axis and a
// value. `before` draws a line across the column to compare with, and `part` marks a
// share of the value at its foot. The names say what each one is, by kind: the value
// first, "was" for the line and the other one for the share. `full` is where the scale
// ends when that is known, such as 100 percent.
export function columns(
  list,
  { format = String, short = format, names = [], title, whole, full },
) {
  const [, ...others] = names;
  const was = others.find(([, kind]) => kind === "was"),
    share = others.find((name) => name !== was && name[1] !== "past");
  const lines = full
    ? [4, 3, 2, 1, 0].map((n) => (n * full) / 4)
    : scale(
        Math.max(0, ...list.flatMap((c) => [c.value, c.before ?? 0])),
        whole,
      );
  const marks = (c) => {
    // A share that is the whole column takes its colour, with no edge at the top.
    const whole = c.part > 0 && c.part >= c.value;
    const kind = whole ? share[1] : (c.kind ?? names[0]?.[1]);
    return (
      `<i class="${kind ?? ""}" style="height:${percent(c.value, lines[0])}">` +
      (c.part > 0 && !whole
        ? `<u class="${share[1] ?? ""}" style="height:${percent(c.part, c.value)}"></u>`
        : "") +
      "</i>" +
      (c.before === undefined
        ? ""
        : `<b style="bottom:${percent(c.before, lines[0])}"></b>`)
    );
  };
  return (
    (names.length ? key(names) : "") +
    plot(list, lines, short, title, (c) => ({
      value: format(c.value),
      facts: [
        c.note,
        c.part === undefined ? "" : share[0] + ": " + format(c.part),
        c.before === undefined ? "" : was[0] + ": " + format(c.before),
      ].filter(Boolean),
      marks: marks(c),
    }))
  );
}

// The same moment in several plans, side by side. `values` follow the names.
export function groups(
  list,
  { format = String, short = format, names, title, whole },
) {
  const lines = scale(Math.max(0, ...list.flatMap((c) => c.values)), whole);
  return (
    key(names) +
    plot(list, lines, short, title, (c) => ({
      value: c.values.map(format).join(" · "),
      facts: names.map(([name], i) => name + ": " + format(c.values[i])),
      marks:
        '<span class="group">' +
        c.values
          .map(
            (n, i) =>
              `<i class="${names[i][1] ?? ""}" style="height:${percent(n, lines[0])}"></i>`,
          )
          .join("") +
        "</span>",
    }))
  );
}

// The largest first, on one scale. A long tail is added up in a last row.
export function ranked(rows, { format, limit = 6, other = "Everything else" }) {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const all = sorted.reduce((n, r) => n + r.value, 0);
  const list = sorted.length > limit ? sorted.slice(0, limit - 1) : sorted;
  const rest = sorted.slice(list.length);
  if (rest.length)
    list.push({
      name: other,
      value: rest.reduce((n, r) => n + r.value, 0),
      rest: true,
    });
  const top = Math.max(0, ...list.map((r) => r.value));
  return (
    '<ol class="ranked">' +
    list
      .map(
        (r) =>
          `<li${r.rest ? ' class="others"' : ""}><span title="${esc(r.name)}">${esc(r.name)}</span>` +
          `<i><u style="width:${percent(r.value, top)}"></u></i>` +
          `<strong>${esc(format(r.value))}</strong>` +
          `<small>${share(r.value, all)}</small></li>`,
      )
      .join("") +
    "</ol>"
  );
}

// A part of the whole in words. Small parts never read as nothing.
export function share(part, whole) {
  if (!(whole > 0)) return "—";
  const n = (100 * part) / whole;
  return n > 0 && n < 1 ? "under 1%" : Math.round(n) + "%";
}

// A bar inside a table cell, next to the number it stands for.
export const bar = (value, top) =>
  `<i class="bar" aria-hidden="true"><u style="width:${percent(value, top)}"></u></i>`;

// How full something is: `used` first, then what is `coming`, up to `top`. `mark`
// puts a line where action is needed.
export function level({ used, coming = 0, top, mark }) {
  const end = Math.max(top, used + coming, mark ?? 0);
  return (
    '<i class="level" aria-hidden="true">' +
    `<u style="width:${percent(used, end)}"></u>` +
    (coming > 0
      ? `<u class="coming" style="width:${percent(coming, end)}"></u>`
      : "") +
    (mark === undefined ? "" : `<b style="left:${percent(mark, end)}"></b>`) +
    "</i>"
  );
}

// Where the open work is. Each stage is a button with a count and a value.
export function stages(list, format) {
  const top = Math.max(0, ...list.map((s) => s.value));
  return (
    '<div class="stages">' +
    list
      .map(
        (s) =>
          `<button class="${s.count ? "" : "none"}" ${s.attrs}><span>${esc(s.name)}</span>` +
          `<strong>${esc(s.count)}</strong>${bar(s.value, top)}<small>${esc(format(s.value))}</small></button>`,
      )
      .join("") +
    "</div>"
  );
}

// A few headline numbers in a row. The numbers are HTML, like the cells of a table.
export const stats = (list) =>
  '<div class="stats">' +
  list
    .map(
      ([name, html, note]) =>
        `<div><span>${esc(name)}</span> <strong>${html}</strong>` +
        (note ? ` <small>${esc(note)}</small>` : "") +
        "</div>",
    )
    .join("") +
  "</div>";

// How far a document has come. `at` is the last step that is done, from 0.
export const steps = (names, at) =>
  '<ol class="steps internal">' +
  names
    .map(
      (name, i) =>
        `<li class="${i < at ? "done" : i === at ? "done now" : ""}"${i === at ? ' aria-current="step"' : ""}><span>${esc(name)}</span></li>`,
    )
    .join("") +
  "</ol>";

// Arrow keys, Home and End move between the columns of a chart.
export function readByKeys(root) {
  root.addEventListener("keydown", (e) => {
    const column = e.target.closest?.(".column");
    if (!column) return;
    const all = [...column.parentElement.querySelectorAll(".column")];
    const to = {
      ArrowRight: all.indexOf(column) + 1,
      ArrowLeft: all.indexOf(column) - 1,
      Home: 0,
      End: all.length - 1,
    }[e.key];
    if (!all[to]) return;
    e.preventDefault();
    column.tabIndex = -1;
    all[to].tabIndex = 0;
    all[to].focus();
  });
}
