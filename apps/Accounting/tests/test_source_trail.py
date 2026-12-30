from src import app
from tests.test_sorting import Books


class Trail(Books):
    def test_linked_payment_and_credit(self):
        key = self.document('invoice','A&1','50')
        bill = self.document('bill','B','20')
        self.send('/payments',dict(document=key,amount='50',code='1000',date='2026-01-05'))
        self.send('/credits',dict(document=key,date='2026-01-06',code='1000',reason='Return',
                                  items=[dict(item=0,amount='30')]))
        with self.db:
            self.db.execute("INSERT INTO invoice_shipments VALUES(1,0,'SH<1>',1)")
            self.db.execute("INSERT INTO bill_orders VALUES(2,0,'PO-3',2)")
            self.db.execute("INSERT INTO jobs(name) VALUES('Trial')")
            self.db.executemany("INSERT INTO entry_jobs VALUES(?,1)", [(key,), (bill,)])
        early = app.recent_page(self.db,'/recent-3')[0]
        for text in (b'Shipment SH&lt;1&gt;',b'Purchase order PO-3',b'Invoice A&amp;1',
                     b'Payment #3',b'Credit #4'):
            self.assertIn(text,early)
        current = app.recent_page(self.db,'/recent')[0]
        self.assertIn(b'Refund #5',current)
        self.assertIn(b'Original #1',current)
        report = app.job_review(self.db,'')[0]
        self.assertIn(b'Latest #4',report)
        self.assertIn(b'Latest #2',report)
        self.assertIn(b'Income 20.00',report)
        self.assertIn(b'Expenses 20.00',report)

    def test_reverse_lookup_indexes_after_reopen(self):
        app.initialize(self.db)
        for table, column in [('documents','void_entry'),('credits','refund_entry'),('undone_payments','document')]:
            first = [self.db.execute(f'PRAGMA index_info("{row[1]}")').fetchone()[2]
                     for row in self.db.execute(f'PRAGMA index_list("{table}")')]
            self.assertIn(column,first)
