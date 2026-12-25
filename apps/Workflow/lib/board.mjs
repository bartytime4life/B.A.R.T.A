import { queueMail, renderTemplate, signReview } from './paperwork.mjs';
// The team's task list. Steps come from the other apps' files and finish when
// those files show the work is done. People take, hand over and close tasks.
// Nothing here writes to another app.
import { requireThat } from './problem.mjs';
import { duties } from './steps.mjs';

const isoDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && new Date(v).toJSON()?.slice(0,10) === v;
const repeats = { weekly:'every week', monthly:'every month', yearly:'every year' };
const recordId = /^[A-Z]{2,4}-\d{4,9}$/;
const json = value => JSON.stringify(value ?? []);
// The next due date after this one. `day` is the day of the month the task was
// planned for, so the 31st returns after a shorter month.
export function nextDue(due, repeat, day) {
  const date = new Date(due);
  if (repeat === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  else {
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + (repeat === 'yearly' ? 12 : 1));
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, last));
  }
  return date.toJSON().slice(0,10);
}
function clean(value, name, max, required = true) {
  requireThat(value === undefined || typeof value === 'string', `Check the ${name}.`);
  const text = (value ?? '').trim();
  requireThat(!required || text, `Enter a ${name}.`);
  requireThat(text.length <= max, `Keep the ${name} under ${max} characters.`);
  return text;
}

export class Board {
  constructor(db, now = () => new Date()) {
    this.db = db;
    this.now = () => now().toISOString();
    db.exec(`CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE,
      source TEXT NOT NULL CHECK(source IN ('step','finding','manual')), kind TEXT NOT NULL,
      title TEXT NOT NULL, detail TEXT NOT NULL, action TEXT NOT NULL, app TEXT, duty TEXT NOT NULL,
      due TEXT, severity TEXT NOT NULL, confirm INTEGER NOT NULL, refs TEXT NOT NULL, sales TEXT NOT NULL,
      waits TEXT NOT NULL, basis TEXT NOT NULL, seen TEXT, listed INTEGER NOT NULL DEFAULT 1,
      state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','done','closed')), reason TEXT,
      assignee TEXT, version INTEGER NOT NULL DEFAULT 1, opened TEXT NOT NULL, finished TEXT
    );
    CREATE INDEX IF NOT EXISTS open_tasks ON tasks(state);
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, task INTEGER NOT NULL REFERENCES tasks(id), at TEXT NOT NULL,
      actor TEXT, event TEXT NOT NULL, note TEXT
    );
    CREATE INDEX IF NOT EXISTS task_events ON events(task);`);
    // Databases made by earlier versions lack these columns.
    for (const [name, type] of [['blocked','TEXT'], ['repeat','TEXT'], ['repeat_day','INTEGER']]) {
      if (!db.prepare("SELECT 1 FROM pragma_table_info('tasks') WHERE name=?").get(name)) db.exec(`ALTER TABLE tasks ADD COLUMN ${name} ${type}`);
    }
    const columns = db.prepare("SELECT name FROM pragma_table_info('events')").all();
    if (!columns.some(c => c.name === 'signature')) db.exec('ALTER TABLE events ADD COLUMN signature TEXT');
    if (!columns.some(c => c.name === 'paper')) db.exec('ALTER TABLE events ADD COLUMN paper TEXT');
    if (!columns.some(c => c.name === 'decision_for')) db.exec('ALTER TABLE events ADD COLUMN decision_for INTEGER REFERENCES events(id)');
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS paper_decision ON events(decision_for) WHERE decision_for IS NOT NULL;
      CREATE INDEX IF NOT EXISTS submissions ON events(task,id) WHERE paper IS NOT NULL;`);
  }
  transaction(run) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = run(); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  // An empty actor means Workflow itself, following the other apps' records.
  log(task, actor, event, note = null) {
    this.db.prepare('INSERT INTO events(task,at,actor,event,note) VALUES(?,?,?,?,?)').run(task, this.now(), actor, event, note);
  }
  row(r) {
    const { key, basis, seen, repeat_day, ...task } = r;
    return { ...task, next:r.repeat && nextDue(r.due, r.repeat, r.repeat_day), confirm:!!r.confirm, listed:!!r.listed, refs:JSON.parse(r.refs), sales:JSON.parse(r.sales), waits:JSON.parse(r.waits) };
  }
  // Open work, plus what was finished recently enough to look back at.
  list(limit = 200) {
    this.repeatFinished();
    return [...this.db.prepare("SELECT * FROM tasks WHERE state='open' ORDER BY due IS NULL,due,id").all(),
      ...this.db.prepare("SELECT * FROM tasks WHERE state<>'open' ORDER BY finished DESC,id DESC LIMIT ?").all(limit)].map(r => this.row(r));
  }
  // A finished task that repeats brings the next one 14 days before it is due.
  // The next one takes over the repetition, so each task is followed only once.
  repeatFinished() {
    const soon = new Date(Date.parse(this.now()) + 14 * 86400000).toJSON().slice(0,10);
    const ready = this.db.prepare(`SELECT * FROM tasks WHERE source='manual' AND state='closed' AND repeat IS NOT NULL`).all()
      .map(t => ({ ...t, next:nextDue(t.due, t.repeat, t.repeat_day) })).filter(t => t.next <= soon);
    if (ready.length) this.transaction(() => {
      for (const t of ready) {
        const id = Number(this.db.prepare(`INSERT INTO tasks(key,source,kind,title,detail,action,app,duty,due,severity,confirm,refs,sales,waits,basis,assignee,opened,repeat,repeat_day)
          SELECT 'repeat:' || id,source,kind,title,detail,action,app,duty,?,severity,confirm,refs,sales,waits,basis,assignee,?,repeat,repeat_day FROM tasks WHERE id=?`)
          .run(t.next, this.now(), t.id).lastInsertRowid);
        this.db.prepare('UPDATE tasks SET repeat=NULL,version=version+1 WHERE id=?').run(t.id);
        this.dropInactive(id);
        this.log(id, null, `Added again because it repeats ${repeats[t.repeat]}`);
      }
    });
  }
  history(id) {
    this.get(id);
    return this.db.prepare('SELECT at,actor,event,note FROM events WHERE task=? ORDER BY id DESC').all(id);
  }
  get(id) {
    requireThat(Number.isSafeInteger(id), 'Unknown task.', 404);
    const row = this.db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
    requireThat(row, 'Unknown task.', 404);
    return row;
  }

  sync({ steps, settled }) {
    this.transaction(() => {
      const known = new Map(this.db.prepare("SELECT * FROM tasks WHERE source<>'manual'").all().map(r => [r.key, r]));
      const insert = this.db.prepare(`INSERT INTO tasks(key,source,kind,title,detail,action,app,duty,due,severity,confirm,refs,sales,waits,basis,seen,opened)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      const update = this.db.prepare(`UPDATE tasks SET key=?,source=?,kind=?,title=?,detail=?,action=?,app=?,duty=?,due=?,severity=?,confirm=?,refs=?,sales=?,waits=?,
        basis=?,seen=?,listed=1,version=version+1 WHERE id=?`);
      const observed = this.db.prepare('UPDATE tasks SET seen=? WHERE id=?');
      const touched = this.db.prepare('SELECT 1 FROM events WHERE task=? AND actor IS NOT NULL');
      const before = new Map(known);
      for (const s of steps) {
        const facts = {
          key:s.key, source:s.source, kind:s.kind, title:s.title, detail:s.detail, action:s.action, app:s.app, duty:s.duty, due:s.due,
          severity:s.severity, confirm:Number(s.confirm), refs:json(s.refs), sales:json(s.sales),
          waits:json(s.waits), basis:s.basis
        };
        const seen = s.seen ?? null;
        // Reuse the original row when a step gets a new identifier. Keep its
        // assignee, history and any decision still supported by the evidence.
        const row = known.get(s.key) ?? known.get(s.previousKey);
        if (row) known.delete(row.key);
        // Too early to act on. Keep it only if somebody is already working on it.
        if (s.early && (row?.state !== 'open' || !touched.get(row.id))) {
          if (row?.state === 'open') {
            this.db.prepare('DELETE FROM events WHERE task=?').run(row.id);
            this.db.prepare('DELETE FROM tasks WHERE id=?').run(row.id);
          }
          continue;
        }
        if (!row) {
          const { lastInsertRowid } = insert.run(...Object.values(facts), seen, this.now());
          this.log(Number(lastInsertRowid), null, 'Added from the shared records');
          // A buyer who closed the whole return under an earlier version already decided this part.
          const whole = before.get(s.splitFrom);
          if (whole?.duty === 'buyer' && whole.state === 'closed') {
            this.db.prepare("UPDATE tasks SET state='closed',reason=?,finished=? WHERE id=?").run(whole.reason, whole.finished, lastInsertRowid);
            this.log(Number(lastInsertRowid), null, 'Already decided with the return', whole.reason);
          }
          continue;
        }
        // Any change to the evidence invalidates a pending edit. A person's
        // decision to close the task stands until its underlying basis changes.
        const changed = Object.keys(facts).some(field => row[field] !== facts[field]);
        const reopen = row.state === 'done' || (row.state === 'closed' && row.basis !== s.basis);
        if (!changed && row.listed && !reopen) {
          // A later report can repeat a finding without changing the work.
          if (seen !== row.seen) observed.run(seen, row.id);
          continue;
        }
        update.run(...Object.values(facts), seen, row.id);
        if (reopen) {
          this.db.prepare("UPDATE tasks SET state='open',reason=NULL,finished=NULL WHERE id=?").run(row.id);
          this.dropInactive(row.id);
          this.log(row.id, null, row.state === 'closed' ? 'Reopened because the records changed' : 'Reopened because it is needed again', s.detail);
        } else if (!row.listed) this.log(row.id, null, 'Shared records available again', s.detail);
        else this.log(row.id, null, 'Updated from the shared records', s.detail);
      }
      for (const row of known.values()) {
        if (row.state === 'done') continue;
        if (settled({ ...row, refs:JSON.parse(row.refs) }) !== true) {
          if (row.listed) {
            this.db.prepare('UPDATE tasks SET listed=0,version=version+1 WHERE id=?').run(row.id);
            this.log(row.id, null, 'Could not verify the shared records');
          }
          continue;
        }
        this.db.prepare("UPDATE tasks SET state='done',blocked=NULL,listed=1,finished=coalesce(finished,?),version=version+1 WHERE id=?").run(this.now(), row.id);
        if (row.state === 'open') this.log(row.id, null, 'Finished. The shared records no longer need this step');
        else this.log(row.id, null, 'Shared records now confirm this step is finished');
      }
    });
  }

  create(input, user) {
    // The browser sends one ID per form, so a repeated click cannot add a second task.
    requireThat(typeof input.request === 'string' && /^[\w-]{8,64}$/.test(input.request), 'Refresh the page and try again.');
    const key = 'manual:' + user.login + ':' + input.request;
    const title = clean(input.title, 'title', 120), detail = clean(input.detail, 'description', 1200, false);
    requireThat(typeof input.duty === 'string' && Object.hasOwn(duties, input.duty), 'Choose who should do this.');
    const due = input.due ? input.due : null;
    requireThat(due === null || isoDate(due), 'Check the due date.');
    const ref = clean(input.ref, 'record number', 20, false).toUpperCase();
    requireThat(!ref || recordId.test(ref), 'Use a record number such as PO-4002 or SO-1008.');
    const repeat = input.repeat ? input.repeat : null;
    requireThat(repeat === null || (typeof repeat === 'string' && Object.hasOwn(repeats, repeat)), 'Choose how often the task repeats.');
    requireThat(!repeat || due, 'Add a due date for the first time.');
    const refs = json(ref ? [ref] : []), severity = input.urgent === true ? 'high' : 'medium';
    return this.transaction(() => {
      // Older files used manual:<request>. The first event records the
      // creator, even after the task has been assigned to somebody else.
      const prior = this.db.prepare('SELECT * FROM tasks WHERE key=?').get(key) ??
        this.db.prepare(`SELECT * FROM tasks WHERE key=? AND source='manual' AND
          (SELECT actor FROM events WHERE task=tasks.id ORDER BY id LIMIT 1)=?`).get('manual:' + input.request, user.login);
      if (prior) {
        requireThat(prior.title === title && prior.detail === detail && prior.duty === input.duty &&
          prior.due === due && prior.severity === severity && prior.refs === refs && prior.repeat === repeat,
          'This request already created a different task. Refresh before creating a new one.', 409);
        return prior;
      }
      const id = Number(this.db.prepare(`INSERT INTO tasks(key,source,kind,title,detail,action,app,duty,due,severity,confirm,refs,sales,waits,basis,opened,repeat,repeat_day)
        VALUES(?,'manual','manual',?,?,'',NULL,?,?,?,1,?,'[]','[]','',?,?,?)`)
        .run(key, title, detail, input.duty, due, severity, refs, this.now(), repeat, repeat && Number(due.slice(8))).lastInsertRowid);
      this.log(id, user.login, 'Created this task');
      return this.get(id);
    });
  }

  papers(id = null) {
    const rows = this.db.prepare(`SELECT e.id,e.task,e.actor,e.at,e.paper,d.actor reviewer,d.at reviewed,d.event decision,d.signature,d.note feedback,t.version
      FROM events e JOIN tasks t ON t.id=e.task LEFT JOIN events d ON d.decision_for=e.id
      WHERE e.paper IS NOT NULL AND (? IS NULL OR e.id=?) ORDER BY e.id DESC`).all(id,id);
    return rows.map(({ paper, version, signature, ...entry }) => {
      const form = JSON.parse(paper);
      const status = entry.decision ?? (version === form.version ? 'Awaiting review' : 'Superseded');
      return { ...entry, status, title:form.title, refs:form.refs, ...(id ? { form, signature:JSON.parse(signature) } : {}) };
    });
  }

  change(input, user, accounts, mail = null) {
    return this.transaction(() => {
      const task = this.get(input.id);
      const manager = user.role === 'manager', mine = task.assignee === user.login;
      if (input.action !== 'note' || input.version !== undefined) {
        requireThat(task.version === input.version, 'This task or its shared records changed. Refresh and check it.', 409);
      }
      const save = (fields, event, note) => {
        const names = Object.keys(fields);
        this.db.prepare(`UPDATE tasks SET ${names.map(n => n + '=?').join(',')},version=version+1 WHERE id=?`).run(...Object.values(fields), task.id);
        this.log(task.id, user.login, event, note);
      };
      const open = () => requireThat(task.state === 'open', 'This task is already finished.', 409);
      switch (input.action) {
        case 'submitPaper': {
          open();
          requireThat(manager || mine, 'Take the task before submitting paperwork.', 403);
          requireThat(task.listed, 'Check the source records first.', 409);
          const pending = this.db.prepare('SELECT paper FROM events WHERE task=? AND paper IS NOT NULL ORDER BY id DESC LIMIT 1').get(task.id);
          requireThat(!pending || JSON.parse(pending.paper).version !== task.version, 'Already awaiting review.', 409);
          const { title, detail, action, refs, sales, duty, app, due, assignee, blocked, source } = this.row(task);
          const form = { title, detail, action, refs, sales, duty, app, due, assignee, blocked, source,
            version:task.version + 1, evidence:clean(input.evidence, 'record of what you checked', 1200),
            outcome:clean(input.outcome, 'proposed next step', 1200) };
          form.document = renderTemplate(this.db,input,form,task.id,user.login);
          this.db.prepare('UPDATE tasks SET version=version+1 WHERE id=?').run(task.id);
          const submission = this.db.prepare('INSERT INTO events(task,at,actor,event,paper) VALUES(?,?,?,?,?)')
            .run(task.id, this.now(), user.login, 'Submitted paperwork for review', JSON.stringify(form));
          queueMail(this.db,mail,submission.lastInsertRowid,submission.lastInsertRowid,'Awaiting review',user.login);
          break;
        }
        case 'signPaper':
        case 'returnPaper': {
          requireThat(manager, 'Manager access required.', 403);
          requireThat(Number.isSafeInteger(input.paper), 'Choose a submission.');
          const [entry] = this.papers(input.paper);
          requireThat(entry?.task === task.id && entry.status === 'Awaiting review', 'This submission is no longer pending.', 409);
          const decision = input.action === 'signPaper' ? 'Signed off' : 'Returned for changes';
          const note = clean(input.feedback, 'review note', 1200);
          this.db.prepare('UPDATE tasks SET version=version+1 WHERE id=?').run(task.id);
          const signature = input.action === 'signPaper' ? signReview(input,entry) : null;
          const review = this.db.prepare('INSERT INTO events(task,at,actor,event,note,decision_for,signature) VALUES(?,?,?,?,?,?,?)')
            .run(task.id, this.now(), user.login, decision, note, entry.id, JSON.stringify(signature));
          queueMail(this.db,mail,review.lastInsertRowid,entry.id,decision,entry.actor);
          break;
        }
        case 'take':
          open();
          requireThat(!task.assignee || manager, 'Somebody already has this task.', 409);
          save({ assignee:user.login }, 'Took this task');
          break;
        case 'release':
          open();
          requireThat(task.assignee && (mine || manager), 'Only the person who has this task or a manager can release it.', 403);
          save({ assignee:null }, 'Released this task');
          break;
        case 'assign': {
          open();
          requireThat(manager || mine, 'Only the person who has this task or a manager can hand it over.', 403);
          const next = accounts.user(typeof input.assignee === 'string' ? input.assignee : '');
          requireThat(next && next.role !== 'viewer', 'Choose an active team member.');
          save({ assignee:next.login }, 'Gave this task to ' + next.login);
          break;
        }
        case 'note':
          this.log(task.id, user.login, 'Added a note', clean(input.note, 'note', 1200));
          break;
        case 'close': {
          open();
          requireThat(task.listed, 'Cannot close this task until the shared records can be verified.', 409);
          requireThat(mine || manager, 'Take this task before you close it.', 403);
          save({ state:'closed', blocked:null, reason:clean(input.note, 'reason', 1200), finished:this.now() }, task.confirm ? 'Marked done' : 'Closed without the records agreeing', input.note.trim());
          break;
        }
        case 'block':
          open();
          requireThat(mine || manager, 'Take this task before you mark it blocked.', 403);
          save({ blocked:clean(input.note, 'reason', 1200) }, 'Marked blocked', input.note.trim());
          break;
        case 'unblock':
          open();
          requireThat(task.blocked && (mine || manager), 'Only the person who has this task or a manager can unblock it.', 403);
          save({ blocked:null }, 'No longer blocked');
          break;
        case 'stop':
          requireThat(task.repeat, 'This task does not repeat.', 409);
          requireThat(mine || manager, 'Only the person who has this task or a manager can stop it from repeating.', 403);
          save({ repeat:null }, 'Stopped repeating');
          break;
        case 'reopen':
          requireThat(task.state === 'closed', 'Only a task somebody closed can be reopened.', 409);
          save({ state:'open', reason:null, finished:null }, 'Reopened this task');
          this.dropInactive(task.id);
          break;
        default: requireThat(false, 'Unknown action.');
      }
      return this.get(task.id);
    });
  }
  dropInactive(id) {
    this.db.prepare('UPDATE tasks SET assignee=NULL WHERE id=? AND assignee NOT IN (SELECT login FROM users WHERE active=1)').run(id);
  }
  // A disabled account cannot finish its work, so put it back for the team.
  releaseAll(login, actor) {
    this.transaction(() => {
      for (const { id } of this.db.prepare("SELECT id FROM tasks WHERE assignee=? AND state='open'").all(login)) {
        this.db.prepare('UPDATE tasks SET assignee=NULL,version=version+1 WHERE id=?').run(id);
        this.log(id, actor, `Released because ${login}'s account was disabled`);
      }
    });
  }
}
