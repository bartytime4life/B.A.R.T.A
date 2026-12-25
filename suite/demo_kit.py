"""Assemble the offline customer kit from the release's pinned Git objects."""
from pathlib import Path
import re
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

NAME = 'BusinessSuiteDemoKit.zip'
LAUNCHER = 'Start here.html'
# App folder, kit folder, interactive example, brief, screenshot (relative to docs).
SOURCES = (
    ('Sales', 'sales', 'order-review.html', 'sales-brief.pdf', 'images/order-detail.png'),
    ('Production-demand-desk', 'production', 'compare.html', 'buyer-brief.pdf', 'img/overview.png'),
    ('Purchasing Manager', 'purchasing', 'Tour.html', 'brief.pdf', 'images/order.png'),
    ('Shipping & Receiving', 'shipping', 'dock-count.html', 'brief.pdf', 'images/screen-arrival.png'),
    ('Maintenance', 'maintenance', 'demo.html', 'brief.pdf', 'workspace.png'),
    ('Compliance & Safety', 'safety', 'demo.html', 'brief.pdf', 'workspace.png'),
    ('Continuing Education & Training', 'training', 'demo.html', 'brief.pdf', 'workspace.png'),
    ('Workflow', 'workflow', 'late-delivery.html', 'workflow-brief.pdf', 'screens/my-work.webp'),
    ('Operations', 'operations', 'bill-review.html', 'Operations-brief.pdf', 'assets/screen-finding.png'),
    ('Accounting', 'ledger', 'payment.html', 'ledger-overview.pdf', 'images/app/home.webp'),
    ('Payroll', 'payroll', 'demo.html', 'brief.pdf', 'workspace.png'),
    ('Employee Portal', 'portal', 'demo.html', 'brief.pdf', 'images/home.png'),
    ('Central-storage-backup', 'central', 'demo.html', 'customer-brief.pdf', 'images/backups.png'),
)
NO_DEMO = {'Product Support'}  # It has its own sample, but no brief for customers yet.


def build_kit(destination, commits, folders):
    if set(commits) - NO_DEMO != {row[0] for row in SOURCES}:
        raise ValueError('Review the demo kit when suite membership changes')
    launcher = Path(__file__).with_name('demo-index.html').read_bytes()
    links = set(re.findall(r'(?:href|src)="([^"]+)"', launcher.decode('utf8')))
    with ZipFile(destination, 'w') as archive:
        archive.writestr(ZipInfo(LAUNCHER), launcher, compress_type=ZIP_DEFLATED)
        for app, slug, demo, brief, image in SOURCES:
            for source, target in ((demo, 'demo.html'), (brief, 'brief.pdf'),
                                   (image, 'screen' + Path(image).suffix)):
                # Read blobs only. Never run a companion's build or install scripts.
                data = subprocess.check_output(['git', '-C', str(folders[app]), 'show',
                                                f'{commits[app]}:docs/{source}'])
                if not data:
                    raise ValueError(f'Empty demo asset in {app}: {source}')
                archive.writestr(ZipInfo(f'{slug}/{target}'), data, compress_type=ZIP_DEFLATED)
        if set(archive.namelist()) != links | {LAUNCHER}:
            raise ValueError('Customer demo links do not match the packaged files')
