import unittest
from contextlib import closing
from src import app


class Period(unittest.TestCase):
    def test_opening_and_correction(self):
        with closing(app.connect(':memory:')) as db:
            app.initialize(db)
            with db:
                for i, (day, n) in enumerate([('2025-12-31',100),('2026-01-01',250),('2026-01-31',-50),('2026-02-01',20)]):
                    app.post(db, day, 'sample', str(i), {'1000':n,'4000':-n})
            rows = app.period_values(db, '2026-01-01', '2026-01-31')
            self.assertEqual(rows['1000'][2:], [100,200])
            self.assertEqual(rows['4000'][2:], [-100,-200])
            body, status, _ = app.period_page(db, 'start=2026-01-01&end=2026-01-31')
            self.assertEqual(status, 200)
            self.assertIn(b'Net income 2.00', body)
            self.assertIn(b'Assets 3.00', body)
            self.assertEqual(app.period_values(db,'','')['1000'][3],320)
            for q in ('start=bad','end=2025-02-29','start=2026-01-01&end=2025-12-01','end=&end=', 'other=test'):
                self.assertEqual(app.period_page(db,q)[1],400)

    def test_overflow_preserves_cents(self):
        with closing(app.connect(':memory:')) as db:
            app.initialize(db)
            with db:
                for i in range(3):
                    app.post(db,'2026-01-01','sample',str(i),{'1000':2**62,'4000':-2**62})
            self.assertEqual(app.period_values(db,'','')['1000'][3],3*2**62)
