"""Local queue and financial consistency tests with disposable books."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import sqlite3
import tempfile
import unittest
from src import app


class SnapshotQueue(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / 'books.db'
        with closing(app.connect(self.path)) as db:
            app.initialize(db)

    def test_isolation(self):
        with closing(app.connect(self.path)) as a, closing(app.connect(self.path)) as b, \
                closing(app.connect(str(self.path)+'.other')) as c:
            with app._snapshot_lock(a) as _:
                self.assertTrue(app._snapshot_lock(b).locked())
                self.assertFalse(app._snapshot_lock(c).locked())

    def test_failed_read_and_active_transaction(self):
        with closing(app.connect(self.path)) as db:
            gate = app._snapshot_lock(db)
            db.execute('BEGIN IMMEDIATE')
            with self.assertRaises(sqlite3.OperationalError):
                app.snapshot(db)
            self.assertTrue(db.in_transaction)
            db.rollback()
            db.execute('DROP TABLE lines')
            with self.assertRaises(sqlite3.OperationalError):
                app.snapshot(db)
            self.assertFalse(gate.locked())
            self.assertFalse(db.in_transaction)

    def test_readers_and_committed_entries(self):
        def add():
            with closing(app.connect(self.path)) as db:
                for n in range(24):
                    with db:
                        app.post(db, '2026-01-02', 'Test', str(n), {'1000': 125, '4000': -125})

        def read():
            with closing(app.connect(self.path)) as db:
                view = app.snapshot(db)
                balance = next(int(a['balance']) for a in view['accounts'] if a['code']=='1000')
                self.assertEqual(balance, 125 * len(view['entries']))
                return balance

        with ThreadPoolExecutor(9) as pool:
            writer = pool.submit(add)
            list(pool.map(lambda _: read(), range(32)))
            writer.result()
        self.assertEqual(read(), 3000)

    def test_save_waits_outside_sqlite_and_releases_after_failure(self):
        from threading import Event
        from unittest.mock import patch
        ready, began = Event(), Event()
        real = app._snapshot_lock

        def notify(db):
            gate = real(db)
            ready.set()
            return gate

        def write():
            with closing(app.connect(self.path)) as db:
                db.set_trace_callback(lambda sql: began.set() if sql.startswith("BEGIN") else None)
                app.save(db, "/entries", dict(date="2026-01-01", description="Sale", request_id="one",
                         lines=[dict(code="1000", debit="1", credit=""), dict(code="4000", credit="1", debit="")]))

        with closing(app.connect(self.path)) as db, ThreadPoolExecutor(1) as pool:
            gate = real(db)
            with gate, patch.object(app, "_snapshot_lock", notify):
                future = pool.submit(write)
                self.assertTrue(ready.wait(3))
                self.assertFalse(began.is_set())
            future.result()
            self.assertTrue(began.is_set())
            with self.assertRaises(sqlite3.IntegrityError):
                write()
            self.assertFalse(gate.locked())
            self.assertEqual(db.execute("SELECT COUNT(*) FROM journal").fetchone()[0], 1)

    def test_writer_preference_reader_progress_and_cleanup(self):
        from threading import Event
        gate = app.BookGate()
        order = []

        def take(name, write):
            with gate.lane(write=write):
                order.append(name)

        with ThreadPoolExecutor(6) as pool:
            with gate:
                with self.assertRaises(TimeoutError):
                    with gate.lane(timeout=0):
                        self.fail()
                self.assertEqual(gate.readers, [])
                tasks = [pool.submit(take, "read", False)]
                tasks.extend(pool.submit(take, "write", True) for _ in range(5))
                for _ in range(300):
                    with gate.condition:
                        if len(gate.writers) == 5 and gate.readers:
                            break
                    Event().wait(0.01)
                else:
                    self.fail("workers did not enter the queue")
            for task in tasks:
                task.result()
        self.assertEqual(order, ["write"]*4 + ["read","write"])

    def test_report_overload(self):
        with closing(app.connect(self.path)) as db:
            gate = app._snapshot_lock(db)
            gate.readers.extend(object() for _ in range(16))
            self.assertEqual(app.period_page(db,'')[1],503)
            self.assertFalse(db.in_transaction)
            gate.readers.clear()
            self.assertEqual(app.period_page(db,'')[1],200)
