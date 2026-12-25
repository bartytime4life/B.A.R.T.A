import watchUpdates from "./suite-restart.cjs";
import requestStartupBackup from "./central-backup.cjs";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Problem, check } from "./receiving.mjs";
import { place } from "./snapshot.mjs";
import { createStore } from "./store.mjs";
import suiteMenu from "./suite-menu.cjs";

const files = {
  "/qwen.js": ["qwen.js", "text/javascript"],
  "/qwen.css": ["qwen.css", "text/css"],
  "/": ["index.html", "text/html"],
  "/help": ["help.html", "text/html"],
  "/app.mjs": ["app.mjs", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
};
const limit = 1024 * 1024;

export function createServer(store, publicOrigin, demo = false) {
  const outside = publicOrigin && new URL(publicOrigin);
  if (
    outside &&
    (outside.protocol !== "https:" || outside.origin !== publicOrigin)
  )
    throw Error(
      "PUBLIC_ORIGIN must be an https address without a trailing slash.",
    );
  const server = http.createServer(async (req, res) => {
    const send = (status, body, type = "application/json") => {
      res.writeHead(status, {
        "Content-Type": type + "; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      });
      res.end(type === "application/json" ? JSON.stringify(body) : body);
    };
    try {
      const { port } = server.address();
      const local = ["127.0.0.1:" + port, "localhost:" + port];
      const host = req.headers.host;
      check(
        local.includes(host) || (outside && host === outside.host),
        "Unknown address.",
        403,
      );
      if (suiteMenu(req, res, "shipping", { demo, origin: publicOrigin })) return;
      const path = req.url.split("?")[0];
      const cookie = (token, age) =>
        res.setHeader(
          "Set-Cookie",
          `sr_session=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${outside && host === outside.host ? "; Secure" : ""}`,
        );
      const token =
        /(?:^|; *)sr_session=([a-f0-9]{64})/.exec(req.headers.cookie)?.[1] ??
        "";
      if (req.method === "GET") {
        if (path === "/api/session")
          return send(200, {
            first: store.empty(),
            signedIn: !!store.who(token),
          });
        if (path === "/api/state") {
          const user = store.who(token);
          check(user, "Sign in to continue.", 401);
          return send(200, store.state(user));
        }
        if (path === "/favicon.ico") return res.writeHead(204).end();
        const file = Object.hasOwn(files, path) && files[path];
        check(file, "Not found.", 404);
        return send(
          200,
          await readFile(new URL(file[0], import.meta.url)),
          file[1],
        );
      }
      check(req.method === "POST", "Unsupported method.", 405);
      const own = local.includes(host) ? "http://" + host : outside.origin;
      check(
        req.headers.origin === own &&
          req.headers["content-type"] === "application/json",
        "This request didn't come from the app.",
        403,
      );
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        check(size <= limit, "That is too much data.", 413);
        chunks.push(chunk);
      }
      let v;
      try {
        v = JSON.parse(Buffer.concat(chunks));
      } catch {}
      check(v && typeof v === "object" && !Array.isArray(v), "Check the data.");
      if (path === "/api/suite-drafts")
        return (await import("./suite-drafts.cjs")).default(req,res,"Shipping",store.who(token),v);
      if (path === "/api/first") {
        // Whoever makes the first account runs the app, so only this computer can.
        check(
          !outside && local.includes(host),
          "Create the first account on this computer, before setting PUBLIC_ORIGIN.",
          403,
        );
        cookie(store.first(v), 28800);
        return send(200, {});
      }
      if (path === "/api/sign-in" || path === "/api/recover") {
        const opened =
          path === "/api/recover" ? store.recover(v) : store.signIn(v);
        if (token) store.signOut(token);
        cookie(opened, 28800);
        return send(200, {});
      }
      const user = store.who(token);
      check(user, "Sign in to continue.", 401);
      if (path === "/api/qwen") return (await import('./local-qwen.cjs')).default(req,res,v);
      if (path === "/api/sign-out") {
        store.signOut(token);
        cookie("", 0);
        return send(200, {});
      }
      check(path.startsWith("/api/"), "Not found.", 404);
      return send(200, store.act(user, path.slice(5), v, token));
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      if (!res.headersSent)
        send(e instanceof Problem ? e.status : 500, {
          error:
            e instanceof Problem
              ? e.message
              : "Something went wrong. Nothing was saved. Try again.",
        });
      else res.end();
    }
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4340);
  const server = createServer(createStore(place()), process.env.PUBLIC_ORIGIN);
  watchUpdates("Shipping & Receiving")(server);
  server.listen(
    port,
    "127.0.0.1",
    () => {
      requestStartupBackup();
      console.log("Shipping & Receiving: http://127.0.0.1:" + port);
    },
  );
}
