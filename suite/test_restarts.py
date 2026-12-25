"""Opt-in end-to-end checks on isolated copies, ephemeral ports and empty profiles."""
import concurrent.futures
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, urlopen

from build import BASE
from build import APPS


def wait(predicate, seconds=18):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        try:
            if predicate():
                return
        except (OSError, ValueError):
            pass
        time.sleep(.25)
    raise AssertionError('Timed out waiting for ' + repr(predicate))


def exercise(case):
    app, entry = case
    source = BASE if app == APPS[0] else BASE.parent / app
    with tempfile.TemporaryDirectory(prefix='Restart test ') as tmp:
        home = Path(tmp)
        root = home / app
        root.mkdir()
        names = subprocess.check_output(['git', '-C', source, 'ls-files', '-z'], text=True).split('\0')
        for name in names:
            if name and (source / name).is_file() and not name.startswith(('suite/', '.git')):
                (root / name).parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(source / name, root / name)
        python = entry.endswith(('.py', '.pyw'))
        exe = (source / '.venv/Scripts/python.exe' if app == 'Accounting' else sys.executable) if python else 'node'
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        env = {k: v for k, v in os.environ.items() if not k.startswith(('SAFETY_', 'TRAINING_', 'CMMS_', 'PAYROLL_', 'PORTAL_', 'SUPPORT_', 'WF_', 'DESK_', 'LEDGER_', 'OPERATIONS_', 'WORKFLOW_', 'PURCHASING_', 'SALES_', 'SHIPPING_', 'TLS_'))
               and k not in ('PUBLIC_ORIGIN', 'TEAM_IP')}
        env.update(LOCALAPPDATA=tmp, USERPROFILE=tmp, CENTRAL_BACKUP_ON_START='0', PORT=str(port),
                   SALES_PORT=str(port), WORKFLOW_PORT=str(port), OPERATIONS_PORT=str(port),
                   SALES_HOME=str(home/'sales-test'), WORKFLOW_HOME=str(home/'workflow-test'),
                   DESK_GOOGLE_DRIVE_DIR=str(home/'drive'), DESK_FEED_DIR=str(home/'feeds'))
        if app == 'Compliance & Safety':
            env.update(SAFETY_PORT=str(port), SAFETY_HOME=str(home/'register'))
        if app == 'Continuing Education & Training':
            env.update(TRAINING_PORT=str(port), TRAINING_HOME=str(home/'school'))
        if app == 'Maintenance':
            env.update(CMMS_PORT=str(port), CMMS_HOME=str(home/'plant'),
                       CMMS_USERS=json.dumps(dict.fromkeys(['draftuser','seconduser'],'Disposable example 123!')))
        if app == 'Payroll':
            env.update(PAYROLL_PORT=str(port), PAYROLL_HOME=str(home/'pay'))
        if app == 'Employee Portal':
            env.update(PORTAL_PORT=str(port), PORTAL_HOME=str(home/'staff'))
        if app == 'Product Support':
            env.update(SUPPORT_PORT=str(port), SUPPORT_HOME=str(home/'support'))
        control = home / 'Programs/Business Suite/Updates/installed.json'
        control.parent.mkdir(parents=True)
        def version(letter):
            control.write_text(json.dumps({'apps': {app: {'root': str(root), 'version': letter * 40}}}))
        standalone = '--standalone' in sys.argv
        if not standalone:
            version('a')
        if '--disk' in sys.argv:
            import importlib.util
            spec = importlib.util.spec_from_file_location("suite_drafts", BASE/'suite_drafts.py')
            drafts = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(drafts)
            drive = home/'Mock Drive'
            drive.mkdir()
            profile = home/'Central Storage Backups'
            drafts.connect(drive, profile)
            if standalone:
                (profile/'draft-sync.json').rename(profile/'offline.json')
        if entry.endswith('.pyw'):
            # The real shortcut can pass the full Business Suite path to Python.
            entry = str(root / entry)
        script = root / entry
        code = script.read_text(encoding='utf8')
        if python:
            code = code.replace('("127.0.0.1", 8765)', f'("127.0.0.1", {port})')
            marker = '''
import os, time, threading
def finish_test():
    for _ in range(240):
        if os.path.exists("finished"):
            break
        time.sleep(.25)
    os._exit(0)
threading.Thread(target=finish_test, daemon=True).start()
with open("starts", "a") as record:
    record.write(str(os.getpid())+"\\n")
'''
            if entry.endswith('.pyw'):
                code = code.replace('root = tk.Tk()', 'root = tk.Tk(); root.withdraw()')
                code = code.replace('root.mainloop()', '''
if len(Path("starts").read_text().splitlines()) == 1:
    rows[PROVIDERS[0]][0].set(True)
    rows[PROVIDERS[0]][1].set("unfinished")
else:
    Path("restored").write_text(json.dumps([form_values()[0], saved_values[0],
        (HOME / "cloud.json").exists(), draft_path.exists()]))
root.mainloop()''')
            script.write_text(marker + code, encoding='utf8')
        else:
            module = 'require("node:fs")' if entry.endswith('cjs') else 'restartFS'
            marker = '' if entry.endswith('cjs') else 'import restartFS from "node:fs";\n'
            marker += f'''
{module}.appendFileSync('starts',process.pid+'\\n');
setInterval(()=>{{if({module}.existsSync('finished')) process.exit(0)}},200).unref();
setTimeout(()=>process.exit(2),60000).unref();
'''
            script.write_text(marker + code, encoding='utf8')
        base = f'http://127.0.0.1:{port}'
        def get(path, post=False):
            headers = {'Origin':base, 'Accept':'text/html', 'Sec-Fetch-Site':'same-origin'}
            with urlopen(Request(base + path, b'' if post else None, headers=headers), timeout=3) as response:
                return response.read().decode()
        def starts():
            return (root/'starts').read_text().splitlines()
        logpath = home/'log'
        with logpath.open('wb') as log:
            process = subprocess.Popen([exe, entry], cwd=root, env=env, stdout=log, stderr=log,
                                       creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            try:
                wait(lambda: len(starts()) == 1)
                if standalone:
                    wait(lambda: get('/_suite/00000000-0000-0000-0000-000000000000/idle', True) == 'running')
                elif not entry.endswith('.pyw'):
                    # Process startup precedes socket binding, especially for online Accounting.
                    wait(lambda: get('/_suite/00000000-0000-0000-0000-000000000000/idle', True) == 'restarted')
                if '--disk' in sys.argv and not entry.endswith('.pyw'):
                    node = BASE.parent/'Purchasing Manager/node_modules/playwright'
                    subprocess.run(['node', Path(__file__).with_name('test_disk.cjs'), node, base, app, entry],
                                   cwd=root, check=True, timeout=48)
                    rows = drafts.records(drive/drafts.FOLDER/'records')
                    assert rows and {r["app"] for r in rows.values()} == {
                        "Production Demand Desk" if app == "Production-demand-desk" else app}
                    return
                if '--browser' in sys.argv:
                    node = BASE.parent/'Purchasing Manager/node_modules/playwright'
                    page = '/login' if entry == 'src/online.py' else '/'
                    subprocess.run(['node', Path(__file__).with_name('test_restart_browser.cjs'), node, base + page, control],
                                   cwd=root, check=True, timeout=50)
                    assert len(starts()) == (2 if app in ('Sales', 'Workflow') else 3)
                    return
                if entry.endswith('.pyw'):
                    wait(lambda: any("unfinished" in p.read_text()
                                     for p in (home/'Central Storage Backups').glob('panel-*.json')))
                    if '--disk' in sys.argv:
                        wait(lambda: any(v.get("app") == "Central Storage Backup" and
                                         v.get("destinations", {}).get("Dropbox") == [True, "unfinished"]
                                         for v in drafts.records(drive/drafts.FOLDER/'records').values()))
                        process.kill()  # Only the disposable, hidden test panel.
                        process.wait(timeout=5)
                        (home/'Central Storage Backups').rename(home/'Old profile')
                        drafts.connect(drive, home/'Central Storage Backups')
                        process = subprocess.Popen([exe, entry], cwd=root, env=env, stdout=log, stderr=log)
                    else:
                        time.sleep(.5)
                        version('b')
                    wait(lambda: json.loads((root/'restored').read_text()) ==
                         [[True, "unfinished"], [False, ""], False, True])
                else:
                    page = '/login' if entry == 'src/online.py' else '/'
                    def register():
                        prefix = re.search(r'(/_suite/[a-f0-9-]+/)client.js', get(page))[1]
                        assert 'document.currentScript' in get(prefix+'client.js')
                        return lambda action: get(prefix+action, True)
                    tab, other = register(), register()
                    assert tab('editing') == 'running'
                    version('b')
                    wait(lambda: other('idle') == 'waiting')
                    # A withdrawn version must not leave prepared pages locked.
                    assert tab('idle') == 'prepare'
                    version('a')
                    wait(lambda: tab('idle') == 'running')
                    assert len(starts()) == 1
                    assert tab('editing') == 'running'
                    version('c')
                    wait(lambda: other('idle') == 'waiting')
                    time.sleep(2.3)
                    assert len(starts()) == 1
                    assert tab('idle') == 'prepare'
                    tab('locked')
                    other('locked')
                wait(lambda: len(starts()) == 2)
                if not entry.endswith('.pyw'):
                    wait(lambda: tab('locked') == 'restarted')
                    assert 'client.js' in get(page)
                print('PASS', app, entry, starts(), flush=True)
            except Exception:
                print('FAILED', app, entry, logpath.read_text(errors='replace')[-1000:], flush=True)
                raise
            finally:
                (root/'finished').touch()
                process.wait(timeout=10)
                time.sleep(.8)


if __name__ == '__main__':
    cases = [(app, {APPS[0]:'Central.pyw', 'Accounting':'src/app.py',
                    'Production-demand-desk':'server.cjs'}.get(app,'server.mjs')) for app in APPS]
    cases.append(('Accounting','src/online.py'))
    if '--standalone' in sys.argv:
        assert '--disk' in sys.argv, 'Use --standalone with --disk'
        cases = [case for case in cases if not case[1].endswith('.pyw')]
    if '--browser' in sys.argv:
        cases = [case for case in cases if not case[1].endswith('.pyw')]
    if '--disk' in sys.argv:
        cases = [case for case in cases if not os.environ.get('DRAFT_TEST') or
                 case[0] in os.environ['DRAFT_TEST'].split(',')]
        cases = [case for case in cases if case[0] not in ('Payroll', 'Employee Portal', 'Product Support')]  # They keep no drafts.
    if os.environ.get('RESTART_TEST'):
        cases = [case for case in cases if case[0] in os.environ['RESTART_TEST'].split(',')]
        assert cases, 'No matching restart cases'
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(exercise, cases))
