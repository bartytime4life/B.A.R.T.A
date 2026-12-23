// Two short animations: a phone at the dock, with the steps beside it. Each frame is the app
// itself, on a fresh sample dock. ffmpeg joins them into a GIF.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const width = 390;
const height = 706;
const zoom = 300 / width;
const colours =
  "#fff #f6f8fb #dde4ec #d3dce6 #e9eef4 #5a687c #182438 #111e32 #1d2e49 #8a5300 #d08a1d #fff0d6 #05594e #07796a #0b8a78 #19ad99 #5fd0bf #dcf3ee".split(
    " ",
  );
const look = `
  #picture { width: 880px; height: 606px; padding: 0; border-radius: 0; background: #111e32; color: #fff }
  .words { position: absolute; left: 44px; top: 40px; width: 440px }
  .words h1 { font-size: 32px }
  ol { list-style: none; margin: 26px 0 0; padding: 0; display: grid; gap: 8px }
  li { display: grid; grid-template-columns: 34px 1fr; gap: 4px 16px; padding: 15px 18px; border-radius: 14px; color: #8494ab }
  li b { font-size: 20px; line-height: 34px }
  li span { grid-column: 2; font-size: 17px; line-height: 1.38 }
  li i { width: 34px; height: 34px; border-radius: 50%; border: 2px solid #46587a; font: 700 16px/30px Inter, system-ui, sans-serif; text-align: center }
  li.now { background: #1d2e49; color: #fff }
  li.now i { background: #5fd0bf; border-color: #5fd0bf; color: #08251f }
  li.now span { color: #c9d6e6 }
  li.past { color: #b4c2d6 }
  li.past i { border-color: #2c8f80; color: #5fd0bf }
  .phone { position: absolute; right: 48px; top: 26px; width: 318px; border-color: #050b15; border-radius: 40px; box-shadow: none }
  .phone img { width: 300px; height: ${height * zoom}px }
  .tap { position: absolute; width: 46px; height: 46px; margin: -23px; border-radius: 50%; background: rgb(8 37 31 / 26%); border: 3px solid #5fd0bf; display: none }`;

async function film({ browser, dock, style, file }, title, steps, play) {
  const app = await dock.open(width, height, 1.5);
  const stage = await browser.newPage({
    viewport: { width: 880, height: 606 },
    deviceScaleFactor: 1.25,
  });
  await stage.setContent(
    `<!doctype html><meta charset="utf-8"><style>${style}${look}</style><div id="picture">
      <div class="words"><h1>${title}</h1><ol>${steps.map(([a, b], i) => `<li><i>${i + 1}</i><b>${a}</b><span>${b}</span></li>`).join("")}</ol></div>
      <div class="phone"><img></div><div class="tap"></div></div>`,
  );
  const frames = mkdtempSync(join(tmpdir(), "pictures-"));
  const list = [];
  let step = 0;
  // One frame, shown for so many milliseconds. at is where a finger is, if anywhere.
  async function show(ms, at) {
    const src =
      "data:image/png;base64," + (await app.screenshot()).toString("base64");
    await stage.evaluate(
      async ({ src, at, step, zoom }) => {
        const img = document.querySelector("img");
        img.src = src;
        await img.decode();
        document.querySelectorAll("li").forEach((li, i) => {
          li.className = i < step ? "past" : i === step ? "now" : "";
          li.firstChild.textContent = i < step ? "✓" : i + 1;
        });
        const box = img.getBoundingClientRect();
        const tap = document.querySelector(".tap");
        tap.style.display = at ? "block" : "none";
        if (at) {
          tap.style.left = box.left + at.x * zoom + "px";
          tap.style.top = box.top + at.y * zoom + "px";
        }
      },
      { src, at, step, zoom },
    );
    const name = String(list.length).padStart(3, "0") + ".png";
    await stage.screenshot({ path: join(frames, name) });
    list.push(`file '${name}'\nduration ${ms / 1000}`);
  }
  // Brings a control into the middle of the screen in a few small moves.
  async function reach(target) {
    const box = await target.boundingBox();
    if (box.y > 60 && box.y + box.height < height - 60) return;
    const move = Math.round(box.y + box.height / 2 - height * 0.55);
    const from = await app.evaluate(() => scrollY);
    const room = await app.evaluate(
      () => document.documentElement.scrollHeight - innerHeight,
    );
    const to = Math.max(0, Math.min(room, from + move));
    for (const part of [0.3, 0.75, 1]) {
      await app.evaluate((y) => scrollTo(0, y), from + (to - from) * part);
      await show(90);
    }
  }
  async function tap(target) {
    await reach(target);
    const box = await target.boundingBox();
    await show(650, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    // The last message would be long gone by now.
    await app.evaluate(
      () => (document.querySelector("#toast").textContent = ""),
    );
    await target.click();
    await app.waitForTimeout(150);
  }
  async function type(target, text) {
    await reach(target);
    for (let n = 1; n <= text.length; n++) {
      await target.fill(text.slice(0, n));
      await show(text.length > 6 ? 70 : 220);
    }
    await app.evaluate(() => document.activeElement.blur());
  }
  try {
    await play({
      app,
      show,
      tap,
      type,
      next: () => step++,
      done: () => (step = steps.length),
    });
    // A GIF has room for 256 colours. One extra frame of the app's own keeps the small ones right.
    await stage.setContent(
      `<style>body { margin: 0; display: grid; grid-template-columns: repeat(6, 1fr); height: 100vh }</style>${colours.map((c) => `<i style="background: ${c}"></i>`).join("")}`,
    );
    await stage.screenshot({ path: join(frames, "colours.png") });
    writeFileSync(join(frames, "list.txt"), list.join("\n") + "\n");
    writeFileSync(
      join(frames, "palette.txt"),
      [...list, "file 'colours.png'\nduration 1"].join("\n") + "\n",
    );
    const ffmpeg = (...args) =>
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], {
        cwd: frames,
        stdio: "inherit",
      });
    ffmpeg("-f", "concat", "-i", "palette.txt", "-vf", "palettegen", "p.png");
    ffmpeg(
      ...["-f", "concat", "-i", "list.txt", "-i", "p.png"],
      ...["-lavfi", "paletteuse=dither=none:diff_mode=rectangle"],
      ...["-fps_mode", "passthrough", "-loop", "0", file],
    );
  } finally {
    rmSync(frames, { recursive: true });
    await stage.close();
    await app.close();
  }
}
const screen = (app, name) =>
  app.locator("nav button", { hasText: new RegExp("^" + name) });
const card = (app, text) => app.locator(".card", { hasText: text }).first();

export const walkthroughs = {
  receive: (set) =>
    film(
      set,
      "Goods in",
      [
        ["Open the order", "The one that’s due is at the top."],
        ["Enter what arrived", "12 wheels, and none of them damaged."],
        ["Save", "The dock is done. The arrival gets its own number."],
        [
          "Purchasing posts it",
          "The wheels are in stock, and the tag turns green.",
        ],
      ],
      async ({ app, show, tap, type, next, done }) => {
        await show(1600);
        await tap(card(app, "PO-4002").getByRole("button"));
        next();
        await show(900);
        await type(app.getByLabel("Quantity arrived"), "12");
        await show(900);
        next();
        await tap(app.getByRole("button", { name: "Save arrival" }));
        await app.evaluate(() => scrollTo(0, 0));
        await show(2400);
        next();
        set.dock.catchUp();
        await app.reload();
        await screen(app, "Arrivals").click();
        await card(app, "AV-0009").getByText("Posted as").waitFor();
        await show(2400);
        done();
        await show(2200);
      },
    ),
  ship: (set) =>
    film(
      set,
      "Goods out",
      [
        ["Open the sale", "The address and the units left are filled in."],
        ["Pack the box", "4 bikes now. The other 3 can follow later."],
        ["Hand it over", "Add the tracking number when the driver comes."],
        [
          "The desk counts it",
          "The bikes leave stock, and Accounting can invoice.",
        ],
      ],
      async ({ app, show, tap, type, next, done }) => {
        await screen(app, "To ship").click();
        await app.waitForTimeout(150);
        await show(1600);
        await tap(card(app, "Cedar Creek Cycles").getByRole("button"));
        next();
        await show(900);
        await type(app.getByLabel("Quantity to ship"), "4");
        await tap(app.getByLabel("Packed, but not picked up yet"));
        await show(500);
        await tap(app.getByRole("button", { name: "Save shipment" }));
        await app.evaluate(() => scrollTo(0, 0));
        await show(1800);
        next();
        const box = card(app, "SH-0009");
        await tap(box.locator("summary", { hasText: "Mark as shipped" }));
        await type(box.getByLabel("Carrier"), "UPS");
        await type(box.getByLabel("Tracking number"), "1Z999AA10123456802");
        await tap(box.getByRole("button", { name: "Mark as shipped" }));
        await app.evaluate(() => scrollTo(0, 0));
        await show(1600);
        next();
        set.dock.catchUp();
        await app.reload();
        await screen(app, "Shipments").click();
        await card(app, "SH-0009").getByText("Taken out of stock").waitFor();
        await show(2600);
        done();
        await show(2200);
      },
    ),
};
