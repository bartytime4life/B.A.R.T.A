"""Exercise a private disposable job with serial costs, returns and warranty work."""
from contextlib import closing
from pathlib import Path
import json
import sys
import tempfile

from stock import example
sys.path.insert(0, str(Path('apps/Accounting').resolve()))
from src import app


def money(cents):
    return f'{cents//100}.{cents%100:02}'


def run(db):
    app.initialize(db)
    for code, name, kind in [('1200','Raw stock','Asset'), ('1210','Assembly','Asset'),
                             ('1220','Finished stock','Asset'), ('2300','Labor due','Liability'),
                             ('6700','Machine repairs','Expense'), ('6800','Warranty','Expense')]:
        app.save(db, '/accounts', dict(code=code, name=name, kind=kind))
    app.save(db, '/jobs', dict(name='Synthetic batch'))
    job, = app.snapshot(db)['jobs']
    events = example()['history']
    close, final = events[-2]['cents'], events[-1]['cents']
    links = {}

    def record(ref, debit, credit, amount, assigned=False, date='2026-12-31'):
        lines = [dict(code=str(debit), debit=money(amount), credit=''),
                 dict(code=str(credit), debit='', credit=money(amount))]
        app.save(db, '/entries', dict(date=date, description=ref, request_id=ref, lines=lines,
                                     posting_job=job['id'] if assigned else None))
        links[ref] = db.execute('SELECT id FROM journal WHERE request_id=?', (ref,)).fetchone()[0]

    record('R1 receipt',1200,2000,6000)
    record('F1 freight',1200,2000,605)
    record('VC1 vendor credit',2000,1200,close['vendor'])
    record('M1 issue',1210,1200,2202)
    record('M1 labor',1210,2300,503)
    record('M1 overhead',1210,2000,101)
    record('FG1 completion',1220,1210,close['finished'])
    record('SH1 sale',1100,4000,5000,True)
    record('SH1 cost',5000,1200,close['sold'],True)
    record('WO1 repair',6700,2000,300,True)

    def reconcile(stock):
        books = app.snapshot(db)
        b = {a['code']:int(a['balance']) for a in books['accounts']}
        assert (b['1200'],b['1210'],b['1220'],b['5000']) == (
            stock['south'],stock['WIP'],stock['finished'],stock['sold'])
        assert sum(b.values()) == 0
        return books,b

    _, prior = reconcile(close)
    assert prior['1100']==5000 and prior['1200']==1101
    next_day = '2027-01-02'
    record('CR1 sales credit',4000,1100,2500,True,next_day)
    record('CR1 stock return',1200,5000,close['sold']-final['sold'],True,next_day)
    record('W1 warranty',6800,2000,200,True,next_day)
    record('W1 recovery',2000,6800,75,True,next_day)
    record('PAY1 settlement',1000,1100,2500,False,next_day)
    books,b = reconcile(final)
    assert b['1100']==0 and b['1000']==2500 and b['2000']==-6031
    assigned = {r['entry'] for r in books['entry_jobs'] if r['job']==job['id']}
    income = {'4000','5000','6700','6800'}
    margin = -sum(int(line['cents']) for e in books['entries'] if e['id'] in assigned
                  for line in e['lines'] if line['code'] in income)
    assert margin == 2500-1101-300-125 == 974
    assert len(links)==len(books['entries'])==len(set(links.values()))
    return dict(job=job['id'],margin=margin,entry_by_ref=links,ref_by_entry={v:k for k,v in links.items()},
                attributed=sorted(assigned),closing=prior,after_return=b)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as d, closing(app.connect(d+'/books')) as db:
        print(json.dumps(run(db),indent=2))
