// Run Shipping's iPhone and iPad test on a real device over this network, with made-up records only.
// Start it with: node test/phone.mjs. Then open the address it prints in Safari on the same Wi-Fi.
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { createServer } from "../server.mjs";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { layoutProblems } from "./screens.mjs";
import { makeSite } from "./site.mjs";

const port = Number(process.env.PHONE_PORT || 4399);
const minutes = 60;
const nearby =
  /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../index.html").replace(
  "</body>",
  '<script type="module" src="/ios-page.mjs"></script></body>',
);
// The page shows its own result, because nobody watches this computer's window.
const script = `${layoutProblems}
${read("ios-page.mjs")}
setInterval(async () => {
  const { over } = await (await fetch("/status")).json();
  if (over) location.replace("/done");
}, 1000);
`;
const names = {
  account: "Create an account",
  arrival: "Record an arrival",
  receipt: "Match a receipt",
  shipment: "Pack and ship an order",
  returns: "Take back a return",
  checks: "Close a check and sign out",
};
let run;

async function start() {
  await stop();
  const site = makeSite();
  const store = createStore(place(site.env));
  const server = createServer(store, undefined, true);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const [app] = server.listeners("request");
  const own = "127.0.0.1:" + server.address().port;
  run = { site, store, server, app, own, steps: Object.keys(names), done: [] };
}
async function stop() {
  if (!run) return;
  const { server, store, site } = run;
  run = undefined;
  server.close();
  store.close();
  site.remove();
}

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (body) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shipping phone test</title>
<style>body{font:18px/1.5 system-ui;max-width:34rem;margin:2rem auto;padding:0 1rem}
a{display:inline-block;padding:.8rem 1.4rem;background:#14532d;color:#fff;border-radius:.6rem;text-decoration:none}
pre{white-space:pre-wrap}</style>${body}</html>`;
const intro = page(`<h1>Shipping phone test</h1>
<p>This runs Shipping &amp; Receiving's own test on this device. Every record is made up, and nothing touches your real records.</p>
<p>Tap Start, then leave the page open and don't touch it. It fills in the forms by itself and takes about a minute.</p>
<a href="/start">Start</a>`);
function report() {
  if (!run) return intro;
  const { done, error, size, agent } = run;
  const left = run.steps.map((s) => `<li>${names[s]}: not finished</li>`);
  return page(`<h1>${error ? "Failed" : left.length ? "Not finished" : "Passed"}</h1>
<ul>${done.map((s) => `<li>${names[s]}: passed</li>`).join("")}${left.join("")}</ul>
${error ? `<pre>${escape(error)}</pre>` : ""}
<p>${escape(size ?? "")}<br><small>${escape(agent ?? "")}</small></p>
<a href="/start">Run it again</a>`);
}

const server = http.createServer(async (req, res) => {
  const send = (body, type = "text/html") => {
    res.writeHead(200, {
      "Content-Type": type + "; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(body);
  };
  try {
    if (!nearby.test(req.socket.remoteAddress)) return res.destroy();
    if (req.url === "/") return send(intro);
    if (req.url === "/done") return send(report());
    if (req.url === "/start") {
      await start();
      console.log("Started", req.headers["user-agent"]);
      return res.writeHead(303, { Location: "/ios" }).end();
    }
    if (!run) return res.writeHead(303, { Location: "/" }).end();
    if (req.url === "/ios") return send(html);
    if (req.url === "/ios-page.mjs") return send(script, "text/javascript");
    if (req.url === "/status")
      return send(
        JSON.stringify({ over: !!run.error || !run.steps.length }),
        "application/json",
      );
    // This page is for the test only, so it never reaches the computer's own AI.
    if (req.url.split("?")[0] === "/api/qwen")
      return res.writeHead(404).end();
    if (req.url === "/progress") {
      req.resume();
      return res.end();
    }
    if (req.url === "/result" && req.method === "POST") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const { step, error, width, height, touch } = JSON.parse(body);
      run.agent = req.headers["user-agent"];
      run.size = `Screen ${width} by ${height}, ${touch ? "touch" : "no touch"}`;
      if (error || step !== run.steps[0]) {
        run.error ??= error || "Unexpected step: " + step;
        console.log("Failed:", run.error);
        return res.writeHead(400).end();
      }
      if (step === "arrival" || step === "returns") {
        const first = step === "arrival";
        run.site.add("receipt", first ? "GR-1002" : "GR-1007", (r) => {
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
      run.done.push(run.steps.shift());
      console.log("Passed:", names[step], `(${run.size})`);
      if (!run.steps.length) console.log("All steps passed:", run.agent);
      return res.end("ok");
    }
    // The app only answers its own computer. These records are made up, so the phone may stand in for it.
    if (req.headers.origin === "http://" + req.headers.host)
      req.headers.origin = "http://" + run.own;
    req.headers.host = run.own;
    return run.app(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.listen(port, "0.0.0.0", () => {
  for (const list of Object.values(networkInterfaces()))
    for (const { family, internal, address } of list)
      if (family === "IPv4" && !internal && nearby.test(address))
        console.log(`Open on the phone: http://${address}:${port}`);
  console.log(`Stops by itself in ${minutes} minutes.`);
});
async function quit() {
  server.closeAllConnections();
  server.close();
  await stop();
  process.exit(0);
}
setTimeout(quit, minutes * 60000);
process.on("SIGINT", quit);
process.on("SIGTERM", quit);
