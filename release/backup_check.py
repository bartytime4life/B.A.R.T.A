"""Windows only, on a GitHub machine that is thrown away: it installs the suite and changes the account's settings.

Installs a package made from this repository, shares Business Suite Data between the apps, opens them all from the
B.A.R.T.A page, enters made-up records, backs up, recovers everything from that backup and looks for the records again.
"""
import publish  # First, because it makes Central's suite folder importable.
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from urllib.request import Request, urlopen
from zipfile import ZipFile

sys.path.insert(0, str(publish.packaging.HERE / 'walkthrough'))
import records

PAGE = 'http://127.0.0.1:4300'
HOME = Path.home()
SHARED = HOME / 'Business Suite Data'  # The apps with folders of their own in here once stopped the backup.
ARCHIVES = HOME / 'Central Storage Backups'
OWN = {'training/training.sqlite', 'safety/safety.sqlite', 'payroll/payroll.sqlite', 'support/support.sqlite',
       'portal/portal.sqlite'}
# With a shared folder, Accounting opens the edition with companies and sign-in, which records.py doesn't know.
APPS = [name for name in records.APPS if name != 'Accounting']


def powershell(*args, **kwargs):
    return subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', *map(str, args)],
                          check=True, timeout=900, **kwargs)


def answer(command):
    return powershell('-Command', command, capture_output=True, text=True).stdout.strip()


def page(path, body=None):
    with urlopen(Request(PAGE + path, body, {'Origin': PAGE}), timeout=90) as reply:
        return json.load(reply)


def open_all():
    page('/api/start/all', b'')
    until = time.monotonic() + 120
    apps = page('/api/status')['apps']
    while any(app['state'] == 'starting' for app in apps) and time.monotonic() < until:
        time.sleep(1)
        apps = page('/api/status')['apps']
    closed = {app['name']: app.get('reason', app['state']) + app.get('output', '') for app in apps if app['state'] != 'running'}
    assert not closed, closed
    print(len(apps), 'apps are open')


def use(action):
    for name in APPS:
        add, read = records.APPS[name]
        if action == 'add':
            add(records.App(name))
        assert records.MARK in json.dumps(read(records.App(name)), ensure_ascii=False), f'{name} lost its record'
        print(name, 'has its record')


def main():
    if os.environ.get('GITHUB_ACTIONS') != 'true' or os.environ.get('RUNNER_ENVIRONMENT') != 'github-hosted':
        raise SystemExit('Only for a GitHub-hosted machine.')
    work = Path(os.environ['RUNNER_TEMP']) / 'backup-check'
    work.mkdir()
    package = work / publish.PACKAGE
    publish.package(package, publish.revisions())
    env = {**os.environ, 'CI': 'false', 'CENTRAL_BACKUP_ON_START': '0',
           'CMMS_USERS': json.dumps({records.LOGIN: records.PASSWORD})}  # Maintenance asks for these when it opens.
    powershell('-File', publish.packaging.HERE / publish.SETUP, '-Package', package, '-Quiet',
               env={**env, 'CENTRAL_BACKUP_ON_START': '1'})  # Setup stops without backups. The apps would start one each.
    answer("Get-ScheduledTask 'Business Suite Updates*' | Disable-ScheduledTask | Out-Null")
    python = answer("(Get-ScheduledTask 'Central Storage Backup').Actions[0].Execute")
    root = Path(env['LOCALAPPDATA']) / 'Programs/Business Suite'
    powershell('-File', root / 'Connect-Apps.ps1', '-Quiet', '-Folder', SHARED, '-Name', 'Practice Cycles',
               '-TimeZone', 'America/Chicago', env=env)
    # Programs that a person opens now get the settings that were just saved.
    saved = json.loads(answer("[Environment]::GetEnvironmentVariables('User') | ConvertTo-Json"))
    env.update({name: value for name, value in saved.items() if name.upper() not in os.environ})
    assert env['OPERATIONS_DATA_ROOT'] == str(SHARED), env['OPERATIONS_DATA_ROOT']

    def central(*args, ordinary=False):
        # An administrator's backup uses a Windows snapshot. Most people's copies the open databases instead.
        start = ['-c', 'import ctypes, runpy, sys; ctypes.windll.shell32.IsUserAnAdmin = lambda: 0; '
                 "sys.argv[0] = 'live.py'; runpy.run_path('live.py', run_name='__main__')"] if ordinary else ['live.py']
        done = subprocess.run([python, *start, *map(str, args)], cwd=root / 'Central-storage-backup', env=env,
                              capture_output=True, text=True, timeout=600)
        assert not done.returncode, done.stdout + done.stderr
        return done.stdout.strip()

    def back_up(ordinary):
        archive = Path(central('run', ordinary=ordinary).splitlines()[-1])
        status = json.loads((ARCHIVES / 'status.json').read_text(encoding='utf8'))
        assert status['result'] == 'Local backup verified', status
        info = json.loads(ZipFile(archive).read('manifest.json'))
        for name in OWN:
            assert name in info['databases'], f'{name} is missing'
            assert [e for e in info['entries'] if e.endswith('/' + name.split('/')[1])] == [name], f'{name} is there twice'
        assert central('verify', archive).startswith('Verified')
        print(info['mode'], 'backup verified with', len(info['databases']), 'databases')
        return archive

    door = subprocess.Popen(['node', 'server.mjs'], cwd=root / publish.FRONT_DOOR, env=env)
    try:
        for _ in range(60):
            try:
                page('/api/status')
                break
            except OSError:
                time.sleep(1)
        open_all()
        use('add')
        archive = [back_up(ordinary) for ordinary in (False, True)][-1]
        page('/api/stop/all', b'')

        sources = dict(line.split(' = ', 1) for line in central('check').splitlines())
        trial = work / 'recovered'
        central('restore', archive, trial)
        # The shared folder first, because five apps have their own folders in it.
        for label in sorted((name for name in sources if not name.startswith('projects/')), key=lambda name: name != 'site'):
            live, copy = Path(sources[label]), trial / 'data' / label
            assert copy.exists(), f'{label} is not in the recovered folder'
            if live.exists():
                live.rename(live.with_name(live.name + '.before'))
            live.parent.mkdir(parents=True, exist_ok=True)
            (shutil.copytree if copy.is_dir() else shutil.copy2)(copy, live)
            print(label, 'is back')
        open_all()
        use('check')
        back_up(True)
        page('/api/stop/all', b'')
    finally:
        door.terminate()
    print('PASS: every record came back from a backup of a shared folder.')


if __name__ == '__main__':
    main()
