// Draws the charts in docs/img from the sample desk, using the same planning code the desk runs.
//   node scripts/docs/charts.cjs
const {mkdirSync, writeFileSync} = require("node:fs");
const path = require("node:path");
const Ops = require("../../core/operations.js");
const sample = require("./sample-desk.cjs");
const out = path.join(__dirname, "..", "..", "docs", "img");

const ink = "#183736", soft = "#506862", grid = "#e4eae5", paper = "#ffffff";
// In this order for every chart. Checked for color-blind separation on white.
const hue = {"City Bike": "#14866a", "Kids Bike": "#d98a1f", "Cargo Bike": "#3f74c4"};
const green = "#14866a", gold = "#d98a1f";
const font = "font-family=\"system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif\"";
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (x, y, value, {size = 13, fill = soft, weight = 400, anchor = "start"} = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${esc(value)}</text>`;
const line = (x1, y1, x2, y2, stroke = grid, more = "") => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${more}/>`;
const n = v => Math.round(v).toLocaleString("en-US");
// A column segment. Only the end away from the baseline is rounded.
const column = (x, y, w, h, fill, round = true) => h <= 0 ? "" : !round || h < 5 ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>` :
  `<path d="M${x} ${y + h}V${y + 4}q0-4 4-4h${w - 8}q4 0 4 4V${y + h}z" fill="${fill}"/>`;
const legend = (x, y, entries) => entries.map(([name, fill]) => {
  const at = x; x += 34 + name.length * 7.4;
  return `<rect x="${at}" y="${y - 10}" width="12" height="12" rx="3" fill="${fill}"/>` + text(at + 18, y, name);
}).join("");
const page = (w, h, title, subtitle, body, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label).replace(/"/g, "&quot;")}" ${font}>
<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="14" fill="${paper}" stroke="#dde4da"/>
${text(32, 44, title, {size: 21, fill: ink, weight: 700})}${text(32, 68, subtitle, {size: 14})}
${body}
${text(32, h - 18, "Sample data: Smoky Hill Cycles, a fictional shop. Drawn by the desk's own planning code.", {size: 12})}</svg>
`;

let d = Ops.create(sample.config);
for (const action of sample.actions) d = Ops.change(d, action);
const plan = Ops.analyze(d);
const review = structuredClone(d);
review.config.policy = {...review.config.policy, rule: "review"};
const before = Ops.analyze(review);
const charts = {};
const save = (name, svg) => { charts[name] = svg; };

// 1. Assembly minutes as required, then as scheduled.
const shown = [4, 5, 6, 7, 8, 9, 10, 11];
const limit = d.config.capacity.Assembly;
const products = Object.keys(hue);
function minutes(x, week) {
  const load = x.result.loads.find(l => l.center === "Assembly" && l.week === week);
  return {total: load?.minutes ?? 0, setup: (load?.setup ?? 0) + (load?.change ?? 0),
    parts: products.map(name => load?.contributions.filter(c => c.name === name).reduce((a, c) => a + c.minutes, 0) ?? 0)};
}
{
  const top = 4500, h = 230, base = 370, y = v => base - v / top * h;
  const panel = (x0, title, x) => {
    let s = text(x0, 116, title, {size: 15, fill: ink, weight: 700});
    for (const v of [0, 1000, 2000, 3000, 4000]) s += line(x0 + 44, y(v), x0 + 436, y(v)) + text(x0 + 36, y(v) + 4, n(v), {anchor: "end", size: 12});
    shown.forEach((week, i) => {
      const m = minutes(x, week), left = x0 + 54 + i * 48;
      let level = 0;
      const last = m.parts.findLastIndex(Boolean);
      m.parts.forEach((v, k) => {
        if (!v) return;
        const height = v / top * h;
        const gap = k === last ? 0 : 2;
        s += column(left, y(level + v) + gap, 24, Math.max(0, height - gap), hue[products[k]], k === last);
        level += v;
      });
      if (Math.abs(level - m.total) > 1) throw Error("Week " + week + " minutes do not add up");
      if (m.total > limit) s += text(left + 12, y(level) - 7, n(m.total), {anchor: "middle", fill: ink, weight: 700, size: 12});
      s += text(left + 12, base + 19, "W" + week, {anchor: "middle", size: 12});
    });
    return s + line(x0 + 44, y(limit), x0 + 436, y(limit), soft, 'stroke-width="1.5" stroke-dasharray="6 4"') +
      text(x0 + 436, y(limit) - 7, n(limit) + " minutes available", {anchor: "end", size: 12, fill: ink, weight: 600});
  };
  const over = shown.filter(w => minutes(before, w).total > limit).length;
  const after = shown.filter(w => minutes(plan, w).total > limit).length;
  save("chart-leveling.svg", page(960, 440, "The desk moves work before the bottleneck bites", "Assembly minutes by start week, including setup",
    panel(28, "Before: " + over + " weeks do not fit", before) + panel(488, after ? "After: " + after + " weeks do not fit" : "After: every week fits", plan) + legend(620, 44, products.map(p => [p, hue[p]])),
    `Assembly minutes per week before and after scheduling. Before, ${over} weeks exceed the ${n(limit)} minutes available. After, ${after} do.`));
}

// 2. What to spend and when, by the week an order must be placed.
const byWeek = new Map();
for (const r of plan.result.rows) if (!r.make && r.net) byWeek.set(r.release, (byWeek.get(r.release) ?? 0) + r.net * d.config.items.find(i => i.name === r.name).cost / 100);
{
  const list = Array.from({length: 13 - 4 + 1}, (_, i) => 4 + i), top = 10000, h = 200, base = 320, y = v => base - v / top * h;
  let s = "";
  for (const v of [0, 2500, 5000, 7500, 10000]) s += line(90, y(v), 928, y(v)) + text(80, y(v) + 4, "$" + n(v), {anchor: "end", size: 12});
  const clock = require("../../core/time.js")(d.config);
  list.forEach((week, i) => {
    const v = byWeek.get(week) ?? 0, x = 110 + i * 83;
    s += column(x, y(v), 24, v / top * h, green);
    s += v ? text(x + 12, y(v) - 8, "$" + n(v), {anchor: "middle", fill: ink, weight: 600, size: 12}) : text(x + 12, base - 8, "None", {anchor: "middle", size: 12});
    s += text(x + 12, base + 19, "W" + week, {anchor: "middle", size: 12}) + text(x + 12, base + 35, clock.date(week).slice(5), {anchor: "middle", size: 11});
  });
  const peak = Math.max(...byWeek.values());
  if (peak > top) throw Error("The spending chart needs a taller axis for " + peak);
  save("chart-spend.svg", page(960, 408, "Know what to order, and by which Monday", "Proposed purchases at standard cost, by the last week each order can be placed", s,
    "Proposed purchases by order week, " + list.map(w => "week " + w + " $" + n(byWeek.get(w) ?? 0)).join(", ")));
}

// 3. Orders against sales for one steadily ordered part and one bought in bulk.
{
  const names = ["City Frame", "Hub"], h = 150, base = 306;
  let s = "";
  names.forEach((name, k) => {
    const signal = plan.signals.find(v => v.name === name), x0 = 28 + k * 460, top = Math.max(...signal.downstream.slice(0, 4), ...signal.upstream.slice(0, 4));
    s += text(x0 + 4, 112, name, {size: 15, fill: ink, weight: 700}) + text(x0 + 420, 112, signal.ratio.toFixed(2) + "× · " + (signal.alert ? "Review ordering" : "In step with sales"), {size: 14, anchor: "end", fill: ink, weight: 600});
    s += line(x0 + 4, base, x0 + 420, base);
    for (let w = 0; w < 4; w++) {
      [[signal.downstream[w], green], [signal.upstream[w], gold]].forEach(([v, fill], j) => {
        const x = x0 + 28 + w * 104 + j * 34, height = v / top * h;
        s += column(x, base - height, 24, height, fill) + text(x + 12, base - height - 7, n(v), {anchor: "middle", size: 12, fill: ink});
      });
      s += text(x0 + 57 + w * 104, base + 19, "W" + (w + 1), {anchor: "middle", size: 12});
    }
  });
  save("chart-bullwhip.svg", page(960, 378, "Catch bulk buying before it becomes a cash problem", "Parts used by sales against parts ordered. Each panel has its own scale.",
    s + legend(640, 44, [["Used by sales", green], ["Ordered", gold]]), "Orders against sales by week. " + names.map(name => name + " ratio " + plan.signals.find(v => v.name === name).ratio.toFixed(2)).join(", ")));
}

// The numbers quoted in the guides. docs.test.cjs compares them with the text.
const facts = {overloadsBefore: plan.result.originalOverloads, overloadsAfter: plan.result.loads.filter(l => l.overload || l.minutes > l.limit).length,
  moved: plan.result.allocations.filter(r => r.status === "Early").length, late: plan.result.allocations.filter(r => !["On time", "Early"].includes(r.status)).length,
  proposals: plan.result.rows.filter(r => !r.make && r.net).length, proposalValue: Math.round(plan.proposals / 100), booked: plan.revenue / 100, budgetLeft: Math.round(plan.budgetLeft / 100)};
module.exports = {facts, charts};
if (require.main === module) {
  mkdirSync(out, {recursive: true});
  for (const [name, svg] of Object.entries(charts)) writeFileSync(path.join(out, name), svg);
  console.log(facts);
}
