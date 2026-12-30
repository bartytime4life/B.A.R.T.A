import unittest
from contextlib import closing
from src import app


class JobReview(unittest.TestCase):
    def test_aggregate_and_exceptions(self):
        with closing(app.connect(':memory:')) as db:
            app.initialize(db)
            with db:
                db.execute("INSERT INTO jobs(name) VALUES ('A <B>')")
                for i in range(1, 56):
                    app.post(db, '2026-01-01', 'PRIVATE', str(i), {'5000':120,'1000':-120})
                    db.execute("INSERT INTO payroll_sources VALUES(?,?,0)", (i, str(i)))
                db.execute("INSERT INTO entry_jobs VALUES(1,1)")
                for i in (1,2):
                    key = app.post(db,'2026-01-02','cancel',str(i+55),{'5000':-120,'1000':120})
                    db.execute("INSERT INTO reversals VALUES(?,?)", (key,i))
                db.execute("INSERT INTO entry_jobs VALUES(3,1)")
                app.post(db,'2026-01-03','sale','sale',{'1000':700,'4000':-700})
                db.execute("INSERT INTO entry_jobs VALUES(58,1)")
            body, status, _ = app.job_review(db,'')
            self.assertEqual(status, 200)
            self.assertIn(b'A &lt;B&gt;',body)
            self.assertIn(b'5.80',body)
            self.assertNotIn(b'PRIVATE',body)
            self.assertEqual(body.count(b'Entry #'),50)
            self.assertIn(b'?before=6',body)
            older = app.job_review(db,'before=6')[0]
            self.assertEqual(older.count(b'Entry #'),2)
            self.assertNotIn(b'Entry #2',older)
            self.assertEqual(app.job_review(db,'before=0')[1],400)
