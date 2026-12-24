// Takes the pictures in docs/images and prints docs/brief.pdf. They come from the sample
// company, an empty workspace and scripts/drawings.mjs, so they show the app as it is now
// and never a real record.
//
//   node scripts/pictures.mjs               takes all of them
//   node scripts/pictures.mjs order bids    takes only these
//
// It needs Chrome and ffmpeg. PICTURES=<folder> puts them somewhere else.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drawings } from "./drawings.mjs";
import { browser, out, save, signIn, start, still } from "./stage.mjs";

// Every picture is about 1,680 pixels wide, enough for a sharp screen.
const wide = { width: 1200, height: 840 };
const scale = 1.4;
const problems = [];

// The sample lives in a temporary folder. A real one would be named by the person.
async function tidy(page) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    document.activeElement?.blur();
    const texts = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (texts.nextNode()) {
      const text = texts.currentNode;
      if (/purchasing-(sample|empty)-/.test(text.data))
        text.data = text.data
          .replace(/\S*purchasing-(sample|empty)-\w+/g, "C:\\SiteData")
          .replaceAll("/", "\\");
    }
  });
  await page.waitForTimeout(350);
}

// A window of the app, signed in and without anything that moves.
async function open(base, login, options = {}) {
  const context = await browser.newContext({
    viewport: wide,
    deviceScaleFactor: scale,
    reducedMotion: "reduce",
    ...options,
  });
  await context.addInitScript(still);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto(base);
  if (login) await signIn(page, login);
  const settle = () => page.waitForTimeout(350);
  return {
    page,
    settle,
    // Opens a page, with the menu folded away so that its content has room.
    async at(name, { height = wide.height, width, menu = false } = {}) {
      width ??= page.viewportSize().width;
      await page.setViewportSize({ width, height });
      await page.evaluate(
        ([name, menu]) => {
          document.body.classList.toggle("mini", !menu);
          location.hash = encodeURIComponent(name);
        },
        [name, menu],
      );
      await settle();
    },
    // Presses a button by its words, in the open window if there is one.
    async press(name, { first = true, exact = false } = {}) {
      const place = (await page.locator("dialog[open]").count())
        ? page.locator("dialog[open]")
        : page.locator("main");
      const button = place.getByRole("button", { name, exact });
      await (first ? button.first() : button.last()).click();
      await settle();
    },
    async row(text) {
      const place = (await page.locator("dialog[open]").count())
        ? "dialog[open]"
        : "main";
      await page
        .locator(place + " tbody tr", { hasText: text })
        .first()
        .click();
      await settle();
    },
    async fill(values) {
      for (const [name, value] of Object.entries(values)) {
        const field = page.locator(`[name="${name}"]`).last();
        if (await field.evaluate((e) => e.tagName === "SELECT"))
          await field.selectOption(value);
        else await field.fill(value);
      }
      await settle();
    },
    async window(name) {
      await tidy(page);
      await save(name, await page.screenshot());
    },
    // Part of a page: from the card with this heading, down for `height` pixels.
    async part(name, heading, height) {
      const edge = 16;
      await tidy(page);
      await page.setViewportSize({ width: 1200, height: 4200 });
      await settle();
      const card = page
        .locator("main section", {
          has: page.getByRole("heading", { name: heading }),
        })
        .first();
      const box = await card.boundingBox();
      const clip = {
        x: box.x - edge,
        y: box.y - edge,
        width: box.width + 2 * edge,
        height: (height ?? box.height) + 2 * edge,
      };
      await save(name, await page.screenshot({ clip }));
    },
    // Only the dialog, on a quiet background. A long one ends below `last`, a row that
    // starts with these words.
    async dialog(name, { width, last } = {}) {
      await page.addStyleTag({
        content: `
          dialog[open] { position: absolute !important; inset: 60px 0 auto 0 !important; max-width: none !important; max-height: none !important; box-shadow: 0 12px 44px #10192c26 !important; ${width ? `width: ${width}px !important;` : ""} }
          dialog::backdrop { background: #eaeff5 !important; backdrop-filter: none !important; }
          dialog :focus, dialog :focus-visible { outline: none !important; box-shadow: none !important; }`,
      });
      await page.setViewportSize({ width: 1200, height: 2400 });
      await tidy(page);
      await page.evaluate(() => scrollTo(0, 0));
      const dialog = page.locator("dialog[open]");
      const box = await dialog.boundingBox();
      const end = last
        ? await dialog.locator("tr", { hasText: last }).first().boundingBox()
        : box;
      const edge = 34;
      const clip = {
        x: box.x - edge,
        y: box.y - edge,
        width: box.width + 2 * edge,
        height: end.y + end.height - box.y + (last ? edge : 2 * edge),
      };
      await save(name, await page.screenshot({ clip }));
    },
    close: () => context.close(),
  };
}

// The pictures: who is signed in, what is opened and what is taken.
const sample = {
  async overview(app) {
    await app.at("Overview", { height: 1180 });
    await app.window("overview");
  },
  async "control-tower"(app) {
    await app.at("Control tower", { height: 1080 });
    await app.window("control-tower");
  },
  async executive(app) {
    await app.at("Control tower", { height: 1060 });
    await app.press("Executive dashboard");
    await app.press("30 days");
    await app.window("executive");
  },
  async order(app) {
    await app.at("Purchase orders");
    await app.page.selectOption("main select", "Partial");
    await app.row("Partial");
    await app.dialog("order");
  },
  async "new-order"(app) {
    await app.at("Purchase orders");
    await app.press("New purchase order");
    await app.fill({ supplier: "Flint Hills Wheel Works", category: "Wheels" });
    await app.fill({ center: "WHEELS", project: "Winter build" });
    await app.fill({ sku: "WHEEL-29", destination: "MAIN/B-01", qty: "48" });
    await app.press("+ Add line");
    await app.fill({ sku: "WHEEL-26", destination: "MAIN/B-01", qty: "24" });
    await app.dialog("new-order");
  },
  async approvals(app) {
    await app.at("Approvals", { height: 660 });
    await app.window("approvals");
  },
  async "approval-rules"(app) {
    await app.at("Settings");
    await app.press("Edit rules");
    await app.dialog("approval-rules");
  },
  async bids(app) {
    await app.at("Sourcing");
    await app.row("Open");
    await app.dialog("bids", { width: 1130 });
  },
  async contracts(app) {
    await app.at("Contracts", { height: 636 });
    await app.window("contracts");
  },
  async scorecards(app) {
    await app.at("Scorecards", { height: 1080 });
    await app.window("scorecards");
  },
  async receiving(app) {
    await app.at("Receiving", { height: 900 });
    await app.window("receiving");
  },
  async quality(app) {
    await app.at("Quality", { height: 790, width: 1440 });
    await app.window("quality");
  },
  async inventory(app) {
    await app.at("Inventory", { height: 1000 });
    await app.window("inventory");
  },
  async item(app) {
    await app.at("Inventory");
    await app.row("TIRE-29");
    await app.dialog("item", { last: "MAIN/B-02" });
  },
  async warehouses(app) {
    await app.at("Warehouses", { height: 800 });
    await app.window("warehouses");
  },
  async traceability(app) {
    await app.at("Traceability");
    await app.row("BATT-141");
    await app.dialog("traceability");
  },
  async valuation(app) {
    await app.at("Valuation", { height: 800 });
    await app.window("valuation");
  },
  async bills(app) {
    await app.at("Invoices", { height: 900 });
    await app.window("bills");
  },
  async budgets(app) {
    await app.at("Budgets", { height: 900 });
    await app.window("budgets");
  },
  async reports(app) {
    await app.at("Reports", { height: 1060 });
    await app.press("365 days");
    await app.window("reports");
  },
  async "demand-intelligence"(app) {
    await app.at("Forecast");
    await app.part("demand-intelligence", "Weekly demand", 720);
  },
  async capacity(app) {
    await app.at("Forecast");
    await app.part("capacity", "Production capacity");
  },
  async "supplier-network"(app) {
    await app.at("Scorecards");
    await app.press("Continuity");
    await app.press("Supplier network");
    await app.dialog("supplier-network", { last: "4 · " });
  },
  async "digital-twin"(app) {
    await app.at("Scorecards");
    await app.press("Digital twin");
    await app.row("TWIN-1");
    await app.dialog("digital-twin", { last: "Speed" });
  },
  async settings(app) {
    await app.at("Settings", { height: 1080 });
    await app.window("settings");
  },
  async team(app) {
    await app.at("Settings");
    await app.part("team", "Team members");
  },
  async "supplier-portal"(app) {
    await app.page.setViewportSize({ width: 1200, height: 1000 });
    await app.window("supplier-portal");
  },
};
// Most of them show what Riley sees, who may do everything.
const signedIn = { "supplier-portal": "avery" };

// Pictures that a drawing puts in a frame.
const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};
const framed = {
  async screen(app) {
    await app.at("Overview", { width: 1440, height: 1010, menu: true });
  },
  async paper(app) {
    await app.at("Overview", { height: 613 });
    await app.page.evaluate(() => scrollTo(0, 141));
  },
  async "phone-overview"(app) {
    await app.at("Overview", phone.viewport);
  },
  async "phone-order"(app) {
    await app.at("Purchase orders", phone.viewport);
    await app.page.selectOption("main select", "Partial");
    await app.row("Partial");
  },
  async "phone-receiving"(app) {
    await app.at("Receiving", phone.viewport);
  },
};

// An empty workspace, from the first screen to the first list.
const list = [
  "Name,Category,Email,Payment terms,Contact,Notes",
  "Tallgrass Fabrication,Frames,orders@tallgrass.example,Net 30,Avery Stone,",
  "Flint Hills Wheel Works,Wheels,sales@flinthills.example,Net 30,Robin Hart,",
  "Cimarron Rubber,Tires,desk@cimarron.example,Net 30,Toni Vance,",
  "Prairie Drivetrain,Drivetrain,parts@prairie.example,Net 45,Chris Bell,",
  ",Saddles,hello@switchgrass.example,Net 30,Kim Abbott,",
];
const empty = {
  async "first-run"(app) {
    const { page } = app;
    await page.setViewportSize({ width: 900, height: 870 });
    await page.fill("[name=name]", "Riley Brooks");
    await page.fill("[name=company]", "Smoky Hill Cycles");
    await page.fill("[name=login]", "riley");
    await page.fill("[name=password]", "a long first password");
    await app.window("first-run");
    await page.getByRole("button", { name: /Create/ }).click();
    await page.waitForSelector("#network");
  },
  async "get-started"(app) {
    await app.at("Overview", { height: 620 });
    await app.window("get-started");
  },
  async import(app) {
    await app.at("Suppliers", { height: 840 });
    await app.press("Import list");
    await app.page.setInputFiles("dialog input[type=file]", {
      name: "suppliers.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(list.join("\n") + "\n"),
    });
    await app.dialog("import");
  },
};

const wanted = process.argv.slice(2);
const chosen = (list) =>
  Object.keys(list).filter((name) => !wanted.length || wanted.includes(name));
const attempt = (name, work) =>
  work.catch((e) => problems.push(name + ": " + e.message.split("\n")[0]));
const stops = [];
try {
  const { base, stop } = await start("demo.mjs");
  stops.push(stop);

  // The sample company, four pictures at a time.
  const names = chosen(sample);
  await Promise.all(
    [0, 1, 2, 3].map(async (part) => {
      for (const name of names.filter((_, i) => i % 4 === part)) {
        const app = await open(base, signedIn[name] ?? "riley");
        await attempt(name, sample[name](app));
        await app.close();
      }
    }),
  );

  // An empty workspace. Each picture carries on where the last one stopped.
  if (chosen(empty).length) {
    const folder = mkdtempSync(join(tmpdir(), "purchasing-empty-"));
    const { base, stop } = await start("server.mjs", {
      PURCHASING_DB: join(folder, "purchasing.sqlite"),
    });
    stops.push(() => {
      stop();
      rmSync(folder, { recursive: true, force: true });
    });
    const app = await open(base);
    for (const name of Object.keys(empty))
      await attempt(name, empty[name](app));
    await app.close();
  }

  // The drawings, on an empty page of the sample for its font and icons.
  const shown = {};
  for (const name of chosen(drawings)) {
    const {
      width,
      height,
      scale = 1.8,
      uses = [],
      paper,
      html,
    } = drawings[name];
    for (const part of uses)
      if (!shown[part]) {
        const app = await open(
          base,
          "riley",
          part.startsWith("phone") ? phone : { deviceScaleFactor: 2 },
        );
        await attempt(part, framed[part](app));
        await tidy(app.page);
        // A PDF is much smaller with a JPEG in it.
        const type = part === "paper" ? "jpeg" : "png";
        const picture = await app.page.screenshot({ type });
        shown[part] = `data:image/${type};base64,` + picture.toString("base64");
        await app.close();
      }
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: scale,
      bypassCSP: true,
    });
    const page = await context.newPage();
    await page.goto(base + "/docs/help/tour.md");
    await page.setContent(html(shown), { waitUntil: "networkidle" });
    await page.addScriptTag({ url: "/assets/lucide.min.js" });
    await page.evaluate(async () => {
      lucide.createIcons();
      await document.fonts.ready;
    });
    if (paper)
      await page.pdf({
        path: join(out, "..", name + ".pdf"),
        width,
        height,
        printBackground: true,
        tagged: true,
      });
    else await save(name, await page.screenshot({ omitBackground: true }));
    await context.close();
  }
} finally {
  for (const stop of stops) stop();
  await browser.close();
}
for (const problem of new Set(problems)) console.error(problem);
process.exitCode = problems.length ? 1 : 0;
