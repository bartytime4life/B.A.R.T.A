"""Capture the documentation screenshots and the walkthrough GIF.

Uses the built-in demo and a throwaway in-memory workspace, so every record is fictional.
Needs Node 24, Google Chrome, and `pip install playwright pillow`.
Run from the repository root: python .github/art/capture.py
"""
from contextlib import contextmanager
from pathlib import Path
from subprocess import PIPE, Popen
from datetime import date, timedelta
import io
import json

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "images"
OUT.mkdir(parents=True, exist_ok=True)
START = """
import { buildServer } from './server.mjs';
const server = buildServer(process.argv[1] === 'demo' ? { demo:true, links:{} } : { links:{} });
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
"""
DUE = (date.today() + timedelta(days=16)).isoformat()


@contextmanager
def server(mode):
    proc = Popen(["node", "--input-type=module", "-e", START, mode], cwd=ROOT, text=True, stdout=PIPE)
    try:
        yield f"http://127.0.0.1:{int(proc.stdout.readline())}/"
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def save(png, name, colors=200):
    image = Image.open(io.BytesIO(png)).convert("RGB")
    image.quantize(colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(OUT / name, optimize=True)


def open_order(page, order):
    page.locator(f"button[data-order={order}]").click()
    page.wait_for_selector("#history li")


def close(page):
    page.locator('dialog [data-action="close"]').first.click()


def fill_quote(page):
    page.locator("[name=customerId]").select_option(label="Summit Trail Co. · CUS-0003")
    page.locator("[name=dueDate]").fill(DUE)
    page.locator("[name=po]").fill("PO-2204")
    page.locator("[name=item]").fill("Trail 29")
    page.locator("[name=qty]").fill("6")
    page.locator("[name=price]").fill("920.00")


def screens(browser, url):
    page = browser.new_page(viewport={"width": 1280, "height": 900}, device_scale_factor=1.5)
    page.goto(url)
    page.wait_for_selector("table.orders")
    state = page.evaluate("fetch('/api/state').then(r => r.json())")
    (Path(__file__).parent / "demo-data.json").write_text(json.dumps([
        {"id": o["id"], "customer": o["customer"], "stage": o["stage"], "total": o["total"],
         "units": sum(l["qty"] for l in o["lines"]), "item": o["lines"][0]["item"],
         "balance": o["signals"][0]["balance"] if o["signals"] else None} for o in state["orders"]], indent=1) + "\n",
        encoding="utf8")
    save(page.screenshot(), "orders.png")
    page.locator('[data-action="walkthrough"]').click()
    tour = page.locator("#sales-tour")
    save(tour.screenshot(animations="disabled"), "guided-tour.png")
    tour.locator('[data-chapter="4"]').click()
    tour.locator('[data-answer="1"]').click()
    save(tour.screenshot(animations="disabled"), "guided-dispatch.png")
    tour.locator('[data-chapter="7"]').click()
    tour.locator('[data-next]').click()
    save(tour.screenshot(animations="disabled"), "guided-insights.png")
    tour.locator('[data-next]').click()
    tour.locator('.t-target').click()
    save(tour.screenshot(animations="disabled"), "guided-calendar.png")
    tour.locator('[data-chapter="0"]').click()
    tour.locator("[data-exit]").click()
    tour.wait_for(state="detached")
    open_order(page, "SO-1008")
    save(page.screenshot(), "order-detail.png")
    drawer = page.locator("dialog")
    page.get_by_text("Demand & shipping", exact=True).evaluate("e => e.closest('dialog').scrollTop = e.offsetTop - 110")
    save(drawer.screenshot(), "order-trace.png")
    close(page)
    open_order(page, "SO-1004")
    page.get_by_text("Demand & shipping", exact=True).evaluate("e => e.closest('dialog').scrollTop = e.offsetTop - 110")
    save(drawer.screenshot(), "customer-return.png")
    close(page)
    for view, name in (("insights", "insights"), ("customers", "customers"), ("stock", "inventory"), ("connections", "connections")):
        page.locator(f'[data-page="{view}"]').click()
        page.wait_for_selector(f'[data-page="{view}"].active')
        save(page.screenshot(full_page=True), f"{name}.png")
    page.locator('[data-page="orders"]').click()
    page.locator('[data-action="help"]:visible').click()
    page.locator('#guide-query').fill('order will not send')
    page.locator('.guide details:visible summary').first.click()
    save(page.screenshot(), "help-center.png")
    close(page)
    page.locator('[data-action="new"]').first.click()
    fill_quote(page)
    save(page.screenshot(), "new-quote.png")
    page.close()

    # The printed quote uses the app's print stylesheet.
    page = browser.new_page(viewport={"width": 800, "height": 620}, device_scale_factor=1.5)
    page.goto(url)
    page.wait_for_selector("table.orders")
    open_order(page, "SO-1007")
    page.emulate_media(media="print")
    save(page.screenshot(), "printed-quote.png", 64)
    page.close()

    phone = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    phone.goto(url)
    phone.wait_for_selector("table.orders")
    save(phone.screenshot(), "phone-orders.png")
    open_order(phone, "SO-1008")
    save(phone.screenshot(), "phone-order.png")
    phone.close()


def team(browser, url):
    page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
    page.goto(url)
    page.wait_for_selector("#setup")
    save(page.screenshot(), "first-run.png")
    page.locator("#setup [name=login]").fill("morgan")
    page.locator("#setup [name=password]").fill("Fictional sample only")
    page.locator("#setup button").click()
    page.locator('[data-page="team"]').click()
    for login, role in (("alex", "sales"), ("jordan", "sales"), ("riley", "viewer")):
        page.locator('[data-action="addMember"]').click()
        page.locator("#team [name=login]").fill(login)
        page.locator("#team [name=password]").fill("Fictional sample only")
        page.locator("#team [name=role]").select_option(role)
        page.get_by_role("button", name="Add member").last.click()
        page.wait_for_selector(f"td:has-text('{login}')")
    page.locator("#notice").evaluate("e => e.hidden = true")
    save(page.screenshot(), "team.png")
    page.close()


def walkthrough(browser, url):
    page = browser.new_page(viewport={"width": 1120, "height": 700})
    page.set_default_timeout(8000)
    page.on("dialog", lambda d: d.accept())
    page.goto(url)
    page.wait_for_selector("table.orders")
    frames = []
    fonts = Path("/usr/share/fonts/opentype/inter")
    font = ImageFont.truetype(str(fonts / "Inter-SemiBold.otf") if fonts.exists() else "segoeuib.ttf", 21)
    small = ImageFont.truetype(str(fonts / "Inter-Medium.otf") if fonts.exists() else "segoeui.ttf", 15)

    def frame(step, text, ms=2300):
        page.evaluate("Promise.all(document.getAnimations().map(a => a.finished))")
        page.mouse.move(0, 0)
        page.locator("#notice").evaluate("e => e.hidden = true")
        shot = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
        canvas = Image.new("RGB", (1120, 756), "#103b34")
        canvas.paste(shot, (0, 0))
        draw = ImageDraw.Draw(canvas)
        draw.rounded_rectangle((22, 712, 58, 744), 9, fill="#c6f381")
        draw.text((40, 728), str(step), font=font, fill="#103b34", anchor="mm")
        draw.text((74, 728), text, font=font, fill="white", anchor="lm")
        draw.text((1098, 728), "Sales demo · fictional records", font=small, fill="#a9c9be", anchor="rm")
        frames.append((canvas.resize((960, 648), Image.Resampling.LANCZOS), ms))

    frame(1, "See every quote, order and due date in one place")
    page.locator('[data-action="new"]').first.click()
    frame(2, "Start a quote", 1500)
    fill_quote(page)
    frame(2, "Pick a shared customer, product, quantity and price", 2600)
    page.get_by_text("Save quote", exact=True).click()
    page.wait_for_selector("#history li")
    frame(3, "Review it, print it or save it as a PDF")
    page.locator('dialog [data-action="confirm"]').click()
    page.wait_for_selector("dialog .confirmed")
    page.wait_for_selector("#history li")
    frame(4, "Confirm the order. The booking is recorded with a history")
    close(page)
    page.locator("#search").fill("SH-0001")
    page.wait_for_function("document.querySelectorAll('table.orders tbody tr').length === 1")
    frame(5, "Later, search by order, customer PO or shipment number")
    open_order(page, "SO-1008")
    page.get_by_text("Demand & shipping", exact=True).evaluate("e => e.closest('dialog').scrollTop = e.offsetTop - 110")
    frame(6, "Follow it through production, purchasing and shipping", 3200)
    images = [f for f, _ in frames]
    # One shared palette keeps unchanged areas identical between frames.
    sheet = Image.new("RGB", (960, 648 * len(images)))
    for i, image in enumerate(images):
        sheet.paste(image, (0, 648 * i))
    palette = sheet.quantize(256, method=Image.Quantize.MEDIANCUT)
    flat = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in images]
    flat[0].save(OUT / "walkthrough.gif", save_all=True, append_images=flat[1:],
                 duration=[ms for _, ms in frames], loop=0, optimize=True)
    page.close()


with sync_playwright() as playwright:
    chrome = playwright.chromium.launch(channel="chrome")
    with server("demo") as url:
        screens(chrome, url)
    with server("demo") as url:
        walkthrough(chrome, url)
    with server("local") as url:
        team(chrome, url)
    chrome.close()
