"""Per-user updater. Only previously shipped, unchanged program files may be replaced."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
from ssl import SSLCertVerificationError
from urllib.error import URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile

REPOS = {
    'Central-storage-backup': 'Business-Central-storage-Backup',
    'Operations': 'Operations', 'Sales': 'Sales', 'Purchasing Manager': 'purchasing-manager',
    'Accounting': 'Accounting', 'Shipping & Receiving': 'bartytime4life-Shipping---Receiving',
    'Workflow': 'Workflow', 'Production-demand-desk': 'production-demand-desk',
    'Compliance & Safety': 'compliance-safety', 'Continuing Education & Training': 'Continuing-Education-Training',
    'Maintenance': 'Maintenance', 'Payroll': 'Payroll', 'Employee Portal': 'Employee-portal',
    'Product Support': 'product-line-customer-support-',
}
# Each shipped updater requires an exact manifest before it can replace itself.
ORIGINAL = tuple(REPOS)[:8]
SAFETY = ORIGINAL + ('Compliance & Safety',)
TRAINING = SAFETY + ('Continuing Education & Training',)
MAINTENANCE = TRAINING + ('Maintenance',)
PAYROLL = MAINTENANCE + ('Payroll',)
PORTAL = PAYROLL + ('Employee Portal',)
# One page that opens every app. Only packages built in the B.A.R.T.A repository have it. It keeps no records.
FRONT_DOOR = 'B.A.R.T.A'
CENTRAL = 'Central-storage-backup'
OWNER = 'bartytime4life'
PROJECT = OWNER + '/' + REPOS[CENTRAL]
ASSET = 'BusinessSuiteUpdate.zip'
HERE = Path(__file__).resolve().parent


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read(path, default=None):
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else default


def atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        stage = Path(tmp.name)
        tmp.write(data)
        tmp.flush()
        os.fsync(tmp.fileno())
    try:
        stage.replace(path)
    finally:
        stage.unlink(missing_ok=True)


def save(path, value):
    atomic(path, json.dumps(value, sort_keys=True).encode())


def protected(name):
    parts = name.lower().split('/')
    return (any(p in {'data', 'backups', 'exports', 'reports', '.venv', 'node_modules', 'settings',
                      'uploads', 'logs', 'snapshots', 'storage'} or p.startswith('.env') for p in parts)
            or parts[-1] in {'site.json', 'cloud.json', 'apps.json', 'status.json', 'monitor-config.json',
                             'settings.json', 'config.json', 'connections.json', 'desk.key'}
            or re.search(r'\.(?:sqlite3?|db)(?:-.*)?$|\.(?:env|log|pem|key|conf|ini|cfg|qbo|qfx|ofx|xlsx)$', parts[-1])
            or (parts[0] == 'feeds' and len(parts) > 1 and parts[1] not in {'templates', 'readme.md'}))


def target(root, name):
    path = root
    for part in name.split('/'):
        require(part not in ('', '.', '..') and part.lower() != '.git' and not os.path.isreserved(part)
                and not any(c in part for c in '\\:') and part.rstrip(' .') == part, 'Invalid update path')
        path = path / part
        require(not path.is_symlink() and not path.is_junction(), f'Linked path: {path}')
    return path


def signature(path):
    return digest(path.read_bytes()) if path.exists() else None


def files(archive, app):
    result = {}
    seen = set()
    for entry in archive.infolist():
        if entry.filename.startswith(app + '/') and not entry.is_dir():
            name = entry.filename[len(app)+1:]
            require(name.casefold() not in seen, 'Duplicate filename')
            seen.add(name.casefold())
            if not protected(name):
                result[name] = archive.read(entry)
    marker = {CENTRAL: 'live.py', 'Accounting': 'src/app.py',
              'Production-demand-desk': 'server.cjs'}.get(app, 'server.mjs')
    setup = 'Launch.cmd' if app == FRONT_DOOR else 'Install.cmd'
    require(marker in result and setup in result, f'Incomplete package for {app}')
    return result


def front_door_version(data):
    # It isn't in the manifests, which older updaters compare exactly. Its content identifies it.
    return digest(json.dumps({name: digest(content) for name, content in data.items()}, sort_keys=True).encode())[:40]


def enroll(directory, paths, source):
    require(set(paths) - {FRONT_DOOR} == set(REPOS), 'Incomplete app list')
    state = read(directory / 'installed.json', {'apps': {}, 'release': 0})
    legacy = read(source / 'legacy.json')
    versions = read(source / 'suite-versions-v6.json')  # versions.json lists only the original apps.
    if FRONT_DOOR in paths:
        folder = source / FRONT_DOOR
        versions[FRONT_DOOR] = front_door_version({
            path.relative_to(folder).as_posix(): path.read_bytes() for path in folder.rglob('*')
            if path.is_file() and not protected(path.relative_to(folder).as_posix())})
    state.pop('complete', None)
    for app, folder in paths.items():
        root = Path(folder).resolve(strict=True)
        if state['apps'].get(app, {}).get('root') == str(root):
            continue
        known = {}
        current = True
        if not (root / '.git').exists():
            for path in (source / app).rglob('*'):
                name = path.relative_to(source / app).as_posix()
                if not path.is_file() or protected(name):
                    continue
                actual = signature(target(root, name))
                expected = signature(path)
                if actual != expected:
                    current = False
                if actual and actual in (expected, legacy.get(app + '/' + name)):
                    known[name] = actual
        else:
            current = False
        state['apps'][app] = dict(root=str(root), files=known, version=versions[app] if current else None)
    save(directory / 'installed.json', state)
    atomic(directory / 'updater.py', (source / 'updater.py').read_bytes())
    if not (directory / 'status.txt').exists():
        atomic(directory / 'status.txt', b'Waiting for first update check.')


def plan(root, old, new):
    operations = []
    for name in sorted(set(old) | set(new)):
        if protected(name):
            continue
        path = target(root, name)
        before = signature(path)
        after = digest(new[name]) if name in new else None
        if before == after:
            continue
        require(before == old.get(name), f'Local edit or file conflict: {path}')
        operations.append((name, before, after))
    return operations


def recover(directory):
    pending = directory / 'pending.json'
    transaction = read(pending)
    if not transaction:
        return
    root = Path(transaction['root'])
    for name, before, after in reversed(transaction['changes']):
        path = target(root, name)
        actual = signature(path)
        if actual == before:
            continue
        require(actual == after, f'File edited during recovery: {path}')
        if before is None:
            path.unlink()
        else:
            original = (directory / 'rollback' / before).read_bytes()
            require(digest(original) == before, 'Damaged rollback file')
            atomic(path, original)
    pending.unlink()


def replace(directory, root, changes, data, verify):
    for name, before, after in changes:
        if before:
            original = target(root, name).read_bytes()
            require(digest(original) == before, f'Changed during update: {name}')
            atomic(directory / 'rollback' / before, original)
    pending = directory / 'pending.json'
    save(pending, dict(root=str(root), changes=changes))
    try:
        for name, before, after in changes:
            path = target(root, name)
            require(signature(path) == before, f'Changed during update: {path}')
            if after is None:
                path.unlink()
            else:
                atomic(path, data[name])
            require(signature(path) == after, f'Update verification failed: {path}')
        verify()
        pending.unlink()
    except Exception:
        recover(directory)
        raise


def run(args, root, timeout=300):
    result = subprocess.run(args, cwd=root, timeout=timeout, capture_output=True, text=True, errors='replace',
                            env=dict(os.environ, GIT_TERMINAL_PROMPT='0'), creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    require(result.returncode == 0, f'{Path(args[0]).name} failed in {root}: {result.stderr[-400:]}')
    return result.stdout.strip()


def git_plan(app, root, revision):
    require(app in REPOS, 'Git checkout preserved')
    def git(*args):
        return run(['git', *args], root)
    url = 'https://github.com/' + OWNER + '/' + REPOS[app]
    require(git('remote', 'get-url', 'origin').removesuffix('.git').lower() == url.lower(), 'Unexpected Git origin')
    require(git('branch', '--show-current') == 'main', 'Development branch preserved')
    head = git('rev-parse', 'HEAD')
    if head == revision:
        return None
    require(not git('status', '--porcelain', '--untracked-files=no'), 'Local edits preserved')
    git('fetch', '--no-tags', url + '.git', 'main')
    # A release can be older than main while newer commits wait for their tests.
    require(git('merge-base', revision, 'FETCH_HEAD') == revision, 'Release is not on main')
    common = git('merge-base', head, revision)
    if common == revision:
        return None
    require(common == head, 'Divergent commits preserved')
    paths = git('diff', '--no-renames', '--name-only', '-z', head, revision).strip('\0').split('\0')
    for name in filter(None, paths):
        require(not protected(name), f'Protected file in Git changes: {name}')
        path = target(root, name)
        if path.exists():
            git('ls-files', '--error-unmatch', '--', name)

    def advance():
        require(git('branch', '--show-current') == 'main' and git('rev-parse', 'HEAD') == head and
                not git('status', '--porcelain', '--untracked-files=no'), 'Checkout changed during backup')
        git('merge', '--ff-only', '--no-overwrite-ignore', revision)
    return advance


def download(url, limit):
    request = Request(url, headers={'User-Agent': 'BusinessSuiteUpdater/1'})
    try:
        response = urlopen(request, timeout=60)
    except URLError as error:
        # Python may lack an issuer on a fresh Windows installation. The
        # system curl uses Windows chain validation, including on redirects.
        reason = error.reason
        if (sys.platform != 'win32' or not isinstance(reason, SSLCertVerificationError)
                or getattr(reason, 'verify_code', None) not in (2, 20, 21)
                or request.type != 'https' or request.host not in ('api.github.com', 'github.com')):
            raise
        curl = Path(os.environ['SystemRoot']) / 'System32' / 'curl.exe'
        if not curl.is_file():
            raise
        with tempfile.TemporaryDirectory() as temp:
            dest = Path(temp) / 'release.bin'
            run([str(curl), '-q', '--silent', '--fail', '--location', '--proto', '=https',
                 '--max-time', '60', '--max-filesize', str(limit), '--output', str(dest), url],
                HERE, 65)
            with dest.open('rb') as stream:
                data = stream.read(limit + 1)
    else:
        with response:
            require(response.url.startswith('https://'), 'Insecure update redirect')
            data = response.read(limit + 1)
    require(len(data) <= limit, 'Update exceeds size limit')
    return data


def latest():
    release = json.loads(download(f'https://api.github.com/repos/{PROJECT}/releases/latest', 1024 * 1024))
    tag = release['tag_name']
    require(re.fullmatch(r'suite-\d+-\d+-[a-f0-9]{10}', tag) and not release['draft']
            and not release['prerelease'] and release['author']['login'] == 'github-actions[bot]',
            'Unexpected release publisher or tag')
    asset, = [a for a in release['assets'] if a['name'] == ASSET and a['state'] == 'uploaded']
    url = f'https://github.com/{PROJECT}/releases/download/{tag}/{ASSET}'
    require(asset['browser_download_url'] == url and re.fullmatch(r'sha256:[0-9a-f]{64}', asset['digest']),
            'Missing GitHub release digest')
    return release['id'], tag, url, asset['digest'][7:]


def update(directory, state, archive, tag, backup):
    bootstrap = json.loads(archive.read('versions.json'))
    safety = json.loads(archive.read('suite-versions.json'))
    training = json.loads(archive.read('suite-versions-v2.json'))
    maintenance = json.loads(archive.read('suite-versions-v3.json'))
    payroll = json.loads(archive.read('suite-versions-v4.json'))
    portal = json.loads(archive.read('suite-versions-v5.json'))
    versions = json.loads(archive.read('suite-versions-v6.json'))
    require(set(versions) == set(REPOS), 'Incomplete release manifest')
    require(bootstrap == {app: versions[app] for app in ORIGINAL} and
            safety == {app: versions[app] for app in SAFETY} and
            training == {app: versions[app] for app in TRAINING} and
            maintenance == {app: versions[app] for app in MAINTENANCE} and
            payroll == {app: versions[app] for app in PAYROLL} and
            portal == {app: versions[app] for app in PORTAL}, 'Inconsistent bootstrap manifest')
    require(all(re.fullmatch('[a-f0-9]{40}', v) for v in versions.values())
            and digest(json.dumps(bootstrap, sort_keys=True).encode())[:10] == tag.split('-')[-1],
            'Release versions do not match the tag')
    require(sum(item.file_size for item in archive.infolist()) < 250_000_000, 'Oversized update')
    if any(name.startswith(FRONT_DOOR + '/') for name in archive.namelist()):
        versions[FRONT_DOOR] = front_door_version(files(archive, FRONT_DOOR))
    messages = []
    backed_up = False
    backup_failed = False
    failed = False
    def before_change():
        nonlocal backed_up, backup_failed
        if not backed_up:
            try:
                backup()
            except Exception:
                backup_failed = True
                raise
            backed_up = True
    for app in (*REPOS, FRONT_DOOR):
        if app not in versions:
            continue
        if app not in ORIGINAL and app not in state['apps']:
            messages.append(f'{app}: run the latest installer once to add this app.')
            continue
        entry = state['apps'][app]
        root = Path(entry['root'])
        try:
            require(root.is_dir() and root.resolve() == root, f'Installation moved: {root}')
            revision = versions[app]
            if entry.get('version') == revision and state.get('checked', {}).get(app) == revision:
                messages.append(f'{app}: current {revision[:10]}')
                continue
            data = files(archive, app)
            checkout = (root / '.git').exists()
            if checkout:
                changes = git_plan(app, root, revision)
            else:
                changes = plan(root, entry['files'], data)
            if changes:
                before_change()
            def verify():
                if app == 'Accounting':
                    run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned',
                         '-File', str(root / 'Ensure-Dependencies.ps1')], root, 600)
            if changes:
                if checkout:
                    changes()
                    verify()
                else:
                    replace(directory, root, changes, data, verify)
            elif checkout and entry.get('version') != revision:
                verify()
            entry['version'] = revision
            state.setdefault('checked', {})[app] = revision
            if not checkout:
                entry['files'] = {n: digest(b) for n, b in data.items()}
            save(directory / 'installed.json', state)
            messages.append(f'{app}: {"updated" if changes else "current"} {revision[:10]}')
        except Exception as error:
            failed = True
            messages.append(f'{app}: deferred - {error}')
            if backup_failed:
                messages.append('No changes made because backup did not complete.')
                return messages, True
            if (directory / 'pending.json').exists():
                break
    if not (directory / 'pending.json').exists():
        for name, path in [('Open-Desk.ps1', directory.parent / 'Open-Desk.ps1'),
                           ('Connect-Apps.ps1', directory.parent / 'Connect-Apps.ps1'),
                           ('updater.py', directory / 'updater.py')]:
            content = archive.read(name)
            if name.endswith('.py'):
                compile(content, name, 'exec')
            if signature(path) != digest(content):
                before_change()
                atomic(path, content)
    return messages, failed


def check(directory):
    recover(directory)
    state = read(directory / 'installed.json')
    release, tag, url, expected = latest()
    require(release >= state['release'], 'Refusing older release')
    if state.get('complete') == release:
        return [f'All enrolled apps current on {tag}.'], False
    package = directory / ASSET
    if signature(package) != expected:
        raw = download(url, 64_000_000)
        require(digest(raw) == expected, 'Update checksum mismatch')
        atomic(package, raw)
    raw = package.read_bytes()
    require(digest(raw) == expected, 'Cached update checksum mismatch')
    state['release'] = release
    save(directory / 'installed.json', state)
    central = Path(state['apps'][CENTRAL]['root'])
    python = Path(sys.executable).with_name('python.exe')
    def backup():
        run([python, '-E', '-s', str(central / 'live.py'), 'run'], central, 3600)
    with ZipFile(io.BytesIO(raw)) as archive:
        lines, failed = update(directory, state, archive, tag, backup)
    if not failed:
        state['complete'] = release
        save(directory / 'installed.json', state)
    return [tag, *lines], failed


def main():
    import msvcrt
    enrolling = sys.argv[1:2] == ['--enroll']
    directory = Path(sys.argv[2]) if enrolling else HERE
    with (directory / 'update.lock').open('a+b') as lock:
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        if enrolling:
            recover(directory)
            enroll(directory, read(Path(sys.argv[3])), HERE)
            return 0
        try:
            lines, failed = check(directory)
        except Exception as error:
            lines, failed = [f'Update deferred: {error}'], True
        atomic(directory / 'status.txt', ('\n'.join([time.ctime(), *lines]) + '\n').encode('utf8'))
        # Keep checking while the panel is closed, including on unchanged releases.
        try:
            central = Path(read(directory / 'installed.json')['apps'][CENTRAL]['root'])
            script = central / 'draft_verify.py'
            if script.is_file() and not (directory / 'pending.json').exists():
                run([sys.executable, '-E', '-s', str(script), '--if-due'], central, 110)
        except (OSError, ValueError, RuntimeError, KeyError, subprocess.SubprocessError):
            pass  # Never turn a Drive outage into an application update failure.
        return int(failed)


if __name__ == '__main__':
    sys.exit(main())
