// Draws the screenshots in docs/img from the fictional sample desk. Needs Playwright and Chrome.
//   node scripts/docs/screens.cjs
const {readFileSync, mkdirSync, mkdtempSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const path = require("node:path");
const {once} = require("node:events");
const sample = require("./sample-desk.cjs");
const {facts} = require("./charts.cjs");

// The server stamps records with its own clock, so hold it at the sample's date.
const Real = Date, offset = Real.parse(sample.clock) - Real.now();
globalThis.Date = class extends Real {
  constructor(...args) { args.length ? super(...args) : super(Real.now() + offset); }
  static now() { return Real.now() + offset; }
};
const {chromium} = require("playwright");
const start = require("../../server.cjs");
const out = path.join(__dirname, "..", "..", "docs", "img");

async function fill(origin) {
  let version = 0;
  const post = async action => {
    const response = await fetch(origin + "/api/desks", {method: "POST", headers: {Origin: origin, "Content-Type": "application/json"},
      body: JSON.stringify({id: sample.id, version, action})});
    const result = await response.json();
    if (!response.ok) throw Error(JSON.stringify(action) + " " + result);
    version = result.version;
  };
  await post({type: "create", config: sample.config});
  for (const action of sample.actions) await post(action);
}

(async () => {
  mkdirSync(out, {recursive: true});
  const directory = mkdtempSync(path.join(tmpdir(), "desk-screens-"));
  const backups = path.join(directory, "backups");
  const server = start(":memory:", 0, "sample", {directory, backups, env: {}});
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  let browser;
  try {
    await fill(origin);
    browser = await chromium.launch(process.env.CHROME ? {channel: "chrome"} : {});
    const context = await browser.newContext({viewport: {width: 1360, height: 860}, deviceScaleFactor: 2, timezoneId: "America/Chicago", locale: "en-US"});
    const page = await context.newPage();
    await page.clock.setFixedTime(new Real(sample.clock));
    const errors = [];
    page.on("pageerror", error => errors.push(error));
    await page.goto(origin);
    const nav = name => page.locator("#nav").getByRole("button", {name, exact: true}).click();
    await page.locator("#nav button").first().waitFor();
    await page.getByText("Live · Local server").waitFor();
    // One picture is the window, or the named cards under it.
    const shot = async (name, {from, count = 1, height = Infinity} = {}) => {
      await page.waitForTimeout(250);
      if (!from) { await page.evaluate(() => scrollTo(0, 0)); return page.screenshot({path: path.join(out, name + ".png")}); }
      const cards = page.locator("#content > article");
      const titles = await cards.locator("h2:first-of-type").allTextContents();
      const first = titles.findIndex(t => t.startsWith(from));
      if (first < 0) throw Error("No card " + from + " in " + titles.join(" | "));
      const a = await cards.nth(first).boundingBox(), b = await cards.nth(first + count - 1).boundingBox();
      const top = a.y + await page.evaluate(() => scrollY), bottom = b.y + b.height + await page.evaluate(() => scrollY);
      await page.screenshot({path: path.join(out, name + ".png"), fullPage: true, clip: {x: a.x - 16, y: top - 16, width: a.width + 32, height: Math.min(height, bottom - top + 32)}});
    };
    await shot("overview");
    await shot("schedule", {from: "Production schedule"});
    await shot("demand", {from: "Weekly demand"});
    await nav("Inventory");
    await page.getByLabel("Units built", {exact: true}).fill("24");
    await shot("build", {from: "Record a build"});
    await page.getByLabel("Units built", {exact: true}).fill("1");
    await shot("inventory");
    await nav("Purchasing");
    await shot("proposals", {from: "Purchase proposals", height: 560});
    await shot("purchasing");
    await nav("Sales & POS"); await shot("sales");
    await nav("Bullwhip"); await shot("bullwhip");
    await nav("Financials"); await shot("financials");
    await nav("Shift calendar"); await shot("calendar");
    await nav("Settings"); await shot("settings");
    await nav("People & changes"); await shot("changes");
    await page.locator("#planner").click();
    await page.waitForLoadState();
    await page.waitForTimeout(500);
    await shot("planner");
    await page.goto(origin + "/help.html"); await shot("help");
    if (errors.length) throw errors[0];
    // The banner frames the Overview picture taken above.
    const banner = await browser.newPage({viewport: {width: 1280, height: 640}, deviceScaleFactor: 2});
    await banner.setContent(`<style>*{box-sizing:border-box}body{margin:0;width:1280px;height:640px;overflow:hidden;color:#fff;font-family:system-ui,"Segoe UI",sans-serif;
        background:radial-gradient(900px 600px at 88% 8%,#1c6a58 0,transparent 70%),#103637}
      main{position:absolute;left:64px;top:92px;width:480px}small{color:#bcf0d6;font-size:19px;font-weight:600}
      h1{font-size:60px;line-height:1.04;letter-spacing:-.045em;margin:18px 0 22px}p{color:#d6ede2;font-size:22px;line-height:1.45;margin:0}
      ul{display:flex;gap:28px;list-style:none;margin:44px 0 0;padding:0}li{font-size:15px;color:#d6ede2;line-height:1.35;width:130px}b{display:block;color:#fff;font-size:34px;letter-spacing:-.03em}
      img{position:absolute;left:592px;top:84px;width:980px;border-radius:14px;box-shadow:0 30px 80px #0009,0 0 0 1px #ffffff2b}
      em{position:absolute;left:64px;bottom:34px;color:#a5cdbd;font-size:14px;font-style:normal}</style>
      <main><small>Production Demand Desk</small><h1>Know what to build and buy next</h1>
      <p>A weekly production plan that keeps up with every sale, delivery and delay. It runs on your own PC.</p>
      <ul><li><b>${facts.overloadsBefore} → ${facts.overloadsAfter}</b>overloaded weeks</li><li><b>${facts.moved}</b>batches moved earlier</li><li><b>${facts.late}</b>late jobs</li></ul></main>
      <em>Sample data: Smoky Hill Cycles, a fictional shop</em><img src="data:image/png;base64,${readFileSync(path.join(out, "overview.png")).toString("base64")}">`);
    await banner.waitForTimeout(300);
    await banner.screenshot({path: path.join(out, "hero.png")});
  } finally {
    await browser?.close();
    server.close(); server.closeAllConnections();
    rmSync(directory, {recursive: true, force: true});
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
