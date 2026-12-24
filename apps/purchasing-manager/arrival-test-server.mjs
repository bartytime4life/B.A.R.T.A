// A fresh purchasing server and a temporary copy of the real Shipping
// fixtures for both HTTP and browser tests. Never use the operator's data.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const site = JSON.parse(
  readFileSync(new URL("./docs/alignment/site.example.json", import.meta.url)),
);
export const fixture = fileURLToPath(
  new URL("./fixtures/shipping", import.meta.url),
);

export async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  return port;
}

export async function setup(t, qty = 80, { returns = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), "pm-arrivals-")),
    dir = join(root, "outbox", "shipping");
  let server;
  t.after(async () => {
    if (server?.kill("SIGKILL")) await once(server, "exit");
    rmSync(root, { recursive: true, force: true });
  });
  writeFileSync(join(root, "site.json"), JSON.stringify(site));
  // Use a fresh, explicit target even when a local workspace exists beside the app.
  mkdirSync(join(root, "purchasing"));
  writeFileSync(join(root, "purchasing", "purchasing.sqlite"), "");
  const source = returns
    ? new URL("./fixtures/returns", import.meta.url)
    : fixture;
  cpSync(source, dir, { recursive: true });
  const port = await freePort();
  const base = "http://127.0.0.1:" + port;
  // Record the receipts a day after the dock dates, regardless of the host clock.
  const start = `
    import { mock } from "node:test";
    mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-23T12:00Z") });
    await import("./server.mjs");
  `;
  server = spawn(process.execPath, ["--input-type=module", "-e", start], {
    cwd: new URL(".", import.meta.url),
    env: {
      ...process.env,
      ...{ PORT: port, PURCHASING_DB: "", PURCHASING_BACKUPS: "" },
      ...{ PUBLIC_ORIGIN: "", PURCHASING_DATA_ROOT: root },
      TLS_KEY: "",
      TLS_CERT: "",
    },
    stdio: "ignore",
  });
  let cookie, state;
  async function call(path, body, status = 200) {
    const r = await fetch(base + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...{ Origin: base, "Content-Type": "application/json" },
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body && JSON.stringify(body),
    });
    cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const data = await r.json();
    assert.equal(r.status, status, data.error);
    return data;
  }
  async function change(c, status = 200) {
    const body = { ...c, revision: state.revision, uid: state.user.id };
    const next = await call("change", body, status);
    if (status === 200) state = next;
    return next;
  }
  for (let n = 0; ; n++)
    try {
      await call("session");
      break;
    } catch (e) {
      if (n > 100) throw e;
      await new Promise((r) => setTimeout(r, 50));
    }
  const password = "a long test password";
  state = await call("setup", {
    ...{ login: "pat", name: "Pat", mode: "blank", solo: true },
    password,
  });
  async function signIn(login) {
    state = await call("login", { login, password });
    return state;
  }
  await change({
    type: "inventory",
    data: {
      ...{ id: "WHEEL-26", name: "26 inch wheel", supplier: "Example Rim Co." },
      ...{ unit: "ea", safety: 0, point: 0, target: 50, multiple: 1, lead: 7 },
      ...{ price: 25, auto: false, onHand: 0 },
      tracking: returns ? "Quantity" : "Lot + serial",
    },
  });
  await change({
    ...{ type: "document", kind: "PO", place: true },
    data: {
      ...{ supplier: "Example Rim Co.", category: "Parts", requester: "Pat" },
      due: "2027-01-10",
      lines: [
        { sku: "WHEEL-26", item: "26 inch wheel", unit: "ea", qty, price: 25 },
      ],
    },
  });
  const po = state.db.orders[0].id;
  assert.equal(po, "PO-1001");
  assert.deepEqual(
    state.arrivals.rows.map((a) => a.id),
    returns ? ["AV-0001"] : ["AV-0001", "AV-0003"],
  );
  const published = () => {
    const out = join(root, "outbox", "purchasing");
    return readdirSync(out)
      .filter((n) => n.includes(".receipt."))
      .sort()
      .flatMap((n) =>
        readFileSync(join(out, n), "utf8")
          .trimEnd()
          .split("\n")
          .map((line) => JSON.parse(line)),
      );
  };
  return { base, call, change, signIn, password, po, dir, published };
}
