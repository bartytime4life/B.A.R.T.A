import watchUpdates from "./suite-restart.cjs";
import requestStartupBackup from "./central-backup.cjs";
import { pathToFileURL } from "node:url";
import http from "node:http";
import https from "node:https";
import { readFileSync } from "node:fs";
import { api } from "./api.mjs";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
const types = {
  html: "text/html",
  svg: "image/svg+xml",
  css: "text/css",
  mjs: "text/javascript",
  js: "text/javascript",
  json: "application/json",
  woff2: "font/woff2",
};
const port = Number(process.env.PORT || 4320);
const url = "http://127.0.0.1:" + port;
const origin = process.env.PUBLIC_ORIGIN;
if (
  origin &&
  (!origin.startsWith("https://") || new URL(origin).origin !== origin)
)
  throw Error("PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash");
async function serve(req, res) {
  let file = req.url.split("?")[0];
  const hosts = ["127.0.0.1:" + port, "localhost:" + port];
  if (process.env.PUBLIC_ORIGIN)
    hosts.push(new URL(process.env.PUBLIC_ORIGIN).host);
  if (!hosts.includes(req.headers.host)) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (file.startsWith("/api/")) return api(req, res, file);
  if (file === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (file === "/") file = "/index.html";
  if (file === "/desk/") file = "/desk/index.html";
  const type = types[file.split(".").pop()];
  try {
    if (
      !type ||
      !/^\/(desk\/[\w.-]+|assets\/[\w.-]+|app.mjs|model.mjs|intake.mjs|style.css|index.html)$/.test(
        file,
      )
    )
      throw Error();
    const body = await readFile(new URL("." + file, import.meta.url));
    res.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}
const manage = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
  ? watchUpdates("Purchasing Manager") : (server) => server;
export const server = manage(http.createServer(serve)).listen(port, "127.0.0.1", () => {
  if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
    requestStartupBackup();
  console.log(url);
  if (process.argv.includes("--open"))
    execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url]);
});
if (process.env.TLS_KEY || process.env.TLS_CERT) {
  if (
    !origin ||
    !process.env.TLS_KEY ||
    !process.env.TLS_CERT ||
    !process.env.TEAM_IP
  )
    throw Error(
      "Set PUBLIC_ORIGIN, TLS_KEY, TLS_CERT and TEAM_IP to enable HTTPS.",
    );
  manage(https
    .createServer(
      {
        key: readFileSync(process.env.TLS_KEY),
        cert: readFileSync(process.env.TLS_CERT),
      },
      serve,
    ))
    .listen(Number(new URL(origin).port || 443), process.env.TEAM_IP, () =>
      console.log("Team access " + origin),
    );
}
