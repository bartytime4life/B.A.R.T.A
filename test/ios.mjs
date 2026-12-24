// Run the app in Mobile Safari on a booted Xcode simulator.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createServer } from "../server.mjs";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";
import { layoutProblems } from "./screens.mjs";

const device = process.argv[2];
assert.ok(["iPhone", "iPad"].includes(device));
function bootSimulator(t) {
  const simctl = (...args) =>
    execFileSync("xcrun", ["simctl", ...args], {
      encoding: "utf8",
      timeout: 300000,
    });
  const { devices } = JSON.parse(
    simctl("list", "devices", "available", "--json"),
  );
  // Use the CI runtime when specified, otherwise the newest available locally.
  const runtime = Object.keys(devices)
    .filter((key) => key.includes(".iOS-"))
    .filter(
      (key) =>
        !process.env.SIMULATOR_RUNTIME || key === process.env.SIMULATOR_RUNTIME,
    )
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
    .find((key) => devices[key].some((d) => d.name.startsWith(device)));
  assert.ok(runtime, "Xcode has no available " + device + " simulator");
  const { name, udid, state } = devices[runtime].find((d) =>
    d.name.startsWith(device),
  );
  console.log("Simulator", name, runtime, udid);
  if (state !== "Booted") {
    simctl("boot", udid);
    t.after(() => simctl("shutdown", udid));
  }
  simctl("bootstatus", udid);
  console.log("Simulator booted", name);
  return udid;
}

test("Simulator Safari on " + device, async (t) => {
  const udid = bootSimulator(t);
  const site = makeSite();
  const store = createStore(place(site.env));
  const server = createServer(store);
  t.after(() => {
    server.closeAllConnections();
    server.close();
    store.close();
    site.remove();
  });
  // Only this temporary loopback server serves the test page and fixtures.
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const html = read("../index.html").replace(
    "</body>",
    '<script type="module" src="/ios-page.mjs"></script></body>',
  );
  const script = layoutProblems.toString() + "\n" + read("ios-page.mjs");
  const result = Promise.withResolvers();
  const steps = [
    "account",
    "arrival",
    "receipt",
    "shipment",
    "returns",
    "checks",
  ];
  const [app] = server.listeners("request");
  server.removeListener("request", app);
  server.on("request", async (req, res) => {
    if (req.url === "/ios") {
      console.log(device, req.headers["user-agent"]);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      });
      return res.end(html);
    }
    if (req.url === "/ios-page.mjs") {
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
      return res.end(script);
    }
    if (req.url !== "/result" || req.method !== "POST") return app(req, res);
    try {
      assert.equal(req.headers.origin, origin);
      assert.match(req.headers["user-agent"], /Version\/.*Safari\//);
      let body = "";
      for await (const chunk of req) body += chunk;
      const { step, error, width, height, touch } = JSON.parse(body);
      if (error) throw Error(error);
      assert.equal(step, steps[0]);
      assert.ok(touch && width > 0 && height > 0);
      assert.equal(width <= 600, device === "iPhone");
      console.log(device, width, height, step);
      if (step === "arrival" || step === "returns") {
        const first = step === "arrival";
        site.add("receipt", first ? "GR-1002" : "GR-1007", (r) => {
          r.id = "GR-1007";
          r.received_date = "2999-01-01";
          r.lines = [
            {
              po_line: 1,
              item: "WHEEL-26",
              qty: first ? 30 : 28,
              bin: "MAIN/GENERAL",
            },
          ];
        });
      }
      steps.shift();
      res.end("ok");
      if (!steps.length) result.resolve();
    } catch (err) {
      res.writeHead(400).end();
      result.reject(err);
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const url = origin + "/ios";
  execFileSync("xcrun", ["simctl", "openurl", udid, url], { timeout: 120000 });
  const timer = setTimeout(
    () => result.reject(Error("Timed out waiting for " + steps[0])),
    240000,
  );
  t.after(() => clearTimeout(timer));
  await result.promise;
});
