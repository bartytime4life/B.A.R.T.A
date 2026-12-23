// Reads the files the other apps share, as described in docs/alignment/outbox.md.
// Nothing here writes to their folders. A file that breaks a rule is refused whole, with any
// later file of the same type, because a change could be missing between them.
import { hash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { businessDate } from "./receiving.mjs";

const spec = (name) =>
  JSON.parse(
    readFileSync(
      new URL("./docs/alignment/" + name + ".json", import.meta.url),
      "utf8",
    ),
  );
const shapes = spec("records");
const statuses = spec("statuses").records;
const ids = spec("ids");
const number = new RegExp(ids.pattern);
const recordId = (value, kind) =>
  typeof value === "string" &&
  number.test(value) &&
  ids.prefixes[value.split("-")[0]]?.record === kind;
const sku = new RegExp(ids.other_formats.item.pattern);
export const isSku = (value) => typeof value === "string" && sku.test(value);
const sources = {
  purchasing: {
    name: "Purchasing Manager",
    kinds: ["vendor", "item", "purchase_order", "receipt"],
  },
  desk: { name: "Production Demand Desk", kinds: ["demand_signal"] },
  ledger: { name: "Accounting", kinds: ["customer"] },
};
// A file is listed moments after it is written, so only an old one is a problem.
const unlistedAfter = 600000;

class Refused extends Error {}
const need = (ok, reason) => {
  if (!ok) throw new Refused(reason);
};
const why = (e) => (e instanceof Refused ? e.message : "it could not be read");
const whole = (n) => Number.isSafeInteger(n) && n >= 0;
const text = (s) => typeof s === "string" && s.length > 0 && s.length <= 500;
const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);

function lines(list, shape) {
  need(Array.isArray(list), "it has no lines");
  for (const l of list) {
    need(
      object(l) && shape.every((f) => Object.hasOwn(l, f)),
      "a line is missing a field",
    );
    need(l.item === null || isSku(l.item), "an item ID is not valid");
    need(whole(l.qty), "a quantity is not a whole number");
  }
}

// Refuse a record this version could misread.
function check(kind, r) {
  need(
    [...shapes.common, ...shapes.records[kind]].every((f) =>
      Object.hasOwn(r, f),
    ),
    "a required field is missing",
  );
  need(
    statuses[kind].includes(r.status),
    "its status is not one of the shared ones",
  );
  if (kind === "vendor") need(text(r.name), "the vendor has no name");
  if (kind === "item")
    need(
      text(r.name) && text(r.base_unit) && text(r.tracking),
      "the item has no name, unit or tracking rule",
    );
  if (kind === "purchase_order") {
    need(recordId(r.vendor, "vendor"), "the vendor's number is not valid");
    need(businessDate(r.due_date), "the due date is not valid");
    lines(r.lines, shapes.records.purchase_order_line);
    need(r.lines.length, "it has no lines");
    need(
      r.lines.every((l) => whole(l.line) && whole(l.received_qty)),
      "a line number or received quantity is not a whole number",
    );
    need(
      new Set(r.lines.map((l) => l.line)).size === r.lines.length,
      "two lines have the same number",
    );
  }
  if (kind === "receipt") {
    need(recordId(r.purchase_order, "purchase_order"), "the order's number is not valid");
    need(
      r.arrival == null || recordId(r.arrival, "arrival"),
      "the arrival number is not valid",
    );
    need(businessDate(r.received_date), "the received date is not valid");
    lines(r.lines, shapes.records.receipt_line);
    need(
      r.lines.every((l) => whole(l.po_line)),
      "an order line number is not valid",
    );
  }
  if (kind === "demand_signal") {
    need(["sale", "forecast"].includes(r.kind), "its kind is not known");
    need(isSku(r.item), "an item ID is not valid");
    need(businessDate(r.due_date), "the due date is not valid");
    need(
      whole(r.qty) && whole(r.fulfilled_qty ?? 0),
      "a quantity is not a whole number",
    );
    need(
      r.customer == null || recordId(r.customer, "customer"),
      "the customer's number is not valid",
    );
    need(
      [r.ship_to, r.order_reference, r.description].every(
        (v) => (v ?? null) === null || text(v),
      ),
      "its address, reference or description is not valid",
    );
    const links = (list, type) =>
      list === undefined ||
      (Array.isArray(list) && list.every((id) => recordId(id, type)));
    need(
      links(r.shipments, "shipment") && links(r.returns, "arrival"),
      "its shipments or returns are not valid",
    );
  }
  if (kind === "customer") {
    need(text(r.name), "the customer has no name");
    need(
      typeof r.address === "string" && r.address.length <= 500,
      "the address is not valid",
    );
  }
}

export function createReader(folder, site, module = "purchasing") {
  const { name: app, kinds } = sources[module];
  const fileName = RegExp(
    `^${module}\\.([a-z]+(?:_[a-z]+)*)\\.(\\d{6})\\.jsonl$`,
  );
  let seen = new Map();

  function manifest() {
    const data = JSON.parse(
      readFileSync(join(folder, "manifest.json"), "utf8"),
    );
    need(
      object(data) && Array.isArray(data.files),
      "it is not a list of files",
    );
    need(data.module === module, "it belongs to another module");
    need(data.site === site, "it belongs to another site");
    // A later 0.2.x only adds. Anything else could mean something different.
    need(
      /^0\.2\.\d+$/.test(data.spec),
      "this version of Shipping & Receiving can't read its format",
    );
    return data.files
      .map((entry) => {
        const [, kind, seq] = fileName.exec(entry?.name) ?? [];
        need(
          kind && whole(entry.bytes) && typeof entry.sha256 === "string",
          "an entry is not valid",
        );
        return { ...entry, kind, seq: +seq };
      })
      .sort((a, b) => a.seq - b.seq);
  }

  function rows({ name, kind, bytes, sha256, records }) {
    const file = join(folder, name);
    const stat = statSync(file, { throwIfNoEntry: false });
    need(stat, "it is missing");
    const mark = [sha256, bytes, records, stat.size, stat.mtimeMs].join();
    if (seen.get(name)?.mark === mark) return seen.get(name).rows;
    const content = readFileSync(file);
    need(
      content.length === bytes && hash("sha256", content) === sha256,
      "its contents changed after it was written",
    );
    const found = content
      .toString("utf8")
      .replace(/\n$/, "")
      .split("\n")
      .map((line) => {
        const v = JSON.parse(line);
        need(object(v), "a line is not a record");
        need(
          v.site === site && v.module === module && v.type === kind,
          "a line belongs somewhere else",
        );
        need(
          (kind === "item" ? isSku(v.id) : recordId(v.id, kind)) &&
            whole(v.rev) &&
            object(v.record) &&
            v.record.id === v.id,
          "a line has no valid number",
        );
        try {
          check(kind, v.record);
        } catch (e) {
          throw new Refused(v.id + ": " + why(e));
        }
        return { id: v.id, rev: v.rev, record: v.record };
      });
    need(
      found.length === records,
      "it holds a different number of records than listed",
    );
    seen.set(name, { mark, rows: found });
    return found;
  }

  // The newest version of every record, with anything that could not be read.
  return function read() {
    const newest = Object.fromEntries(kinds.map((k) => [k, new Map()]));
    const problems = [];
    // Earlier rows can still be displayed after a refusal. Only complete
    // streams can support decisions about missing receipts or units left.
    const stopped = new Set();
    const result = () => ({
      problems,
      complete: new Set(files ? kinds.filter((k) => !stopped.has(k)) : []),
      ...Object.fromEntries(
        kinds.map((k) => [
          k,
          new Map([...newest[k]].map(([id, r]) => [id, r.record])),
        ]),
      ),
    });
    let files;
    try {
      files = manifest();
    } catch (e) {
      problems.push(
        e.code === "ENOENT"
          ? `${app} hasn't shared any files yet.`
          : `${app}'s manifest.json was refused: ${why(e)}.`,
      );
      return result();
    }
    const expected = {};
    for (const f of files) {
      expected[f.kind] = (expected[f.kind] ?? 0) + 1;
      if (!kinds.includes(f.kind) || stopped.has(f.kind)) continue;
      try {
        need(
          f.seq === expected[f.kind],
          `file ${String(expected[f.kind]).padStart(6, "0")} is missing before it`,
        );
        for (const row of rows(f))
          if (!(newest[f.kind].get(row.id)?.rev >= row.rev))
            newest[f.kind].set(row.id, row);
      } catch (e) {
        problems.push(
          `${f.name} was refused: ${why(e)}. Later changes of that kind are not shown.`,
        );
        stopped.add(f.kind);
      }
    }
    const names = new Set(files.map((f) => f.name));
    seen = new Map([...seen].filter(([name]) => names.has(name)));
    try {
      for (const name of readdirSync(folder)) {
        if (!name.endsWith(".jsonl") || names.has(name)) continue;
        const kind = fileName.exec(name)?.[1];
        if (kind) stopped.add(kind);
        if (Date.now() - statSync(join(folder, name)).mtimeMs > unlistedAfter)
          problems.push(
            `${name.slice(0, 80)} was ignored because manifest.json doesn't list it.`,
          );
      }
    } catch {
      // The folder changed while it was being listed. Try again on the next read.
      for (const k of kinds) stopped.add(k);
    }
    return result();
  };
}
