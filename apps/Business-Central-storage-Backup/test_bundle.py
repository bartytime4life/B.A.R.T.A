import os
from pathlib import Path
import subprocess
import tempfile
import unittest
import uuid
import zipfile
from unittest.mock import patch

import bundle
import live


class Bundle(unittest.TestCase):
    def test_consistent_payloads(self):
        with tempfile.TemporaryDirectory(dir=Path.cwd()) as tmp:
            checksums = set()
            for app in live.PROJECTS:
                folder = Path(tmp) / app
                checksum = bundle.build(app, folder)
                extra = app in ('Accounting', 'Production-demand-desk')
                self.assertEqual(extra, (folder / 'Ensure-Dependencies.ps1').is_file())
                entry = 'Install-Backup.ps1' if app == 'Production-demand-desk' else 'Install.cmd'
                self.assertEqual(extra, 'Ensure-Dependencies.ps1' in (folder / entry).read_text())
                self.assertEqual((folder / 'Ensure-Python.ps1').read_bytes(),
                                 bundle.normalized(bundle.ROOT / 'Ensure-Python.ps1'))
                self.assertEqual((folder / 'Ensure-Node.ps1').read_bytes(),
                                 bundle.normalized(bundle.ROOT / 'Ensure-Node.ps1'))
                checksums.add(checksum)
                script = (folder / 'Install-Backup.ps1').read_text()
                self.assertIn(checksum, script)
                self.assertIn("$app = '" + app + "'", script)
                with zipfile.ZipFile(folder / 'CentralStorage.zip') as z:
                    self.assertEqual(set(z.namelist()), set(bundle.FILES))
                    self.assertEqual(z.read("local_qwen.py"), bundle.normalized(bundle.ROOT / "local_qwen.py"))
                    for file in bundle.FILES:
                        self.assertEqual(z.read(file), bundle.normalized(bundle.ROOT / file))
            self.assertEqual(len(checksums), 1)

    @unittest.skipUnless(os.name == 'nt' and os.getenv('CENTRAL_TEST_INSTALL') == '1',
                         'Windows task creation is opt-in')
    def test_windows_install(self):
        task = 'Central Backup Test ' + uuid.uuid4().hex
        env = dict(os.environ, CI='false', CENTRAL_BACKUP_ON_START='1')
        for key in list(env):
            if key.endswith(('_HOME', '_DATA_ROOT', '_DB')) or key in ('LEDGER_DATA','WORKFLOW_SALES_CSV'):
                env.pop(key)
        def ps(script):
            return subprocess.check_output(['powershell.exe', '-NoProfile', '-Command',
                "$ErrorActionPreference='Stop'; " + script], text=True).strip()

        original = bundle.normalized
        # Optional local copy of the official ZIP for a repeatable no-Python test.
        cached = env.get('CENTRAL_TEST_PYTHON_ZIP')
        node_zip = env.get('CENTRAL_TEST_NODE_ZIP')
        def isolated(file):
            data = original(file)
            if file.name in ('Schedule.ps1', 'Install-Backup.ps1'):
                self.assertIn(b"'Central Storage Backup'", data)
                data = data.replace(b"'Central Storage Backup'", ("'" + task + "'").encode())
            if file.name == 'live.py':
                self.assertIn(b'HOME = Path.home()', data)
                data = data.replace(b'HOME = Path.home()', b'HOME = BASE')
            if node_zip and file.name == 'Ensure-Node.ps1':
                data += b"""
function Get-CentralNodeCandidates { return }
function Get-CentralNodePackage($Url,$File) {
    [IO.File]::Copy($env:CENTRAL_TEST_NODE_ZIP, $File)
    [IO.File]::AppendAllText(($env:LOCALAPPDATA + '\\node-downloads.txt'), 'x')
}
"""
            if cached and file.name == 'Ensure-Python.ps1':
                data += b"""
function Get-CentralPythonCandidates { return }
function Invoke-WebRequest {
    param($Uri, $OutFile, [switch]$UseBasicParsing, $TimeoutSec, $ErrorAction)
    [IO.File]::Copy($env:CENTRAL_TEST_PYTHON_ZIP, $OutFile)
    [IO.File]::AppendAllText(($env:LOCALAPPDATA + '\\downloads.txt'), 'x')
}
"""
            return data

        with tempfile.TemporaryDirectory(dir=Path.cwd(), prefix="First install ") as tmp:
            parent = Path(tmp)
            target = parent / 'Business-Central-storage-Backup'
            env['LOCALAPPDATA'] = str(parent)
            env.pop('DESK_RCLONE', None)
            if cached:
                env['PATH'] = os.path.join(os.environ['SYSTEMROOT'], 'System32')
            try:
                for app in live.PROJECTS:
                    folder = parent / app
                    with patch.object(bundle, 'normalized', isolated):
                        bundle.build(app, folder)
                    marker = {'Accounting':'src/app.py','Production-demand-desk':'server.cjs'}.get(app,'server.mjs')
                    (folder / marker).parent.mkdir(exist_ok=True)
                    (folder / marker).touch()
                    if app == 'Accounting':
                        (folder / 'requirements.txt').write_text('reportlab>=4.4,<5\nwaitress>=3.0.1,<4\n')
                    if not target.exists():
                        package = folder / 'CentralStorage.zip'
                        good = package.read_bytes()
                        package.write_bytes(good + b'changed')
                        bad = subprocess.run([str(folder / 'Install.cmd'), '/quiet'], cwd=folder,
                                             env=env, capture_output=True, timeout=45)
                        self.assertNotEqual(bad.returncode, 0)
                        self.assertIn(b'checksum', bad.stderr)
                        self.assertFalse(target.exists())
                        package.write_bytes(good)
                    subprocess.run([str(folder / 'Install.cmd'), '/quiet'], cwd=folder,
                                   env=env, check=True, timeout=300)
                    if app == 'Accounting':
                        python = folder / '.venv/Scripts/python.exe'
                        subprocess.run([python, '-I', '-c', 'import reportlab, waitress, PIL, charset_normalizer'], check=True)
                        (folder / marker).write_text('from reportlab.pdfgen.canvas import Canvas\nimport waitress\n')
                        subprocess.run([str(folder / 'Launch.cmd')], cwd=folder, check=True, timeout=45,
                                       env=dict(env, PIP_NO_INDEX='1'), input=b'\r\n')
                    if app == 'Production-demand-desk':
                        exe, = (parent / 'ProductionDemandDesk').glob('rclone-*/rclone.exe')
                        subprocess.run([exe, 'version'], check=True, capture_output=True)
                        subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','RemoteSigned','-Command',
                                        "function Invoke-WebRequest { throw 'Unexpected download' }; "
                                        "$WarningPreference='Stop'; . .\\Ensure-Dependencies.ps1"],
                                       cwd=folder, check=True, env=env, timeout=30)
                    stamp = target / 'keep-me.txt'
                    if app == live.PROJECTS[0]:
                        stamp.write_text("original")
                        installed = (target / 'live.py').stat().st_mtime_ns
                    self.assertEqual(stamp.read_text(), 'original')
                    self.assertEqual((target / 'live.py').stat().st_mtime_ns, installed)
                self.assertEqual(ps(f"(Get-ScheduledTask -TaskName '{task}').Actions.WorkingDirectory"), str(target))
                if node_zip:
                    self.assertEqual((parent / 'node-downloads.txt').read_text(), 'x')
                    nodes = list((parent / 'CentralStorage/Node').glob('node-*/node.exe'))
                    self.assertEqual(len(nodes), 1)
                    subprocess.run([nodes[0], '--no-warnings', '-e', "require('node:sqlite')"], env=env, check=True)
                if cached:
                    executable = ps(f"(Get-ScheduledTask -TaskName '{task}').Actions.Execute")
                    self.assertTrue(Path(executable).is_relative_to(parent))
                    self.assertEqual((parent / 'downloads.txt').read_text(), 'x')
                    subprocess.run([executable, str(target / 'live.py'), 'check'], check=True, env=env)
            finally:
                ps(f"if (Get-ScheduledTask -TaskName '{task}' -ErrorAction SilentlyContinue) {{ Unregister-ScheduledTask -TaskName '{task}' -Confirm:$false }}")
