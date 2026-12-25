"""Runs Connect-Apps.ps1 against this account's real settings, so only on GitHub's throwaway Windows computers."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
APPS = ('SALES', 'DESK', 'PURCHASING', 'SHIPPING', 'OPERATIONS', 'WORKFLOW', 'LEDGER', 'SUPPORT')


@unittest.skipUnless(os.name == 'nt' and os.environ.get('GITHUB_ACTIONS'), "Changes the account's settings")
class Connect(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(self.clear)
        self.clear()
        self.base = Path(temp.name).resolve()
        shutil.copy(HERE / 'Connect-Apps.ps1', self.base)
        self.site = self.base / 'SiteData'

    def powershell(self, *args):
        return subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned', *map(str, args)],
                              capture_output=True, text=True, timeout=60, env=dict(os.environ, LOCALAPPDATA=str(self.base)))

    def settings(self):
        names = ','.join(f"'{n}'" for n in [a + '_DATA_ROOT' for a in APPS] + ['DESK_POS_TOKEN', 'SALES_DESK_ID'])
        shown = self.powershell('-Command', f"$r=@{{}}; foreach($n in {names}){{$r[$n]=[Environment]::GetEnvironmentVariable($n,'User')}}; $r | ConvertTo-Json")
        return json.loads(shown.stdout)

    def clear(self):
        names = ','.join(f"'{n}'" for n in [a + '_DATA_ROOT' for a in APPS] + ['DESK_POS_TOKEN', 'SALES_DESK_ID'])
        subprocess.run(['powershell.exe', '-NoProfile', '-Command',
                        f"foreach($n in {names}){{[Environment]::SetEnvironmentVariable($n,$null,'User')}}"], check=True)

    def connect(self, folder=None, *args):
        return self.powershell('-File', self.base / 'Connect-Apps.ps1', '-Quiet', '-Folder', folder or self.site, *args)

    def refused(self, words, *args, **kwargs):
        result = self.connect(*args, **kwargs)
        self.assertEqual(result.returncode, 1, result.stdout)
        self.assertIn(words, ' '.join(result.stderr.split()))
        self.assertFalse(any(self.settings().values()))

    def test_connects_once_and_keeps_the_site(self):
        first = self.connect(None, '-Name', "Caf\u00e9 & Son's Bikes", '-TimeZone', 'America/Chicago')
        self.assertEqual(first.returncode, 0, first.stderr)
        raw = (self.site / 'site.json').read_bytes()
        site = json.loads(raw.decode('utf-8'))
        self.assertEqual((site['name'], site['site'], site['time_zone']), ("Caf\u00e9 & Son's Bikes", 'caf-son-s-bikes', 'America/Chicago'))
        saved = self.settings()
        self.assertEqual({saved[a + '_DATA_ROOT'] for a in APPS}, {str(self.site)})
        self.assertRegex(saved['DESK_POS_TOKEN'], '^[0-9a-f]{64}$')
        self.assertNotIn(saved['DESK_POS_TOKEN'], first.stdout + first.stderr)
        access = subprocess.run(['icacls', self.site], capture_output=True, text=True).stdout
        self.assertNotIn('BUILTIN\\Users', access)
        again = self.connect(None, '-Name', 'Another', '-DeskId', 'bikes')
        self.assertEqual(again.returncode, 0, again.stderr)
        self.assertEqual((self.site / 'site.json').read_bytes(), raw)
        self.assertEqual(self.settings(), dict(saved, SALES_DESK_ID='bikes'))
        self.assertEqual(self.connect(self.base / 'Elsewhere', '-Name', 'A').returncode, 1)
        self.assertEqual(self.settings()['SALES_DATA_ROOT'], str(self.site))

    def test_refusals_change_nothing(self):
        self.refused('synced', self.base / 'OneDrive - Shop' / 'SiteData')
        self.refused('full path', 'SiteData')
        self.refused('business name')
        self.refused('time zone', None, '-Name', 'Shop', '-TimeZone', 'Central')
        self.assertFalse(self.site.exists())

    def test_earlier_records_stop_it(self):
        ledger, desk = self.base / 'Accounting', self.base / 'Desk'
        (ledger / 'data/online').mkdir(parents=True)
        (ledger / 'data/online/directory.sqlite3').touch()
        desk.mkdir()
        (desk / 'desk.sqlite').touch()
        (self.base / 'Updates').mkdir()
        (self.base / 'Updates/installed.json').write_text(json.dumps(
            {'apps': {'Accounting': {'root': str(ledger)}, 'Production-demand-desk': {'root': str(desk)}}}))
        self.refused('Ledger: everything in', None, '-Name', 'Shop', '-TimeZone', 'UTC')
        self.refused('Production Demand Desk:', None, '-Name', 'Shop', '-TimeZone', 'UTC')
        self.assertFalse(self.site.exists())


if __name__ == '__main__':
    unittest.main()
