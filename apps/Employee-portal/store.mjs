// Keeps the engine's tables in memory and writes every change to SQLite in one transaction.
import { DatabaseSync } from 'node:sqlite';
import { memoryTables } from './public/engine.js';

export function openStore(path = ':memory:') {
  const db = new DatabaseSync(path);
  // WITHOUT ROWID stores rows by key. Anonymous answers have random keys, so the
  // file does not keep the order in which people answered.
  db.exec(`PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS records(kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(kind,id)) WITHOUT ROWID`);
  const insert = db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET value=excluded.value');
  const remove = db.prepare('DELETE FROM records WHERE kind=? AND id=?');
  let cache, writing = false, touched = false;
  const load = () => {
    cache = memoryTables();
    for (const r of db.prepare('SELECT kind,id,value FROM records').all()) cache.put(r.kind, r.id, JSON.parse(r.value));
  };
  load();
  const guard = () => { if (!writing) throw Error('Write inside a transaction.'); touched = true; };
  return {
    tables: {
      get: (k, id) => cache.get(k, id), all: k => cache.all(k),
      put(k, id, v) { guard(); insert.run(k, id, JSON.stringify(v)); cache.put(k, id, v); },
      del(k, id) { guard(); remove.run(k, id); cache.del(k, id); },
    },
    /** Runs a synchronous function. An error undoes everything it wrote. */
    write(fn) {
      if (writing) return fn();
      db.exec('BEGIN IMMEDIATE');
      writing = true; touched = false;
      try { const out = fn(); db.exec('COMMIT'); return out; }
      catch (e) { db.exec('ROLLBACK'); if (touched) load(); throw e; }
      finally { writing = false; }
    },
    copyTo: file => db.prepare('VACUUM INTO ?').run(file),
    close: () => db.close(),
  };
}
