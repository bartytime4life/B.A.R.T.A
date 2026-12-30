from contextlib import closing
import re
from tests.test_online import OnlineTest


class Steps(OnlineTest):
    def test_history_membership_stale_and_reopen(self):
        with closing(self.store.books(self.company,dict(name='Owner',id=1,email='owner@example.com'),'/test')) as db, db:
            from src import app
            app.post(db,'2026-01-01','Private','run-1',{'6000':100,'1000':-100})
            db.execute("INSERT INTO payroll_sources VALUES(1,'test-fixture',0)")
        path = self.base+'/payroll-review-1'
        self.assertIn(b'Review import #1',self.owner.get(self.base+'/job-review')[1])
        viewer = self.member('view@example.com','accountant')
        self.assertEqual(viewer.get(path)[0],403)
        self.assertEqual(viewer.post(path)[0],403)
        self.assertEqual(self.join('outside@example.com').get(path)[0],404)
        before = self.owner.get(self.base+'/books')
        for name in ['Claim review','Request evidence','Propose resolution','Reopen']:
            body = self.owner.get(path)[1]
            self.assertNotIn(b'Private',body)
            token, version = re.search(rb'data-source="(.*?)" data-version="(.*?)"',body).groups()
            data = dict(source=token.decode(),version=int(version))
            self.assertEqual(self.owner.post(path,step='Approve payroll',**data)[0],400)
            self.assertEqual(self.owner.post(path,step=name,**data)[0],201)
            self.assertEqual(self.owner.post(path,step=name,**data)[0],409)
        self.assertEqual(before,self.owner.get(self.base+'/books'))
        self.assertIn(b'Reopen</p>',self.owner.get(path)[1])
        self.assertEqual(self.owner.get(self.base+'/payroll-review-2')[0],404)
