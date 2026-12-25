"""Opt-in Windows integration test. Isolate task, shortcuts, application data and backup paths."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import uuid
from zipfile import ZipFile

from build import APPS, BASE, build
from updater import FRONT_DOOR


def main():
    task = 'Suite Test ' + uuid.uuid4().hex

    fresh = '--fresh-runtimes' in sys.argv

    def isolate(name, data):
        if fresh and Path(name).name in ('Ensure-Python.ps1', 'Ensure-Node.ps1'):
            runtime = Path(name).stem.split('-')[1]
            data += f'\r\nfunction Get-Central{runtime}Candidates {{ return }}\r\n'.encode()
        if Path(name).name in ('Schedule.ps1', 'Install-Backup.ps1', 'Install-Suite.ps1'):
            assert b"'Central Storage Backup'" in data
            data = data.replace(b"'Central Storage Backup'", ("'" + task + "'").encode())
        if name == 'Install-Suite.ps1':
            assert b"([Environment]::GetFolderPath('Programs'))" in data
            data = data.replace(b"([Environment]::GetFolderPath('Programs'))", b"$env:SUITE_MENU")
        if name == 'Register-Updates.ps1':
            old = b"'Business Suite Updates - ' + $user.User.Value"
            assert old in data
            data = data.replace(old, ("'" + task + " Updates'").encode())
            data = data.replace(b'AddMinutes(2)', b'AddMinutes(90)')
        return data

    with tempfile.TemporaryDirectory(prefix='Suite Test ') as tmp:
        profile = Path(tmp).resolve()  # GitHub's TEMP is a short 8.3 path, but tasks record the long one.
        menu = profile / 'Menu'
        root = profile / 'Programs/Business Suite'
        package = profile / 'BusinessSuiteUpdate.zip'
        setup = ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File',
                 BASE / 'suite/BusinessSuiteSetup.ps1', '-Package', package, '-Quiet']
        env = {k: v for k, v in os.environ.items() if not k.endswith(('_HOME', '_DATA_ROOT', '_DB'))
               and k not in ('LEDGER_DATA', 'WORKFLOW_SALES_CSV', 'DESK_RCLONE')}
        env.update(SUITE_MENU=str(menu), LOCALAPPDATA=str(profile), USERPROFILE=str(profile),
                   CI='false', CENTRAL_BACKUP_ON_START='1')
        build(package, isolate)
        with ZipFile(package) as archive:
            front = FRONT_DOOR + '/Launch.cmd' in archive.namelist()
        links = len(APPS) + 1 + front  # Every app, Connect the apps, and the page that opens them all.
        try:
            subprocess.run(setup, env=env, check=True, timeout=600)
            assert all((root / app / 'Install.cmd').is_file() for app in APPS)
            assert len(list((menu / 'Business Suite').glob('*.lnk'))) == links
            assert (root / 'Accounting/.venv/Scripts/python.exe').exists()
            assert list(profile.glob('ProductionDemandDesk/rclone-*/rclone.exe'))
            if fresh:
                assert list(profile.glob('CentralStorage/Node/node-*/node.exe'))
                assert list(profile.glob('Business Central Storage Backup/Runtime/python-*/python.exe'))
            marker = root / 'Accounting/data/keep-me.txt'
            marker.write_text('Keep this')
            stamp = (root / 'Operations/server.mjs').stat().st_mtime_ns
            subprocess.run(setup, env=dict(env, PIP_NO_INDEX='1'), check=True, timeout=300)
            assert marker.read_text() == 'Keep this'
            assert (root / 'Operations/server.mjs').stat().st_mtime_ns == stamp
            state = json.loads((root / 'Updates/installed.json').read_bytes())
            assert set(state['apps']) == {*APPS, *([FRONT_DOOR] if front else [])}
            assert not front or state['apps'][FRONT_DOOR]['version'] and (menu / 'Business Suite' / (FRONT_DOOR + '.lnk')).is_file()
            item = state['apps']['Maintenance']
            assert Path(item['root']) == root / 'Maintenance' and item['version']
            assert 'CentralStorage.zip' in item['files']
            shortcut = menu / 'Business Suite/Maintenance.lnk'
            assert shortcut.is_file()
            subprocess.run(['powershell.exe', '-NoProfile', '-Command',
                            "$link=(New-Object -ComObject WScript.Shell).CreateShortcut($env:TEST_LINK); "
                            "if ($link.TargetPath -ne $env:TEST_TARGET) { exit 1 }"],
                           env=dict(env, TEST_LINK=str(shortcut), TEST_TARGET=str(root / 'Maintenance/Launch.cmd')),
                           check=True)
            subprocess.run(['powershell.exe', '-NoProfile', '-Command',
                            f"$t=Get-ScheduledTask -TaskName '{task} Updates' -ErrorAction Stop; "
                            "if ($t.Triggers.Count -ne 2 -or $t.Actions.Arguments -notmatch 'updater.py') { exit 1 }"],
                           check=True)
            assert len(list((menu / 'Business Suite').glob('*.lnk'))) == links
            (root / 'Operations/Launch.cmd').rename(root / 'Operations/renamed.cmd')
            refused = subprocess.run(setup, env=env, capture_output=True, timeout=30)
            assert refused.returncode and b'Incomplete installation' in refused.stderr
            assert marker.read_text() == 'Keep this'
            print('Fresh install, rerun and incomplete-folder protection passed.')
        finally:
            subprocess.run(['powershell.exe', '-NoProfile', '-Command',
                            f"Get-ScheduledTask -TaskName '{task}*' -ErrorAction SilentlyContinue | "
                            "Unregister-ScheduledTask -Confirm:$false"], check=True)


if __name__ == '__main__':
    main()
