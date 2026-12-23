import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setup as arrivalWorkspace } from "./arrival-test-server.mjs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { calculate, exportActions } from "./desk/planning.mjs";
import { parseCSV, blank, merge, invoiceStatus } from "./model.mjs";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const list = calculate(JSON.parse(readFileSync("desk/demo.json"))).actions;
const db = blank();
assert.equal(merge(db, parseCSV(exportActions(list))), list.length);
assert.equal(merge(db, list), 0);
const checkout = process.env.TEST_DESK;
process.env.PORT = checkout ? "4320" : "4397";
process.env.PURCHASING_DB = ":memory:";
delete process.env.PUBLIC_ORIGIN;
delete process.env.TLS_CERT;
delete process.env.TLS_KEY;
const base = "http://127.0.0.1:" + process.env.PORT;
const { server } = await import("./server.mjs");
let other;
if (checkout) {
  const { createServer } = await import(
    pathToFileURL(join(checkout, "server.mjs"))
  );
  other = createServer();
  await new Promise((ok) => other.listen(3000, "127.0.0.1", ok));
}
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--disable-gpu"],
});
const errors = [];
function watch(p) {
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 160));
  });
  return p;
}
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const fill = (p, n, v) =>
  p
    .locator("[name=" + n + "]")
    .first()
    .fill(v);
const wait = (p, s) =>
  p.getByText(s, { exact: true }).filter({ visible: true }).first().waitFor();
async function post(p, x) {
  const status = await p.evaluate(
    async (body) =>
      (
        await fetch("/api/change", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status,
    x,
  );
  return { status: () => status };
}
const state = (p) => p.evaluate(async () => (await fetch("/api/state")).json());
const pass = randomUUID();
try {
  await test("review a dock arrival and correct a link on mobile", async (t) => {
    const { base, po, change, password } = await arrivalWorkspace(t);
    const first = await change({
      type: "receive",
      id: po,
      data: { q0: 2, lot0: "L1", serials0: "S1, S2" },
    });
    const receipt = first.db.receipts[0].id;
    const p = watch(await browser.newPage());
    t.after(() => p.close());
    await p.goto(base + "/#Receiving");
    await fill(p, "login", "pat");
    await fill(p, "password", password);
    await click(p, "Sign in");
    await wait(p, "Review receipts");
    await click(p, "AV-0001");
    await p.getByText(/3 arrived · 1 damaged · 2 to receive/).waitFor();
    await click(p, "Receive a separate delivery");
    const confirm = p.getByRole("checkbox");
    assert.ok(await confirm.evaluate((x) => x.validity.valueMissing));
    await click(p, "Record receipt");
    assert.equal((await state(p)).revision, first.revision);
    await p.locator("dialog").getByRole("button", { name: "Close" }).click();
    await p.setViewportSize({ width: 390, height: 844 });
    await click(p, "AV-0001");
    const choice = p.getByRole("radio", { name: new RegExp(receipt) });
    assert.equal(await choice.isChecked(), false);
    assert.ok(
      await p.locator("dialog").evaluate((d) => d.scrollWidth <= d.clientWidth),
    );
    await choice.check();
    await click(p, "Link receipt");
    await click(p, "Unlink AV-0001");
    await fill(p, "reason", "Wrong match");
    await click(p, "Remove link");
    await wait(p, "Review receipts");
    const current = await state(p);
    assert.equal(current.revision, first.revision + 2);
    assert.deepEqual(current.db.receipts, first.db.receipts);
    assert.deepEqual(current.db.inventory, first.db.inventory);
  });
  await test("mark an order that production does not use", async (t) => {
    const { base, po, password } = await arrivalWorkspace(t);
    const p = watch(await browser.newPage());
    t.after(() => p.close());
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(base + "/#Purchase%20orders");
    await fill(p, "login", "pat");
    await fill(p, "password", password);
    await click(p, "Sign in");
    await click(p, po);
    await click(p, "Production use");
    await p.getByRole("checkbox", { name: "26 inch wheel" }).check();
    await click(p, "Save");
    const mark = p.getByText("Not for production", { exact: true });
    await mark.waitFor();
    assert.equal((await state(p)).db.orders[0].lines[0].nonProduction, true);
    // Vendors get a printed copy, so it leaves internal notes out.
    await p.emulateMedia({ media: "print" });
    assert.equal(await mark.isVisible(), false);
    await p.emulateMedia({ media: "screen" });
    await p.goto(base + "/#Settings");
    await wait(p, "Other apps");
    const sales = p.getByRole("link", { name: "Sales", exact: true });
    assert.equal(await sales.getAttribute("href"), "http://127.0.0.1:4360");
  });
  await test("verify a shipment before settling a linked return on mobile", async (t) => {
    const { base, po, change, password, dir } = await arrivalWorkspace(t, 10, {
      returns: true,
    });
    const received = await change({
      type: "receive", id: po, arrival: "AV-0001", data: { q0: 10 },
    });
    const file = join(dir, "shipping.shipment.000001.jsonl");
    const original = readFileSync(file);
    appendFileSync(file, "x");
    const command = { type: "vendorReturn", id: "SH-0001", lines: [] };
    await change(command, 409);
    const p = watch(await browser.newPage());
    t.after(() => p.close());
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(base + "/#Receiving");
    await fill(p, "login", "pat");
    await fill(p, "password", password);
    await click(p, "Sign in");
    await click(p, "SH-0001");
    await p.getByText(/Stock changes are paused/).waitFor();
    const debit = p.getByRole("button", { name: "Take out of stock" });
    assert.equal(await debit.count(), 0);
    assert.equal((await state(p)).revision, received.revision);

    writeFileSync(file, original);
    await change(command, 400); // Valid feed again, still missing the quantities.
    await p.reload();
    await click(p, "SH-0001");
    await p.getByText("AV-0001 · Receipt " + received.db.receipts[0].id).waitFor();
    await fill(p, "q1", "1");
    await debit.click();
    await p.locator("dialog").waitFor({ state: "hidden" });
    const settled = await state(p);
    assert.equal(settled.db.inventory[0].onHand, 9);
    assert.deepEqual(settled.db.receipts, received.db.receipts);
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
  });
  const p = watch(await context.newPage());
  await p.goto(base);
  await fill(p, "name", "Test Admin");
  await fill(p, "company", "Atlas Industries");
  await fill(p, "login", "admin");
  await fill(p, "password", pass);
  await p.selectOption("[name=mode]", "Demo workspace");
  await click(p, "Create workspace");
  await wait(p, "Purchasing overview");
  await p.screenshot({ path: "desktop.png" });
  await click(p, "Settings");
  await click(p, "Add member");
  await fill(p, "name", "Second Reviewer");
  await fill(p, "login", "reviewer");
  await fill(p, "password", pass);
  await p.selectOption("[name=role]", "Approver");
  await click(p, "Create account");
  await wait(p, "Second Reviewer");
  const r = watch(await browser.newPage());
  await r.goto(base);
  await fill(r, "login", "reviewer");
  await fill(r, "password", pass);
  await click(r, "Sign in");
  await wait(r, "Purchasing overview");
  await r.locator("aside [title=Approvals]").click();
  await click(p, "Demand Desk");
  const desk = watch(await p.context().newPage());
  await desk.goto(checkout ? "http://127.0.0.1:3000/" : base + "/desk/");
  await desk.waitForSelector("#actions select");
  await desk.selectOption("#uplift", "10");
  await desk.waitForFunction(
    () => document.querySelector("#uplift").value === "10",
  );
  await p.waitForTimeout(1800);
  assert.equal((await state(p)).db.scenario.uplift, 10);
  await desk.locator("#actions select").first().selectOption("Plan PO");
  await wait(p, "Plan PO");
  await p.locator("tbody tr").first().click();
  await click(p, "Update decision");
  await p.selectOption("[name=choice]", "Expedite");
  await click(p, "Save decision");
  await desk.waitForFunction(
    () => document.querySelector("#actions select").value === "Expedite",
  );
  await p.locator("tbody tr").first().click();
  await click(p, "Create requisition");
  await fill(p, "price", "12");
  await click(p, "Submit request");
  await wait(p, "Requires an independent approver.");
  assert.equal(
    await p.getByRole("button", { name: "Approve", exact: true }).count(),
    0,
  );
  let s = await state(p);
  const req = s.db.requests[0].id;
  const self = {
    revision: s.revision,
    uid: s.user.id,
    type: "transition",
    id: req,
    status: "Approved",
  };
  assert.equal((await post(p, self)).status(), 403);
  const reviewer = await state(r);
  assert.equal(
    (
      await post(r, {
        ...self,
        uid: reviewer.user.id,
        type: "settings",
        data: { company: "X", currency: "USD" },
      })
    ).status(),
    403,
  );
  await click(r, req);
  await click(r, "Approve");
  await wait(r, "Approved");
  await r.keyboard.press("Escape");
  assert.equal((await post(p, self)).status(), 409);
  await p.keyboard.press("Escape");
  await click(p, "Requisitions");
  await p.waitForFunction(() =>
    document.querySelector("tbody tr").innerText.includes("Approved"),
  );
  await click(p, req);
  await click(p, "Record quote");
  await fill(p, "supplier", "Vendor Test");
  await click(p, "Add quote");
  await p.getByText("Select", { exact: true }).click();
  await click(p, "Save draft");
  await click(p, "Submit for approval");
  await wait(p, "Requires an independent approver.");
  s = await state(p);
  const id = s.db.orders[0].id;
  await click(r, id);
  await click(r, "Approve");
  await wait(r, "Approved");
  await r.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  await click(p, "Purchase orders");
  await p.waitForFunction(() =>
    document.querySelector("tbody tr").innerText.includes("Approved"),
  );
  await click(p, id);
  await click(p, "Mark issued");
  await wait(desk, id);
  const n = (await state(p)).db.sync.included[0].qty;
  await click(p, "Receive items");
  await fill(p, "q0", "1");
  await click(p, "Record receipt");
  await wait(p, "Partial");
  await desk.waitForFunction(
    (n) =>
      document.querySelector("#schedule tbody td:nth-child(4)")?.textContent ===
      String(n - 1),
    n,
  );
  await click(p, "Receive items");
  await click(p, "Record receipt");
  await desk.waitForFunction(
    () =>
      document.querySelector("#schedule tbody td:nth-child(4)")?.textContent ===
      "0",
  );
  // New bills go to Ledger. The sample invoices can still be corrected and paid.
  s = await state(p);
  const refused = await post(p, {
    type: "invoice",
    data: { id: "TEST-01", po: id, amount: 1, due: "2099-01-01" },
    revision: s.revision,
    uid: s.user.id,
  });
  assert.equal(refused.status(), 400);
  assert.equal(
    await p.getByRole("button", { name: "Invoice", exact: true }).count(),
    0,
  );
  await p.keyboard.press("Escape");
  await click(p, "Invoices");
  await p.getByRole("heading", { name: "Bills in Ledger" }).waitFor();
  assert.equal(
    await p.getByRole("button", { name: "Record invoice" }).count(),
    0,
  );
  const old = s.db.invoices.find((i) => invoiceStatus(s.db, i) === "Matched");
  await click(p, old.id);
  await fill(p, "id", "TEST-01");
  await fill(p, "extras", "8.50");
  await click(p, "Save invoice");
  await wait(p, "TEST-01 matched");
  await click(p, "TEST-01");
  await click(p, "Mark paid");
  await wait(p, "TEST-01 marked paid");
  await p.reload();
  await wait(p, "TEST-01");
  s = await state(p);
  const settled = s.db.invoices.find((i) => i.id === "TEST-01");
  assert.equal(settled.status, "Paid");
  assert.equal(settled.extras, 8.5);
  await click(p, "TEST-01");
  await p.getByText(/other charges \$8\.50/).waitFor();
  await p.keyboard.press("Escape");
  await click(p, "Invoices");
  assert.equal(s.db.orders[0].reviewedBy, reviewer.user.id);
  assert.ok(s.db.history.some((e) => e.by.includes("reviewer")));
  await click(p, "Counts");
  await click(p, "New count");
  await p.selectOption("dialog [name=kind]", "Physical audit");
  await click(p, "Start count");
  await p.waitForSelector("dialog", { state: "hidden" });
  const sheet = (await state(p)).db.counts[0];
  await click(p, sheet.id);
  await fill(p, "n0", String(sheet.lines[0].expected));
  await click(p, "Save progress");
  await p.waitForSelector("dialog", { state: "hidden" });
  await click(p, sheet.id);
  assert.equal(
    await p.inputValue("[name=n0]"),
    String(sheet.lines[0].expected),
  );
  for (const [i, line] of sheet.lines.entries())
    await fill(p, "n" + i, String(line.expected));
  await fill(p, "reason", "All verified");
  await click(p, "Submit count");
  await wait(p, "Matched");
  await click(p, sheet.id);
  const exported = p.waitForEvent("download");
  await click(p, "Export variances");
  assert.equal(
    (await exported).suggestedFilename(),
    sheet.id + "-variances.csv",
  );
  await p.keyboard.press("Escape");
  await click(p, "Inventory");
  await click(p, "STEEL");
  await click(p, "Record movement");
  await p.selectOption("dialog [name=kind]", "Count");
  await fill(p, "qty", "13");
  await fill(p, "reason", "Cycle count");
  await click(p, "Post movement");
  await p.waitForSelector("dialog", { state: "hidden" });
  const adjustment = (await state(p)).db.counts[0];
  assert.equal(adjustment.status, "Pending approval");
  await desk.waitForFunction(
    (id) => document.querySelector("#balances").textContent.includes(id),
    adjustment.id,
  );
  await r.locator("aside [title=Approvals]").click();
  await click(r, adjustment.id);
  await click(r, "Approve adjustment");
  await fill(r, "reason", "Verified count");
  await click(r, "Confirm adjustment");
  await desk.waitForFunction(
    () =>
      document.querySelector("#balances tbody td:nth-child(2)")?.textContent ===
      "13",
  );
  await p.reload();
  await click(p, "STEEL");
  await click(p, "Edit rules");
  await fill(p, "price", "2");
  await p.selectOption("dialog [name=mode]", "Automatic");
  await click(p, "Save item");
  await desk.waitForFunction(() =>
    document
      .querySelector("#balances tbody td:last-child")
      ?.textContent.startsWith("PR-"),
  );
  await p.reload();
  await wait(p, "In progress");
  const stocked = (await state(p)).db;
  assert.equal(stocked.requests.filter((x) => x.automatic).length, 1);
  assert.equal(stocked.requests[0].status, "Requested");
  assert.equal(stocked.inventory.find((x) => x.id === "STEEL").onHand, 13);
  await click(p, "View warehouses");
  await click(p, "Add warehouse");
  await fill(p, "code", "WEST");
  await fill(p, "name", "West dock");
  await click(p, "Save warehouse");
  await wait(p, "WEST · West dock");
  await click(p, "Add bin");
  await p.selectOption("dialog [name=site]", "WEST");
  await fill(p, "code", "QA");
  await p.selectOption("dialog [name=availability]", "Hold");
  await click(p, "Save bin");
  await wait(p, "QA");
  await click(p, "Inventory");
  await click(p, "STEEL");
  await click(p, "Transfer");
  await p.selectOption("dialog [name=to]", "WEST/QA");
  await fill(p, "qty", "4");
  await fill(p, "reason", "Inspection");
  await click(p, "Post transfer");
  await desk.waitForFunction(
    () =>
      document.querySelector("#balances tbody td:nth-child(4)")?.textContent ===
      "9",
  );
  await desk.locator("#inventoryBins summary").click();
  await wait(desk, "WEST/QA");
  const moved = (await state(p)).db;
  const steel = moved.inventory.find((x) => x.id === "STEEL");
  assert.deepEqual(steel.balances, { "MAIN/GENERAL": 9, "WEST/QA": 4 });
  assert.equal(steel.onHand, 13);
  assert.equal(moved.requests.filter((x) => x.automatic).length, 1);
  assert.equal(moved.movements[0].reference, moved.movements[1].reference);
  await click(p, "STEEL");
  await click(p, "Edit rules");
  await p.selectOption("[name=tracking]", "Lot + serial");
  await p.selectOption("[name=rotation]", "FEFO");
  await click(p, "Save item");
  await desk.waitForFunction(
    () =>
      document.querySelector("#balances tbody td:nth-child(4)")?.textContent ===
      "0",
  );
  await click(p, "STEEL");
  await click(p, "Record movement");
  await fill(p, "qty", "2");
  await fill(p, "reason", "Opening inventory");
  await fill(p, "lot", "B-100");
  await fill(p, "serials", "UNIT001,UNIT002");
  await fill(p, "expiry", "2099-12-31");
  await click(p, "Post movement");
  await desk.waitForFunction(
    () =>
      document.querySelector("#balances tbody td:nth-child(4)")?.textContent ===
      "2",
  );
  await desk.locator("#tracePanel summary").click();
  await wait(desk, "UNIT002");
  await click(p, "Traceability");
  await click(p, "Scan barcode");
  const png = await p.evaluate(() => {
    const matrix = new ZXing.QRCodeWriter().encode(
      "UNIT001",
      ZXing.BarcodeFormat.QR_CODE,
      240,
      240,
      new Map(),
    );
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 240;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 240, 240);
    ctx.fillStyle = "black";
    for (let y = 0; y < 240; y++)
      for (let x = 0; x < 240; x++)
        if (matrix.get(x, y)) ctx.fillRect(x, y, 1, 1);
    return canvas.toDataURL().split(",")[1];
  });
  await p.locator("#scanFile").setInputFiles({
    name: "unit.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await p.locator("dialog[open] h2").filter({ hasText: "UNIT001" }).waitFor();
  await click(p, "Place hold");
  await fill(p, "reason", "Quality review");
  await click(p, "Confirm");
  await desk.waitForFunction(
    () =>
      document.querySelector("#balances tbody td:nth-child(4)")?.textContent ===
      "0",
  );
  await click(p, "Scan barcode");
  await p.locator("#scanCode").fill("UNIT002");
  await p.locator("#scanCode").press("Enter");
  await click(p, "Release hold");
  await fill(p, "reason", "Inspected");
  await click(p, "Confirm");
  await desk.waitForFunction(
    () =>
      document.querySelector("#balances tbody td:nth-child(4)")?.textContent ===
      "2",
  );
  const command = async (page, x) => {
    const now = await state(page);
    const body = { ...x, revision: now.revision, uid: now.user.id };
    assert.equal((await post(page, body)).status(), 200);
    return (await state(page)).db;
  };
  const line = { item: "Cable", qty: 10, unit: "ea", price: 5 };
  const paper = {
    supplier: "Example",
    category: "General",
    due: "2099-01-01",
    requester: "Test Admin",
    lines: [line],
  };
  const pr = (await command(p, { type: "document", kind: "PR", data: paper }))
    .requests[0].id;
  const review = (id, status) => command(r, { type: "transition", id, status });
  await review(pr, "Approved");
  const draft = async () =>
    (
      await command(p, {
        type: "document",
        kind: "PO",
        data: paper,
        request: pr,
      })
    ).orders[0].id;
  const doomed = await draft();
  const send = (id, status) => command(p, { type: "transition", id, status });
  await send(doomed, "Cancelled");
  await p.reload();
  await click(p, "Requisitions");
  await click(p, pr);
  await click(p, "Reopen request");
  await wait(p, "Create purchase order");
  const partial = await draft();
  await send(partial, "Pending approval");
  await review(partial, "Rejected");
  await p.reload();
  await click(p, "Purchase orders");
  await click(p, partial);
  await wait(p, "Edit");
  assert.equal(
    await p.getByRole("button", { name: "Submit for approval" }).count(),
    0,
  );
  await click(p, "Edit");
  await click(p, "Save draft");
  await click(p, "Submit for approval");
  await wait(p, "Requires an independent approver.");
  await review(partial, "Approved");
  await send(partial, "Issued");
  await command(p, { type: "receive", id: partial, data: { q0: 8 } });
  await p.reload();
  await click(p, partial);
  await click(p, "Close short");
  await fill(p, "reason", "Supplier discontinued it");
  await click(p, "Close order");
  await wait(p, "Total $40.00");
  await wait(p, "of 10");
  await p.keyboard.press("Escape");
  const extra = { ...line, item: "Second item", qty: 1 };
  const oops = (
    await command(p, {
      type: "document",
      kind: "PO",
      data: { ...paper, lines: [line, extra] },
    })
  ).orders[0].id;
  await send(oops, "Pending approval");
  await review(oops, "Approved");
  await send(oops, "Issued");
  await command(p, { type: "receive", id: oops, data: { q0: 10, q1: 0 } });
  await p.reload();
  await click(p, oops);
  await p.getByRole("button", { name: /^Undo GR-/ }).click();
  await fill(p, "reason", "Counted the wrong box");
  await click(p, "Undo receipt");
  await p.getByText(/^GR-.*Undone/).waitFor();
  await wait(p, "Issued");
  await p.keyboard.press("Escape");
  const unwanted = (
    await command(p, {
      type: "document",
      kind: "PR",
      data: { ...paper, lines: [line, extra] },
    })
  ).requests[0].id;
  await p.reload();
  await click(p, "Requisitions");
  await p.locator("#q").fill("second item");
  await click(p, unwanted);
  await click(p, "Withdraw request");
  await fill(p, "reason", "Changed my mind");
  await click(p, "Withdraw");
  await wait(p, "Withdrawn");
  await p.keyboard.press("Escape");
  await click(p, "Settings");
  await click(p, "Edit rules");
  await fill(p, "second", "100");
  await fill(p, "maximum", "500");
  await click(p, "Save rules");
  await p.getByText(/Two reviewers from/).waitFor();
  await click(p, "Purchase orders");
  await click(p, "New purchase order");
  await fill(p, "supplier", "Example");
  await fill(p, "item", "Service");
  await fill(p, "price", "501");
  await click(p, "Save draft");
  await p.getByText(/Above the current order limit/).waitFor();
  assert.equal(
    await p.getByRole("button", { name: "Submit for approval" }).count(),
    0,
  );
  await click(p, "Edit");
  await fill(p, "price", "100");
  await click(p, "Save draft");
  await click(p, "Submit for approval");
  await wait(p, "0 of 2 approvals · Two independent reviewers required.");
  await p.keyboard.press("Escape");
  const elsewhere = async (x) => {
    const now = await state(p);
    const body = { ...x, revision: now.revision, uid: now.user.id };
    assert.equal((await post(p, body)).status(), 200);
  };
  const vendor = (name, terms, id) => ({
    type: "vendor",
    id,
    data: { name, category: "Parts", terms, email: "", contact: "", notes: "" },
  });
  await elsewhere(vendor("Shared Vendor", "Net 30"));
  await p.reload();
  await click(p, "Suppliers");
  await click(p, "Import list");
  const choose = (text) =>
    p.setInputFiles("#list", {
      name: "suppliers.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
  await choose("Name,Category\nListed Vendor,Parts\n,Tools\n");
  await p.getByText(/Row 3: Name is empty/).waitFor();
  await choose("Name,Category\nListed Vendor,Parts\nShared Vendor,Tools\n");
  await wait(p, "1 to add · 1 already here");
  await click(p, "Import suppliers");
  await wait(p, "Listed Vendor");
  const openVendor = () =>
    p.locator("tbody tr").filter({ hasText: "Shared Vendor" }).click();
  await openVendor();
  await fill(p, "notes", "Typed notes");
  await elsewhere(vendor("Unrelated Vendor", "Net 30"));
  await click(p, "Save supplier");
  await wait(p, "Shared Vendor saved");
  const shared = async () =>
    (await state(p)).db.suppliers.find((v) => v.name === "Shared Vendor");
  assert.equal((await shared()).notes, "Typed notes");
  await openVendor();
  await fill(p, "notes", "Second edit");
  await elsewhere(vendor("Shared Vendor", "Net 60", "Shared Vendor"));
  for (let i = 0; i < 2; i++) {
    await click(p, "Save supplier");
    await p.getByText(/Someone else changed this record/).waitFor();
    assert.equal(await p.inputValue("dialog [name=notes]"), "Second edit");
    assert.equal((await shared()).terms, "Net 60");
  }
  p.once("dialog", (d) => d.accept());
  await click(p, "Close");
  await p.waitForSelector("dialog", { state: "hidden" });
  // An unrelated record with the same ID as this invoice must not block it.
  const now = (await state(p)).db;
  const target = now.invoices.find((i) => i.status === "Unpaid");
  const twin = now.orders.find((o) => o.status === "Draft").id;
  await elsewhere({
    type: "invoice",
    id: target.id,
    data: { ...target, id: twin },
  });
  await p.reload();
  await click(p, "Invoices");
  await click(p, twin);
  await fill(p, "extras", "2");
  await elsewhere({ type: "transition", id: twin, status: "Cancelled" });
  await click(p, "Save invoice");
  await p
    .getByText(new RegExp("^" + twin + " (awaiting|matched|on hold)"))
    .waitFor();
  await click(p, "Purchase orders");
  await click(p, "New purchase order");
  await click(p, "+ Add line");
  let warned = false;
  p.once("dialog", (d) => {
    warned = true;
    return d.accept();
  });
  await p.keyboard.press("Escape");
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.ok(warned);
  await click(p, "Suppliers");
  await openVendor();
  await fill(p, "notes", "Second edit");
  let asked = 0;
  const answer = (accept) =>
    p.once("dialog", (d) => {
      asked++;
      return accept ? d.accept() : d.dismiss();
    });
  for (let i = 0; i < 3; i++) {
    answer(false);
    await p.keyboard.press("Escape");
    assert.equal(await p.inputValue("dialog [name=notes]"), "Second edit");
  }
  answer(true);
  await click(p, "Close");
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.equal(asked, 4);
  await openVendor();
  assert.equal(await p.inputValue("dialog [name=terms]"), "Net 60");
  await p.keyboard.press("Escape");
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.equal(asked, 4);
  await click(p, "Settings");
  await click(p, "Second Reviewer");
  await p.selectOption("[name=active]", "Disabled");
  await click(p, "Save access");
  await wait(p, "Disabled");
  await wait(r, "Sign in");
  assert.equal(
    await r.evaluate(async () => (await fetch("/api/state")).status),
    401,
  );
  await click(p, "Edit rules");
  await p.selectOption("[name=approver]", "Admins can approve their own");
  await fill(p, "second", "");
  await click(p, "Save rules");
  await p.getByText(/Admins can approve their own submissions/).waitFor();
  await click(p, "Requisitions");
  await click(p, "New requisition");
  await fill(p, "item", "Own request");
  await fill(p, "price", "5");
  await click(p, "Submit request");
  await click(p, "Approve");
  await click(p, "Create purchase order");
  await fill(p, "supplier", "Own Supplier");
  await click(p, "Place order");
  await wait(p, "Issued");
  await click(p, "Receive items");
  await click(p, "Record receipt");
  await wait(p, "Received");
  assert.deepEqual(
    (await state(p)).db.history
      .slice(1, 6)
      .map((h) => h.event.replace(/^PO-\d+/, "PO")),
    [
      "PO · Order placed",
      "PO · Issued",
      "PO · Approved",
      "PO · Pending approval",
      "PO draft saved",
    ],
  );
  await p.keyboard.press("Escape");
  await click(p, "Invoices");
  await click(p, "Demand Desk");
  await click(p, "Remove plan");
  await click(p, "Remove");
  await p.getByText(/^Open Demand Desk to load a shared plan/).waitFor();
  await desk.getByText(/^No shared plan/).waitFor();
  assert.ok(await desk.locator("#uplift").isDisabled());
  await click(p, "Inventory");
  await click(p, "Add item");
  for (const [k, v] of Object.entries({
    id: "TYPO",
    name: "Mistyped",
    supplier: "Test",
  }))
    await fill(p, k, v);
  await click(p, "Save item");
  await click(p, "TYPO");
  await click(p, "Remove item");
  await click(p, "Remove");
  await wait(p, "TYPO · Item removed · 0 ea");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(base + "/#Overview");
  await wait(p, "Purchasing overview");
  await p.screenshot({ path: "mobile.png", fullPage: true });
  assert.deepEqual(errors, []);
  console.log(
    "Passed across two signed-in sessions and " +
      (checkout ? "separate" : "bundled") +
      " Demand Desk",
  );
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
  other?.close();
  other?.closeAllConnections();
}
