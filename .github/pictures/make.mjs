// Draws every picture in docs/images, and the two printed pages in docs, from the app's own sample
// dock, so they can be made again whenever a screen changes. Needs Google Chrome, and ffmpeg for the
// two animations.
//   node .github/pictures/make.mjs                    every picture
//   node .github/pictures/make.mjs hero quantities    only these
//   node .github/pictures/make.mjs frame shot.png suite-sales    puts a frame around a screenshot
import { once } from "node:events";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { createDemo, serve } from "../../demo.mjs";
import { pictures } from "./diagrams.mjs";
import { sheets } from "./sheets.mjs";
import { walkthroughs } from "./walkthroughs.mjs";

const root = join(import.meta.dirname, "../..");
const images = join(root, "docs/images");
const style = readFileSync(join(import.meta.dirname, "style.css"), "utf8");
mkdirSync(images, { recursive: true });

// Every picture is from the same day, because the guides name dates such as "due December 24".
const day = Date.parse("2026-12-23T16:00:00Z") - Date.now();
globalThis.Date = class extends Date {
  constructor(...given) {
    super(...(given.length ? given : [Date.now()]));
  }
  static now() {
    return super.now() + day;
  }
};

const browser = await chromium.launch({ channel: "chrome" });
const uri = (png) => "data:image/png;base64," + png.toString("base64");

async function show(html, scale, name = "") {
  const page = await browser.newPage({ deviceScaleFactor: scale });
  await page.setContent(
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>${name}</title><style>${style}</style><div id="picture">${html}</div>`,
  );
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function draw(name, html, scale = 2) {
  const page = await show(html, scale);
  await page
    .locator("#picture")
    .screenshot({ path: join(images, name + ".png"), omitBackground: true });
  await page.close();
  console.log("docs/images/" + name + ".png");
}
async function print(name, title, html) {
  const page = await show(html, 2, title.replace("&", "&amp;"));
  await page.pdf({
    path: join(root, "docs", name + ".pdf"),
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
  });
  await page.close();
  console.log("docs/" + name + ".pdf");
}
const frame = (png) => `<style>#picture { padding: 26px 40px 34px }</style>
  <div class="window"><img src="${uri(png)}"></div>`;

// A new sample dock and its server.
async function dock() {
  const demo = createDemo();
  const server = serve(demo).listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  return {
    ...demo,
    url,
    async open(width, height, scale = 2) {
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: scale,
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(5000);
      page.on("pageerror", (e) => {
        throw e;
      });
      await page.goto(url);
      await page.locator("nav button").first().waitFor();
      return page;
    },
    close() {
      server.closeAllConnections();
      server.close();
      demo.close();
    },
  };
}
const go = (page, screen) =>
  page.locator("nav button", { hasText: new RegExp("^" + screen) }).click();
const card = (page, text) => page.locator(".card", { hasText: text }).first();
const press = (page, text, button) =>
  card(page, text).getByRole("button", { name: button }).click();
const unfold = (page, text, summary) =>
  card(page, text).locator("summary", { hasText: summary }).click();
// Ask Qwen floats at the bottom of the window. Pictures that don't show that part leave it out.
const alone = (page) =>
  page.evaluate(() => document.querySelector("suite-qwen").remove());
// Without the ring around the last field that was filled in.
async function whole(page) {
  await alone(page);
  await page.evaluate(() => document.activeElement.blur());
  return page.locator("main").screenshot();
}
// The page from its top to the end of one card.
async function down(page, text) {
  await alone(page);
  const [main, last] = await Promise.all([
    page.locator("main").boundingBox(),
    card(page, text).boundingBox(),
  ]);
  return page.screenshot({
    fullPage: true,
    clip: { ...main, height: last.y + last.height - main.y + 18 },
  });
}

// Each opens its own page of the same sample dock.
const screens = {
  async "screen-expected"(dock) {
    const page = await dock.open(1000, 900);
    return down(page, "PO-4005");
  },
  async "screen-arrival"(dock) {
    const page = await dock.open(1000, 900);
    await press(page, "PO-4004", "Record arrival");
    await page.getByLabel("Carrier").fill("Central Plains Freight");
    await page.getByLabel("Tracking number").fill("CPF-62051");
    const [tires, sealant] = await page.locator("fieldset").all();
    await tires.getByLabel("Quantity arrived").fill("60");
    await tires.getByLabel("Of those, damaged").fill("2");
    await sealant.getByLabel("Quantity arrived").fill("24");
    await sealant.getByLabel("Lot").fill("CR-1187");
    return whole(page);
  },
  async "screen-arrivals"(dock) {
    const page = await dock.open(1000, 900);
    await go(page, "Arrivals");
    return down(page, "AV-0005");
  },
  async "screen-to-ship"(dock) {
    const page = await dock.open(1000, 900);
    await go(page, "To ship");
    return down(page, "Wheatland Rentals");
  },
  async "screen-ship"(dock) {
    const page = await dock.open(1000, 900);
    await go(page, "To ship");
    await press(page, "Riverbend Bikes", "Ship");
    const [trail, river] = await page.locator("fieldset").all();
    await trail.getByLabel("Quantity to ship").fill("4");
    await river.getByLabel("Quantity to ship").fill("2");
    await page.getByLabel("Carrier").fill("Central Plains Freight");
    await page.getByLabel("Packed, but not picked up yet").check();
    return whole(page);
  },
  async "screen-shipments"(dock) {
    const page = await dock.open(1000, 900);
    await go(page, "Shipments");
    return down(page, "SH-0006");
  },
  async "screen-customer-return"(dock) {
    const page = await dock.open(1000, 900);
    await go(page, "Shipments");
    await press(page, "SH-0005", "Customer returned goods");
    await page.getByLabel("Quantity returned").fill("1");
    await page.getByLabel("Of those, damaged").fill("1");
    await page.getByLabel("Note").fill("Fork scratched in transit.");
    return whole(page);
  },
  async "screen-vendor-return"(dock) {
    const page = await dock.open(1000, 900);
    await go(page, "Arrivals");
    await press(page, "AV-0008", "Return to vendor");
    await page
      .getByLabel("Ship to")
      .fill("Prairie Drivetrain\n45 Example Way\nNewton, KS 67114");
    await page.getByLabel("Quantity to return").fill("1");
    await page
      .getByLabel("Note")
      .fill("Crushed box. The vendor sends a new one.");
    return whole(page);
  },
  async "screen-checks"(dock) {
    const page = await dock.open(1000, 700);
    await go(page, "Checks");
    await page.locator("summary", { hasText: /^Closed with/ }).click();
    return whole(page);
  },
  async "screen-ask-qwen"(dock) {
    const page = await dock.open(1000, 640);
    await go(page, "Checks");
    // What is selected on the page is filled in by itself.
    await card(page, "AV-0004").evaluate((el) =>
      getSelection().selectAllChildren(el.querySelector("p")),
    );
    await page.getByRole("button", { name: "Ask Qwen" }).click();
    await page
      .getByLabel("Question")
      .fill("What could explain this difference, and what do I check first?");
    return page.screenshot();
  },
  async "screen-carriers"(dock) {
    const page = await dock.open(1000, 900);
    await alone(page);
    await go(page, "Settings");
    // The sample's temporary folder has a long random name. Show the usual one.
    await page.locator(".path").evaluateAll((all) => {
      for (const el of all)
        el.textContent = el.textContent
          .replace(/\S*shipping-demo-\w+/, "C:\\SiteData")
          .replaceAll("/", "\\");
    });
    return card(page, "Carrier software").screenshot();
  },
  async "screen-help"(dock) {
    const page = await dock.open(1000, 800);
    await page.goto(dock.url + "/help");
    return page.screenshot();
  },
};
// Screens shown inside drawn pictures.
const inside = {
  async heroWindow(dock) {
    const page = await dock.open(1340, 940, 1.5);
    return page.screenshot();
  },
  async briefWindow(dock) {
    const page = await dock.open(720, 700, 3);
    return page.screenshot();
  },
  async heroPhone(dock) {
    const page = await dock.open(390, 800);
    await go(page, "To ship");
    return page.screenshot();
  },
  async phoneExpected(dock) {
    const page = await dock.open(390, 800);
    await alone(page);
    return page.screenshot();
  },
  async phoneArrival(dock) {
    const page = await dock.open(390, 800);
    await alone(page);
    await press(page, "PO-4006", "Record arrival");
    await page.getByLabel("Quantity arrived").fill("2");
    await page.getByLabel("Serial numbers").fill("SMW-20431\nSMW-20432");
    await page
      .locator("fieldset")
      .first()
      .evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 14));
    return page.screenshot();
  },
  async phoneShip(dock) {
    const page = await dock.open(390, 800);
    await alone(page);
    await go(page, "Shipments");
    await unfold(page, "SH-0008", "Mark as shipped");
    await card(page, "SH-0008").evaluate((el) =>
      scrollBy(0, el.getBoundingClientRect().top - 14),
    );
    return page.screenshot();
  },
};

// Figures for the two charts, read from the tests and from the sample's shared files.
const areas = {
  carriers: "UPS and FedEx files",
  checks: "Checks R15, R16 and R18",
  demo: "The sample dock",
  destination: "Ship-to addresses",
  qwen: "Ask Qwen",
  reading: "Reading the other apps’ files",
  receiving: "Receiving, lots and serials",
  returns: "Returns from customers and to vendors",
  shipping: "Shipping, pickup and delivery",
  spec: "The shared rules stay identical",
};
const counts = () =>
  Object.fromEntries(
    [root, join(root, "test")].flatMap((folder) =>
      readdirSync(folder)
        .filter((f) => /\.test\.[cm]js$/.test(f))
        .map((f) => [
          areas[f.split(".")[0]] ?? f,
          readFileSync(join(folder, f), "utf8").match(/^test\(/gm).length,
        ]),
    ),
  );
function days(dock) {
  const outbox = join(dock.root, "outbox/shipping");
  const latest = new Map();
  for (const file of readdirSync(outbox).sort())
    if (file.endsWith(".jsonl"))
      for (const line of readFileSync(join(outbox, file), "utf8")
        .trim()
        .split("\n")) {
        const { id, record } = JSON.parse(line);
        latest.set(id, record);
      }
  const total = {};
  const add = (date, key, r) => {
    total[date] ??= { came: 0, went: 0 };
    total[date][key] += r.lines.reduce((n, l) => n + l.qty, 0);
  };
  for (const [id, r] of latest)
    if (r.status === "recorded") add(r.arrived_date, "came", r);
    else if (["shipped", "delivered"].includes(r.status))
      add(r.shipped_date, "went", r);
  const first = Object.keys(total).sort()[0];
  return Array.from({ length: 13 }, (_, i) => {
    const date = new Date(Date.parse(first) + i * 86400000);
    return {
      day: date.toLocaleDateString("en-US", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
      }),
      ...(total[date.toISOString().slice(0, 10)] ?? { came: 0, went: 0 }),
    };
  });
}

const wanted = process.argv.slice(2);
if (wanted[0] === "frame") {
  await draw(wanted[2], frame(readFileSync(wanted[1])));
} else {
  const asked = (name) => !wanted.length || wanted.includes(name);
  const sample = await dock();
  try {
    const data = { counts: counts(), days: days(sample), screens: {} };
    if (["hero", "social-preview", "phones", "brief"].some(asked))
      await Promise.all(
        Object.entries(inside).map(async ([name, take]) => {
          data.screens[name] = uri(await take(sample));
        }),
      );
    for (const [name, take] of Object.entries(screens))
      if (asked(name)) await draw(name, frame(await take(sample)));
    for (const [name, html] of Object.entries(pictures))
      if (asked(name))
        await draw(name, html(data), name === "social-preview" ? 1 : 2);
    for (const [name, [title, html]] of Object.entries(sheets))
      if (asked(name)) await print(name, title, html(data));
  } finally {
    sample.close();
  }
  for (const [name, film] of Object.entries(walkthroughs))
    if (asked(name)) {
      const stage = await dock();
      try {
        await film({
          browser,
          dock: stage,
          style,
          file: join(images, name + ".gif"),
        });
        console.log("docs/images/" + name + ".gif");
      } finally {
        stage.close();
      }
    }
}
await browser.close();
