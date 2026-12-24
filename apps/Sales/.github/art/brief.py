"""Generate the offline demo and printable brief from the same fictional orders."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

art = Path(__file__).resolve().parent
docs = art.parents[1] / 'docs'
data = json.loads((art / 'demo-data.json').read_text(encoding='utf8'))
html = docs / 'order-review.html'
html.write_text((art / 'brief.html').read_text(encoding='utf8').replace(
    '/*DEMO*/', json.dumps(data).replace('<', r'\u003c')), encoding='utf8')

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(offline=True, device_scale_factor=1.5)
    page.goto(html.as_uri())
    assert page.inner_text('#booked') == '$33,600'
    assert page.inner_text('#open') == '$11,050'
    for width in [320, 768, 960]:
        page.set_viewport_size({'width': width, 'height': 900})
        for label, qty in [('SO-1008','6 of 10'), ('SO-1004','11 of 12'),
                           ('SO-1001','0 of 8'), ('All sent orders','17 of 30')]:
            if page.inner_text('#headline') != qty + ' bikes still due':
                page.get_by_role('button', name=label).click()
            assert page.inner_text('#headline') == qty + ' bikes still due'
            assert page.inner_text('#note')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.emulate_media(media='print')
    page.pdf(path=docs/'sales-brief.pdf', prefer_css_page_size=True, print_background=True)
    page.locator('main').screenshot(path=docs/'images'/'order-review.png')
    browser.close()
