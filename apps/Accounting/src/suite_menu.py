"""The menu of B.A.R.T.A apps beside this app's name, for Accounting. The other apps do the same in suite-menu.cjs.

suite-menu.json and suite-menu.js are the same copies every app has. Nothing is sent to another app.
"""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import socket
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
PATHS = "/suite-menu.js", "/api/suite-menu"
WEB = re.compile(r"https://[^/?#@\s]+|http://127\.0\.0\.1(:\d+)?")


def addresses(demo=False, env=os.environ):
    """Where each app opens. LEDGER_SALES_URL and so on name another address. A sample only points at samples."""
    apps = []
    for known in json.loads((HERE / "suite-menu.json").read_text("utf-8")):
        own = None if demo else env.get(f"LEDGER_{known['id'].upper()}_URL")
        url = f"http://127.0.0.1:{known['sample']}{known.get('samplePath', '')}" if demo else f"http://127.0.0.1:{known['port']}"
        if own:
            url = own if WEB.fullmatch(own) else None
        apps.append(dict(id=known["id"], name=known["name"], about=known["about"], url=url, here=known["id"] == "accounting"))
    return apps


def is_open(app):
    """None means the app is at another address, so nobody can tell from here."""
    if app["here"]:
        return True
    if not app["url"]:
        return False
    place = urlsplit(app["url"])
    if place.hostname != "127.0.0.1":
        return None
    try:
        with socket.create_connection((place.hostname, place.port or 80), 0.6):
            return True
    except OSError:
        return False


def answer(path, site, demo=False, shared=False):
    """The body, status and type for one of PATHS. `site` is the Sec-Fetch-Site header."""
    if site not in (None, "same-origin", "none"):
        return b"Not allowed from another page.", 403, "text/plain"
    if path == "/suite-menu.js":
        # Someone who connects from another computer can't open 127.0.0.1, so there the page has no menu.
        return b"// No menu at a shared address." if shared else (HERE / "suite-menu.js").read_bytes(), 200, "text/javascript"
    if shared:
        return b"Not found.", 404, "text/plain"
    apps = addresses(demo)
    with ThreadPoolExecutor(len(apps)) as pool:
        return json.dumps({"apps": [dict(app, open=state) for app, state in zip(apps, pool.map(is_open, apps))]}).encode(), 200, "application/json"
