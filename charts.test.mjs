// The chart parts draw what they are given, and write every number out as text.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as chart from "./assets/charts.mjs";

const all = (html, pattern) => [...html.matchAll(pattern)].map((m) => m[1]);

test("a scale covers its largest value in steps that are easy to read", () => {
  assert.deepEqual(chart.scale(0), [4, 3, 2, 1, 0]);
  assert.deepEqual(chart.scale(37.5), [40, 30, 20, 10, 0]);
  assert.deepEqual(chart.scale(118_000), [120000, 90000, 60000, 30000, 0]);
  assert.deepEqual(chart.scale(0.035), [0.04, 0.03, 0.02, 0.01, 0]);
  // Things that are counted never get half steps.
  assert.deepEqual(chart.scale(3, true), [4, 3, 2, 1, 0]);
  assert.deepEqual(chart.scale(5, true), [8, 6, 4, 2, 0]);
  for (let n = 1; n < 5000; n += 7) {
    const [top, ...rest] = chart.scale(n, true);
    assert.ok(top >= n && rest.at(-1) === 0, String(n));
    assert.ok([top, ...rest].every(Number.isInteger), String(n));
  }
});

test("a period is cut into parts that leave no day out", () => {
  for (const days of [1, 5, 7, 14, 30, 90, 365]) {
    const parts = chart.spans(days);
    let next = 0;
    for (const [first, last] of parts) {
      assert.equal(first, next);
      assert.ok(last >= first);
      next = last + 1;
    }
    assert.equal(next, days);
  }
});

test("columns show the value, its share and what it is compared with", () => {
  const html = chart.columns(
    [
      { name: "Monday", label: "Mon", value: 8, part: 2, before: 4 },
      { name: "Tuesday", label: "Tue", value: 3, part: 3, before: 12 },
      { name: "Wednesday", label: "Wed", value: 0, part: 0, before: 0 },
      { name: "Last week", label: "Old", value: 6, kind: "past", note: "Done" },
    ],
    {
      title: "Orders",
      names: [["All"], ["Urgent", "hot"], ["Before", "was"]],
      format: (n) => n + " orders",
      whole: true,
    },
  );
  assert.deepEqual(all(html, /aria-label="([^"]*: [^"]*)"/g), [
    "Monday: 8 orders. Urgent: 2 orders. Before: 4 orders",
    "Tuesday: 3 orders. Urgent: 3 orders. Before: 12 orders",
    "Wednesday: 0 orders. Urgent: 0 orders. Before: 0 orders",
    "Last week: 6 orders. Done",
  ]);
  // Heights are shares of the top gridline, which covers the comparison too.
  assert.deepEqual(all(html, /<i class="[^"]*" style="height:([\d.]+)%/g), [
    "66.67",
    "25.00",
    "0.00",
    "50.00",
  ]);
  assert.deepEqual(all(html, /<b style="bottom:([\d.]+)%/g), [
    "33.33",
    "100.00",
    "0.00",
  ]);
  // A share is drawn inside its column. One that fills it takes over its colour.
  assert.deepEqual(all(html, /<u class="hot" style="height:([\d.]+)%/g), [
    "25.00",
  ]);
  assert.deepEqual(all(html, /<i class="([^"]*)"/g), ["", "hot", "", "past"]);
  // Only one column is in the tab order. Arrow keys reach the others.
  assert.deepEqual(all(html, /tabindex="(-?\d)"/g), ["0", "-1", "-1", "-1"]);
});

test("groups name every value of a moment", () => {
  const html = chart.groups([{ name: "May", label: "May", values: [5, 10] }], {
    title: "Plans",
    names: [["Now", "past"], ["Next"]],
    whole: true,
  });
  assert.match(html, /aria-label="May: 5 · 10\. Now: 5\. Next: 10"/);
  assert.deepEqual(all(html, /<i class="[^"]*" style="height:([\d.]+)%/g), [
    "41.67",
    "83.33",
  ]);
});

test("a ranked list adds up its tail and keeps the total", () => {
  const rows = [5, 40, 1, 20, 30, 3, 1].map((value, i) => ({
    name: "S" + i,
    value,
  }));
  const html = chart.ranked(rows, { format: String, limit: 4 });
  assert.deepEqual(all(html, /<strong>([^<]*)</g), ["40", "30", "20", "10"]);
  assert.deepEqual(all(html, /<small>([^<]*)</g), ["40%", "30%", "20%", "10%"]);
  assert.deepEqual(all(html, /<span title="([^"]*)"/g), [
    "S1",
    "S4",
    "S3",
    "Everything else",
  ]);
});

test("a small share never reads as nothing", () => {
  assert.equal(chart.share(1, 1000), "under 1%");
  assert.equal(chart.share(0, 1000), "0%");
  assert.equal(chart.share(1, 3), "33%");
  assert.equal(chart.share(1, 0), "—");
});

test("a level never runs past its end", () => {
  const html = chart.level({ used: 120, coming: 40, top: 100, mark: 80 });
  assert.deepEqual(all(html, /width:([\d.]+)%/g), ["75.00", "25.00"]);
  assert.deepEqual(all(html, /left:([\d.]+)%/g), ["50.00"]);
});

test("names from the data are escaped", () => {
  const name = `<img src=x onerror="alert(1)">`;
  for (const html of [
    chart.columns([{ name, label: name, value: 1, note: name }], {
      title: name,
      names: [[name]],
    }),
    chart.groups([{ name, label: name, values: [1] }], {
      title: name,
      names: [[name]],
    }),
    chart.ranked([{ name, value: 1 }], { format: () => name }),
    chart.stages([{ name, count: name, value: 1, attrs: "" }], () => name),
    chart.stats([[name, "1", name]]),
    chart.steps([name], 0),
    chart.key([[name]]),
  ])
    assert.doesNotMatch(html, /<img/);
});
