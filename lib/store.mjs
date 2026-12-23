import { hash, randomUUID } from 'node:crypto';

const apps = ['sales', 'desk', 'purchasing', 'shipping', 'ledger', 'operations'];
const statuses = ['todo', 'doing', 'blocked', 'done'];
const priorities = ['high', 'medium', 'low'];

class StoreError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(ok, message, status = 400) {
  if (!ok) throw new StoreError(status, message);
}
function text(value, field, max, required = false, multiline = false) {
  check(typeof value === 'string' && value.length <= max && value.isWellFormed() &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) && (multiline || !/[\r\n\t]/.test(value)),
    `Enter valid text for ${field} (up to ${max} characters).`);
  const result = value.trim();
  check(!required || result, `Enter a value for ${field}.`);
  return result;
}
function dueDate(value) {
  check(value === null || (typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    new Date(value).toJSON()?.slice(0, 10) === value), 'Choose a valid due date.');
  return value;
}
function taskId(value) {
  check(text(value, 'task ID', 200, true) === value, 'Invalid task ID.');
  return value;
}
function manualTask({ app, title, detail = '', priority = 'medium', refs = [] }) {
  check(apps.includes(app), 'Choose an app.');
  check(priorities.includes(priority), 'Choose a priority.');
  check(Array.isArray(refs) && refs.length <= 20, 'Use at most 20 references.');
  return {
    id: 'manual-' + randomUUID(), app, title: text(title, 'title', 140, true),
    detail: text(detail, 'details', 2000, false, true), priority, due: null,
    refs: [...new Set(refs.map(ref => text(ref, 'reference', 100, true)))],
    action: 'Follow up with the assigned team and record the outcome.', evidence: []
  };
}

// Changes in feed order or object property order alone do not reopen work.
function fingerprint(task) {
  return hash('sha256', JSON.stringify([
    task.id, task.app, task.title, task.detail, task.action, task.priority, task.due,
    [...task.refs].sort(), task.evidence.map(e => JSON.stringify([e.label, e.value])).sort()
  ]));
}
function present(source, row, inactive = false) {
  const current = fingerprint(source);
  const changed = !!row && current !== row.fingerprint;
  const reopened = changed && row.status === 'done';
  return {
    ...source, manual: !!row?.manual, version: row?.version ?? 0, fingerprint: current,
    owner: row?.owner ?? '', status: reopened ? 'todo' : row?.status ?? 'todo',
    note: row?.note ?? '', updatedAt: row?.at ?? null, sourceDue: source.due,
    due: row?.override ?? source.due, inactive, changed, reopened
  };
}

// Keep SQLite diagnostics local. Only sanitized messages reach the browser.
function read(fn) {
  try { return fn(); }
  catch (error) {
    if (error instanceof StoreError) throw error;
    throw new StoreError(503, 'Workflow storage unavailable. Check the local database and retry.');
  }
}
function transaction(db, fn) {
  return read(() => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
  });
}

export class Store {
  #db;
  constructor(db, siteId) {
    check(text(siteId, 'site ID', 100, true) === siteId, 'Invalid site ID.');
    this.#db = db;
    transaction(db, () => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS workflow_site (
          singleton INTEGER PRIMARY KEY CHECK(singleton = 1), site TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS workflow_revisions (
          id TEXT NOT NULL, version INTEGER NOT NULL, manual INTEGER NOT NULL,
          source TEXT NOT NULL, fingerprint TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL,
          status TEXT NOT NULL, owner TEXT NOT NULL, note TEXT NOT NULL, due TEXT, override TEXT,
          PRIMARY KEY (id, version)
        ) STRICT;
      `);
      db.prepare('INSERT OR IGNORE INTO workflow_site VALUES(1, ?)').run(siteId);
      check(db.prepare('SELECT site FROM workflow_site WHERE singleton=1').get().site === siteId,
        'This Workflow database belongs to a different site.', 409);
    });
  }

  list(sources) {
    return read(() => {
      const rows = this.#db.prepare(`
        SELECT r.* FROM workflow_revisions r
        JOIN (SELECT id, max(version) AS version FROM workflow_revisions GROUP BY id) USING(id, version)
        ORDER BY r.rowid DESC
      `).all();
      const saved = new Map(rows.map(row => [row.id, row]));
      const seen = new Set();
      const result = sources.map(source => {
        check(!seen.has(taskId(source.id)) && !source.id.startsWith('manual-'), 'Ambiguous source task.', 409);
        seen.add(source.id);
        return present(source, saved.get(source.id));
      });
      for (const row of rows) {
        if (!seen.has(row.id)) result.push(present(JSON.parse(row.source), row, !row.manual));
      }
      return result;
    });
  }

  save(sources, input, actor) {
    check(input && typeof input === 'object' && !Array.isArray(input), 'Expected a handoff.');
    actor = text(actor, 'actor', 120, true);
    const create = !Object.hasOwn(input, 'id');
    const owner = text(create && input.owner === undefined ? '' : input.owner, 'owner', 80);
    const date = dueDate(create && input.due === undefined ? null : input.due);
    const status = create ? 'todo' : input.status;
    check(statuses.includes(status), 'Choose a status.');
    const note = create ? '' : text(input.note, 'note', 2000, ['done', 'blocked'].includes(status), true);
    return transaction(this.#db, () => {
      let source, version = 1, manual = true;
      if (create) {
        source = manualTask(input);
      } else {
        const id = taskId(input.id);
        const last = this.#db.prepare('SELECT * FROM workflow_revisions WHERE id=? ORDER BY version DESC LIMIT 1').get(id);
        manual = !!last?.manual;
        const matches = sources.filter(s => s.id === id);
        check(!matches.length || (!manual && matches.length === 1 && !id.startsWith('manual-')), 'Ambiguous source task.', 409);
        source = manual ? JSON.parse(last.source) : matches[0];
        check(source, 'This task is no longer active. Refresh the board.', last ? 409 : 404);
        check(input.version === (last?.version ?? 0) && input.fingerprint === fingerprint(source),
          'This task or its source changed. Refresh before saving.', 409);
        version = input.version + 1;
      }
      // Store the actual due date for history, even if the producer revises it later.
      const row = {
        version, manual: Number(manual), fingerprint: fingerprint(source), at: new Date().toISOString(),
        status, owner, note, due: date ?? source.due, override: date === source.due ? null : date
      };
      this.#db.prepare(`
        INSERT INTO workflow_revisions(id, version, manual, source, fingerprint, at, actor, status, owner, note, due, override)
        VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(source.id, version, row.manual, JSON.stringify(source), row.fingerprint, row.at, actor, status, owner,
        note, row.due, row.override);
      return present(source, row);
    });
  }

  history(id) {
    return read(() => this.#db.prepare(`
      SELECT at, actor, status, owner, note, version, due FROM workflow_revisions WHERE id=? ORDER BY version DESC
    `).all(taskId(id)).map(row => ({ ...row })));
  }
}
