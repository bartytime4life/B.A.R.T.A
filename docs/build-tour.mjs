// Run with Node 24 from any directory. No dependencies or live records.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const file = (name) => new URL(name, import.meta.url);
const read = (name) => readFileSync(file(name), "utf8");
const rows = read("../demo-weekly-demand.csv")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((r) => r.split(","));
const series = ["FRAME", "DECK"].map((product) =>
  rows.filter((r) => r[0] === product),
);
const dates = series[0].map((r) => r[1]);
assert.deepEqual(
  dates,
  series[1].map((r) => r[1]),
);
assert.equal(new Set(dates).size, 32);
const values = series.map((s) => s.map((r) => Number(r[2])));
assert.ok(values.flat().every((n) => Number.isInteger(n) && n >= 0 && n <= 80));
const label = (i) =>
  new Date(dates[i] + "T00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const sum = (a) => a.reduce((x, y) => x + y, 0);
const x = (i) => 86 + i * 30,
  y = (v) => 445 - v * 3.8;
const text = (a, b, t, size = 18, color = "#4b6272", weight = 500) =>
  `<text x="${a}" y="${b}" font-size="${size}" fill="${color}" font-weight="${weight}">${t}</text>`;
const chart = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="550" viewBox="0 0 1280 550" font-family="Segoe UI,Arial,sans-serif" role="img" aria-labelledby="title">
<title id="title">Weekly units for FRAME and DECK, synthetic data, May to December 2026</title>
<rect width="1280" height="550" rx="22" fill="#f2f7f7"/>
${text(44, 51, "DEMAND HISTORY    /    SAMPLE DATA                                         2026", 18, "#096859", 700)}
${text(42, 103, "Weekly demand by product", 38, "#10273b", 700)}
${text(1064, 102, "32-week total", 19)}
${[0, 20, 40, 60, 80].map((v) => text(36, y(v) + 6, v) + '<path stroke="#cfdcde" d="M86 ' + y(v) + 'h930"/>').join("")}
${[0, 4, 8, 12, 16, 20, 24, 28, 31].map((i) => text(x(i) - 22, 481, label(i))).join("")}
${values
  .map((a, j) => {
    const c = j ? "#a64518" : "#047c71",
      b = j ? 340 : 164;
    return `<polyline fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round" points="${a.map((v, i) => x(i) + "," + y(v)).join(" ")}"/>
 ${a.map((v, i) => (j ? `<rect x="${x(i) - 4}" y="${y(v) - 4}" width="8" height="8" fill="${c}"/>` : `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${c}"/>`)).join("")}
 ${text(1064, b, series[j][0][0], 21, c, 700)}${text(1061, b + 48, sum(a).toLocaleString("en-US"), 42, "#10273b", 700)}${text(1064, b + 76, "units", 18)}`;
  })
  .join("")}
${text(43, 526, "Week beginning Monday    /    Source: demo-weekly-demand.csv    /    Units per week", 17)}
</svg>`;
writeFileSync(file("media/demand.svg"), chart + "\n");
const table = dates
  .map(
    (d, i) =>
      `<tr><th scope="row">${d}</th><td>${values[0][i]}</td><td>${values[1][i]}</td></tr>`,
  )
  .join("");
writeFileSync(
  file("Tour.html"),
  read("tour.template")
    .replace("COVER_SVG", read("media/cover.svg"))
    .replace("CHART_SVG", chart)
    .replace("TABLE_ROWS", table)
    .replace(
      "PARTIAL_PNG",
      "data:image/png;base64," +
        readFileSync(file("media/partial.png")).toString("base64"),
    ),
);
