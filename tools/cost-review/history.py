"""Private lab history. Input must be an authorized preview, never an upload."""
import json
from review import check, digest


def initialize(db):
    db.execute("""CREATE TABLE reviews(
        company TEXT NOT NULL, source TEXT NOT NULL, revision INTEGER NOT NULL,
        entry INTEGER NOT NULL, file TEXT NOT NULL, body TEXT NOT NULL,
        PRIMARY KEY(company,source,revision),
        UNIQUE(company,entry,revision), UNIQUE(company,file,revision))""")


def read(db, company, source):
    rows = db.execute("""SELECT revision,entry,file,body FROM reviews
        WHERE company=? AND source=? ORDER BY revision""", (company, source))
    history = []
    for i, (revision, entry, file, body) in enumerate(rows, 1):
        r = json.loads(body)
        check(r['company'] == company and r['source'] == source and r['revision'] == revision == i
              and r['entry'] == entry and r['file'] == file and r['state'] == 'HOLD'
              and r['supersedes'] == (digest(history[-1]) if history else None), 'broken history')
        history.append(r)
    return history


def append(db, row):
    with db:
        db.execute('BEGIN IMMEDIATE')
        history = read(db, row['company'], row['source'])
        check(type(row['revision']) is int and row['revision'] == len(history)+1
              and row['state'] == 'HOLD' and row['schema'] == 1, 'duplicate or invalid review')
        check(row['supersedes'] == (digest(history[-1]) if history else None), 'stale parent')
        if history:
            check(all(history[-1][key] == row[key] for key in
                      ('entry','file','currency','policy','unassigned')), 'review source changed')
        check(all(type(p['cents']) is int and p['cents'] >= 0 for p in row['rows'])
              and sum(p['cents'] for p in row['rows']) == row['unassigned'], 'amount mismatch')
        db.execute('INSERT INTO reviews VALUES(?,?,?,?,?,?)',
                   (row['company'], row['source'], row['revision'], row['entry'], row['file'], json.dumps(row)))
