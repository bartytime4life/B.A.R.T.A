"""Enter one known, made-up record in each app of a test installation, and find it again after a recovery.

    python records.py add   [app ...]     Create the first account and one record in each app
    python records.py check [app ...]     Sign in with the same account and read that record back
    python records.py swap SOURCES TRIAL  Put recovered records in service. SOURCES holds what live.py check printed.

Only for a machine that is thrown away. The app has to be open at its usual address.
"""
import json
import shutil
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

LOGIN, PASSWORD = 'pat', 'practice only 2026'
MARK = 'Recovery check 4711'  # Every app has to show this text again.
PORTS = {'Sales': 4360, 'Purchasing Manager': 4320, 'Shipping & Receiving': 4340, 'Workflow': 4370, 'Accounting': 8765,
         'Production Demand Desk': 4387, 'Maintenance': 4388, 'Compliance & Safety': 4410,
         'Continuing Education & Training': 4400, 'Payroll': 4420, 'Employee Portal': 4430, 'Product Support': 4440}
PIXEL = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6364f8cf500f00'
                      '03860180355a376b0000000049454e44ae426082')
today = date.today()
monday = today - timedelta(today.weekday())


class App:
    def __init__(self, name):
        self.base, self.cookie = f'http://127.0.0.1:{PORTS[name]}', ''

    def __call__(self, path, body=None, raw=None):
        data = raw if raw is not None else json.dumps(body).encode() if body is not None else None
        headers = {'Origin': self.base, 'Cookie': self.cookie}
        if raw is None and body is not None:
            headers['Content-Type'] = 'application/json'
        try:
            with urlopen(Request(self.base + path, data, headers), timeout=30) as answer:
                if answer.headers['Set-Cookie']:
                    self.cookie = answer.headers['Set-Cookie'].split(';')[0]
                content = answer.read()
                return json.loads(content) if 'json' in answer.headers['Content-Type'] else content
        except HTTPError as error:
            raise ValueError(f'{path} answered {error.code}: {error.read()[:300].decode(errors="replace")}') from None


person = dict(login=LOGIN, password=PASSWORD)


def versioned(app, *changes):
    """Apps with a single /api address want the version that the page last saw."""
    for change in changes:
        state = app('/api')
        app('/api', dict(change, version=state.get('version')))


def sales_add(app):
    app('/api/setup', person)
    app('/api/orders', dict(action='create', request='recovery-4711', customer=MARK, shipTo='1 Practice Street',
                            dueDate=str(today + timedelta(60)), lines=[dict(item='Kit', qty=2, price=12345)]))


def sales_read(app):
    app('/api/login', person)
    state = app('/api/refresh')
    order, = [o for o in state['orders'] if o['customer'] == MARK]
    assert order['total'] == 24690, order['total']
    return state


def purchasing_add(app):
    session = app('/api/session')
    if session['setup']:
        app('/api/setup', dict(person, name='Pat Moore', company='Practice Cycles', mode='empty', solo=True))
    else:
        app('/api/login', person)
    now = app('/api/revision')
    app('/api/change', dict(type='vendor', revision=now['revision'], uid=now['uid'], data=dict(
        name=MARK, category='Parts', terms='Net 30', email='', contact='', notes='')))


def purchasing_read(app):
    return app('/api/login', person)


def shipping_add(app):
    app('/api/first', dict(person, name='Pat Moore'))
    app('/api/person', dict(login='sam', password=PASSWORD, name=MARK, role='Receiver'))


def shipping_read(app):
    app('/api/sign-in', person)
    return app('/api/state')


def workflow_add(app):
    app('/api/setup', person)
    app('/api/tasks', dict(action='create', request='recovery-4711', title=MARK, duty='buyer'))


def workflow_read(app):
    app('/api/login', person)
    return app('/api/state')


def accounting_add(app):
    app('/entries', dict(date=str(today), description=MARK, request_id='recovery-4711', lines=[
        dict(code='1000', debit='123.45', credit=''), dict(code='3000', debit='', credit='123.45')]))


def accounting_read(app):
    books = app('/books')
    checking, = [a for a in books['accounts'] if a['code'] == '1000']
    assert checking['balance'] == '12345', checking  # In cents.
    return books


def desk_add(app):
    app('/api/desks', dict(id='recovery', version=0, action=dict(type='create', config=dict(
        name=MARK, unit='unit', profile='manufacture', stocked=True, currency='USD', observed=4, threshold=1.5,
        weekStart=str(monday), timeZone='America/Chicago', strategy='MTO', approved=False, budget=1e6, rate=6000,
        forecast=[0, 0, 0, 5], capacity=dict(Shop=1000), items=[
            dict(name='Kit', lead=1, minutes=10, center='Shop', parts=dict(Tube=2)), dict(name='Tube', lead=1, cost=100)]))))


def desk_read(app):
    return app('/api/desks')


def maintenance_add(app):
    app('/login', dict(user=LOGIN, password=PASSWORD))
    app('/change', dict(action='asset', rev=app('/state')['rev'], id='AX1', name='Pump', zone='West', x=10, y=15, limit=5,
                        interval=20, next=str(today + timedelta(20)), plan='Inspect'))
    app('/change', dict(action='job', rev=app('/state')['rev'], asset='AX1', title=MARK, tech='Lee',
                        due=str(today), priority='Urgent'))


def maintenance_read(app):
    app('/login', dict(user=LOGIN, password=PASSWORD))
    return app('/state')


def safety_record(app):
    versioned(app, dict(action='create', kind='Inspection', title=MARK, area='Shop', description='Made up', ref='', owner='Pat',
                        due=str(today + timedelta(7)), occurred=str(today), priority='Medium', repeat=0, items=''))


def safety_add(app):
    if app('/api').get('setup'):
        app('/api', dict(person, action='setup'))
    safety_record(app)


def safety_read(app):
    state = app('/api')
    if 'user' in state:  # Build 50 has no accounts. Its records wait for the first owner of a later build.
        assert MARK not in json.dumps(state), 'Records can be read without signing in.'
        app('/api', dict(person, action='setup' if state['setup'] else 'login'))
    return app('/api')


def training_add(app):
    app('/api', dict(person, action='setup'))
    versioned(app, dict(action='person', name=MARK, role='Technician', goal=2))


def one_address_read(app):
    app('/api', dict(person, action='login'))
    return app('/api')


def payroll_add(app):
    app('/api', dict(person, action='setup'))
    start = monday - timedelta(14)
    versioned(app,
              dict(action='settings', name='Practice Cycles', frequency='biweekly', weekStart=1, schedule='monthly', futa='0.6',
                   suta='2', sutaBase='14000', provider='adp', adpCode='AB', paychexClient='C1', sole=True),
              dict(action='employee', name=MARK, number='11'),
              dict(action='pay', employee=1, starts=f'{start.year}-01-01', kind='salary', rate='52000'),
              dict(action='tax', employee=1, starts=f'{start.year}-01-01', status='single', stateMethod='percent', stateName='KS',
                   statePercent='5'),
              dict(action='run', kind='regular', start=str(start), end=str(start + timedelta(13)), payday=str(start + timedelta(18))),
              dict(action='submit', run=1), dict(action='approve', run=1))


def payroll_read(app):
    state = one_address_read(app)
    run, = state['runs']
    assert run['status'] == 'approved' and run['totals']['gross'] == 200000, run
    return state


def portal_add(app):
    app('/api', dict(action='begin', company='Practice Cycles', person='Pat Moore', login=LOGIN, password=PASSWORD, blueprint='floor'))
    picture = app('/api/files?name=check.png', raw=PIXEL)['id']
    app('/api', dict(action='save', section='news', data=dict(title=MARK, body='Made up', image=picture),
                     audience=dict(sites=[], teams=[])))


def portal_read(app):
    app('/api', dict(person, action='login'))
    state = app('/api')
    entry, = [i for i in find(state, lambda v: isinstance(v, dict) and v.get('title') == MARK)]
    assert app('/files/' + entry['image']) == PIXEL, 'The picture is different.'
    return state


def support_add(app):
    app('/api', dict(person, action='setup'))
    app('/api', dict(action='case', customer='Kim', subject=MARK, body='Hi', kind='question', channel='email', priority='normal'))


def find(value, wanted):
    if wanted(value):
        yield value
    elif isinstance(value, (dict, list)):
        for part in value.values() if isinstance(value, dict) else value:
            yield from find(part, wanted)


def swap(sources, trial):
    """Rename every live record and put the recovered one in its place, as docs/recovery.md describes."""
    inside = {'projects/Purchasing Manager': 'purchasing.sqlite', 'projects/Shipping & Receiving': 'shipping.sqlite',
              'projects/Production-demand-desk': 'desk.sqlite', 'projects/Accounting': 'data'}
    for line in Path(sources).read_text(encoding='utf-8-sig').splitlines():
        label, _, live = line.partition(' = ')
        if not live or label.startswith('projects/') and label not in inside:
            continue  # The other apps keep nothing in their program folder.
        live, copy = Path(live), Path(trial) / 'data' / label
        if label in inside:
            live, copy = live / inside[label], copy / inside[label]
            if not live.exists() and not copy.exists():
                continue
        assert copy.exists(), f'{label} is not in the recovered folder.'
        for part in [live, *(live.with_name(live.name + end) for end in ('-wal', '-shm', '-journal'))]:
            if part.exists():
                part.rename(part.with_name(part.name + '.before-recovery'))
        (shutil.copytree if copy.is_dir() else shutil.copy2)(copy, live)
        print(f'ok    {label} is back at {live}')


APPS = {
    'Sales': (sales_add, sales_read), 'Purchasing Manager': (purchasing_add, purchasing_read),
    'Shipping & Receiving': (shipping_add, shipping_read), 'Workflow': (workflow_add, workflow_read),
    'Accounting': (accounting_add, accounting_read), 'Production Demand Desk': (desk_add, desk_read),
    'Maintenance': (maintenance_add, maintenance_read), 'Compliance & Safety': (safety_add, safety_read),
    'Continuing Education & Training': (training_add, one_address_read), 'Payroll': (payroll_add, payroll_read),
    'Employee Portal': (portal_add, portal_read), 'Product Support': (support_add, one_address_read),
}

if __name__ == '__main__':
    if sys.argv[1] == 'swap':
        try:
            swap(*sys.argv[2:])
        except Exception as error:
            print(f'FAIL  Putting records back stopped: {type(error).__name__} {error}')
        sys.exit()
    for name in sys.argv[2:] or APPS:
        add, read = APPS[name]
        try:
            app = App(name)
            if sys.argv[1] == 'add':
                add(app)
            shown = json.dumps(read(App(name)), ensure_ascii=False)
            assert MARK in shown, 'The record is not there.'
            print(f'ok    {name}: ' + ('record entered' if sys.argv[1] == 'add' else 'sign-in and record are there'))
        except Exception as error:
            print(f'FAIL  {name}: {type(error).__name__} {error}'.replace('\n', ' ')[:500])
