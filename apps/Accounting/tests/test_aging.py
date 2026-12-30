from datetime import date, timedelta
from contextlib import closing
from src import app
from tests.test_sorting import Books


class Aging(Books):
    def report(self, cutoff, ar, ap):
        docs, groups, control, due = app.aged_balances(self.db,date.fromisoformat(cutoff))
        self.assertEqual(control,dict(invoice=ar,bill=ap))
        self.assertEqual([sum(groups[k]) for k in ('invoice','bill')],[ar,ap])
        return docs

    def test_partial_reversal_void_and_restore(self):
        a = self.document('invoice','A','50')
        b = self.document('invoice','B','25')
        c = self.document('bill','C','70')
        self.send('/payments',dict(applies=[dict(document=a,amount='20'),dict(document=b,amount='25')],
                                   code='1000',date='2026-01-05'))
        self.send('/reverse',dict(entry=4,date='2026-01-12'))
        self.send('/void',dict(document=c,date='2026-01-20'))
        self.report('2026-01-01',0,0)
        self.report('2026-01-02',7500,7000)
        self.assertEqual(self.report('2026-01-11',3000,7000)[a]['balance'],3000)
        self.assertEqual(len(self.report('2026-01-12',7500,7000)[a]['events']),2)
        self.report('2026-01-20',7500,0)
        with closing(app.connect(':memory:')) as copy:
            self.db.backup(copy)
            self.assertEqual(app.aging_page(copy,'asof=2026-01-11'),app.aging_page(self.db,'asof=2026-01-11'))

    def test_credit_and_refund(self):
        for i,kind in enumerate(('invoice','bill')):
            key = self.document(kind,str(i),'50')
            self.send('/payments',dict(document=key,amount='40',code='1000',date='2026-01-05'))
            self.send('/credits',dict(document=key,date='2026-01-06',code='1000',reason='Return',
                                      items=[dict(item=0,amount='30')]))
        self.report('2026-01-05',1000,1000)
        docs = self.report('2026-01-06',0,0)
        self.assertEqual(docs[1]['events'][-1][-1],2000)

    def test_boundaries_paging_and_control(self):
        for i in range(51):
            self.document('invoice',str(i),'1','<Client>')
        for days in (0,1,30,31,60,61,90,91,120,121):
            day = date(2026,2,1)+timedelta(days=days)
            groups = app.aged_balances(self.db,day)[1]
            self.assertEqual(groups['invoice'][min(5,(days+29)//30)],5100)
        body = app.aging_page(self.db,'page=2&asof=2026-02-01&party=client')[0]
        self.assertEqual(body.count(b'&lt;Client&gt;'),1)
        self.assertIn(b'Day 7',body)
        with self.db:
            app.post(self.db,'2026-01-10','unlinked','control',{'1100':1,'4000':-1})
        self.assertIn(b'Scenario withheld',app.aging_page(self.db,'asof=2026-02-01')[0])
        for query in ('page=0','asof=bad','party=b&party=a','kind=other','amount=10'):
            self.assertEqual(app.aging_page(self.db,query)[1],400)

    def test_void_before_reversed_payment(self):
        key = self.document('invoice','A','50')
        self.send('/payments',dict(document=key,amount='20',code='1000',date='2026-01-05'))
        self.send('/reverse',dict(entry=2,date='2026-01-12'))
        self.send('/void',dict(document=key,date='2026-01-03'))
        self.report('2026-01-02',5000,0)
        self.report('2026-01-03',0,0)
        docs = self.report('2026-01-05',-2000,0)
        self.assertEqual(docs[key]['events'][0][2], 'Void')
        self.assertIn(b'Scenario withheld',app.aging_page(self.db,'asof=2026-01-05')[0])
        self.report('2026-01-12',0,0)
