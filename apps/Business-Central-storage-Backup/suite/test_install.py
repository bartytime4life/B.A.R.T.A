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


APP_IDS = {
    'Operations': 'operations', 'Sales': 'sales', 'Purchasing Manager': 'purchasing',
    'Accounting': 'accounting', 'Shipping & Receiving': 'shipping', 'Workflow': 'workflow',
    'Production-demand-desk': 'desk', 'Maintenance': 'maintenance', 'Compliance & Safety': 'safety',
    'Continuing Education & Training': 'training', 'Payroll': 'payroll',
    'Employee Portal': 'portal', 'Product Support': 'support',
}


def expected_links(root, front, shell):
    """Independent contract for a clean package, including legacy builds without the launcher."""
    central = 'Central-storage-backup'
    assert set(APPS) == {*APP_IDS, central}
    names = {central: 'Central Storage Backup', 'Production-demand-desk': 'Production Demand Desk'}
    prefix = '-NoProfile -ExecutionPolicy RemoteSigned -File '
    expected = {'Connect the apps': (root, shell, prefix + f'"{root / "Connect-Apps.ps1"}"')}
    if front:
        page = root / FRONT_DOOR
        expected[FRONT_DOOR] = (page, page / 'Launch.cmd', '')
        expected['Set up local addresses and ports'] = (page, page / 'Setup-Network.cmd', '')
    for app in APPS:
        folder = root / app
        title = names.get(app, app)
        if front and app in APP_IDS:
            args = prefix + f'"{page / "Open-App.ps1"}" -App "{APP_IDS[app]}" -Legacy "{folder}"'
            expected[title] = (folder, shell, args + (' -Desk' if APP_IDS[app] == 'desk' else ''))
        elif app == 'Production-demand-desk':
            expected[title] = (folder, shell, prefix + f'"{root / "Open-Desk.ps1"}" -App "{folder}"')
        else:
            expected[title] = (folder, folder / 'Launch.cmd', '')
    return expected


def check_links(menu, root, front, env):
    # Read the actual saved links without running them. Keep Unicode paths intact.
    script = r"""
    $ErrorActionPreference = 'Stop'
    $ws = New-Object -ComObject WScript.Shell
    $items = foreach ($file in Get-ChildItem -LiteralPath $env:TEST_MENU -File -Filter '*.lnk') {
        $link = $ws.CreateShortcut($file.FullName)
        @{name=$file.BaseName; working=$link.WorkingDirectory; target=$link.TargetPath; args=$link.Arguments}
    }
    @{shell=(Join-Path $PSHOME 'powershell.exe'); links=@($items)} |
        ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 -LiteralPath $env:TEST_REPORT
    """
    report = menu / 'links.json'
    subprocess.run(['powershell.exe', '-NoProfile', '-Command', script], check=True, timeout=60,
                   env=dict(env, TEST_MENU=str(menu / 'Business Suite'), TEST_REPORT=str(report)))
    data = json.loads(report.read_text(encoding='utf-8-sig'))
    expected = expected_links(root, front, Path(data['shell']))
    actual = sorted(link['name'] for link in data['links'])
    assert actual == sorted(expected), (actual, sorted(expected))
    if front:
        assert (root / FRONT_DOOR / 'Open-App.ps1').is_file()
    for link in data['links']:
        name = link['name']
        folder, target, args = expected[name]
        assert folder.is_dir() and target.is_file(), (name, folder, target)
        assert Path(link['working']) == folder, (name, link['working'], folder)
        assert Path(link['target']) == target, (name, link['target'], target)
        assert (link['args'] or '') == args, (name, link['args'], args)


def main():
    task = 'Suite Test ' + uuid.uuid4().hex

    fresh = '--fresh-runtimes' in sys.argv

    def isolate(name, data):
        if fresh and Path(name).name in ('Ensure-Python.ps1', 'Ensure-Node.ps1'):
            runtime = Path(name).stem.split('-')[1]
            data += f'\r\nfunction Get-Central{runtime}Candidates {{ return }}\r\n'.encode()
        if Path(name).name in ('Schedule.ps1', 'Install-Backup.ps1', 'Install-Suite.ps1'):
            # Install-Suite.ps1 also gives the Start menu entry this name, and check_links expects the real one.
            old = b"$taskName = 'Central Storage Backup'" if Path(name).name == 'Install-Suite.ps1' else b"'Central Storage Backup'"
            assert old in data
            data = data.replace(old, old.replace(b'Central Storage Backup', task.encode()))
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
        try:
            subprocess.run(setup, env=env, check=True, timeout=600)
            assert all((root / app / 'Install.cmd').is_file() for app in APPS)
            check_links(menu, root, front, env)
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
            subprocess.run(['powershell.exe', '-NoProfile', '-Command',
                            f"$t=Get-ScheduledTask -TaskName '{task} Updates' -ErrorAction Stop; "
                            "if ($t.Triggers.Count -ne 2 -or $t.Actions.Arguments -notmatch 'updater.py') { exit 1 }"],
                           check=True)
            check_links(menu, root, front, env)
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
