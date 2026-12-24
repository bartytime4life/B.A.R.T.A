// What the picture and film scripts share: a copy of the app on its own port, Chrome to
// look at it with and a place for the results.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

export const root = fileURLToPath(new URL("..", import.meta.url));
export const out = process.env.PICTURES || join(root, "docs", "images");
mkdirSync(out, { recursive: true });

// In every picture it is about ten in the morning, whenever they are taken.
const ahead = ((46 - new Date().getUTCHours()) % 24) - 12;
process.env.TZ = `Etc/GMT${ahead > 0 ? "-" : "+"}${Math.abs(ahead)}`;

export const browser = await chromium.launch({ channel: "chrome" });

// Writes a picture with 256 colors, which makes it less than half the size.
export async function save(name, picture) {
  const less = spawn("ffmpeg", [
    ...["-y", "-loglevel", "error", "-f", "png_pipe", "-i", "-"],
    "-filter_complex",
    "split[a][b];[a]palettegen=transparency_color=white[colors];[b][colors]paletteuse",
    ...["-pred", "mixed", join(out, name + ".png")],
  ]);
  less.stderr.pipe(process.stderr);
  less.stdin.end(picture);
  const [code] = await once(less, "close");
  if (code) throw Error("ffmpeg could not write " + name);
}

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  await once(probe, "close");
  return port;
}

// Starts demo.mjs or server.mjs and waits until it answers.
export async function start(file, env) {
  const port = await freePort();
  const app = spawn(process.execPath, [file], {
    cwd: root,
    env: {
      ...process.env,
      CENTRAL_BACKUP_ON_START: "0",
      PORT: port,
      DEMO_PORT: port,
      ...env,
    },
  });
  app.stderr.pipe(process.stderr);
  const base = "http://127.0.0.1:" + port;
  for await (const text of app.stdout) if (String(text).includes(base)) break;
  return { base, stop: () => app.kill() };
}

// Signs in to the sample as one of its people.
export async function signIn(page, login) {
  await page.evaluate(
    (login) =>
      fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, password: "sample-company" }),
      }),
    login,
  );
  await page.reload();
  await page.waitForSelector("#network");
}

// Nothing moves or blinks in a picture.
export const still = () =>
  addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = `
      *, ::before, ::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
      ::-webkit-scrollbar { display: none; }
      #toast { display: none; }`;
    document.head.append(style);
  });
