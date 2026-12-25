"""Runs the sign-in scripts for a new PC against made-up apps, so only on GitHub's throwaway Windows computers."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent.parent
TASK = 'Business Suite - Startup and Sales sync'
PORTS = {'Workflow': 4370, 'Sales': 4360, 'Operations': 4350, 'Continuing Education & Training': 4400, 'Maintenance': 4388,
         'Compliance & Safety': 4410, 'Payroll': 4420, 'Employee Portal': 4430, 'Product Support': 4440, 'B.A.R.T.A': 4300}
# Answers like an app and writes down the settings it was given.
APP = '''import {createServer} from 'node:http'; import {writeFileSync} from 'node:fs';
const keep=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(WF_|CMMS_|PORT$|DESK_POS|.*_HOME$|WORKFLOW_DATA)/.test(k)));
writeFileSync('seen.json',JSON.stringify({pid:process.pid,args:process.argv.slice(2),...keep}));
createServer((q,s)=>s.end('ok')).listen(%d,'127.0.0.1');'''


@unittest.skipUnless(os.name == 'nt' and os.environ.get('GITHUB_ACTIONS'), "Uses the suite's real ports and task name")
class Startup(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name).resolve()
        self.private = self.base / 'Business Suite/Private'
        self.central = self.base / 'Central'
        self.central.mkdir()
        for name in ('Start-Suite.ps1', 'Register-SuiteAccess.ps1', 'Open-Training.ps1', 'Ensure-Node.ps1'):
            shutil.copy(HERE / name, self.central)
        self.site = self.base / 'Site'
        self.site.mkdir()
        (self.site / 'site.json').write_text('{"site":"test-site"}')
        self.apps = {'Central-storage-backup': {'root': str(self.central)}}
        for name, port in PORTS.items():
            folder = self.base / 'apps' / name
            folder.mkdir(parents=True)
            (folder / 'server.mjs').write_text(APP % port)
            self.apps[name] = {'root': str(folder)}
        updates = self.base / 'Programs/Business Suite/Updates'
        updates.mkdir(parents=True)
        (updates / 'installed.json').write_text(json.dumps({'apps': self.apps}))
        # PowerShell 7 lists its own modules there, and Windows PowerShell can't load them.
        self.env = {k: v for k, v in os.environ.items() if not k.endswith(('_HOME', '_DATA_ROOT')) and k.upper() != 'PSMODULEPATH'}
        self.env.update(LOCALAPPDATA=str(self.base), USERPROFILE=str(self.base), WORKFLOW_DATA_ROOT=str(self.site), PORT='1')
        for app in ('PAYROLL', 'PORTAL'):
            (self.base / app).mkdir()
            self.env[app + '_HOME'] = str(self.base / app)
        self.addCleanup(self.stop)

    def powershell(self, command):
        return subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-Command', command],
                              capture_output=True, text=True, timeout=150, env=self.env)

    def seen(self, name):
        file = self.base / 'apps' / name / 'seen.json'
        return json.loads(file.read_text()) if file.exists() else None

    def stop(self):
        for name in PORTS:
            if self.seen(name):
                subprocess.run(['taskkill', '/F', '/PID', str(self.seen(name)['pid'])], capture_output=True)

    def save(self, name, login, password):
        return self.powershell(f"$p=ConvertTo-SecureString '{password}' -AsPlainText -Force; "
                               f"& '{self.central}\\Register-SuiteAccess.ps1' -Name {name} -Credential (New-Object PSCredential('{login}',$p))")

    def test_every_app_opens_with_only_its_own_settings(self):
        self.assertNotEqual(self.save('Maintenance', 'tech', 'short').returncode, 0)
        for name, login in (('Maintenance', 'tech'), ('Maintenance-Link', 'desk'), ('TrainingLink', 'learn')):
            done = self.save(name, login, 'made-up-password-1')
            self.assertEqual(done.returncode, 0, done.stderr)
        again = self.save('Maintenance', 'other', 'made-up-password-2')
        self.assertIn('already exists', again.stderr)

        done = self.powershell(f"& '{self.central}\\Start-Suite.ps1' -Once")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertNotIn('made-up-password', done.stdout + done.stderr)
        status = json.loads((self.private / 'Suite-status.json').read_text('utf-8-sig'))
        # Its records are not back yet, so opening it would show an empty app.
        self.assertEqual(status['offline'], ['Product Support'], status)
        self.assertIn('SUPPORT_HOME', status['problems']['Product Support'])
        self.assertEqual(status['online'], len(PORTS) - 1)
        self.assertEqual(status['export'], 'Not set up')
        self.assertEqual(status['withoutWorkflow'], ['Compliance & Safety'])

        self.assertEqual(json.loads(self.seen('Maintenance')['CMMS_USERS']), {'tech': 'made-up-password-1'})
        self.assertEqual(self.seen('Maintenance')['WF_LOGIN'], 'desk')
        training = self.seen('Continuing Education & Training')
        self.assertEqual([training[k] for k in ('WF_LOGIN', 'WF_SITE', 'WF_DUTY', 'WF_URL')],
                         ['learn', 'test-site', 'site_admin', 'http://127.0.0.1:4370'])
        self.assertEqual(self.seen('Operations')['args'], ['--watch'])
        for name in set(PORTS) - {'Maintenance', 'Continuing Education & Training', 'Product Support'}:
            private = [k for k in self.seen(name) if k.startswith(('WF_', 'CMMS_', 'DESK_POS')) or k == 'PORT']
            self.assertEqual(private, [], name)

    def test_training_opens_alone(self):
        done = self.powershell(f"& '{self.central}\\Open-Training.ps1' -NoBrowser")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual([name for name in PORTS if self.seen(name)], ['Continuing Education & Training'])

    def test_different_shared_folders_are_refused(self):
        self.env['SALES_DATA_ROOT'] = str(self.base)
        done = self.powershell(f"& '{self.central}\\Start-Suite.ps1' -Once")
        self.assertIn('different shared folders', ' '.join(done.stderr.split()))
        self.assertFalse(self.seen('Sales'))

    def test_the_task_is_made_off_and_the_old_script_is_kept(self):
        self.addCleanup(self.powershell, f"Unregister-ScheduledTask -TaskName '{TASK}' -Confirm:$false")
        self.private.mkdir(parents=True)
        (self.private / 'Start-Suite.ps1').write_text('# earlier')
        make = f"& '{self.central}\\Register-SuiteAccess.ps1' -Name Startup"
        done = self.powershell(make)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual((self.private / 'Start-Suite.ps1.previous').read_text(), '# earlier')
        self.assertEqual((self.private / 'Start-Suite.ps1').read_bytes(), (self.central / 'Start-Suite.ps1').read_bytes())
        self.assertIn('already exists', self.powershell(make).stderr)
        # The backup must accept this task, or it would stop.
        out = self.base / 'tasks'
        out.mkdir()
        exported = self.powershell(f"& '{HERE}\\Central-Tasks.ps1' -Mode Export -Directory '{out}'")
        self.assertEqual(exported.returncode, 0, exported.stderr)
        task = (out / 'startup.xml').read_text('utf-16')
        self.assertIn('<Enabled>false</Enabled>', task)
        self.assertIn('<Interval>PT5M</Interval>', task)


if __name__ == '__main__':
    unittest.main()
