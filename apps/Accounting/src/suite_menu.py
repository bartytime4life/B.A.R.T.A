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
PATHS = "/suite-menu.js", "/api/suite-menu", "/api/suite-identity"
WEB = re.compile(r"https://[^/?#@\s]+|http://127\.0\.0\.1(:\d+)?")


def addresses(demo=False, env=os.environ):
    """Where each app opens. LEDGER_SALES_URL and so on name another address. A sample only points at samples."""
    apps = []
    for known in json.loads((HERE / "suite-menu.json").read_text("utf-8")):
        own = None if demo else env.get(f"LEDGER_{known['id'].upper()}_URL")
        network = json.loads(env.get('BARTA_NETWORK_URLS', '{}')) if env.get('BARTA_NETWORK_ID') else {}
        configured = network.get(known['id'])
        if configured and not re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', configured):
            raise ValueError('Configured suite links must stay on this computer')
        url = f"http://127.0.0.1:{known['sample']}{known.get('samplePath', '')}" if demo else f"http://127.0.0.1:{known['port']}"
        if own:
            url = own if WEB.fullmatch(own) else None
        if configured:
            url = configured + (known.get("samplePath", "") if demo else "")
        apps.append(dict(id=known["id"], name=known["name"], about=known["about"], url=url, here=known["id"] == "accounting"))
    return apps


def is_open(app):
    """None means the app is at another address, so nobody can tell from here."""
    if os.environ.get("BARTA_NETWORK_ID") and app["url"]:
        from urllib.request import build_opener, ProxyHandler
        try:
            # Avoid environment proxies and never probe a team address here.
            place = urlsplit(app["url"])
            if place.hostname != "127.0.0.1":
                return False
            with build_opener(ProxyHandler({})).open(f"http://127.0.0.1:{place.port}/api/suite-identity", timeout=0.6) as reply:
                value = json.load(reply)
            return value.get("installation") == os.environ["BARTA_NETWORK_ID"] and value.get("app") == app["id"]
        except (OSError, ValueError):
            return False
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


def team_origin(value):
    """Same canonical HTTPS origins as suite-menu.cjs, with no DNS lookup."""
    match = re.fullmatch(r"https://([a-z0-9.-]+)(?::([1-9][0-9]{0,4}))?", value)
    if not match:
        return False
    host, port = match.groups()
    if port and (int(port) > 65535 or port == "443"):
        return False
    labels = host.split(".")
    if re.fullmatch(r"[0-9.]+", host):
        return (len(labels) == 4 and all(re.fullmatch(r"0|[1-9][0-9]{0,2}", n) and int(n) <= 255 for n in labels)
                and bool(re.match(r"(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)", host)))
    return (len(host) <= 253 and len(labels) > 1 and labels[-1] != "localhost"
            and bool(re.match("[a-z]", labels[-1]))
            and all(re.fullmatch(r"[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?", label) for label in labels))


def shared_apps():
    apps = []
    for row in json.loads((HERE / "suite-menu.json").read_text("utf-8")):
        key = row["id"]
        here = key == "accounting"
        url = None if here else os.environ.get(f"BARTA_MENU_{key.upper()}_URL", "")
        if key != "barta" and (here or team_origin(url)):
            apps.append(dict(id=key, name=row["name"], about=row["about"], here=here,
                             url=url, open=True if here else None))
    return apps if len(apps) > 1 else []


def answer(path, site, demo=False, shared=False):
    """The body, status and type for one of PATHS. `site` is the Sec-Fetch-Site header."""
    if site not in (None, "same-origin", "none"):
        return b"Not allowed from another page.", 403, "text/plain"
    if path == "/api/suite-identity":
        return json.dumps({"app": "accounting", "installation": os.environ.get("BARTA_NETWORK_ID")}).encode(), 200, "application/json"
    if shared:
        apps = [] if demo else shared_apps()
        if path == "/suite-menu.js":
            return (HERE / "suite-menu.js").read_bytes() if apps else b"// No menu at a shared address.", 200, "text/javascript"
        if not apps:
            return b"Not found.", 404, "text/plain"
        return json.dumps({"apps": apps, "shared": True}).encode(), 200, "application/json"
    if path == "/suite-menu.js":
        return (HERE / "suite-menu.js").read_bytes(), 200, "text/javascript"
    apps = addresses(demo)
    with ThreadPoolExecutor(len(apps)) as pool:
        return json.dumps({"apps": [dict(app, open=state) for app, state in zip(apps, pool.map(is_open, apps))], "installation": os.environ.get("BARTA_NETWORK_ID")}).encode(), 200, "application/json"
