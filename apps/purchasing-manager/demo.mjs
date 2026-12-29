// Opens the sample company: an invented bike maker with a year of purchasing. It runs
// beside the real app on its own port, in a temporary folder that is removed when it
// stops. It never reads or changes real records, and starts afresh every time.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { people, sample, site } from "./sample.mjs";
import { initial } from "./workflow.mjs";

// With --practice it starts empty instead, to try an import from the Switch to B.A.R.T.A guide.
const practice = process.argv.includes("--practice");

// The sample must not use settings that lead to real data, to other computers or to
// an outside service.
const own =
  /^(PORT|PUBLIC_ORIGIN|TEAM_IP|DESK_ORIGIN|NEWS_API_KEY|OPEN_METEO_API_KEY|RISK_WEATHER_MODE|(TLS|PURCHASING|SUPPLIER|ACCOUNTING|QBO|XERO)_.*)$/i;
for (const name of Object.keys(process.env))
  if (own.test(name)) delete process.env[name];

const root = mkdtempSync(join(tmpdir(), "purchasing-sample-"));
process.env.PORT = process.env.DEMO_PORT || (practice ? "4322" : "4321");
process.env.PURCHASING_DATA_ROOT = root;
process.env.PURCHASING_SAMPLE = "1";
process.env.CENTRAL_BACKUP_ON_START = "0";

const story = practice
  ? {
      db: { ...initial("empty"), company: "Practice copy" },
      log: [],
      evidence: [],
      feeds: {},
    }
  : sample();
const place = practice
  ? { ...site, site: "practice", name: "Practice copy" }
  : site;
writeFileSync(join(root, "site.json"), JSON.stringify(place, null, 2) + "\n");
for (const [module, types] of Object.entries(story.feeds)) {
  const dir = join(root, "outbox", module);
  mkdirSync(dir, { recursive: true });
  const files = Object.entries(types).map(([type, records]) => {
    const name = `${module}.${type}.000001.jsonl`;
    const body = records
      .map(
        (record) =>
          JSON.stringify({
            spec: site.spec,
            site: site.site,
            module,
            type,
            id: record.id,
            rev: 1,
            at: record.updated_at,
            by: record.updated_by,
            record,
          }) + "\n",
      )
      .join("");
    writeFileSync(join(dir, name), body);
    return {
      name,
      bytes: Buffer.byteLength(body),
      sha256: createHash("sha256").update(body).digest("hex"),
      records: records.length,
    };
  });
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({ spec: site.spec, site: site.site, module, files }) + "\n",
  );
}
// An empty database here stops the app from looking for older data elsewhere.
mkdirSync(join(root, "purchasing"));
writeFileSync(join(root, "purchasing", "purchasing.sqlite"), "");

const { openSample } = await import("./api.mjs");
openSample(
  story,
  practice
    ? [
        {
          name: "Practice",
          login: "practice",
          role: "Admin",
          page: "Suppliers",
          tip: "Try the import, then look around",
        },
      ]
    : people,
  "sample-company",
  practice,
);
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"])
  process.on(signal, () => process.exit());
// B.A.R.T.A holds the other end. Once it is gone, this copy goes too.
if (process.argv.includes("--tied"))
  process.stdin.on("close", () => process.exit()).resume();

console.log(
  place.name + ", for trying things. Changes are gone when you stop it.",
);
await import("./server.mjs");
