"""Optional checks with Playwright and Chrome. Uses disposable in-memory Sales servers."""
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
import re
from subprocess import Popen, PIPE

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist" / "layouts"
OUT.mkdir(parents=True, exist_ok=True)
START = """
import { buildServer } from './server.mjs';
const server = buildServer(process.argv[1] === 'demo'
  ? { demo:true, links:{} }
  : { links:{workflow:'https://work.example.test'} });
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
"""


@contextmanager
def sample(mode="demo"):
    proc = Popen(["node", "--input-type=module", "-e", START, mode], cwd=ROOT, text=True, stdout=PIPE)
    try:
        port = int(proc.stdout.readline())
        yield f"http://127.0.0.1:{port}/"
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def insights_tour(page, capture):
    tour = page.locator("#sales-tour")
    drawer = page.locator("#drawer")

    def inspect(selector, record, evidence=None):
        tour.locator(selector).click()
        expect(drawer.locator("#dialogTitle")).to_have_text(record)
        expect(drawer.locator("#history li").first).to_be_visible()
        expect(drawer.locator('[data-action="confirm"],[data-action="edit"],[data-action="cancel"]')).to_have_count(0)
        if evidence:
            drawer.locator('[data-action="evidence"]').click()
            expect(drawer.get_by_text(evidence, exact=False).first).to_be_in_viewport()
            capture("guided-evidence")
        drawer.get_by_role("button", name="Return to Insights tour").click()
        expect(tour).to_be_visible()

    def advance():
        tour.locator("[data-next]").click()

    expect(tour.locator("progress")).to_have_attribute("max", "4")
    expect(tour.locator("[data-back]")).to_have_text("Back to order")
    tour.locator("[data-back]").click()
    expect(tour.locator("progress")).to_have_attribute("value", "8")
    advance()
    expect(tour.locator(".i-hint")).to_contain_text("$9,300")
    capture("guided-summary")
    tour.locator('[data-filter="waiting"]').click()
    expect(tour.locator(".record")).to_have_count(2)
    expect(tour.locator(".i-hint")).to_contain_text("2 unsent · $9,300")
    expect(tour.locator(".record").first).to_contain_text("SO-1003")
    tour.locator('.kpi[data-filter="quote"]').click()
    expect(tour.locator(".record")).to_have_count(3)
    inspect('[data-order="SO-1007"]', "SO-1007")
    tour.locator('.kpi[data-filter="due"]').click()
    expect(tour.locator(".i-results")).to_contain_text("$18,500")
    advance()
    tour.locator(".chart-mode").get_by_text("Orders", exact=True).click()
    expect(tour.locator(".i-day")).to_contain_text("3 days tie")
    tour.locator('[data-day="6"]').click()
    expect(tour.locator(".i-day")).to_contain_text("$2,980")
    tour.locator('[data-day="7"]').click()
    expect(tour.locator(".i-day")).to_contain_text("49.7%")
    expect(tour.locator(".i-metric.current")).to_contain_text("33.3%")
    tour.locator(".chart-mode").get_by_text("Value", exact=True).click()
    expect(tour.locator(".i-metric.current")).to_contain_text("49.7%")
    tour.locator(".chart-mode").get_by_text("Orders", exact=True).click()
    inspect(".record", "SO-1008")
    capture("guided-days")
    advance()
    expect(tour.locator(".i-total")).to_contain_text("50.4%")
    tour.locator(".rank summary").first.click()
    expect(tour.locator(".i-total")).to_contain_text("27.4%")
    inspect(".rank[open] .record", "SO-1008")
    tour.locator(".rank summary").nth(2).click()
    expect(tour.locator(".i-total")).to_contain_text("$16,560")
    expect(tour.locator(".i-total")).to_contain_text("49.3%")
    capture("guided-customers")
    tour.locator("[data-exit]").click()
    page.get_by_role("button", name="Resume tour").click()
    expect(tour.locator(".rank[open]")).to_have_count(2)
    expect(tour.locator(".i-total")).to_contain_text("49.3%")
    advance()
    inspect('[data-order="SO-1004"]', "SO-1004", "AV-0001")
    expect(tour.locator(".i-observation")).to_contain_text("11 remaining")
    expect(tour.locator(".dispatch.inspected")).to_contain_text("Blue Stem")
    capture("guided-fulfillment")
    inspect('[data-order="SO-1001"]', "SO-1001")
    expect(tour.locator(".i-observation")).to_contain_text("All units fulfilled")
    advance()
    expect(tour).to_have_count(0)
    expect(page.locator("#day-7")).to_be_visible()
    expect(page.locator('.week input[value="count"]')).to_be_checked()
    expect(page.locator(".rank[open]")).to_have_count(2)
    expect(page.get_by_role("button", name="Start guided tour")).to_be_visible()
    page.get_by_role("button", name="Tour Insights").click()
    expect(tour.locator(".i-results")).to_be_visible()
    expect(tour.locator("[data-back]")).to_be_disabled()
    if tour.locator("select:visible").count():
        tour.locator("select:visible").select_option("11")
    else:
        tour.locator('[data-chapter="11"]').click()
    tour.locator("[data-replay-insights]").click()
    expect(tour.locator(".i-results")).to_be_visible()
    expect(tour.locator("[data-back]")).to_be_disabled()
    page.keyboard.press("Escape")
    expect(tour).to_have_count(0)


def guided_tour(page, url, capture):
    page.goto(url + "#tour")
    tour = page.locator("#sales-tour")
    def press(selector):
        tour.locator(f"[data-{selector}]").click()

    expect(tour).to_be_visible()
    page.evaluate("Promise.all(document.getAnimations().map(a=>a.finished))")
    capture("tour-start")
    press("next")
    expect(tour.locator(".t-foot .primary")).to_contain_text("Confirm sample order")
    press("book")
    expect(tour.locator(".t-foot .primary")).to_contain_text("Send to Demand Desk")
    press("book")
    expect(tour.locator(".t-response")).to_contain_text("DS-0001")
    capture("tour-quote")
    press("book")
    expect(tour.locator(".t-foot .primary")).to_contain_text("Confirm sample order")
    press("book")
    press("book")
    press("visit='SO-1008'")
    page.wait_for_selector("#history li")
    page.locator('[data-action="close"]').click()
    page.get_by_role("button", name="Resume tour").click()
    expect(tour.locator(".t-response")).to_contain_text("DS-0001")
    press("next")
    expect(tour.locator(".ring b")).to_have_text("72%")
    expect(tour.locator(".t-target")).to_have_attribute("data-day", "7")
    press("day='4'")
    expect(tour.locator(".t-day")).to_contain_text("outlined bar")
    tour.locator(".chart-mode").get_by_text("Orders", exact=True).click()
    press("day='7'")
    expect(tour.locator(".t-day")).to_contain_text("Flint Hills")
    capture("tour-calendar")
    expect(tour.locator(".t-booked")).to_be_in_viewport(ratio=0.98)
    press("back")
    press("next")
    expect(tour.locator(".t-day")).to_contain_text("Flint Hills")
    expect(tour.locator('input[value="count"]')).to_be_checked()
    press("next")
    press("answer='0'")
    expect(tour.locator(".retry")).to_be_visible()
    press("answer='1'")
    capture("tour-supply")
    page.keyboard.press("ArrowRight")
    press("answer='0'")
    expect(tour.locator(".retry")).to_be_visible()
    press("answer='1'")
    expect(tour.locator(".t-feedback")).to_contain_text("Six remain")
    capture("tour-dispatch")
    press("next")
    for state, remaining in [(0, "10"), (1, "11")]:
        press(f"return='{state}'")
        expect(tour.locator(".t-facts strong").last).to_have_text(remaining)
        expect(tour.locator(".t-segments span")).to_have_count(12)
        expect(tour.locator(".returned")).to_have_count(state)
    capture("tour-return")
    press("next")
    for i in range(8):
        press(f"partner='{i}'")
        name = tour.locator(f"[data-partner='{i}']").inner_text()
        expect(tour.locator(".t-partner small")).to_have_text(name)
        if i == 3:
            expect(tour.locator(".t-partner")).to_contain_text("DEMO-0")
        if i == 4:
            expect(tour.locator(".t-partner")).to_contain_text("$3,680")
    capture("tour-suite")
    press("next")
    page.keyboard.press("ArrowRight")
    expect(tour.locator("progress")).to_have_attribute("value", "8")
    press("answer='0'")
    expect(tour.locator(".retry")).to_be_visible()
    press("answer='1'")
    expect(tour.locator(".t-feedback")).to_contain_text("Call complete")
    expect(tour.locator("[data-reset]")).to_be_in_viewport(ratio=0.98)
    capture("tour-finish")
    press("reset")
    expect(tour.locator("progress")).to_have_attribute("value", "1")
    if tour.locator("select:visible").count():
        tour.locator("select:visible").select_option("7")
    else:
        press("chapter='7'")
    press("visit='guide'")
    expect(page.locator(".guide summary").first).to_contain_text("Demo walkthrough")
    page.locator('[data-action="close"]').click()
    page.get_by_role("button", name="Resume tour").click()
    press("next")
    insights_tour(page, capture)
    expect(page.locator(".dispatch")).to_have_count(3)
    page.get_by_role("button", name="Resume tour").click()
    expect(tour.locator(".i-results")).to_be_visible()
    page.keyboard.press("Escape")
    expect(tour).to_have_count(0)
    page.goto(url + "#insights-tour")
    expect(tour.locator(".i-results")).to_be_visible()
    expect(tour.locator("[data-back]")).to_be_disabled()
    press("exit")
    expect(tour).to_have_count(0)
    page.reload()
    expect(page.locator("table.orders tbody tr")).to_have_count(8)


def exercise(browser, width, height):
    errors = []
    page = browser.new_page(viewport={"width": width, "height": height})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.set_default_timeout(7000)

    def capture(view):
        page.screenshot(path=OUT / f"{view}-{width}.png")
        overflow = page.evaluate("""() => ['html','main','dialog[open]','.panel','.t-scroll'].flatMap(sel => {
          const el = document.querySelector(sel);
          return el && el.scrollWidth > el.clientWidth + 1 ? [[sel,el.scrollWidth,el.clientWidth]] : [];
        })""")
        assert not overflow, (view, width, overflow)

    def click(action):
        page.locator(f'[data-action="{action}"]').click()

    with sample() as url:
        try:
            # Keep relative dates stable even if Chicago midnight passes during a tour.
            records = page.request.get(url + "api/state").json()["orders"]
            due = next(o["dueDate"] for o in records if o["id"] == "SO-1008")
            page.clock.set_fixed_time(datetime.fromisoformat(due + "T18:00:00+00:00") - timedelta(days=6))
            page.goto(url)
            expect(page.locator("table.orders tbody tr")).to_have_count(8)
            capture("orders")
            guided_tour(page, url, capture)
            if width > 700:
                page.locator('[data-sort="total"]').click()
                page.locator('[data-sort="total"]').click()
            else:
                page.locator('#sort-orders').select_option("total-true")
            expect(page.locator('tr[data-order]').first).to_have_attribute("data-order","SO-1002")
            if width > 700:
                page.locator('[data-sort="id"]').click()
            else:
                page.locator('#sort-orders').select_option("id-false")
            expect(page.locator('tr[data-order]').first).to_contain_text("6 left")
            expect(page.locator(".ring b")).to_have_text("72%")
            click("tour")
            expect(page.locator(".guide summary").first).to_contain_text("Demo walkthrough")
            click("close")
            page.locator('[data-page="insights"]').click()
            expect(page.locator(".dispatch")).to_have_count(3)
            expect(page.locator(".dispatch").nth(1)).to_contain_text("11 remaining")
            capture("insights")
            page.locator(".chart-mode").get_by_text("Orders",exact=True).click()
            expect(page.locator('[data-day="4"] .by-count').first).to_be_visible()
            page.locator('[data-day="4"]').click()
            expect(page.locator("#day-4")).to_contain_text("SO-1003")
            page.locator(".rank summary").first.click()
            page.locator(".rank[open] .record").first.click()
            page.wait_for_selector("#history li")
            click("close")
            page.locator('[data-action="help"]:visible').click()
            page.locator('.guide select').select_option("Troubleshooting")
            page.locator("#guide-query").fill("order will not send")
            page.locator(".guide details:visible summary").first.click()
            expect(page.locator(".reading:visible").first).to_contain_text("Desk")
            capture("help")
            click("close")
            page.locator(".kpi[data-filter=due]").click()
            expect(page.locator("table.orders tbody tr")).to_have_count(3)
            page.locator('[data-filter="all"]').click()
            page.locator("tr[data-order]").first.click()
            page.wait_for_selector("#history li")
            capture("detail")
            click("close")
            click("ask-list")
            expect(page.locator("suite-assistant #facts")).to_have_value(re.compile("Late orders: \\d"))
            page.locator("suite-assistant #close").click()
            page.locator("#search").fill("AV-0001")
            expect(page.locator("table.orders tbody tr")).to_have_count(1)
            page.locator("tr[data-order]").first.click()
            page.wait_for_selector("#history li")
            expect(page.locator("dialog")).to_contain_text("11 remaining")
            expect(page.locator("dialog")).to_contain_text("AV-0001 · 1 returned · 1 damaged")
            expect(page.locator("dialog")).to_contain_text("Counted by Desk")
            # A stand-in answers here, so no model is needed.
            asked = []

            def assistant(route):
                if route.request.method == "GET":
                    return route.fulfill(json={"state": "ready", "model": "gpt-oss:20b"})
                asked.append(route.request.post_data_json)
                route.fulfill(content_type="application/x-ndjson",
                              body='{"text":"Eleven are "}\n{"text":"still to come."}\n{"done":true,"model":"gpt-oss:20b"}\n')

            page.route("**/api/assistant", assistant)
            click("ask-order")
            window = page.locator("suite-assistant dialog")
            expect(window.locator("#facts")).to_have_value(re.compile("11 remaining"))
            window.get_by_role("button", name="Draft a customer update").click()
            window.locator("#send").click()
            expect(window.locator("article")).to_have_text("Eleven are still to come.")
            assert "11 remaining" in asked[0]["facts"] and "$" not in asked[0]["facts"]
            capture("assistant")
            window.locator("#close").click()
            expect(page.locator("dialog")).to_have_count(1)
            expect(page.locator("#drawer")).to_be_visible()
            click("copy")
            expect(page.locator('[data-action="copy"]')).not_to_have_text("Copy reference")
            page.get_by_text("Customer returns", exact=True).scroll_into_view_if_needed()
            capture("return")
            click("close")
            page.locator("#search").fill("")
            for view in ["stock", "connections", "customers"]:
                page.locator(f'[data-page="{view}"]').click()
                page.wait_for_selector(f'[data-page="{view}"].active')
                if view == "connections":
                    expect(page.locator("main")).to_contain_text("Workflow")
                    expect(page.locator("main a")).to_have_count(0)
                capture(view)
            page.locator("[data-customer]").first.click()
            page.wait_for_selector("#quote")
            capture("quote")
            page.locator("[name=dueDate]").fill("2027-01-11")
            page.locator("[name=item]").fill("Kit")
            page.locator("[name=price]").fill("123.45")
            page.locator("[name=qty]").fill("3")
            click("add")
            page.locator("[name=item]").last.fill("Helmet")
            page.locator("[name=price]").last.fill("11.95")
            expect(page.locator("#total")).to_have_text("$382.30")
            page.get_by_text("Save quote", exact=True).click()
            page.wait_for_selector("#history li")
            expect(page.locator("dialog")).to_contain_text("$382.30")
            click("confirm")
            page.wait_for_selector("dialog .confirmed")
            click("revise")
            page.wait_for_selector("dialog .quote")
            click("edit")
            page.locator("[data-action=remove]").last.click()
            page.get_by_text("Save changes", exact=True).click()
            page.wait_for_selector("#history li")
            expect(page.locator("dialog")).to_contain_text("$370.35")
            click("cancel")
            page.wait_for_selector("dialog .cancelled")
            click("close")
            page.locator("#search").fill("kit")
            with page.expect_download() as exported:
                click("csv")
            assert "370.35" in exported.value.path().read_text(encoding="utf-8-sig")
            assert not errors, errors
            if width in (390, 1470):
                with sample("standalone") as standalone:
                    # Use a fresh browser context so sample cookies cannot affect setup.
                    local = browser.new_page(viewport={"width": width, "height": height})
                    local.set_default_timeout(7000)
                    try:
                        local.goto(standalone)
                        local.locator("#setup [name=login]").fill("tester")
                        local.locator("#setup [name=password]").fill("Disposable local workspace")
                        local.locator("#setup button").click()
                        local.locator('[data-page="insights"]').click()
                        expect(local.locator('[data-action="walkthrough"]')).to_have_count(0)
                        expect(local.locator(".analytics")).to_contain_text("No orders sent")
                        assert local.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                        local.locator('[data-page="connections"]').click()
                        expect(local.locator(".setup")).to_contain_text("SALES_DATA_ROOT")
                        expect(local.locator(".connect a")).to_have_attribute("href", "https://work.example.test")
                        assert local.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                        local.screenshot(path=OUT / f"setup-{width}.png", full_page=True)
                    finally:
                        local.close()
            print(f"PASS {width} × {height}")
        except Exception:
            print("Page errors", errors)
            page.screenshot(path=OUT / f"failure-{width}.png")
            raise
        finally:
            page.close()


with sync_playwright() as playwright:
    chrome = playwright.chromium.launch(channel="chrome")
    try:
        for size in [(1470, 945), (390, 844), (320, 700), (768, 1000), (1024, 800), (1280, 850)]:
            exercise(chrome, *size)
    finally:
        chrome.close()
