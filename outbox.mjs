// Publishes this module's records, as described in docs/alignment/outbox.md. What has been
// published is remembered in the database, in the same transaction as the change itself,
// so a crash can delay a file but never lose or repeat one.
import { hash } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";

const { version } = JSON.parse(
  readFileSync(
    new URL("./docs/alignment/CHECKSUMS.json", import.meta.url),
    "utf8",
  ),
);
const fileName = (type, seq) =>
  `shipping.${type}.${String(seq).padStart(6, "0")}.jsonl`;

export function createOutbox(sql, dir, site) {
  sql.exec(`CREATE TABLE IF NOT EXISTS outbox_record(type TEXT,id TEXT,rev INTEGER NOT NULL,hash TEXT NOT NULL,PRIMARY KEY(type,id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS outbox_file(type TEXT,seq INTEGER,site TEXT NOT NULL,spec TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,records INTEGER NOT NULL,at TEXT NOT NULL,written INTEGER NOT NULL DEFAULT 0,body TEXT NOT NULL,PRIMARY KEY(type,seq)) WITHOUT ROWID;`);
  const all = (s, ...p) => sql.prepare(s).all(...p);
  const get = (s, ...p) => sql.prepare(s).get(...p);
  const run = (s, ...p) => sql.prepare(s).run(...p);

  // Refuses to mix two sites in one set of files.
  function ready() {
    const other = get("SELECT site FROM outbox_file WHERE site<>?", site);
    if (other)
      throw Error(
        `Records were already shared as site ${other.site}, and site.json now says ${site}. Change it back to continue.`,
      );
  }

  // Call inside the transaction that saves the records. `list` holds records of one type.
  function stage(type, list, by) {
    ready();
    const at = new Date().toISOString().slice(0, 19) + "Z";
    let body = "";
    let count = 0;
    for (const record of list) {
      const digest = hash("sha256", JSON.stringify(record));
      const prior = get(
        "SELECT rev,hash FROM outbox_record WHERE type=? AND id=?",
        type,
        record.id,
      );
      if (prior?.hash === digest) continue;
      const rev = (prior?.rev ?? 0) + 1;
      body +=
        JSON.stringify({
          spec: version,
          site,
          module: "shipping",
          type,
          id: record.id,
          rev,
          at,
          by,
          record: { ...record, updated_at: at, updated_by: by },
        }) + "\n";
      count++;
      run(
        "INSERT OR REPLACE INTO outbox_record VALUES(?,?,?,?)",
        type,
        record.id,
        rev,
        digest,
      );
    }
    if (!count) return;
    const { seq } = get(
      "SELECT coalesce(max(seq),0)+1 AS seq FROM outbox_file WHERE type=?",
      type,
    );
    run(
      "INSERT INTO outbox_file(type,seq,site,spec,bytes,sha256,records,at,body) VALUES(?,?,?,?,?,?,?,?,?)",
      type,
      seq,
      site,
      version,
      Buffer.byteLength(body),
      hash("sha256", body),
      count,
      at,
      body,
    );
  }

  function put(name, text) {
    const partial = join(dir, name + ".partial");
    const fd = openSync(partial, "w");
    try {
      const bytes = Buffer.from(text);
      for (let n = 0; n < bytes.length;) n += writeSync(fd, bytes, n);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(partial, join(dir, name));
  }

  // Writes every batch missing from the folder, then the manifest. Never overwrites a file
  // this database did not write.
  function flush() {
    ready();
    const files = all(
      "SELECT type,seq,bytes,sha256,records,written FROM outbox_file ORDER BY type,seq",
    ).map((f) => ({ ...f, name: fileName(f.type, f.seq) }));
    mkdirSync(dir, { recursive: true });
    const stranger = (name) => {
      throw Error(
        `${join(dir, name)} was not written from this database, which may have been restored from an older backup. Nothing was overwritten. See "Backups" in README.md.`,
      );
    };
    const found = new Set(
      readdirSync(dir).filter((name) => name.endsWith(".jsonl")),
    );
    const names = new Set(files.map((f) => f.name));
    for (const name of found) if (!names.has(name)) stranger(name);
    for (const f of files) {
      if (found.has(f.name)) {
        if (f.written) continue;
        if (hash("sha256", readFileSync(join(dir, f.name))) !== f.sha256)
          stranger(f.name);
      } else
        put(
          f.name,
          get(
            "SELECT body FROM outbox_file WHERE type=? AND seq=?",
            f.type,
            f.seq,
          ).body,
        );
      run(
        "UPDATE outbox_file SET written=1 WHERE type=? AND seq=?",
        f.type,
        f.seq,
      );
    }
    const manifest =
      JSON.stringify({
        spec: version,
        site,
        module: "shipping",
        files: files.map(({ name, bytes, sha256, records }) => ({
          name,
          bytes,
          sha256,
          records,
        })),
      }) + "\n";
    const file = join(dir, "manifest.json");
    if (!existsSync(file) || readFileSync(file, "utf8") !== manifest)
      put("manifest.json", manifest);
  }
  return { stage, flush };
}
