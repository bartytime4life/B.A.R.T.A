// The shared alignment spec in docs/alignment must match its checksums, so the
// copies in the three repositories stay identical.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const dir = new URL("./docs/alignment/", import.meta.url);
const text = (name) =>
  readFileSync(new URL(name, dir), "utf8").replaceAll("\r\n", "\n");
const json = (name) => JSON.parse(text(name));
const sha = (s) => createHash("sha256").update(s).digest("hex");
const sums = json("CHECKSUMS.json");

test("alignment spec files match their checksums", () => {
  const names = readdirSync(dir)
    .filter((n) => n !== "CHECKSUMS.json")
    .sort();
  assert.deepEqual(names, Object.keys(sums.files).sort());
  for (const n of names) assert.equal(sha(text(n)), sums.files[n], n);
  const set = sha(names.map((n) => n + " " + sums.files[n] + "\n").join(""));
  assert.equal(set, sums.set);
});

test("alignment spec is consistent with itself", () => {
  const { modules, records } = json("ownership.json");
  for (const [name, r] of Object.entries(records)) {
    assert.ok(modules.includes(r.owner), name);
    assert.ok(!r.readers.includes(r.owner), name);
  }
  const ids = json("ids.json");
  for (const prefix of Object.keys(ids.prefixes))
    assert.match(prefix + "-0001", new RegExp(ids.pattern));
  const statuses = json("statuses.json");
  for (const list of Object.values(statuses.records)) {
    assert.equal(new Set(list).size, list.length);
    for (const s of list) assert.match(s, new RegExp(statuses.format));
  }
  for (const n of Object.keys(sums.files))
    if (n.endsWith(".json"))
      assert.equal(json(n).version ?? json(n).spec, sums.version, n);
});
