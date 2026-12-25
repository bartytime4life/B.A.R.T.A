"""Build the Windows release from this repository, and prepare it as a draft on GitHub when asked to.

    python release/publish.py                build dist/ and check it, publish nothing
    python release/publish.py --publish      on GitHub Actions only, make a draft if a tested app changed
    python release/publish.py --publish --again      the same, even if nothing changed

A draft reaches no PC. Someone who can edit this repository has to publish it on GitHub first.

It uses the packaging code of Central Storage Backup in apps/. Two things differ from the release job there. An
app's version is the commit on main that last changed its folder, and the setup script and updater inside the
package look for releases in this repository.
"""
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'apps/Business-Central-storage-Backup/suite'))
import build as packaging
import demo_kit
from updater import FRONT_DOOR, OWNER, REPOS

APPS = tuple(REPOS)
PARTS = APPS + (FRONT_DOOR,)  # The page that opens every app is released with them.
CENTRAL = APPS[0]
PROJECT = OWNER + '/B.A.R.T.A'
DIST = ROOT / 'dist'
SETUP = 'BusinessSuiteSetup.ps1'
PACKAGE = 'BusinessSuiteUpdate.zip'
FILES = {SETUP, PACKAGE, demo_kit.NAME, 'SHA256SUMS.txt', 'versions.json'}
# These must have passed with the app exactly as it is released. A name after the first may be missing, because
# it doesn't run for every change, but it must not have failed.
CHECKS = {
    CENTRAL: ('central-checks.yml',), 'Operations': ('operations-test.yml',), 'Sales': ('sales-checks.yml',),
    'Purchasing Manager': ('purchasing-ci.yml',), 'Accounting': ('ledger-tests.yml', 'ledger-windows.yml'),
    'Shipping & Receiving': ('shipping-ci.yml',), 'Workflow': ('workflow-checks.yml',),
    'Production-demand-desk': ('desk-ci.yml',), 'Compliance & Safety': ('safety-check.yml',),
    'Continuing Education & Training': ('training-checks.yml',), 'Maintenance': ('maintenance-checks.yml',),
    'Payroll': ('payroll-checks.yml',), 'Employee Portal': ('portal-checks.yml',),
    'Product Support': ('support-checks.yml',),
    FRONT_DOOR: ('front-door-checks.yml',),
}
# The address of the releases, as written in the old repository and as it has to be here.
ADDRESS = {
    'updater.py': ("PROJECT = OWNER + '/' + REPOS[CENTRAL]", "PROJECT = OWNER + '/B.A.R.T.A'"),
    SETUP: ("$project = 'bartytime4life/Business-Central-storage-Backup'", "$project = 'bartytime4life/B.A.R.T.A'"),
}
PUBLISHER = 'github-actions[bot]'  # PCs refuse a release by anyone else.
WAIT = 20 * 60
POLL = 60


def output(*args):
    return subprocess.check_output(args, encoding='utf8', cwd=ROOT).strip()


def folder(app):
    return 'front-door' if app == FRONT_DOOR else 'apps/' + REPOS[app]


def tree(app, commit):
    """Identify an app's exact content in one commit, or None if the commit or folder isn't here."""
    found = subprocess.run(['git', 'rev-parse', '--verify', '--quiet', f'{commit}:{folder(app)}'],
                           cwd=ROOT, capture_output=True, text=True)
    return found.stdout.strip() or None


def revisions():
    return {app: output('git', 'log', '-1', '--first-parent', '--format=%H', '--', folder(app)) for app in PARTS}


def pointed_here(name, data):
    if name not in ADDRESS:
        return data
    old, new = (text.encode() for text in ADDRESS[name])
    if data.count(new) == 1 and old not in data:
        return data  # Central itself already points here.
    if data.count(old) != 1:
        raise ValueError(f'{name} no longer names its repository as expected')
    return data.replace(old, new)


def runs(workflow):
    path = f'repos/{PROJECT}/actions/workflows/{workflow}/runs?branch=main&per_page=50'
    return json.loads(output('gh', 'api', path))['workflow_runs']


def verdict(app):
    """Return passed, pending or failed for the newest run of each check on this exact content."""
    current = tree(app, 'HEAD')
    results = []
    for number, workflow in enumerate(CHECKS[app]):
        # A pull request run tests a merge result, so it does not count for main.
        same = [run for run in runs(workflow) if run['head_branch'] == 'main' and
                run['event'] in ('push', 'workflow_dispatch') and tree(app, run['head_sha']) == current]
        if not same:
            results.append('passed' if number else 'pending')
            continue
        run = max(same, key=lambda run: run['id'])
        accepted = ('neutral', 'skipped', 'success') if number else ('success',)
        if run['status'] != 'completed':
            results.append('pending')
        else:
            results.append('passed' if run['conclusion'] in accepted else 'failed')
    return next((word for word in ('failed', 'pending') if word in results), 'passed')


def tested(published):
    """Use each app's newest version once its checks pass. Until then, keep the published one."""
    versions = revisions()
    # The same content under another commit is not a new version.
    for app in PARTS:
        if app in published and tree(app, published[app]) == tree(app, 'HEAD'):
            versions[app] = published[app]
    waiting = [app for app in PARTS if versions[app] != published.get(app)]
    results = {}
    deadline = time.monotonic() + WAIT
    while True:
        results.update((app, verdict(app)) for app in waiting)
        waiting = [app for app in waiting if results[app] == 'pending']
        if not waiting or time.monotonic() >= deadline:
            break
        print('Waiting for checks:', ', '.join(waiting), flush=True)
        time.sleep(POLL)
    for app, result in results.items():
        if result == 'passed':
            continue
        reason = 'failed' if result == 'failed' else 'have not finished'
        # The packaging code and the updater belong to Central, so nothing goes out without its checks.
        if app == CENTRAL or app not in published:
            raise SystemExit(f'Nothing published. Checks {reason} for {app} at {versions[app][:10]}.')
        print(f'::warning title={app} held back::Checks {reason} for {versions[app][:10]}. '
              'PCs keep the published version.')
        versions[app] = published[app]
    return versions


def contents(app, version):
    """Yield the files of one app, with the same rules as release() in Central's build.py."""
    archive = subprocess.check_output(['git', 'archive', '--format=zip', f'{version}:{folder(app)}'], cwd=ROOT)
    with ZipFile(io.BytesIO(archive)) as files:
        for file in files.infolist():
            if file.is_dir() or file.filename.startswith(('suite/', '.github/')):
                continue
            path = Path(file.filename)
            if (path.is_absolute() or '..' in path.parts or
                    path.suffix.lower() in {'.db', '.sqlite', '.sqlite3', '.pem', '.key', '.exe', '.log'} or
                    path.name in {'.env', 'apps.json', 'cloud.json', 'status.json'} or
                    (path.suffix.lower() == '.zip' and file.filename != 'CentralStorage.zip')):
                raise ValueError(f'Review unexpected release file {app}/{path}')
            yield f'{app}/{file.filename}', files.read(file)


def package(target, versions, transform=lambda name, data: data):
    def release(source, found):
        app = CENTRAL if source == packaging.BASE else source.name
        found[app] = versions[app]
        print(app, versions[app])
        return contents(app, versions[app])

    original = packaging.release
    packaging.release = release
    try:
        door = [(name.removeprefix(FRONT_DOOR + '/'), data) for name, data in contents(FRONT_DOOR, versions[FRONT_DOOR])]
        packaging.build(target, lambda name, data: transform(name, pointed_here(name, data)), door)
    finally:
        packaging.release = original


def assemble(versions):
    """Write everything a release holds to dist/ and return the files."""
    shutil.rmtree(DIST, ignore_errors=True)
    DIST.mkdir()
    update, setup, kit = DIST / PACKAGE, DIST / SETUP, DIST / demo_kit.NAME
    package(update, versions)
    setup.write_bytes(pointed_here(SETUP, (packaging.HERE / SETUP).read_bytes()))
    # The kit reads docs/ from whatever it is given, so give it each app's own tree.
    demo_kit.build_kit(kit, {app: tree(app, versions[app]) for app in APPS}, dict.fromkeys(APPS, ROOT))
    if os.name == 'nt':
        # With CI set, the script stops after it has unpacked the package and started its installer.
        check = subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File', setup,
                                '-Package', update, '-Quiet'], capture_output=True, timeout=120,
                               env=dict(os.environ, CI='true'))
        if check.returncode != 1 or b'Backup setup is disabled' not in check.stderr:
            raise RuntimeError(f'Installer preflight failed: {check.stderr!r}')
    manifest = DIST / 'versions.json'
    manifest.write_text(json.dumps(versions, indent=2) + '\n', encoding='utf8')
    sums = DIST / 'SHA256SUMS.txt'
    sums.write_text(''.join(f'{hashlib.sha256(file.read_bytes()).hexdigest()}  {file.name}\n'
                            for file in (setup, manifest, update, kit)), encoding='ascii')
    return [setup, sums, manifest, update, kit]


def marker(versions):
    key = hashlib.sha256(json.dumps(versions, sort_keys=True).encode()).hexdigest()
    return f'<!-- suite-revisions {key} -->'


def discard(drafts):
    """Delete drafts, unless one was published in the meantime."""
    for draft in drafts:
        path = f"repos/{PROJECT}/releases/{draft['id']}"
        if json.loads(output('gh', 'api', path))['draft']:
            subprocess.run(['gh', 'api', '-X', 'DELETE', path], check=True, cwd=ROOT)
            print('Removed an outdated draft:', draft['tag_name'])


def ready(tag):
    print(f'::notice title=Waiting for approval::{tag} is ready. PCs get it after you publish the draft at '
          f'https://github.com/{PROJECT}/releases')


def notes(versions, tag, published={}):
    kit = f'https://github.com/{PROJECT}/releases/download/{tag}/{demo_kit.NAME}'
    included = ''.join(f'- {app} [{version[:10]}](https://github.com/{PROJECT}/tree/{version}/{folder(app)})\n'
                       for app, version in versions.items())
    changed = ''.join(f'- [{app}](https://github.com/{PROJECT}/commits/{version}/{folder(app)})\n'
                      for app, version in versions.items() if published.get(app) != version)
    changed = f'### New or changed since the last release\n\n{changed}\n' if published and changed else ''
    return (f'**[Download the customer demo kit (ZIP)]({kit})**. Extract the ZIP and open **Start here.html** for '
            f'{len(demo_kit.SOURCES)} offline demos, screenshots and printable briefs. No installation required.\n\n'
            f'To install, download **{SETUP}** below, right-click it and choose **Run with PowerShell**. It downloads '
            'this release and anything missing, so stay online. The script is unsigned. Then open **Start > Business '
            f'Suite**. PCs that already have the suite update on their own. {PACKAGE} is what the script and the '
            f'updater download.\n\n{changed}### Included versions\n\n{included}\n{marker(versions)}\n')


def publish(again=False):
    if os.environ.get('GITHUB_REPOSITORY') != PROJECT or os.environ.get('GITHUB_REF') != 'refs/heads/main':
        raise SystemExit("Publish only from this repository's main branch on GitHub Actions.")
    if os.environ.get('SUITE_RELEASES') != 'on':
        raise SystemExit('Releases from this repository are off. See docs/switch-over.md.')
    head = output('git', 'rev-parse', 'HEAD')
    pages = json.loads(output('gh', 'api', '--paginate', '--slurp', f'repos/{PROJECT}/releases?per_page=100'))
    releases = [release for page in pages for release in page]
    drafts = [release for release in releases if release['draft'] and release['author']['login'] == PUBLISHER and
              release['tag_name'].startswith('suite-')]
    latest, published = None, {}
    if any(not release['draft'] for release in releases):  # Without a published release there is no latest one.
        latest = json.loads(output('gh', 'api', f'repos/{PROJECT}/releases/latest'))
        if latest['author']['login'] != PUBLISHER:
            raise SystemExit(f"PCs refuse {latest['tag_name']}, because {PUBLISHER} did not make it. "
                             'Edit the release before it and choose Set as the latest release.')
        published = json.loads(output('gh', 'release', 'download', latest['tag_name'], '--repo', PROJECT,
                                      '--pattern', 'versions.json', '--output', '-'))
    versions = tested(published)
    current = [draft for draft in drafts if marker(versions) in (draft['body'] or '') and
               FILES <= {a['name'] for a in draft['assets'] if a['state'] == 'uploaded'}]
    outdated = [draft for draft in drafts if draft not in current]
    if current and not again:  # Also after --again, when the same versions are published already.
        discard(outdated)
        ready(current[0]['tag_name'])
        return
    if latest and not again and marker(versions) in (latest['body'] or ''):
        discard(outdated)
        print('All versions are already published.', latest['html_url'])
        return
    files = assemble(versions)
    if output('git', 'ls-remote', '--exit-code', 'origin', 'refs/heads/main').split()[0] != head:
        print('A newer push replaced this run.')
        return
    number = os.environ['GITHUB_RUN_NUMBER']
    # The updater checks that the tag ends with the start of this hash.
    short = hashlib.sha256(json.dumps(packaging.legacy_versions(versions), sort_keys=True).encode()).hexdigest()[:10]
    tag = f"suite-{number}-{os.environ['GITHUB_RUN_ATTEMPT']}-{short}"
    text = DIST / 'notes.md'
    text.write_text(notes(versions, tag, published), encoding='utf8')
    subprocess.run(['gh', 'release', 'create', tag, *files, '--repo', PROJECT, '--target', head, '--draft',
                    '--title', f'Business Suite for Windows · Build {number}', '--notes-file', text],
                   check=True, cwd=ROOT)
    # With --again this includes a draft of the same versions. PCs refuse one made before the last they installed.
    discard(drafts)
    ready(tag)


if __name__ == '__main__':
    if sys.argv[1:] in (['--publish'], ['--publish', '--again']):
        publish('--again' in sys.argv)
    elif sys.argv[1:]:
        raise SystemExit(__doc__)
    else:
        assemble(revisions())
        print('Built in', DIST, 'and not published.')
