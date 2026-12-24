// A throwaway shared folder holding files that the other apps' own code wrote.
import { hash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const here = (path) => new URL(path, import.meta.url);
export function makeSite() {
  const root = mkdtempSync(join(tmpdir(), "shipping-"));
  const inbox = join(root, "outbox", "purchasing");
  mkdirSync(join(root, "outbox"));
  cpSync(here("fixtures"), join(root, "outbox"), { recursive: true });
  cpSync(here("../docs/alignment/site.example.json"), join(root, "site.json"));
  // Adds a batch the way Purchasing Manager, the desk or Ledger would.
  function add(type, id, change) {
    const module =
      { demand_signal: "desk", customer: "ledger" }[type] ?? "purchasing";
    const folder = join(root, "outbox", module);
    const file = join(folder, "manifest.json");
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    const mine = manifest.files.filter((f) =>
      f.name.startsWith(`${module}.${type}.`),
    );
    const last = mine
      .flatMap((f) =>
        readFileSync(join(folder, f.name), "utf8")
          .trimEnd()
          .split("\n")
          .map((l) => JSON.parse(l)),
      )
      .findLast((r) => !id || r.id === id);
    const next = { ...last, rev: last.rev + 1, record: { ...last.record } };
    change(next.record, next);
    next.id = next.record.id;
    const body = JSON.stringify(next) + "\n";
    const name = `${module}.${type}.${String(mine.length + 1).padStart(6, "0")}.jsonl`;
    writeFileSync(join(folder, name), body);
    manifest.files.push({
      name,
      bytes: Buffer.byteLength(body),
      sha256: hash("sha256", body),
      records: 1,
    });
    writeFileSync(file, JSON.stringify(manifest));
  }
  return {
    root,
    inbox,
    add,
    env: { SHIPPING_DATA_ROOT: root },
    published() {
      const dir = join(root, "outbox", "shipping");
      return {
        dir,
        manifest: JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")),
        rows: readdirSync(dir)
          .filter((f) => f.endsWith(".jsonl"))
          .sort()
          .flatMap((f) =>
            readFileSync(join(dir, f), "utf8")
              .trimEnd()
              .split("\n")
              .map((l) => JSON.parse(l)),
          ),
      };
    },
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}
