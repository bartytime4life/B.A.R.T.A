import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL(".", import.meta.url));

// Starts a program and waits for a piece of its text, or for its end.
async function start(file, env, until) {
  const child = spawn(process.execPath, [file], {
    cwd,
    env: { ...process.env, CENTRAL_BACKUP_ON_START: "0", ...env },
  });
  const ended = once(child, "exit");
  let text = "";
  const seen = new Promise((ok) => {
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (part) => {
        if ((text += part).includes(until)) ok();
      });
  });
  await Promise.race([seen, ended]);
  const stop = async () => {
    child.kill();
    return (await ended)[0];
  };
  return { ended, stop, text: () => text };
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

async function freePort() {
  const probe = createServer();
  const port = await listen(probe);
  probe.close();
  await once(probe, "close");
  return port;
}

test("started a second time, the app points to the one that already runs", async () => {
  const port = await freePort();
  const dir = mkdtempSync(join(tmpdir(), "purchasing-start-"));
  const env = {
    ...{ PORT: port, DEMO_PORT: port, PURCHASING_DATA_ROOT: "" },
    ...{ PUBLIC_ORIGIN: "", TLS_KEY: "", TLS_CERT: "" },
    PURCHASING_DB: join(dir, "purchasing.sqlite"),
    PURCHASING_BACKUPS: join(dir, "backups"),
  };
  const url = "http://127.0.0.1:" + port;
  const first = await start("server.mjs", env, url);
  try {
    const second = await start("server.mjs", env, "Already running at " + url);
    assert.deepEqual(await second.ended, [0, null], second.text());
    assert.match(second.text(), /^Already running at /);
    // The sample is another thing, so the real app doesn't pass for it.
    const sample = await start("demo.mjs", env, "Another program");
    assert.deepEqual(await sample.ended, [1, null], sample.text());
    assert.match(
      sample.text(),
      new RegExp(`Another program is using port ${port}`),
    );
    const reply = await fetch(url + "/api/session");
    assert.equal((await reply.json()).setup, true);
  } finally {
    await first.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a port that another program uses is named without a stack trace", async () => {
  const other = createServer((req, res) => res.end("Something else"));
  const port = await listen(other);
  const dir = mkdtempSync(join(tmpdir(), "purchasing-start-"));
  try {
    const app = await start(
      "server.mjs",
      {
        ...{ PORT: port, PURCHASING_DATA_ROOT: "", PUBLIC_ORIGIN: "" },
        ...{ TLS_KEY: "", TLS_CERT: "" },
        PURCHASING_DB: join(dir, "purchasing.sqlite"),
        PURCHASING_BACKUPS: join(dir, "backups"),
      },
      "Another program",
    );
    assert.deepEqual(await app.ended, [1, null], app.text());
    assert.equal(
      app.text(),
      `Another program is using port ${port}. Close it, then start this again.\n`,
    );
  } finally {
    other.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
