// Films one purchase in the sample company: docs/images/one-purchase.gif. Four people
// sit at their own screens, and every click is a real one.
//
//   node scripts/film.mjs
//
// It needs Chrome and ffmpeg. PICTURES=<folder> puts the film somewhere else.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { browser, out, signIn, start, still } from "./stage.mjs";

const size = { width: 1040, height: 690 };
const bar = 38;
const foot = 74;
const sharp = 1.2;
const steps = 7;

const { base, stop } = await start("demo.mjs");
const folder = mkdtempSync(join(tmpdir(), "film-"));
const list = [];

async function sitDown(login) {
  const context = await browser.newContext({
    viewport: size,
    deviceScaleFactor: sharp,
    reducedMotion: "reduce",
  });
  await context.addInitScript(still);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(base);
  await signIn(page, login);
  return page;
}

// The frame around the screens, with a line of text below and the pointer on top.
const studio = await browser.newPage({
  viewport: { width: size.width, height: bar + size.height + foot },
  deviceScaleFactor: sharp,
  bypassCSP: true,
});
await studio.goto(base + "/docs/help/tour.md");
await studio.setContent(`<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Inter; src: url(/assets/inter.woff2); font-weight: 100 900; }
  * { box-sizing: border-box; margin: 0; }
  body { font: 600 18.5px/1.3 Inter; color: #fff; background: #111e32; overflow: hidden; -webkit-font-smoothing: antialiased; }
  header { display: flex; align-items: center; gap: 8px; height: ${bar}px; padding: 0 16px; background: #dfe6ee; }
  header i { width: 11px; height: 11px; border-radius: 50%; background: #b9c5d3; }
  header span { position: absolute; left: 50%; translate: -50%; padding: 3px 60px; border-radius: 12px; font: 500 12.5px/18px Inter; color: #5b6a80; background: #fff; }
  img { display: block; width: ${size.width}px; height: ${size.height}px; }
  footer { display: flex; align-items: center; gap: 16px; height: ${foot}px; padding: 0 24px; }
  footer b { padding: 7px 13px; border-radius: 9px; font: 700 15.5px/20px Inter; color: #08251f; background: #5fd0bf; white-space: nowrap; }
  footer p { flex: 1; }
  footer i { width: 8px; height: 8px; margin-left: -8px; border-radius: 50%; background: #3a4d6b; }
  footer i.on { background: #5fd0bf; }
  #ring { position: absolute; width: 44px; height: 44px; margin: -22px; border: 3px solid #078877; border-radius: 50%; }
  #pointer { position: absolute; width: 24px; filter: drop-shadow(0 1px 1px #0005); }
</style>
<header><i></i><i></i><i></i><span>Purchasing Manager</span></header><img>
<footer><b></b><p></p>${"<i></i>".repeat(steps)}</footer>
<div id="ring" hidden></div>
<svg id="pointer" viewBox="0 0 24 30"><path d="M2 2v21l5.2-4.7 3.5 8 4-1.7-3.5-7.9h7.1z" fill="#101e32" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`);
await studio.evaluate(() => document.fonts.ready);

const scene = { pointer: [640, 420], step: -1 };
function caption(who, line) {
  Object.assign(scene, { who, line, step: scene.step + 1 });
}
// Brings a screen in front of the camera.
async function look(page) {
  await page.mouse.move(...scene.pointer);
  await page.waitForTimeout(250);
  const picture = await page.screenshot();
  await studio.evaluate(
    async (src) => {
      const img = document.querySelector("img");
      img.src = src;
      await img.decode();
    },
    "data:image/png;base64," + picture.toString("base64"),
  );
}
// Adds one frame to the film.
async function hold(ms, ring = 0) {
  await studio.evaluate(
    ({ pointer: [x, y], who, line, step, ring, bar }) => {
      const [chip, text] = document.querySelectorAll("footer b, footer p");
      chip.textContent = who;
      text.textContent = line;
      document
        .querySelectorAll("footer i")
        .forEach((dot, i) => dot.classList.toggle("on", i <= step));
      const at = { left: x + "px", top: y + bar + "px" };
      Object.assign(document.querySelector("#pointer").style, at);
      const circle = document.querySelector("#ring");
      circle.hidden = !ring;
      Object.assign(circle.style, at, {
        scale: ring,
        opacity: 1.15 - ring,
      });
    },
    { ...scene, ring, bar },
  );
  const name = String(list.length).padStart(4, "0") + ".png";
  await studio.screenshot({ path: join(folder, name) });
  list.push(`file '${name}'\nduration ${ms / 1000}`);
}
// Moves the pointer to a control in a soft curve and presses it.
async function press(page, target, x = 0.5) {
  const box = await target.boundingBox();
  const to = [box.x + Math.min(box.width * x, 200), box.y + box.height / 2 + 2];
  const from = scene.pointer;
  const way = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const moves = Math.max(5, Math.min(11, Math.round(way / 45)));
  for (let i = 1; i <= moves; i++) {
    const t = i / moves;
    const eased = t * t * (3 - 2 * t);
    const bend = Math.sin(t * Math.PI) * 12;
    scene.pointer = [
      from[0] + (to[0] - from[0]) * eased,
      from[1] + (to[1] - from[1]) * eased - bend,
    ];
    await hold(50);
  }
  await look(page);
  for (const ring of [0.4, 0.7, 1]) await hold(60, ring);
  await target.click();
  await page.waitForTimeout(300);
  await look(page);
}
const button = (page, name) =>
  page.locator("dialog[open], main").getByRole("button", { name }).last();
const field = (page, name) => page.locator(`dialog[open] [name="${name}"]`);
async function write(page, values) {
  for (const [name, value] of Object.entries(values)) {
    const box = field(page, name).last();
    if (await box.evaluate((e) => e.tagName === "SELECT"))
      await box.selectOption(value);
    else await box.fill(value);
    await box.scrollIntoViewIfNeeded();
    await look(page);
    await hold(420);
  }
}
async function open(page, name) {
  await page.evaluate((name) => {
    document.body.classList.add("mini");
    location.hash = encodeURIComponent(name);
  }, name);
  await page.waitForTimeout(300);
  await look(page);
}

try {
  const jordan = await sitDown("jordan");
  const sam = await sitDown("sam");
  const jo = await sitDown("jo");
  const buyer = "Jordan · Buyer";

  caption(buyer, "Production needs 40 brackets. Jordan writes the order.");
  await open(jordan, "Purchase orders");
  await hold(2600);
  await press(jordan, button(jordan, "New purchase order"));
  await hold(700);

  caption(
    buyer,
    "Who it is from, what it is for, how many, and at what price.",
  );
  await press(jordan, field(jordan, "supplier"), 0.8);
  await write(jordan, {
    supplier: "Tallgrass Fabrication",
    category: "Frames",
  });
  await write(jordan, { center: "FRAMES", project: "Cargo bikes" });
  await write(jordan, { item: "Rack bracket", qty: "40", price: "25" });
  await hold(1300);
  await field(jordan, "price").last().blur();
  const save = button(jordan, "Save draft");
  await save.scrollIntoViewIfNeeded();
  await look(jordan);
  await press(jordan, save);
  await hold(1300);

  caption(buyer, "Someone else has to agree before any money is spent.");
  await hold(1100);
  await press(jordan, button(jordan, "Submit for approval"));
  await hold(2000);

  caption(
    "Sam · Approver",
    "It is on Sam’s list at once. Sam checks it and agrees.",
  );
  await open(sam, "Approvals");
  await hold(2000);
  const waiting = sam.locator("main tbody tr", { hasText: "Rack bracket" });
  const id = (await waiting.locator("td").first().textContent()).trim();
  await press(sam, waiting);
  await hold(1200);
  await press(sam, button(sam, /^Approve$/));
  await hold(1800);

  // Jordan's list has changed by itself in the meantime.
  await jordan.keyboard.press("Escape");
  const ready = jordan.locator("main tbody tr", { hasText: id });
  await ready.getByText("Approved").waitFor();
  caption(
    buyer,
    "Now the order can go out, with Sam’s name and the time on it.",
  );
  await look(jordan);
  await hold(1700);
  await press(jordan, ready);
  await hold(1200);
  await press(jordan, button(jordan, "Mark issued"));
  await hold(1700);

  caption(
    "Jo · At the dock",
    "The truck brings only 24. Jo books in what is there.",
  );
  await open(jo, "Receiving");
  const due = jo.locator("main tbody tr", { hasText: id });
  await due.scrollIntoViewIfNeeded();
  await look(jo);
  await hold(1700);
  await press(jo, due);
  await hold(500);
  await press(jo, button(jo, "Receive items"));
  await hold(500);
  await press(jo, field(jo, "q0"), 0.6);
  await write(jo, { q0: "24" });
  await hold(900);
  await press(jo, button(jo, "Record receipt"));

  caption(
    "Everyone",
    "The order says it all: 24 are here, 16 are still to come.",
  );
  await hold(5200);

  // ffmpeg forgets how long the last frame stays unless it is named twice.
  list.push(list.at(-1).split("\n")[0]);
  writeFileSync(join(folder, "list.txt"), list.join("\n"));
  execFileSync(
    "ffmpeg",
    [
      ...["-y", "-loglevel", "error", "-f", "concat", "-i", "list.txt"],
      "-filter_complex",
      "split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
      ...["-fps_mode", "vfr", "-loop", "0", join(out, "one-purchase.gif")],
    ],
    { cwd: folder, stdio: "inherit" },
  );
} finally {
  stop();
  await browser.close();
  if (!process.env.KEEP_FRAMES)
    rmSync(folder, { recursive: true, force: true });
  else console.log(folder);
}
