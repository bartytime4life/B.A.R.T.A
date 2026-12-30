import unittest
from contextlib import closing
from src import app


class Recent(unittest.TestCase):
    def test_paging(self):
        with closing(app.connect(':memory:')) as db:
            app.initialize(db)
            self.assertIn(b'No journal', app.recent_page(db,'/recent')[0])
            with db:
                for i in range(51):
                    app.post(db,'2026-01-01','<test>',str(i),{'1000':125,'4000':-125})
            first = app.recent_page(db,'/recent')[0]
            self.assertEqual(first.count(b'<summary>'),50)
            self.assertIn(b'recent-2',first)
            self.assertIn(b'Debit 1.25',first)
            self.assertIn(b'Credit 1.25',first)
            self.assertNotIn(b'<test>',first)
            with db:
                app.post(db,'2025-12-31','later','next',{'1000':100,'4000':-100})
            last = app.recent_page(db,'/recent-2')[0]
            self.assertEqual(last.count(b'<summary>'),1)
            self.assertIn(b'#1 ',last)
            for route in ('/recent-0','/recent--1','/recent-9223372036854775808','/recent-x'):
                self.assertEqual(app.recent_page(db,route)[1],400)
