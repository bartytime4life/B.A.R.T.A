"""Exercise only a fresh, in-memory Workflow sample on a local ephemeral port."""

import csv
import os
import socket
import subprocess
import time
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "test-results"
SIZES = [(1440, 1000), (390, 844), (320, 740)]


@contextmanager
def sample_server():
    host = "127.0.0.1"
    with socket.socket() as sock:
        sock.bind((host, 0))
        port = sock.getsockname()[1]
    process = subprocess.Popen(
        ["node", "server.mjs", "--demo", "--port", str(port)], cwd=ROOT,
        env={k: v for k, v in os.environ.items() if not k.startswith("WORKFLOW_")},
    )
    try:
        deadline = time.monotonic() + 10
        while process.poll() is None and time.monotonic() < deadline:
            try:
                with socket.create_connection((host, port), timeout=0.3):
                    break
            except OSError:
                time.sleep(0.05)
        else:
            raise RuntimeError("Workflow sample did not start")
        yield f"http://{host}:{port}/"
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def check_width(page, view):
    widths = page.evaluate("""() => [document.documentElement, document.querySelector('dialog[open]')]
        .filter(Boolean).map(el => [el.tagName, el.scrollWidth, el.clientWidth])""")
    for element, content, box in widths:
        assert content <= box + 1, (view, page.viewport_size, element, content, box)


def inspect_sample(page, base, width):
    page.goto(base)
    find = page.locator
    expect(find(".sample")).to_have_text("Sample workspace")
    expect(find(".task").first).to_be_visible()
    check_width(page, "queue")
    if width in (1440, 390):
        filename = "desktop-queue.png" if width == 1440 else "mobile-queue.png"
        page.screenshot(path=OUTPUT / filename, animations="disabled")

    find('nav [data-page="orders"]').click()
    expect(find(".order")).to_have_count(4)
    check_width(page, "order flow")
    find("#search").fill("PO-4001")
    expect(find(".order")).to_have_count(1)
    find('[data-order="DS-2101"]').click()
    expect(find("#drawerTitle")).to_have_text("PUMP-KIT")
    expect(find("#drawer .facts b")).to_have_text(["24", "12", "4", "8"])
    for ref in ("SO-1042-8a10bcde", "MR-1201", "PO-4001", "SH-8101", "GR-6001", "VI-7001"):
        expect(find(f'.trace [data-search="{ref}"]')).to_be_visible()
    check_width(page, "order trace")
    if width == 1440:
        page.screenshot(path=OUTPUT / "order-trace.png", animations="disabled")
    find('.trace [data-search="VI-7001"]').click()
    expect(find("#search")).to_have_value("VI-7001")
    expect(find(".task").filter(has_text="six extra seals")).to_have_count(1)

    find('nav [data-page="feeds"]').click()
    expect(find(".feed-grid section")).to_have_count(6)
    find("summary").first.click()
    expect(find("details[open] p")).to_contain_text("VI-7001")
    check_width(page, "connections")
    find('.feed-grid [data-app="ledger"]').click()
    expect(find("#appFilter")).to_have_value("ledger")
    expect(find(".task").first).to_contain_text("Accounting")
    find('nav [data-page="queue"]').click()


def exercise_handoff(page, width):
    find = page.locator
    title = f"Review transfer {width}"
    ref = f"QA-{width}"
    note = 'Waiting for "parts", check tomorrow.'
    find('[data-act="create"]').click()
    find('#create [name="title"]').fill(title)
    find('#create [name="app"]').select_option("shipping")
    find('#create [name="priority"]').select_option("high")
    find('#create [name="owner"]').fill("jordan")
    find('#create [name="due"]').fill("2030-06-14")
    find('#create [name="refs"]').fill("DS-2101, " + ref)
    find('#create [name="detail"]').fill("Confirm stock before packing.")
    check_width(page, "new task")
    find("#create button.primary").click()
    task = find("#results [data-task]").filter(has_text=title)
    task.click()
    expect(find("#history article")).to_have_count(1)
    expect(find("#drawer .text").first).to_have_text("Confirm stock before packing.")
    find('#edit [name="owner"]').fill("alex")
    find("#taskStatus").select_option("blocked")
    expect(find('#edit [name="note"]')).to_have_js_property("required", True)
    find('#edit [name="note"]').fill(note)
    check_width(page, "task detail")
    find("#edit button.primary").click()
    expect(find("#notice")).to_have_text("Saved · Blocked")
    expect(task).to_contain_text("Blocked")

    find('[data-layout="board"]').click()
    find("#appFilter").select_option("shipping")
    find("#who").select_option("user:alex")
    find("#state").select_option("blocked")
    find("#search").fill(ref)
    expect(find(".ticket")).to_have_count(1)
    expect(find(".ticket")).to_contain_text(title)
    check_width(page, "filtered board")
    with page.expect_download() as pending:
        find('[data-act="export"]').click()
    download = pending.value
    assert download.suggested_filename.startswith("Sample-Workflow-")
    with download.path().open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 1
    row = rows[0]
    assert (row["Department"], row["Task"], row["Owner"], row["Status"]) == ("Shipping", title, "alex", "Blocked")
    assert (row["References"], row["Due"], row["Last note"]) == ("DS-2101 " + ref, "2030-06-14", note)

    find(".ticket").click()
    expect(find("#history article")).to_have_count(2)
    expect(find("#history article").first).to_contain_text(note)
    expect(find("#history article").last).to_contain_text("jordan")
    find("#taskStatus").select_option("done")
    find('#edit [name="note"]').fill("Parts confirmed.")
    find("#edit button.primary").click()
    expect(find("#notice")).to_have_text("Saved · Done")
    expect(find(".empty")).to_be_visible()
    find('[data-scope="done"]').click()
    task.click()
    expect(find("#history article")).to_have_count(3)
    expect(find("#history article").first).to_contain_text("Parts confirmed.")
    find('#drawer [data-order="DS-2101"]').click()
    expect(find("#drawerTitle")).to_have_text("PUMP-KIT")
    expect(find("#drawer .linked").filter(has_text=title)).to_have_count(1)


def main():
    OUTPUT.mkdir(exist_ok=True)
    with sample_server() as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("BROWSER_EXE") or None)
        errors = []
        pages = []
        try:
            # Capture every reference view before the first write to the in-memory sample.
            for width, height in SIZES:
                page = browser.new_page(viewport={"width": width, "height": height},
                                        is_mobile=width < 500, has_touch=width < 500,
                                        reduced_motion="reduce", accept_downloads=True)
                page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.set_default_timeout(8000)
                inspect_sample(page, base, width)
                pages.append((page, width))
            for page, width in pages:
                exercise_handoff(page, width)
                print(f"PASS · {width}px · Workflow sample")
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    main()
