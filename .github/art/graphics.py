"""Draw the diagrams, charts and banner used in the README, guides and wiki.

Run capture.py first. It writes the screenshots and demo-data.json that the charts use.
Run from the repository root: python .github/art/graphics.py [name ...]
"""
from base64 import b64encode
from pathlib import Path
import io
import json
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "images"
ORDERS = json.loads((Path(__file__).parent / "demo-data.json").read_text(encoding="utf8"))
MARK = (ROOT / "public" / "mark.svg").read_text(encoding="utf8")

CSS = """
*{box-sizing:border-box;margin:0}
:root{--ink:#192f2c;--dim:#5b716c;--forest:#103b34;--accent:#126855;--lime:#c6f381;--page:#f5f7f5;--line:#dce5e0;
  --sent:#0b8a68;--confirmed:#b87514;--quote:#7a63c7}
body{width:1280px;font:17px/1.45 Inter,"Segoe UI",system-ui,sans-serif;color:var(--ink);background:var(--page);-webkit-font-smoothing:antialiased}
#art{position:relative;overflow:hidden;padding:48px 52px}
h1{font-size:38px;letter-spacing:-.04em;line-height:1.12;font-weight:680}
h2{font-size:23px;letter-spacing:-.03em;font-weight:660;line-height:1.2}
h3{font-size:18px;letter-spacing:-.015em;font-weight:660;line-height:1.25}
.lead{color:var(--dim);font-size:19px;margin-top:8px;max-width:930px}
.dim{color:var(--dim)} small{font-size:15px;color:var(--dim);line-height:1.4;display:block}
.eyebrow{font-size:14px;font-weight:680;letter-spacing:.11em;text-transform:uppercase;color:var(--accent);margin-bottom:10px}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px 22px;box-shadow:0 2px 6px #193a2f0a}
.dark{background:var(--forest);color:#fff;border-color:var(--forest)} .dark small{color:#b9d6cc}
.row{display:flex;gap:18px} .row>*{flex:1;min-width:0} .center{align-items:center}
.pill{display:inline-block;padding:3px 11px;border-radius:30px;font-size:15px;font-weight:620;background:#e6f2ec;color:#12604c;white-space:nowrap}
.pill.amber{background:#fbf0d8;color:#7d4f0e}.pill.violet{background:#efebfb;color:#5a479a}.pill.red{background:#fce9e5;color:#98301f}.pill.grey{background:#eaefed;color:#4c605a}
.lime{color:var(--lime)} code{font:600 15px/1.4 "DejaVu Sans Mono",Consolas,monospace;letter-spacing:-.03em}
.num{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:var(--lime);color:var(--forest);font-weight:720;font-size:18px;flex:none}
.note{margin-top:24px;font-size:15px;color:var(--dim)}
.logo svg{display:block}
svg text{font-family:Inter,"Segoe UI",system-ui,sans-serif}
"""


def money(cents):
    return f"${cents / 100:,.0f}"


def shot(name):
    return "data:image/png;base64," + b64encode((OUT / name).read_bytes()).decode()


def logo(size):
    return f'<span class="logo" style="width:{size}px">{MARK.replace("<svg ", f"<svg width={size} height={size} ")}</span>'


def arrow(points, dash=False, color="#5f8a7c", width=2.5):
    return (f'<path d="{points}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linejoin="round" '
            f'marker-end="url(#tip)"{" stroke-dasharray=\'7 6\'" if dash else ""}/>')


DEFS = ('<defs><marker id="tip" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">'
        '<path d="M0 0 10 5 0 10z" fill="#5f8a7c"/></marker></defs>')


def canvas(height, lines, body):
    """Absolute layout over an SVG connector layer. Coordinates are inside the 1176px content box."""
    return (f'<div style="position:relative;height:{height}px;margin-top:26px">'
            f'<svg width="1176" height="{height}" style="position:absolute;inset:0;overflow:visible">{DEFS}{lines}</svg>{body}</div>')


def box(x, y, w, h, body, cls="", style=""):
    return f'<div class="card {cls}" style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;{style}">{body}</div>'


def tag(x, y, text, w=None):
    width = f"width:{w}px;" if w else ""
    return (f'<span style="position:absolute;left:{x}px;top:{y}px;{width}font-size:14.5px;font-weight:600;color:#416156;'
            f'line-height:1.3;text-align:center;background:var(--page);padding:2px 7px">{text}</span>')


def banner():
    return f"""<style>#art{{background:radial-gradient(ellipse at 12% 0,#24665a 0,#103b34 48%,#0b2d27 100%);color:#fff;height:600px;padding:0}}
    .ring{{position:absolute;border:1.5px solid #c6f38122;border-radius:50%}}
    .window{{position:absolute;left:566px;top:62px;width:684px;border-radius:14px;overflow:hidden;box-shadow:0 26px 70px #03150fb0;border:1px solid #ffffff2b;background:#eef3f0}}
    .bar{{height:32px;display:flex;gap:8px;align-items:center;padding:0 14px}} .bar i{{width:11px;height:11px;border-radius:50%;background:#b9cac3}}
    .phone{{position:absolute;left:1078px;top:322px;width:184px;border:7px solid #071d18;border-radius:30px;overflow:hidden;box-shadow:0 20px 50px #020f0bcc}}
    .chip{{border:1px solid #ffffff38;border-radius:30px;padding:7px 14px;font-size:16px;font-weight:560;color:#e4f2ec}}</style>
    <div class="ring" style="width:520px;height:520px;left:-210px;top:270px"></div><div class="ring" style="width:680px;height:680px;left:-290px;top:190px"></div>
    <div class="ring" style="width:840px;height:840px;left:-370px;top:110px"></div>
    <div style="position:absolute;left:58px;top:78px;width:470px">
      <div style="display:flex;align-items:center;gap:15px;font-size:33px;font-weight:680;letter-spacing:-.045em">{logo(52)}Sales</div>
      <h1 style="font-size:54px;margin-top:38px;letter-spacing:-.05em;line-height:1.04">From quote to loading dock, on <span class="lime">one screen.</span></h1>
      <p style="font-size:20px;color:#cfe3db;margin-top:22px;line-height:1.45">Quote it, confirm it, then follow the order through production, purchasing and shipping.</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:30px"><span class="chip">Runs on your own PC</span><span class="chip">Works in your browser</span><span class="chip">Part of the Business Suite</span></div>
    </div>
    <div class="window"><div class="bar"><i></i><i></i><i></i></div><img src="{shot('orders.png')}" width="684" style="display:block"></div>
    <div class="phone"><img src="{shot('phone-order.png')}" width="170" style="display:block"></div>
    <span style="position:absolute;left:60px;bottom:20px;font-size:14px;color:#a9c9be">Demo screens with fictional records</span>"""


def social():
    return f"""<style>#art{{background:radial-gradient(ellipse at 10% 0,#24665a 0,#103b34 50%,#0b2d27 100%);color:#fff;height:640px;padding:0}}</style>
    <div style="position:absolute;left:64px;top:64px;width:520px"><div style="display:flex;align-items:center;gap:16px;font-size:38px;font-weight:680;letter-spacing:-.045em">{logo(60)}Sales</div>
      <h1 style="font-size:62px;margin-top:58px;letter-spacing:-.05em;line-height:1.03">From quote to loading dock, on <span class="lime">one screen.</span></h1>
      <p style="font-size:23px;color:#cfe3db;margin-top:26px">Order management that runs on your own PC. Part of the Business Suite.</p></div>
    <div style="position:absolute;left:640px;top:96px;width:900px;border-radius:14px;overflow:hidden;box-shadow:0 26px 70px #03150fb0;border:1px solid #ffffff2b"><img src="{shot('orders.png')}" width="900" style="display:block"></div>"""


def suite_map():
    def app(x, y, w, name, note, cls="", ids=""):
        return box(x, y, w, 112, f'<h3>{name}</h3><small style="margin-top:4px">{note}</small>'
                   + (f'<div style="margin-top:7px">{ids}</div>' if ids else ""), cls, "padding:15px 18px")
    lines = (arrow("M236 200H318") + arrow("M578 172H660") + arrow("M448 256V318H660") + arrow("M790 228V262") +
             arrow("M920 172C960 172 960 172 1000 172") + arrow("M920 318H1000"))
    body = (box(0, 144, 236, 112, '<h3 style="font-size:22px">Sales</h3><small style="margin-top:4px">Quotes, orders and the order view</small>', "dark", "padding:20px 22px")
            + tag(238, 172, "orders", 74)
            + box(318, 144, 260, 112, "<h3>Production Demand Desk</h3><small style='margin-top:4px'>Plans the build and lists the materials needed</small>", "", "padding:15px 18px")
            + box(660, 116, 260, 112, "<h3>Purchasing Manager</h3><small style='margin-top:4px'>Requests, purchase orders, receipts and stock</small>", "", "padding:15px 18px")
            + box(660, 262, 260, 112, "<h3>Shipping &amp; Receiving</h3><small style='margin-top:4px'>Dispatches, tracking and returns at the dock</small>", "", "padding:15px 18px")
            + box(1000, 116, 176, 258, "<h3>Accounting</h3><small style='margin-top:4px'>Customers, bills, and invoices a person reviews and posts</small>", "", "padding:18px"))
    strip = """<div class="row" style="margin-top:22px"><div class="card" style="background:#eef5f1"><h3>Operations</h3><small>Compares every app's records and flags what does not agree</small></div>
      <div class="card" style="background:#eef5f1"><h3>Workflow</h3><small>Turns those records into tasks people can take and hand over</small></div>
      <div class="card" style="background:#eef5f1"><h3>Central Storage Backup</h3><small>Daily verified backups and updates for every app on Windows</small></div></div>"""
    return ('<div class="eyebrow">The Business Suite</div><h1>Eight apps. One order, followed all the way through.</h1>'
            '<p class="lead">Production, purchasing, shipping and accounting publish read-only copies of their records to a shared folder. Sales reads those copies and shows the whole order in one place.</p>'
            + canvas(374, lines, body).replace("margin-top:26px", "margin-top:-68px") + strip)


def journey():
    steps = [("SO-1001", "Sales", "Three kits booked at $123.45 each"), ("DS-0001", "Demand Desk", "Sale added to the production plan"),
             ("MR-0001", "Demand Desk", "Six tubes needed, one in stock, five short"), ("PR-1001", "Purchasing", "Five tubes requested"),
             ("SH-0001", "Shipping", "Two kits leave the dock, one still to go"), ("Invoice", "Accounting", "Two shipped units ready for a person to invoice")]
    cards = "".join(f"""<div style="position:relative"><div class="card" style="height:224px;padding:20px 18px;border-top:5px solid {'#c6f381' if i == 0 else '#0b8a68'}">
      <div class="num" style="{'' if i == 0 else 'background:#e2f1ea'}">{i+1}</div><h3 style="margin-top:15px;font-size:20px">{code}</h3>
      <div style="color:var(--accent);font-weight:620;font-size:15px;margin:2px 0 7px">{app}</div><small>{note}</small></div>
      {'' if i == 5 else '<b style="position:absolute;right:-19px;top:95px;font-size:23px;color:#5f8a7c;z-index:2;width:22px;text-align:center">›</b>'}</div>"""
                    for i, (code, app, note) in enumerate(steps))
    return f"""<div class="eyebrow">One order, traced</div><h1>Every record points back to the order that started it.</h1>
      <p class="lead">These are the records from the automated suite test, which runs one order through the apps’ own code in a temporary workspace.</p>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:16px;margin-top:30px">{cards}</div>
      <p class="note">The test then ships the third kit, records a return, acknowledges it and reverses it. The order ends at three of three fulfilled.</p>"""


def lifecycle():
    lines = (arrow("M230 78H318") + arrow("M548 78H636") + arrow("M866 78H954") + arrow("M750 140V236") + arrow("M696 236V140", True) +
             arrow("M400 140V206H116V140", True) + arrow("M494 140V236"))
    def state(x, y, name, note, pill, w=230, h=112):
        return box(x, y, w, h, f'<span class="pill {pill}">{name}</span><small style="margin-top:8px">{note}</small>', "", "padding:16px 18px")
    body = (state(0, 28, "Quote", "Edit freely, print, or cancel", "violet") + state(318, 28, "Confirmed", "Booked in Sales with a history", "amber")
            + state(636, 28, "Sending", "Each line acknowledged in turn", "grey") + state(954, 28, "Sent", "Follow it here, change it in Desk", "", 222)
            + state(608, 236, "Retry needed", "No clear answer. Send the same IDs again", "red", 250) + state(368, 236, "Cancelled", "Before sending. Stays in history", "grey", 218)
            + tag(230, 40, "confirm", 86) + tag(550, 40, "send", 84) + tag(864, 40, "all lines", 90) + tag(215, 194, "revise"))
    return ('<div class="eyebrow">Order status</div><h1>What can happen to an order, and when.</h1>'
            '<p class="lead">Edits happen while it is a quote. Once a line may have reached production, corrections happen in Demand Desk so both sides agree.</p>'
            + canvas(352, lines, body))


def order_book():
    names = {"sent": "Sent to Desk", "confirmed": "Confirmed", "quote": "Open quotes"}
    ink = {"sent": "#0b8a68", "confirmed": "#b87514", "quote": "#7a63c7"}
    rows = [(s, sum(o["total"] for o in ORDERS if o["stage"] == s), sum(o["stage"] == s for o in ORDERS)) for s in names]
    total = sum(r[1] for r in rows)
    booked = rows[0][1] + rows[1][1]
    bar = "".join(f'<div style="flex:{v};background:{ink[s]};border-radius:4px;color:#fff;font-weight:650;font-size:15px;padding:3px 10px;height:28px">{v/total:.0%}</div>' for s, v, _ in rows)
    tiles = "".join(f'<div><div style="display:flex;align-items:center;gap:9px;font-weight:600"><i style="width:13px;height:13px;border-radius:4px;background:{ink[s]}"></i>{names[s]}</div>'
                    f'<div style="font-size:33px;font-weight:660;letter-spacing:-.045em;margin-top:3px">{money(v)}</div><small>{n} {"quotes" if s == "quote" else "orders"}</small></div>' for s, v, n in rows)
    customers = {}
    for o in ORDERS:
        customers.setdefault(o["customer"], {}).setdefault(o["stage"], 0)
        customers[o["customer"]][o["stage"]] += o["total"]
    ranked = sorted(customers.items(), key=lambda kv: -sum(kv[1].values()))
    top = max(sum(v.values()) for v in customers.values())
    bars = "".join(f"""<div style="display:grid;grid-template-columns:210px 1fr;align-items:center;height:41px"><span style="font-weight:560">{c}</span>
      <div style="display:flex;gap:2px;align-items:center">{''.join(f'<i style="width:{v[s]/top*76}%;height:20px;background:{ink[s]};{"border-radius:0 4px 4px 0" if s == [k for k in names if k in v][-1] else ""}"></i>' for s in names if s in v)}
      <b style="margin-left:10px;font-weight:620">{money(sum(v.values()))}</b></div></div>""" for c, v in ranked)
    return f"""<div class="eyebrow">Order book · demo data</div><h1>{money(booked)} booked, {money(rows[2][1])} still open.</h1>
      <div class="card" style="margin-top:26px;padding:26px 28px"><div style="display:flex;gap:2px">{bar}</div><div class="row" style="margin-top:22px">{tiles}</div></div>
      <div class="card" style="margin-top:18px;padding:24px 28px"><h2 style="margin-bottom:12px">Value by customer</h2>{bars}</div>
      <p class="note">Chart drawn from the fictional records in the Sales demo. The app shows booked value and open quotes above the order list.</p>"""


def fulfillment():
    rows = [o for o in ORDERS if o["balance"]]
    block = ""
    for o in rows:
        b = o["balance"]
        kept = b["dispatched"] - b["applied"]
        cells = "".join(f'<i style="flex:1;height:34px;border-radius:5px;background:{"#0b8a68" if i < kept else "#d8e5df"}"></i>' for i in range(o["units"]))
        detail = f'{b["dispatched"]} shipped' + (f', {b["applied"]} returned' if b["applied"] else "") 
        block += f"""<div style="display:grid;grid-template-columns:270px 1fr 150px;gap:26px;align-items:center;padding:19px 0;border-top:1px solid var(--line)">
          <div><h3>{o['customer']}</h3><small>{o['id']} · {o['item']} × {o['units']}</small></div>
          <div><div style="display:flex;gap:4px">{cells}</div><small style="margin-top:6px">{detail}</small></div>
          <div style="text-align:right"><div style="font-size:31px;font-weight:660;letter-spacing:-.04em;line-height:1.1">{b['remaining']}</div><small>{'complete' if b['remaining'] == 0 else 'left to ship'}</small></div></div>"""
    return f"""<div class="eyebrow">Delivery progress · demo data</div><h1>Know what is left to ship, even after a return.</h1>
      <p class="lead">One block is one unit. Sales checks Demand Desk and Shipping against each other. When they disagree it flags the order instead of guessing.</p>
      <div class="card" style="margin-top:24px;padding:16px 28px 8px"><div style="display:flex;gap:24px;padding:4px 0 16px;font-weight:560">
      <span style="display:flex;gap:9px;align-items:center"><i style="width:14px;height:14px;border-radius:4px;background:#0b8a68"></i>With the customer</span>
      <span style="display:flex;gap:9px;align-items:center"><i style="width:14px;height:14px;border-radius:4px;background:#d8e5df"></i>Left to ship</span></div>{block}</div>
      <p class="note">Chart drawn from the fictional records in the Sales demo.</p>"""


def footprint():
    def item(path, note, pill="", kind=""):
        return f'<div style="padding:13px 0;border-top:1px solid var(--line)"><code>{path}</code>{f"<span class=\'pill {kind}\' style=\'float:right;font-size:14px\'>{pill}</span>" if pill else ""}<small style="margin-top:3px">{note}</small></div>'
    return f"""<div class="eyebrow">What is on the PC</div><h1>Your data lives apart from the program.</h1>
      <p class="lead">Replacing or deleting the Sales program folder leaves your orders where they are.</p>
      <div class="row" style="margin-top:26px;align-items:stretch">
      <div class="card" style="border-top:5px solid #0b8a68"><h2 style="margin-bottom:14px">Your data</h2>
        {item('.barta-sales', 'Orders, history and accounts, in your user folder', 'keep')}{item('Central Storage Backups', 'Verified ZIP archives and saved drafts', 'keep')}{item('SiteData', 'Optional folder shared by the suite. You choose where it goes', 'shared', 'amber')}</div>
      <div class="card" style="border-top:5px solid #7a63c7"><h2 style="margin-bottom:14px">Programs</h2>
        {item('Sales', 'This app. Safe to replace', 'remove', 'violet')}{item('<span style="font-size:13px">Business-Central-storage-Backup</span>', 'Backup app beside Sales, used by every suite app', 'shared', 'amber')}{item('CentralStorage\\Node', 'Private Node.js, only if setup had to download it', 'shared', 'amber')}{item('Backup\\Runtime', 'Private Python, only if setup had to download it', 'shared', 'amber')}</div>
      <div class="card" style="border-top:5px solid #b87514"><h2 style="margin-bottom:14px">Windows entries</h2>
        {item('Central Storage Backup', 'Scheduled task, daily at 9 AM', 'shared', 'amber')}{item('Business Suite Updates', 'Scheduled task, suite installs only', 'shared', 'amber')}{item('Start &gt; Business Suite', 'Shortcuts, suite installs only', 'shared', 'amber')}{item('SALES_*', 'Settings you added yourself', 'remove', 'violet')}</div></div>
      <p class="note">Shared items also serve the other suite apps. Remove them only when no other suite app is left on the PC.</p>"""


def uninstall():
    def path(title, who, steps, cls=""):
        return f'<div class="card {cls}" style="padding:24px"><h2>{title}</h2><small style="margin:7px 0 16px;min-height:42px">{who}</small>' + "".join(
            f'<div style="display:flex;gap:12px;margin-top:12px"><span class="num" style="width:28px;height:28px;font-size:15px;border-radius:8px">{i+1}</span><span style="font-size:16px;padding-top:2px">{s}</span></div>' for i, s in enumerate(steps)) + "</div>"
    return f"""<div class="eyebrow">Uninstall</div><h1>Pick the path that matches your PC.</h1><p class="lead">Sales has no uninstall button. Each path is a short list of steps, and none of them touches your orders until the end.</p>
      <div class="row" style="margin-top:26px;align-items:stretch">{path('Only tried the demo', 'You ran Demo.cmd and never created an account', ['Stop the demo', 'Delete the extracted folder', 'Remove private Node.js if unused'])}
      {path('Sales on its own', 'No other suite app runs on this PC', ['Finish or hand off open orders', 'Make and check a last backup', 'Remove the backup task', 'Delete the programs', 'Decide what to do with your data'])}
      {path('Sales in the suite', 'The other apps are staying. Deleting the folder would stop their backups', ['Finish or hand off open orders', 'Turn off the Sales connection', 'Stop Sales and remove its shortcut', 'Leave the folder in place'], 'dark')}</div>"""


def handoff():
    def lane(x, name, note, dark=False):
        return box(x, 0, 250, 66, f'<h3>{name}</h3><small>{note}</small>', "dark" if dark else "", "padding:10px 18px")
    def msg(y, a, b, label, dash=False, color="#5f8a7c"):
        return arrow(f"M{a} {y}H{b}", dash, color), f'<span style="position:absolute;left:{min(a,b)+14}px;top:{y-31}px;width:{abs(a-b)-28}px;text-align:center;font-size:16px;font-weight:590">{label}</span>'
    rows = [msg(120, 125, 588, "Line 1, with its permanent ID"), msg(182, 588, 125, "Accepted"), msg(244, 125, 588, "Line 2, with its permanent ID"),
            (f'<path d="M588 306H372" stroke="#b0402f" stroke-width="2.5" stroke-dasharray="7 6"/><path d="M360 297l18 18m0-18-18 18" stroke="#b0402f" stroke-width="3"/>',
             '<span style="position:absolute;left:390px;top:275px;font-size:16px;font-weight:590;color:#98301f">Reply lost</span>'),
            msg(382, 125, 588, "Retry line 2, same ID"), msg(444, 588, 125, "Already recorded. No duplicate")]
    lanes = "".join(f'<path d="M{x} 66V474" stroke="#c9d8d1" stroke-width="2"/>' for x in (125, 588))
    body = lane(0, "Sales", "Remembers each reply", True) + lane(463, "Demand Desk", "Recognizes repeated IDs") + "".join(r[1] for r in rows) + \
        box(780, 90, 396, 104, "<h3>Every line has a permanent ID</h3><small style='margin-top:5px'>The ID is fixed when the quote is created, so a retry can never look like a new sale.</small>") + \
        box(780, 214, 396, 104, "<h3>No reply means retry, not edit</h3><small style='margin-top:5px'>The order is marked Retry needed and locked, because production may already have it.</small>") + \
        box(780, 338, 396, 126, "<h3>Works after a restart too</h3><small style='margin-top:5px'>If the PC restarts halfway through, Sales reopens the order for retry and sends only the lines still waiting.</small>")
    return ('<div class="eyebrow">Sending an order</div><h1>If the connection drops, the order is not booked twice.</h1>'
            '<p class="lead">A two-line order where the second reply gets lost.</p>' + canvas(478, lanes + "".join(r[0] for r in rows), body))


def private_access():
    lines = (arrow("M236 92H330") + arrow("M236 216H330") + arrow("M236 340H330", True) + arrow("M560 154H666"))
    apps = "".join(f'<div style="display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid var(--line)"><b style="font-weight:600">{n}</b><code style="color:var(--dim)">127.0.0.1:{p}</code></div>'
                   for n, p in (("Sales", 4360), ("Workflow", 4370), ("Purchasing", 4320), ("Shipping", 4340), ("Ledger online", 8766)))
    body = (box(0, 42, 236, 100, "<h3>Office PC</h3><small style='margin-top:4px'>Any current browser</small>") + box(0, 166, 236, 100, "<h3>Phone or tablet</h3><small style='margin-top:4px'>On company Wi-Fi or VPN</small>")
            + box(0, 290, 236, 100, "<h3>Public internet</h3><small style='margin-top:4px;color:#98301f'>Not on the allowed network</small>", "", "background:#fdf3f0;border-color:#efd3cb")
            + '<div style="position:absolute;left:668px;top:0;width:508px;height:450px;border:2px dashed #b9cdc4;border-radius:20px;background:#edf3f0"></div>'
            + '<b style="position:absolute;left:690px;top:14px;color:#416156;font-size:15px">THE HOST COMPUTER</b>'
            + box(330, 42, 230, 224, "<h3>Private HTTPS</h3><small style='margin-top:6px'>Caddy on the host. Encrypted, with your own internal certificate, open only to your subnet.</small>", "dark", "padding:22px")
            + box(330, 290, 230, 100, "<span class='pill red'>Refused</span><small style='margin-top:8px'>403, or no route at all</small>")
            + box(690, 46, 464, 272, f"<h3 style='margin-bottom:9px'>Team apps, each with its own login</h3>{apps}", "", "padding:18px 22px")
            + box(690, 334, 464, 98, "<h3>Demand Desk and Operations</h3><small style='margin-top:4px'>Stay on the host screen. Not offered over the network.</small>", "", "padding:17px 22px"))
    return ('<div class="eyebrow">Sharing with the team</div><h1>Open to your team. Closed to everyone else.</h1>'
            '<p class="lead">The apps listen only on the host computer. A small HTTPS proxy lets approved devices in.</p>' + canvas(450, lines, body))


ART = {"banner": banner, "social-preview": social, "suite-map": suite_map, "order-journey": journey, "order-status": lifecycle,
       "order-book": order_book, "delivery-progress": fulfillment, "whats-installed": footprint, "uninstall-paths": uninstall,
       "safe-handoff": handoff, "private-access": private_access}

with sync_playwright() as playwright:
    chrome = playwright.chromium.launch(channel="chrome")
    page = chrome.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
    for name in sys.argv[1:] or ART:
        page.set_content(f'<!doctype html><meta charset="utf-8"><style>{CSS}</style><body><div id="art">{ART[name]()}</div>')
        page.evaluate("document.fonts.ready")
        clipped = page.evaluate("""[...document.querySelectorAll('.card')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)
          .map(e => e.innerText.slice(0, 40))""")
        if clipped:
            print("CLIPPED", name, clipped)
        image = Image.open(io.BytesIO(page.locator("#art").screenshot())).convert("RGB")
        if name == "social-preview":
            image = image.resize((1280, 640), Image.Resampling.LANCZOS)
        image.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG if name in ("banner", "social-preview") else Image.Dither.NONE) \
            .save(OUT / f"{name}.png", optimize=True)
    chrome.close()
