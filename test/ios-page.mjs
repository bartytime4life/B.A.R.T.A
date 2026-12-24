// Loaded only by test/ios.mjs, which supplies the shared layoutProblems check.
async function report(step, error) {
  const response = await fetch("/result", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      step,
      error,
      width: innerWidth,
      height: innerHeight,
      touch: navigator.maxTouchPoints > 0,
    }),
  });
  if (!response.ok) throw Error("Failed at " + step);
}

// A heartbeat, so a timeout can say whether the page stopped or was only waiting.
let doing = "loading";
setInterval(
  () =>
    fetch("/progress", {
      method: "POST",
      body: `${doing} (${document.visibilityState})`,
    }).catch(() => {}),
  5000,
);

async function waitFor(find, description) {
  doing = description;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const found = find();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error(
    "Missing " +
      description +
      ": " +
      document.querySelector("main").innerText.slice(0, 400),
  );
}
function element(selector) {
  return waitFor(() => document.querySelector(selector), selector);
}
async function click(text, selector = "button") {
  const control = await waitFor(
    () =>
      [...document.querySelectorAll(selector)].find(
        (el) =>
          el.innerText.trim() === text && !el.disabled && el.checkVisibility(),
      ),
    text,
  );
  control.scrollIntoView({ block: "center" });
  control.click();
}
async function fill(name, value) {
  const input = await element(
    name === "search" ? 'input[type="search"]' : `[name="${name}"]`,
  );
  input.value = value;
  for (const type of ["input", "change"])
    input.dispatchEvent(new Event(type, { bubbles: true }));
}
async function expectText(text) {
  await waitFor(
    () => document.querySelector("main").innerText.includes(text),
    text,
  );
  const issues = layoutProblems({ width: innerWidth, height: innerHeight });
  if (issues.length) throw Error(text + ": " + issues.join(", "));
}

async function run() {
  if (!location.hash) {
    await fill("name", "Ada");
    await fill("login", "ada");
    await fill("password", "correct horse battery");
    await click("Create account");
    await expectText("PO-1001");
    await report("account");
    await fill("search", "PO-1001");
    await click("Record arrival");
    await fill("qty1", "31");
    await fill("damaged1", "1");
    await click("Save arrival");
    await expectText("31 arrived, 30 expected");
    await fill("qty1", "30");
    await click("Save arrival");
    await expectText("Waiting to be posted");
    await report("arrival");
    location.hash = "receipt";
    location.reload();
    return;
  }
  if (location.hash === "#receipt") {
    await click("Arrivals");
    await click("Posted as GR-1007");
    await expectText("Remove manual match to GR-1007");
    await report("receipt");
    await click("To ship");
    await expectText("Corner Bike Shop");
    await click("Ship");
    await fill("qtyDS-0002", "4");
    (await element('[name="packed"]')).click();
    await click("Save shipment");
    await expectText("Packed, waiting for pickup");
    await click("Mark as shipped", "summary");
    await fill("carrier", "UPS");
    await fill("tracking", "1Z999AA10123456784");
    await click("Mark as shipped");
    await expectText("Not taken out of stock");
    await click("Mark as delivered");
    await expectText("Delivered");
    await report("shipment");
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
    await report("returns");
    location.hash = "checks";
    location.reload();
    return;
  }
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
  await report("checks");
}
run().catch((err) => report("failure", String(err)));
