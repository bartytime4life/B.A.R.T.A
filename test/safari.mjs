// Real desktop Safari on macOS. The Playwright WebKit job runs separately.
import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Builder, By, until } from "selenium-webdriver";
import { createServer } from "../server.mjs";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";
import { layoutProblems } from "./screens.mjs";

test("Native Safari dock", async (t) => {
  const site = makeSite();
  const store = createStore(place(site.env));
  const server = createServer(store).listen(0, "127.0.0.1");
  let driver;
  t.after(async () => {
    try {
      await driver?.quit();
    } finally {
      server.closeAllConnections();
      server.close();
      store.close();
      site.remove();
    }
  });
  await once(server, "listening");
  driver = await new Builder().forBrowser("safari").build();
  const caps = await driver.getCapabilities();
  assert.equal(caps.getBrowserName().toLowerCase(), "safari");
  assert.equal(process.platform, "darwin");
  const url = "http://127.0.0.1:" + server.address().port;
  await driver.get(url);
  const viewport = await driver.executeScript(
    "return {width: innerWidth, height: innerHeight}",
  );
  console.log("Safari", caps.getBrowserVersion(), caps.getPlatform(), viewport);

  async function find(locator) {
    const element = await driver.wait(until.elementLocated(locator), 10000);
    return driver.wait(until.elementIsVisible(element), 10000);
  }
  async function click(text, tag = "button") {
    const element = await find(
      By.xpath(`//${tag}[normalize-space(.)='${text}']`),
    );
    await element.click();
  }
  async function fill(name, value) {
    const input = await find(By.name(name));
    await input.clear();
    await input.sendKeys(value);
  }
  async function expectText(text) {
    await driver.wait(
      () =>
        driver.executeScript(
          "return document.querySelector('main').innerText.includes(arguments[0])",
          text,
        ),
      10000,
      "Missing text: " + text,
    );
    assert.deepEqual(
      await driver.executeScript(layoutProblems, viewport),
      [],
      text,
    );
  }

  await t.test("Create an account and check the order list", async () => {
    await fill("name", "Ada");
    await fill("login", "ada");
    await fill("password", "correct horse battery");
    await click("Create account");
    await expectText("PO-1001");
  });

  await t.test(
    "Validate a damaged delivery and match its receipt",
    async () => {
      await (await find(By.css('input[type="search"]'))).sendKeys("PO-1001");
      await click("Record arrival");
      await fill("qty1", "31");
      await fill("damaged1", "1");
      await click("Save arrival");
      await expectText("31 arrived, 30 expected");
      await fill("qty1", "30");
      await click("Save arrival");
      await expectText("Waiting to be posted");
      site.add("receipt", "GR-1002", (r) => {
        r.id = "GR-1007";
        r.received_date = "2999-01-01";
        r.lines = [
          { po_line: 1, item: "WHEEL-26", qty: 30, bin: "MAIN/GENERAL" },
        ];
      });
      await driver.navigate().refresh();
      await click("Arrivals");
      await click("Posted as GR-1007");
      await expectText("Remove manual match to GR-1007");
    },
  );

  await t.test(
    "Pack a partial shipment, record pickup and deliver it",
    async () => {
      await click("To ship");
      await expectText("Corner Bike Shop");
      await click("Ship");
      await fill("qtyDS-0002", "4");
      await (await find(By.name("packed"))).click();
      await click("Save shipment");
      await expectText("Packed, waiting for pickup");
      await click("Mark as shipped", "summary");
      await fill("carrier", "UPS");
      await fill("tracking", "1Z999AA10123456784");
      await click("Mark as shipped");
      await expectText("Not taken out of stock");
      await click("Mark as delivered");
      await expectText("Delivered");
      assert.match(
        await (
          await find(By.linkText("1Z999AA10123456784"))
        ).getAttribute("href"),
        /ups\.com/,
      );
    },
  );

  await t.test("Record customer and vendor returns", async () => {
    await click("Customer returned goods");
    await fill("qty1", "2");
    await fill("damaged1", "1");
    await click("Save return");
    await expectText("Waiting for Production Demand Desk");
    await click("Return to vendor");
    await fill("to", "1 Rim Road");
    await fill("qty1", "3");
    await click("Save shipment");
    await expectText("Return to the vendor, from AV-0001");
    await expectText("2 came back");
  });

  await t.test(
    "Resolve a quantity discrepancy and verify the audit history",
    async () => {
      site.add("receipt", "GR-1007", (r) => {
        r.lines = [
          { po_line: 1, item: "WHEEL-26", qty: 28, bin: "MAIN/GENERAL" },
        ];
      });
      await driver.navigate().refresh();
      await click("Checks (1)");
      await expectText("30 arrived (1 damaged), 28 posted");
      await click("Close with a reason", "summary");
      await fill("reason", "One was kept for testing");
      await click("Close");
      await expectText("No open checks. See the decisions below.");
      await click("Settings");
      await expectText("Matched AV-0001 to GR-1007");
      await click("Sign out");
      await expectText("Sign in");
    },
  );
});
