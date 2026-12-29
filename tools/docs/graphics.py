"""Draw the documentation's diagrams and charts as SVG, in one B.A.R.T.A style, for light and dark mode.

    pip install fonttools
    python tools/docs/graphics.py

It writes docs/images/graphics/<name>-light.svg and <name>-dark.svg. Letters are drawn as shapes from the Inter
typeface, so every reader sees the same picture. Set INTER_FONTS if the Inter .otf files are somewhere else.
The numbers behind the charts are in numbers.json beside this file, with the commit they were counted at.
"""
import json
import os
from pathlib import Path
from xml.sax.saxutils import escape

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs' / 'images' / 'graphics'
FONTS = Path(os.environ.get('INTER_FONTS', '/usr/share/fonts/opentype/inter'))
FACT = json.loads((HERE / 'numbers.json').read_text(encoding='utf8'))

LIGHT = dict(name='light', page='#f5f7f5', card='#ffffff', line='#d3ded8', ink='#10231f', soft='#4d625b', accent='#0f8a68',
             strong='#103b34', onstrong='#ffffff', lime='#cdf58b', tint='#e6f3ec', arrow='#6b827a',
             order='#0f8a68', overview='#3566c4', plant='#c06a12')
DARK = dict(name='dark', page='#0e1b18', card='#162a25', line='#2c463f', ink='#eef6f2', soft='#a9c0b7', accent='#2fa67f',
            strong='#0a4a3c', onstrong='#ffffff', lime='#cdf58b', tint='#1b3a32', arrow='#83a097',
            order='#2fa67f', overview='#5b8def', plant='#c9832b')


class Face:
    def __init__(self, weight):
        font = TTFont(FONTS / f'Inter-{weight}.otf')
        self.map, self.set, self.advance = font.getBestCmap(), font.getGlyphSet(), font['hmtx']
        self.units, self.key = font['head'].unitsPerEm, weight[0].lower() + weight[-1].lower()

    def path(self, name):
        pen = SVGPathPen(self.set, lambda v: str(round(v)))
        self.set[name].draw(pen)
        return pen.getCommands()


faces = {name: Face(name) for name in ('Regular', 'Medium', 'SemiBold', 'Bold')}


def width(text, size, weight='Regular'):
    face = faces[weight]
    return sum(face.advance[face.map[ord(c)]][0] for c in text) * size / face.units


def wrap(text, limit, size, weight='Regular'):
    lines = ['']
    for word in text.split():
        longer = (lines[-1] + ' ' + word).strip()
        if lines[-1] and width(longer, size, weight) > limit:
            lines.append(word)
        else:
            lines[-1] = longer
    return lines


def n(value):
    return f'{value:.1f}'.rstrip('0').rstrip('.')


# Line icons on a 24 by 24 grid.
ICON = {
    'sales': 'M4 4h11l5 5v11H4zM15 4v5h5M8 13h8M8 16.500h5',
    'desk': 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3M13 17h3',
    'purchasing': 'M3 4h3l2.500 11h9.500l2-8H7M9.500 19.500a1 1 0 1 0 .1 0M16.500 19.500a1 1 0 1 0 .1 0',
    'shipping': 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6.500 19a1.600 1.600 0 1 0 .1 0M17.500 19a1.600 1.600 0 1 0 .1 0',
    'accounting': 'M4 20h16M6 20v-7M12 20V5M18 20v-10',
    'support': 'M4 4h16v12h-9l-4 4v-4H4zM8 8.500h8M8 12h5',
    'workflow': 'M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17M11 6.500h9M11 12.500h9M11 18.500h9',
    'operations': 'M10.500 17a6.500 6.500 0 1 0-.1 0M15.500 15.500L21 21M8 10.500l2 2 3.500-4',
    'maintenance': 'M20 7a5 5 0 0 1-6.700 5.200L7 18.500a2 2 0 0 1-3-3L10.500 9A5 5 0 0 1 17 3l-3 3 .5 3 3 .5z',
    'safety': 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5',
    'training': 'M2 9l10-5 10 5-10 5zM6 11.500V17c3 2.500 9 2.500 12 0v-5.500M22 9v6',
    'payroll': 'M3 6h18v12H3zM12 15a3 3 0 1 0-.1 0M6 9v0M18 15v0',
    'portal': 'M5 21V4h11v17M16 7h3v14M3 21h18M12.500 12v2',
    'central': 'M4 7c0-4 16-4 16 0v10c0 4-16 4-16 0zM4 7c0 4 16 4 16 0M4 12c0 4 16 4 16 0',
    'helpdesk': 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3zM20 19c0 2-3 3-6 3',
    'marketing': 'M4 10v4h4l9 5V5L8 10zM20 10v4M8 14l1 6h2',
    'launcher': 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    'folder': 'M3 6h7l2 3h9v11H3z',
    'browser': 'M3 5h18v14H3zM3 9h18M6 7v0M8.500 7v0',
    'chip': 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
    'check': 'M4 12.500l5 5L20 6.500',
    'cloud': 'M7 19a5 5 0 0 1 0-10 6 6 0 0 1 11.500 1.500A4.300 4.300 0 0 1 18 19z',
    'person': 'M12 12a4 4 0 1 0-.1 0M4 21c0-9 16-9 16 0',
}


class Picture:
    def __init__(self, name, title, about, height, theme, wide=1000):
        self.name, self.title, self.about, self.h, self.t, self.w = name, title, about, height, theme, wide
        self.body, self.defs = [], {}

    def color(self, name):
        return self.t.get(name, name)

    def box(self, x, y, w, h, fill='card', line='line', r=14, stroke=1.5, dash=None):
        edge = f' stroke="{self.color(line)}" stroke-width="{n(stroke)}"' if line else ''
        dashed = f' stroke-dasharray="{dash}"' if dash else ''
        self.body.append(f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" rx="{n(r)}" '
                         f'fill="{self.color(fill) if fill else "none"}"{edge}{dashed}/>')

    def text(self, x, y, text, size=18, weight='Regular', fill='ink', at='start'):
        face = faces[weight]
        x -= {'start': 0, 'middle': .5, 'end': 1}[at] * width(text, size, weight)
        scale, along, uses = size / face.units, 0, []
        for c in text:
            glyph = face.map[ord(c)]
            key = f'{face.key}{ord(c):x}'
            if c != ' ':
                self.defs.setdefault(key, face.path(glyph))
                uses.append(f'<use href="#{key}" x="{round(along)}"/>' if along else f'<use href="#{key}"/>')
            along += face.advance[glyph][0]
        self.body.append(f'<g transform="translate({n(x)} {n(y)}) scale({scale:.5f} {-scale:.5f})" '
                         f'fill="{self.color(fill)}">{"".join(uses)}</g>')

    def lines(self, x, y, text, limit, size=17, weight='Regular', fill='soft', at='start', lead=1.35):
        for row in wrap(text, limit, size, weight):
            self.text(x, y, row, size, weight, fill, at)
            y += size * lead
        return y

    def icon(self, name, x, y, size=24, color='accent', stroke=1.9):
        self.body.append(f'<path transform="translate({n(x)} {n(y)}) scale({n(size / 24 * 100)}e-2)" d="{ICON[name]}" '
                         f'fill="none" stroke="{self.color(color)}" stroke-width="{stroke}" stroke-linecap="round" stroke-linejoin="round"/>')

    def badge(self, name, x, y, size=44, color='accent'):
        self.box(x, y, size, size, color, None, size * .27)
        self.icon(name, x + size * .2, y + size * .2, size * .6, '#ffffff')

    def arrow(self, *points, color='arrow', dash=None, stroke=2.4):
        (ax, ay), (bx, by) = points[-2:]
        length = ((bx - ax) ** 2 + (by - ay) ** 2) ** .5
        ux, uy = (bx - ax) / length, (by - ay) / length
        c = self.color(color)
        path = 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in [*points[:-1], (bx - ux * 8, by - uy * 8)])
        dashed = f' stroke-dasharray="{dash}"' if dash else ''
        self.body.append(f'<path d="{path}" fill="none" stroke="{c}" stroke-width="{stroke}" stroke-linejoin="round"{dashed}/>')
        self.body.append(f'<path d="M{n(bx)} {n(by)}L{n(bx - ux * 13 - uy * 6.5)} {n(by - uy * 13 + ux * 6.5)}'
                         f'L{n(bx - ux * 13 + uy * 6.5)} {n(by - uy * 13 - ux * 6.5)}z" fill="{c}"/>')

    def dot(self, x, y, r, fill='accent'):
        self.body.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}" fill="{self.color(fill)}"/>')

    def save(self):
        defs = ''.join(f'<path id="{k}" d="{d}"/>' for k, d in sorted(self.defs.items()))
        ground = f'<rect width="{self.w}" height="{self.h}" rx="22" fill="{self.t["page"]}"/>' if self.t.get('page') else ''
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}" '
               f'role="img" aria-labelledby="t d"><title id="t">{escape(self.title)}</title><desc id="d">{escape(self.about)}</desc>'
               f'<defs>{defs}</defs>{ground}{"".join(self.body)}</svg>\n')
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / f'{self.name}.svg').write_text(svg, encoding='utf8')


drawings = []


def drawing(name, title, about, height):
    def keep(draw):
        drawings.append((name, title, about, height, draw))
        return draw
    return keep


def heading(p, title, line):
    p.text(40, 58, title, 28, 'Bold')
    return p.lines(40, 88, line, 920, 17.5)


def app(p, x, y, w, name, label, about, color, h=84):
    p.box(x, y, w, h)
    p.badge(name, x + 14, y + (h - 46) / 2, 46, color)
    rows = wrap(about, w - 90, 15.5)
    top = y + h / 2 - (18 + 19 * len(rows)) / 2 + 14
    p.text(x + 74, top, label, 18.5, 'SemiBold')
    for i, row in enumerate(rows):
        p.text(x + 74, top + 21 + i * 19, row, 15.5, 'Regular', 'soft')


@drawing('suite-map', 'Map of the B.A.R.T.A suite',
         'One launcher opens thirteen apps in three groups and holds two workspaces. Central Storage Backup installs, updates and backs up all of them.', 860)
def suite_map(p):
    p.box(40, 36, 920, 110, 'strong', None, 18)
    p.badge('launcher', 62, 62, 58, 'accent')
    p.text(140, 86, 'B.A.R.T.A launcher', 26, 'Bold', 'onstrong')
    p.text(140, 116, 'One page that starts, opens and stops every app', 17.5, 'Regular', 'lime')
    for i, (icon, label) in enumerate((('helpdesk', 'IT Helpdesk'), ('marketing', 'Marketing & Advertising'))):
        x = 610 + i * 0
        y = 56 + i * 40
        p.icon(icon, x, y - 4, 24, 'lime')
        p.text(x + 36, y + 14, label, 17.5, 'SemiBold', 'onstrong')
    columns = (
        ('Follow an order', 'order', (('sales', 'Sales', 'Quotes, customer orders'), ('desk', 'Demand Desk', 'What to build, and when'),
                                      ('purchasing', 'Purchasing', 'Requests, approvals, orders'), ('shipping', 'Shipping', 'What arrived, what left'),
                                      ('accounting', 'Accounting', 'Invoices, bills, the books'), ('support', 'Product Support', 'Warranties and questions'))),
        ('See the whole business', 'overview', (('workflow', 'Workflow', 'One to-do list for the team'), ('operations', 'Operations', 'Where the records disagree'))),
        ('People and plant', 'plant', (('maintenance', 'Maintenance', 'Machines, repairs, parts'), ('safety', 'Safety', 'Incidents and inspections'),
                                       ('training', 'Training', 'Who is qualified'), ('payroll', 'Payroll', 'Hours, pay, payroll taxes'),
                                       ('portal', 'Employee Portal', 'News, requests, policies'))),
    )
    for c, (title, color, apps) in enumerate(columns):
        x = 40 + c * 312
        p.arrow((x + 148, 146), (x + 148, 172))
        p.text(x, 200, title, 20, 'Bold')
        p.box(x, 210, 296, 4, color, None, 2)
        for i, (key, label, about) in enumerate(apps):
            app(p, x, 228 + i * 86, 296, key, label, about, color, 76)
    p.box(352, 420, 296, 162, 'tint', 'accent', 14, 1.5, '7 6')
    p.icon('folder', 370, 440, 30)
    p.text(412, 462, 'Shared site folder', 18.5, 'SemiBold')
    p.lines(370, 494, 'Desk, Purchasing, Shipping and Accounting publish here. Other apps read it.', 262, 16)
    p.arrow((336, 500), (352, 500))
    p.arrow((500, 420), (500, 392))
    p.box(40, 760, 920, 72, 'strong', None, 18)
    p.badge('central', 58, 772, 48, 'accent')
    p.text(124, 792, 'Central Storage Backup', 20, 'Bold', 'onstrong')
    p.text(124, 817, 'Installs, updates and makes a tested backup of every app', 16.5, 'Regular', 'lime')


@drawing('architecture', 'How B.A.R.T.A is built',
         'Browsers reach each app on the same computer. Each app has its own server and its own database. Four apps publish files to a shared folder that others read. '
         'Ollama is optional and local. Central makes backups, and updates come from GitHub releases.', 800)
def architecture(p):
    p.box(30, 30, 940, 600, None, 'accent', 22, 2, '9 7')
    p.box(56, 18, 262, 30, 'accent', None, 15)
    p.text(187, 39, 'One computer you control', 16.5, 'SemiBold', '#ffffff', 'middle')
    p.box(60, 72, 880, 76)
    p.badge('browser', 78, 87, 46, 'overview')
    p.text(142, 106, 'Your browser', 19, 'SemiBold')
    p.text(142, 131, 'Every app is a web page at 127.0.0.1. A phone needs private HTTPS set up first.', 16.5, 'Regular', 'soft')
    p.arrow((210, 148), (210, 182))
    p.arrow((655, 148), (655, 182))
    p.box(60, 184, 296, 128, 'strong', None)
    p.badge('launcher', 78, 200, 42, 'accent')
    p.text(134, 228, 'Launcher', 20, 'Bold', 'onstrong')
    p.lines(78, 266, 'Starts and stops the apps. Holds IT Helpdesk and Marketing.', 262, 15.5, 'Regular', 'onstrong')
    p.arrow((356, 246), (386, 246))
    p.box(388, 184, 552, 128)
    p.text(408, 216, 'Thirteen apps, each a separate program', 19, 'SemiBold')
    p.lines(408, 243, 'Twelve run on Node.js. Accounting runs on Python. Each has its own port, sign-in rules and history. If one stops, the others keep going.', 512, 16)
    p.arrow((500, 312), (500, 346))
    p.arrow((800, 312), (800, 346))
    p.box(388, 348, 256, 116)
    p.icon('central', 406, 366, 30)
    p.text(448, 388, 'Own database', 18.5, 'SemiBold')
    p.lines(406, 418, 'SQLite, for each app but Operations, which only reads.', 232, 16)
    p.box(660, 348, 280, 116, 'tint', 'accent')
    p.icon('folder', 678, 366, 30)
    p.text(720, 388, 'Shared folder', 18.5, 'SemiBold')
    p.lines(678, 418, 'Plain files with SHA-256 fingerprints, written once.', 246, 16)
    p.box(60, 348, 296, 116, 'card', 'line', 14, 1.5, '6 5')
    p.icon('chip', 78, 366, 30)
    p.text(120, 388, 'Ollama, optional', 18.5, 'SemiBold')
    p.lines(78, 418, 'A model on this computer. It answers and changes nothing.', 262, 16)
    p.arrow((430, 312), (430, 330), (210, 330), (210, 346), dash='6 5')
    p.arrow((516, 464), (516, 502))
    p.arrow((800, 464), (800, 502))
    p.box(60, 504, 880, 100, 'strong', None)
    p.badge('central', 80, 526, 56, 'accent')
    p.text(156, 548, 'Central Storage Backup', 20, 'Bold', 'onstrong')
    p.lines(156, 575, 'Copies every database into one ZIP, unpacks it again and checks each file before it counts.', 760, 16.5, 'Regular', 'onstrong')
    p.arrow((270, 604), (270, 680), dash='6 5')
    p.arrow((730, 680), (730, 606))
    p.box(60, 682, 420, 90)
    p.icon('cloud', 80, 704, 38)
    p.text(136, 720, 'Second copy, off at first', 18.5, 'SemiBold')
    p.text(136, 746, 'A cloud folder you choose. Not encrypted.', 16, 'Regular', 'soft')
    p.box(520, 682, 420, 90)
    p.icon('check', 540, 706, 36)
    p.text(596, 720, 'GitHub releases', 18.5, 'SemiBold')
    p.text(596, 746, 'Updates, after the owner publishes them.', 16, 'Regular', 'soft')


@drawing('data-flow', 'Which app publishes what, and who reads it',
         'Demand Desk, Purchasing, Shipping and Accounting each publish their own records to the shared folder. Sales, Operations, Workflow and Product Support read them.', 690)
def data_flow(p):
    heading(p, 'One writer for every kind of record', 'Four apps publish. Each owns its records, and no other app can change them.')
    writers = (('desk', 'Demand Desk', ('Demand signals', 'Bills of materials', 'Material needs', 'Forecasts, schedule')),
               ('purchasing', 'Purchasing', ('Items and vendors', 'Stock', 'Requests and orders', 'Receipts')),
               ('shipping', 'Shipping', ('Arrivals', 'Shipments', 'Returns, as arrivals', 'or shipments')),
               ('accounting', 'Accounting', ('Customers, accounts', 'Vendor invoices', 'Payments, matches', 'Budgets')))
    for i, (key, label, rows) in enumerate(writers):
        x = 40 + i * 234
        p.box(x, 116, 218, 188)
        p.badge(key, x + 14, 130, 40, 'order')
        p.text(x + 64, 157, label, 18, 'SemiBold')
        for r, row in enumerate(rows):
            p.text(x + 18, 198 + r * 25, row, 16, 'Regular', 'soft')
        p.arrow((x + 109, 304), (x + 109, 352))
        p.arrow((x + 109, 466), (x + 109, 512))
    p.box(40, 354, 920, 112, 'strong', None, 18)
    p.icon('folder', 64, 380, 56, 'lime')
    p.text(146, 398, 'Shared site folder', 23, 'Bold', 'onstrong')
    p.lines(146, 425, 'Numbered files that are never edited. A reader refuses a file that is missing, out of order or changed.', 780, 17, 'Regular', 'onstrong')
    readers = (('sales', 'Sales', 'Delivery progress'), ('operations', 'Operations', 'Where records differ'), ('workflow', 'Workflow', 'Work left to do'), ('support', 'Support', 'Orders behind a case'))
    for i, (key, label, about) in enumerate(readers):
        x = 40 + i * 234
        p.box(x, 514, 218, 106)
        p.badge(key, x + 14, 528, 40, 'order' if key in ('sales', 'support') else 'overview')
        p.text(x + 64, 555, label, 18, 'SemiBold')
        p.text(x + 18, 600, about, 16, 'Regular', 'soft')
    p.text(500, 657, 'The four publishers read each other’s files too, for example Purchasing posts what Shipping counted.', 16.5, 'Medium', 'ink', 'middle')


@drawing('order-journey', 'One customer order through the suite',
         'Nine steps: quote in Sales, plan in Demand Desk, buy in Purchasing, count in at Shipping, post the receipt in Purchasing, build in Demand Desk, ship from Shipping, invoice in Accounting, and help in Product Support.', 700)
def order_journey(p):
    heading(p, 'One order, nine steps, no retyping', 'Each step is entered once, by the person who does it. The next app picks it up.')
    steps = (('sales', 'Sales', 'Quote, then confirm and send'), ('desk', 'Demand Desk', 'Plan the build, find short parts'), ('purchasing', 'Purchasing', 'Request, approve and order parts'),
             ('shipping', 'Shipping', 'Count the delivery at the dock'), ('purchasing', 'Purchasing', 'Post the receipt into stock'), ('desk', 'Demand Desk', 'Record the finished build'),
             ('shipping', 'Shipping', 'Pack and dispatch, with tracking'), ('accounting', 'Accounting', 'Check and post the invoice'), ('support', 'Product Support', 'Answer questions afterwards'))
    for i, (key, label, about) in enumerate(steps):
        row, col = divmod(i, 3)
        if row == 1:
            col = 2 - col
        x, y = 40 + col * 317, 124 + row * 168
        p.box(x, y, 286, 126)
        p.badge(key, x + 16, y + 18, 46, 'order')
        p.text(x + 76, y + 48, label, 19, 'SemiBold')
        p.text(x + 268, y + 44, str(i + 1), 22, 'Bold', 'accent', 'end')
        p.lines(x + 18, y + 92, about, 256, 16.5)
        if i in (0, 1, 6, 7):
            p.arrow((x + 288, y + 63), (x + 315, y + 63))
        if i in (3, 4):
            p.arrow((x - 2, y + 63), (x - 29, y + 63))
        if i in (2, 5):
            p.arrow((x + 143, y + 128), (x + 143, y + 166))
    p.box(40, 624, 920, 52, 'tint', None)
    p.icon('operations', 60, 637, 26, 'overview')
    p.text(96, 656, 'Operations compares the records at each step, and Workflow turns what is left into tasks.', 17, 'Medium')


@drawing('people-flow', 'How the people and plant apps connect',
         'Employee Portal sends an approved hours file to Payroll. Payroll makes one balanced journal for Accounting. Maintenance and Safety look up qualifications in Training. '
         'Maintenance, Safety, Training, Payroll, Employee Portal and Product Support can add tasks to Workflow.', 590)
def people_flow(p):
    heading(p, 'People and plant', 'These apps keep private records. Other apps get only the small pieces below.')
    for x, key, label, about in ((40, 'portal', 'Employee Portal', 'Time sheets, approved'), (367, 'payroll', 'Payroll', 'Pay and payroll taxes'), (694, 'accounting', 'Accounting', 'A person posts the entry')):
        app(p, x, 128, 266, key, label, about, 'order' if key == 'accounting' else 'plant')
    p.arrow((306, 170), (365, 170))
    p.arrow((633, 170), (692, 170))
    p.text(336, 236, 'Hours file', 16, 'Medium', 'ink', 'middle')
    p.text(663, 236, 'One journal file', 16, 'Medium', 'ink', 'middle')
    for x, key, label, about in ((40, 'maintenance', 'Maintenance', 'Is the technician trained?'), (367, 'training', 'Training', 'Who is qualified'), (694, 'safety', 'Safety', 'Whose training ran out?')):
        app(p, x, 272, 266, key, label, about, 'plant')
    p.arrow((365, 314), (308, 314))
    p.arrow((633, 314), (692, 314))
    p.text(336, 384, 'Qualifications', 16, 'Medium', 'ink', 'middle')
    p.text(663, 384, 'Qualifications', 16, 'Medium', 'ink', 'middle')
    p.box(40, 424, 920, 128, 'strong', None, 18)
    p.badge('workflow', 62, 456, 62, 'overview')
    p.text(146, 468, 'Workflow, when you connect it', 22, 'Bold', 'onstrong')
    p.lines(146, 498, 'Maintenance, Safety, Training, Payroll, Employee Portal and Product Support can add a task here. The details stay in the app they came from.', 780, 17, 'Regular', 'onstrong')
    p.arrow((173, 356), (173, 422), color='overview')
    p.arrow((500, 356), (500, 422), color='overview')
    p.arrow((827, 356), (827, 422), color='overview')


def chain(p, y, steps, color='order', w=172, gap=15, h=150):
    for i, (icon, title, about) in enumerate(steps):
        x = 40 + i * (w + gap)
        p.box(x, y, w, h)
        p.badge(icon, x + 14, y + 14, 38, color)
        p.text(x + w - 14, y + 40, str(i + 1), 20, 'Bold', 'accent', 'end')
        p.text(x + 14, y + 78, title, 17.5, 'SemiBold')
        p.lines(x + 14, y + 101, about, w - 26, 15, lead=1.28)
        if i < len(steps) - 1:
            p.arrow((x + w - 1, y + 33), (x + w + gap + 1, y + 33), stroke=2)


@drawing('backup-cycle', 'How a backup earns the word verified',
         'Five steps: copy every database while the apps run, pack one ZIP, unpack it again, check every file and database, then keep it. A second copy in a cloud folder is optional.', 440)
def backup_cycle(p):
    heading(p, 'A backup counts only after it has been opened again', 'It runs at 9 AM while you are signed in, when an app starts, before an update, and when you ask.')
    chain(p, 120, (('central', 'Copy', 'Each database, while people keep working'), ('folder', 'Pack', 'Everything goes into one ZIP file'),
                   ('launcher', 'Unpack', 'The ZIP is opened in an empty folder'), ('operations', 'Check', 'Every file and every database'),
                   ('check', 'Keep', 'Only now does it say verified')))
    p.box(40, 296, 452, 112, 'card', 'line', 14, 1.5, '6 5')
    p.icon('cloud', 60, 318, 40)
    p.text(116, 334, 'Second copy, your choice', 18.5, 'SemiBold')
    p.lines(116, 361, 'Dropbox, Google Drive or OneDrive. Off until you turn it on.', 350, 16)
    p.box(508, 296, 452, 112, 'tint', None)
    p.text(528, 330, 'Good to know', 18.5, 'SemiBold')
    p.lines(528, 357, 'ZIP files are not encrypted, and Central never deletes one. Keep them private and make room yourself.', 416, 16)


@drawing('release-pipeline', 'From a change to your PC',
         'A merged change is tested, built into a draft release, published by the owner, and then installed by each PC after a fresh backup.', 420)
def release_pipeline(p):
    heading(p, 'Nothing reaches a PC until the owner publishes it', 'Tests run by themselves. The last word is a person’s.')
    chain(p, 120, (('sales', 'Merge', 'A change lands on main'), ('operations', 'Test', 'Each app’s own checks must pass'),
                   ('folder', 'Draft', 'One release for the whole suite'), ('person', 'Publish', 'The owner reads it and presses the button'),
                   ('central', 'Update', 'PCs look every 15 minutes and back up first')))
    p.box(40, 296, 920, 88, 'tint', None)
    p.icon('safety', 62, 318, 42)
    p.lines(126, 334, 'If an app’s checks fail or are too slow, the release keeps that app’s last published version. A PC accepts only a package whose SHA-256 fingerprint matches.', 810, 17, 'Medium', 'ink')


@drawing('ai-boundary', 'What the assistant can see',
         'A person asks a question in an app. The app sends it with a short text to Ollama on the same computer. The answer is only text. Cloud models are refused and no record changes.', 440)
def ai_boundary(p):
    heading(p, 'The assistant stays on your computer', 'Optional, and off in every app until you install a model.')
    p.box(30, 116, 742, 286, None, 'accent', 20, 2, '9 7')
    p.text(54, 150, 'Your computer', 17, 'SemiBold', 'accent')
    for x, icon, title, about, color in ((54, 'person', 'You ask', 'A question, and sometimes a short text', 'overview'), (298, 'browser', 'The app', 'Ask AI adds facts from the record. Ask Qwen adds none', 'order'), (542, 'chip', 'Ollama', 'A local model writes an answer', 'plant')):
        p.box(x, 168, 206, 146)
        p.badge(icon, x + 16, 184, 40, color)
        p.text(x + 70, 211, title, 19, 'SemiBold')
        p.lines(x + 16, 250, about, 180, 16)
    p.arrow((260, 218), (296, 218))
    p.arrow((504, 218), (540, 218))
    p.arrow((645, 314), (645, 356), (157, 356), (157, 316))
    p.box(262, 336, 278, 40, 'tint', None, 20)
    p.text(401, 362, 'Text only. No record changes.', 17, 'SemiBold', 'ink', 'middle')
    p.box(800, 168, 160, 136, 'card', 'line', 14, 1.5, '6 5')
    p.icon('cloud', 856, 186, 46, 'soft')
    p.lines(880, 262, 'Models in the cloud are refused', 136, 16, 'Medium', 'soft', 'middle')
    p.body.append(f'<path d="M776 218h20M779 208l14 20M793 208l-14 20" stroke="{p.color("plant")}" stroke-width="2.6" fill="none" stroke-linecap="round"/>')


@drawing('timeline', 'How the suite was built, December 21 to 29, 2026',
         'Nine days with their commit counts and milestones, from the first planner to the build now waiting to be published.', 1010)
def timeline(p):
    heading(p, 'From one planner to a suite in nine days', f'Bars show commits on the main branch each day, {FACT["commits"]:,} in all. Days are in Chicago time.')
    most = max(d['commits'] for d in FACT['days'])
    p.box(135, 140, 3, 830, 'line', None, 1)
    for i, day in enumerate(FACT['days']):
        y = 122 + i * 97
        p.dot(136.5, y + 30, 9, 'accent')
        p.text(112, y + 37, day['label'], 19, 'Bold', 'ink', 'end')
        p.text(168, y + 25, day['title'], 19, 'SemiBold')
        p.lines(168, y + 50, day['about'], 520, 16)
        size = max(4, day['commits'] / most * 180)
        p.box(720, y + 17, size, 20, 'accent', None, 4)
        p.text(720 + size + 10, y + 33, str(day['commits']), 17, 'SemiBold')


def bars(p, rows, y, left, scale, step=38, unit=''):
    most = max(v for _, v in rows)
    for i, (label, value) in enumerate(rows):
        at = y + i * step
        size = max(3, value / most * scale)
        p.text(left - 14, at + 17, label, 17, 'Regular', 'ink', 'end')
        p.box(left, at + 2, size, 20, 'accent', None, 4)
        p.text(left + size + 10, at + 18, f'{value:,}{unit}', 17, 'SemiBold')
    p.box(left - 1, y - 6, 1.5, len(rows) * step + 2, 'line', None, 0)


@drawing('tests-chart', 'Automated tests in each app',
         'Horizontal bars with the number of tests each app’s own suite ran on December 29, 2026. The same numbers are in a table below the picture.', 742)
def tests_chart(p):
    total = sum(t['ran'] for t in FACT['tests'])
    skipped = sum(t['skipped'] for t in FACT['tests'])
    heading(p, f'{total:,} automated tests ran, and none failed', f'{total - skipped:,} passed and {skipped} were skipped, on Linux. Browser and Windows checks run on top of these.')
    bars(p, sorted(((t['app'], t['ran']) for t in FACT['tests']), key=lambda r: -r[1]), 130, 250, 620)


@drawing('code-chart', 'Size of each app',
         'Horizontal bars with lines of program code in each app, without tests, guides and pictures. The same numbers are in a table below the picture.', 742)
def code_chart(p):
    heading(p, 'Where the code is', 'Lines of program code in thousands, without tests, guides or pictures.')
    bars(p, sorted(((t['app'], round(t['lines'] / 1000, 1)) for t in FACT['code']), key=lambda r: -r[1]), 130, 250, 620, unit='k')


HEADERS = (
    ('launcher', 'B.A.R.T.A launcher', 'One page that opens every app', 'order'), ('sales', 'Sales', 'Quotes and customer orders', 'order'),
    ('desk', 'Production Demand Desk', 'What to build, and when', 'order'), ('purchasing', 'Purchasing Manager', 'Requests, approvals and purchase orders', 'order'),
    ('shipping', 'Shipping & Receiving', 'What arrived and what went out', 'order'), ('accounting', 'Accounting', 'Invoices, bills and the books', 'order'),
    ('support', 'Product Support', 'Warranties, known issues and customer questions', 'order'), ('workflow', 'Workflow', 'One to-do list for the whole team', 'overview'),
    ('operations', 'Operations', 'Orders, deliveries and bills that don’t match', 'overview'), ('maintenance', 'Maintenance', 'Machines, repairs and spare parts', 'plant'),
    ('safety', 'Compliance & Safety', 'Incidents, inspections and injuries', 'plant'), ('training', 'Continuing Education & Training', 'Who is qualified, and until when', 'plant'),
    ('payroll', 'Payroll', 'Hours, pay and payroll taxes', 'plant'), ('portal', 'Employee Portal', 'The page your crew opens first', 'plant'),
    ('central', 'Central Storage Backup', 'Install, update, back up and recover', 'overview'), ('helpdesk', 'IT Helpdesk', 'Tickets for computers and accounts', 'order'),
    ('marketing', 'Marketing & Advertising', 'Campaigns, spending and leads', 'order'),
)


def header(name, title, about, color):
    p = Picture(f'app-{name}', title, about, 150, {**LIGHT, 'page': None})
    p.body.append('<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#082e2b"/><stop offset="1" stop-color="#155245"/></linearGradient>'
                  '<clipPath id="c"><rect width="1000" height="150" rx="18"/></clipPath><g clip-path="url(#c)"><rect width="1000" height="150" fill="url(#g)"/>'
                  + ''.join(f'<circle cx="930" cy="75" r="{r}" fill="none" stroke="#cdf58b" stroke-opacity=".16" stroke-width="2"/>' for r in range(26, 220, 24)) + '</g>')
    p.badge(name, 40, 39, 72, color)
    p.text(140, 72, title, 32, 'Bold', '#ffffff')
    p.text(140, 107, about, 20, 'Regular', '#cdf58b')
    p.save()


if __name__ == '__main__':
    for name, title, about, height, draw in drawings:
        for theme in (LIGHT, DARK):
            picture = Picture(f'{name}-{theme["name"]}', title, about, height, theme)
            draw(picture)
            picture.save()
    for row in HEADERS:
        header(*row)
    print('Drew', len(drawings), 'pictures in two themes and', len(HEADERS), 'app headers in', OUT)
