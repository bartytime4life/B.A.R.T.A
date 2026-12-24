import assert from "node:assert/strict";
import { once } from "node:events";
import { createDemo, serve } from "../demo.mjs";

// The populated dock exercises long labels, addresses and nested forms.
export async function checkScreens(t, browser, options) {
  const demo = createDemo();
  const server = serve(demo).listen(0, "127.0.0.1");
  let page;
  t.after(async () => {
    await page?.context().close();
    server.closeAllConnections();
    server.close();
    demo.close();
  });
  await once(server, "listening");
  page = await browser.newPage(options);
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:" + server.address().port);
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const name of [
    "Expected",
    "Arrivals",
    "To ship",
    "Shipments",
    "Checks",
    "Settings",
  ]) {
    const button = nav.getByRole("button", { name, exact: name !== "Checks" });
    if (options.hasTouch) await button.tap();
    else await button.press("Enter");
    await button.and(page.locator('[aria-current="page"]')).waitFor();
    for (const state of ["collapsed", "expanded"]) {
      if (state === "expanded") {
        for (const summary of await page
          .locator("main details > summary")
          .all()) {
          if (
            !(await summary.isVisible()) ||
            (await summary.evaluate((el) => el.parentElement.open))
          )
            continue;
          if (options.hasTouch) await summary.tap();
          else await summary.click();
          assert.ok(
            await summary.evaluate((el) => el.parentElement.open),
            name + " disclosure did not open",
          );
        }
      }
      assert.deepEqual(
        await page.evaluate(layoutProblems, options.viewport),
        [],
        name + " " + state,
      );
      assert.ok(await page.evaluate(clearOfQwen), name + " " + state);
    }
  }
  assert.deepEqual(errors, []);
}

// The Ask Qwen button floats over the page. At the end of a page everything has to be above it,
// and so does a long message on a phone.
function clearOfQwen() {
  const box = (el) => el.getBoundingClientRect();
  const toast = document.getElementById("toast");
  toast.textContent = "A message that needs more than one line. ".repeat(3);
  scrollTo(0, document.documentElement.scrollHeight);
  const button = box(
    document.querySelector("suite-qwen").shadowRoot.querySelector(".launch"),
  );
  const parts = [...document.querySelectorAll("main > *")].map(box);
  const message = box(toast);
  toast.textContent = "";
  return (
    parts.every((part) => part.bottom <= button.top) &&
    (message.bottom <= button.top || message.right <= button.left)
  );
}

export function layoutProblems({ width, height }) {
  const problems = [];
  if (
    innerWidth !== width ||
    innerHeight !== height ||
    document.documentElement.scrollWidth > width
  )
    problems.push("Unexpected viewport or horizontal scrolling");
  const controls = [];
  for (const el of document.querySelectorAll(
    "button, a, input, textarea, select, summary",
  )) {
    if (
      !el.checkVisibility({
        contentVisibilityAuto: true,
        visibilityProperty: true,
      })
    )
      continue;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const label = el.innerText || el.name || el.tagName;
    // A field ends where its label ends, and everything ends inside the window.
    const end = el.closest("label")?.getBoundingClientRect().right ?? width;
    // Allow fractional pixel rounding at edges and on wrapped labels.
    if (
      rect.left < -1 ||
      rect.right > Math.min(end, width) + 1 ||
      (el.matches("button") && el.scrollWidth > el.clientWidth + 2)
    )
      problems.push("Clipped: " + label);
    for (const other of controls) {
      if (other.el.contains(el)) continue;
      const r = other.rect;
      if (
        Math.min(r.right, rect.right) - Math.max(r.left, rect.left) > 2 &&
        Math.min(r.bottom, rect.bottom) - Math.max(r.top, rect.top) > 2
      )
        problems.push(label + " overlaps " + other.label);
    }
    controls.push({ el, rect, label });
  }
  return problems;
}
