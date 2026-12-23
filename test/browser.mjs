// Drives the app in Chrome: first account, recording an arrival, matching its receipt,
// shipping part of a sale with a UPS label, returns both ways, and closing a check.
// Set SHOTS to a folder to keep screenshots.
import assert from "node:assert/strict";
import { once } from "node:events";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "../server.mjs";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";

const site = makeSite();
// A long backup directory must wrap on a phone without hiding the file name.
const backupFolder = "ShippingBackup".repeat(5);
const store = createStore(place({
  ...site.env,
  SHIPPING_BACKUPS: join(site.root, "snapshots", backupFolder),
}));
const server = createServer(store).listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const shot = (name) =>
    process.env.SHOTS &&
    page.screenshot({
      path: join(process.env.SHOTS, name + ".png"),
      fullPage: true,
    });
  const fits = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "the page is wider than the viewport",
    );

  site.add(
    "item",
    "WHEEL-26",
    (r) => (r.name = "<img src=x onerror=alert(1)>"),
  );
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Login").fill("ada");
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("heading", { name: "Expected" }).waitFor();
  assert.equal(await page.locator("main img").count(), 0);
  site.add("item", "WHEEL-26", (r) => (r.name = "26 inch wheel"));
  await page.reload();
  await page.getByText("26 inch wheel").waitFor();
  await fits();
  await shot("expected");
  // The bars are sized by script, which the page's security policy has to allow.
  const bar = page.locator(".split").first();
  const [whole, part] = await Promise.all(
    [bar, bar.locator("span").first()].map((l) => l.boundingBox()),
  );
  assert.ok(part.width > 4 && part.width <= whole.width);

  // Help opens beside the app, so nothing that is being entered is lost.
  const [help] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("link", { name: "Help" }).click(),
  ]);
  help.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const width of [390, 320]) {
    await help.setViewportSize({ width, height: 844 });
    await help.getByRole("heading", { name: "What the labels mean" }).waitFor();
    assert.ok(
      await help.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "the help page is wider than the viewport",
    );
  }
  await help.close();

  await page.getByLabel("Find an order").fill("PO-1001");
  await page.getByRole("button", { name: "Record arrival" }).click();
  await page.getByLabel("Carrier").fill("UPS");
  const wheels = page.getByRole("group", { name: "26 inch wheel" });
  await wheels.getByLabel("Quantity arrived").fill("31");
  await wheels.getByLabel("damaged").fill("1");
  await page.getByRole("button", { name: "Save arrival" }).click();
  await page.getByText("31 arrived, 30 expected").waitFor();
  await fits();
  await shot("record");
  await wheels.getByLabel("Quantity arrived").fill("30");
  await page.getByRole("button", { name: "Save arrival" }).click();
  await page.getByText("Waiting to be posted").waitFor();

  site.add("receipt", "GR-1002", (r) => {
    r.id = "GR-1007";
    r.received_date = "2999-01-01";
    r.lines = [{ po_line: 1, item: "WHEEL-26", qty: 30, bin: "MAIN/GENERAL" }];
  });
  await page.reload();
  await page.getByRole("button", { name: "Arrivals" }).click();
  await shot("arrivals");
  await page.getByRole("button", { name: "Posted as GR-1007" }).click();
  await page
    .getByRole("button", { name: "Remove manual match to GR-1007" })
    .waitFor();

  await page.getByRole("button", { name: "Settings" }).click();
  const software = page.locator("section", { hasText: "Carrier software" });
  await software.getByLabel("UPS WorldShip").check();
  await software.getByRole("button", { name: "Save" }).click();
  await software.getByText("Files in").waitFor();
  await fits();
  await shot("carriers");
  await page.getByRole("button", { name: "To ship" }).click();
  await page.getByText("Corner Bike Shop · PO 7781").waitFor();
  await fits();
  await page.getByRole("button", { name: "Ship", exact: true }).click();
  await page.getByLabel("Quantity to ship").fill("4");
  await page.getByLabel("Packed, but not picked up yet").check();
  await fits();
  await shot("ship");
  await page.getByRole("button", { name: "Save shipment" }).click();
  await page.getByText("Packed, waiting for pickup").waitFor();
  await page.getByRole("button", { name: "Label with UPS WorldShip" }).click();
  assert.equal(await page.getByLabel("ZIP code").inputValue(), "66603");
  await page.getByLabel("Suite or floor").fill("Dock 2");
  await fits();
  await shot("label");
  await page.getByRole("button", { name: "Send to UPS WorldShip" }).click();
  await page.getByText("Enter SH-0001 in UPS WorldShip").waitFor();
  const ups = join(site.root, "shipping", "ups");
  assert.match(readFileSync(join(ups, "ToShip.csv"), "utf8"), /"Dock 2"/);
  // What WorldShip adds once the label is printed.
  appendFileSync(
    join(ups, "Shipped.csv"),
    '"SH-0001","1Z999AA10123456784","N"\r\n',
  );
  // Wait for the carrier import, even on a slow test machine.
  // Polled from here, because waitForFunction doesn't wait for a promise's answer.
  const labelled = () =>
    page.evaluate(async () => {
      const state = await (await fetch("/api/state")).json();
      return state.shipping.shipments.some(
        (s) => s.id === "SH-0001" && s.tracking === "1Z999AA10123456784",
      );
    });
  for (let tries = 40; !(await labelled()); tries--) {
    assert.ok(tries, "the tracking number was not imported");
    await page.waitForTimeout(250);
  }
  await page.reload();
  await page.getByRole("button", { name: "Shipments" }).click();
  await page.getByText("Label made in UPS WorldShip").waitFor();
  assert.match(
    await page
      .getByRole("link", { name: "1Z999AA10123456784" })
      .getAttribute("href"),
    /ups\.com/,
  );
  await fits();
  await shot("labelled");
  await page.getByText("Mark as shipped", { exact: true }).first().click();
  const carrier = page.getByLabel("Carrier", { exact: true });
  assert.equal(await carrier.inputValue(), "UPS");
  assert.equal(await carrier.isEditable(), false);
  site.add("demand_signal", "DS-0002", (r) => (r.qty = 3));
  await page.getByRole("button", { name: "Mark as shipped" }).click();
  await page.getByText(/exceed sale DS-0002 by 1/).waitFor();
  assert.equal(await page.getByLabel("Tracking number").inputValue(), "1Z999AA10123456784");
  assert.equal(site.published().rows.at(-1).record.status, "packed");
  site.add("demand_signal", "DS-0002", (r) => (r.qty = 10));
  await page.getByRole("button", { name: "Mark as shipped" }).click();
  await page.getByText("Not taken out of stock").waitFor();
  await page.getByRole("button", { name: "Mark as delivered" }).click();
  await page.getByText("Delivered", { exact: true }).waitFor();
  await fits();
  await shot("shipments");

  await page.getByRole("button", { name: "Customer returned goods" }).click();
  await page.getByLabel("Quantity returned").fill("2");
  await page.getByLabel("Of those, damaged").fill("1");
  await fits();
  await shot("customer-return");
  await page.getByRole("button", { name: "Save return" }).click();
  await page.getByText("Waiting for Production Demand Desk").waitFor();
  await page.getByRole("button", { name: "Return to vendor" }).click();
  const arrival = site.published().rows.find((r) => r.id === "AV-0001");
  assert.equal(
    await page.getByLabel("Date shipped").getAttribute("min"),
    arrival.record.arrived_date,
  );
  await page.getByLabel("Ship to").fill("1 Rim Road");
  await page.getByLabel("Quantity to return").fill("3");
  await fits();
  await shot("vendor-return");
  await page.getByRole("button", { name: "Save shipment" }).click();
  await page.getByText("Return to the vendor, from AV-0001").waitFor();
  await page.getByText("2 came back").waitFor();
  await shot("returns");

  site.add("receipt", "GR-1007", (r) => {
    r.lines = [{ po_line: 1, item: "WHEEL-26", qty: 28, bin: "MAIN/GENERAL" }];
  });
  await page.reload();
  await page.getByRole("button", { name: "Checks (1)" }).click();
  await page.getByText("30 arrived (1 damaged), 28 posted").waitFor();
  await fits();
  await shot("checks");
  await page.getByRole("button", { name: "Open AV-0001" }).click();
  await page.locator("#AV-0001:focus").waitFor();
  await page.getByRole("button", { name: "Checks (1)" }).click();
  await page.getByText("Close with a reason").click();
  await page.getByLabel("Reason").fill("One was kept for testing");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByText("No open checks. See the decisions below.").waitFor();

  site.add("demand_signal", "DS-0002", (r) => (r.qty = 3));
  await page.getByRole("button", { name: "Check again" }).click();
  await page.getByText("4 of Bicycle were shipped for DS-0002").waitFor();
  await fits();
  await page.setViewportSize({ width: 1366, height: 900 });
  await fits();
  await shot("checks-desktop");
  await page.getByRole("button", { name: "Open SH-0001" }).click();
  await page.locator("#SH-0001:focus").waitFor();
  await page.getByRole("link", { name: "1Z999AA10123456784" }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });

  // Paint has no item ID. It can arrive, but neither shipment reader
  // accepts a vendor return for an unnumbered item.
  await page.getByRole("button", { name: "Expected" }).click();
  await page.getByLabel("Find an order").fill("PO-1005");
  await page.getByRole("button", { name: "Record arrival" }).click();
  await page.getByLabel("Quantity arrived").fill("1");
  await page.getByRole("button", { name: "Save arrival" }).click();
  const paint = page.locator("#AV-0003");
  await paint.getByText("No item ID.", { exact: false }).waitFor();
  assert.equal(await paint.getByRole("button", { name: "Return to vendor" }).count(), 0);
  await fits();

  // An unlisted buyer must never inherit a different customer's address.
  site.add("demand_signal", "DS-0002", (r) => {
    r.id = "DS-0003";
    delete r.customer;
    delete r.order_reference;
    delete r.ship_to;
  });
  await page.reload();
  await page.getByRole("button", { name: "To ship" }).click();
  await page.locator("section", { hasText: "DS-0003" })
    .getByRole("button", { name: "Ship", exact: true }).click();
  const buyer = page.locator('select[name="customer"]');
  const destination = page.getByLabel("Ship to", { exact: true });
  await buyer.selectOption("CUS-0001");
  assert.match(await destination.inputValue(), /12 Main St/);
  await buyer.selectOption("unlisted");
  assert.equal(await destination.inputValue(), "");
  await destination.fill("3 Local Pickup Lane");
  await buyer.selectOption("CUS-0001");
  await buyer.selectOption("unlisted");
  assert.equal(await destination.inputValue(), "3 Local Pickup Lane");
  await fits();
  await page.getByRole("button", { name: "Save shipment" }).click();
  await page.locator("#SH-0003").waitFor();
  const sale = site.published().rows.find((r) => r.id === "SH-0003").record;
  assert.equal(sale.customer, null);
  assert.equal(sale.ship_to, "3 Local Pickup Lane");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByText("Matched AV-0001 to GR-1007").waitFor();
  await page.getByText(backupFolder).waitFor();
  await fits();
  await page.setViewportSize({ width: 320, height: 844 });
  await fits();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  // Only the refused overage and stale pickup may log a request error.
  assert.deepEqual(
    errors.filter((e) => !/status of (400|409)/.test(e)),
    [],
  );
  console.log("Browser test passed");
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  store.close();
  site.remove();
}
