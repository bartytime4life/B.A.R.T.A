import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { requireThat } from './problem.mjs';
// Adapted from Business Suite Workflow accounts.

const derive = promisify(scrypt);
const secret = () => randomBytes(32).toString('hex');
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2 };
const roles = ['manager','member','viewer'];

function normalize(login) {
  requireThat(typeof login === 'string' && /^[a-zA-Z0-9_.-]{2,48}$/.test(login),
    'Use 2–48 letters, digits, dots, underscores or hyphens for the username.');
  return login.toLowerCase();
}

async function digest(password, salt) {
  requireThat(typeof password === 'string' && password.length >= 12 && password.length <= 256,
    'Choose a password with 12–256 characters.');
  return derive(password, salt, 64, options);
}

export class Accounts {
  constructor(db) {
    this.db = db;
    this.sessions = new Map();
    this.attempts = new Map();
    db.exec(`CREATE TABLE IF NOT EXISTS users (
      login TEXT PRIMARY KEY, role TEXT NOT NULL, salt TEXT NOT NULL,
      password BLOB NOT NULL, active INTEGER NOT NULL DEFAULT 1
    )`);
    // Learner accounts sit in their own table. An earlier release doesn't know the
    // role and would let them edit, so after a rollback it must not know them at all.
    db.exec(`CREATE TABLE IF NOT EXISTS learners (
      login TEXT PRIMARY KEY, person INTEGER NOT NULL UNIQUE REFERENCES people, salt TEXT NOT NULL,
      password BLOB NOT NULL, active INTEGER NOT NULL DEFAULT 1
    );
    -- Passwords that someone else chose. The owner has to replace them first.
    CREATE TABLE IF NOT EXISTS temporary (login TEXT PRIMARY KEY);`);
  }
  empty() { return !this.db.prepare('SELECT 1 FROM users LIMIT 1').get(); }
  list() {
    return this.db.prepare(`SELECT login,role,active,NULL AS person FROM users
      UNION ALL SELECT login,'learner',active,person FROM learners ORDER BY login`).all()
      .map(({ person, ...row }) => person ? { ...row, person } : row);
  }
  // A learner who was archived can't sign in until they are restored.
  user(login) {
    const row = this.db.prepare('SELECT * FROM users WHERE login=? AND active=1').get(login) ??
      this.db.prepare(`SELECT *,'learner' AS role FROM learners WHERE login=? AND active=1
        AND NOT EXISTS(SELECT 1 FROM archive WHERE kind='person' AND id=person)`).get(login);
    return row && { ...row, temporary: !!this.db.prepare('SELECT 1 FROM temporary WHERE login=?').get(login) };
  }
  table(login) { return this.db.prepare('SELECT 1 FROM users WHERE login=?').get(login) ? 'users' : 'learners'; }
  async create(input, first = false) {
    const login = normalize(input.login);
    const role = first ? 'manager' : input.role;
    const learner = role === 'learner';
    requireThat(learner || roles.includes(role), 'Select a team role.');
    const person = learner ? Number(input.person) : null;

    const salt = secret();
    const hash = await digest(input.password, salt);
    if (!first) requireThat(this.current(input.managerKey)?.role === 'manager', 'Manager access required.', 403);
    requireThat(!first || this.empty(), 'Setup has already finished.', 409);
    requireThat(!this.list().some(u => u.login === login), 'That username is taken.', 409);
    if (learner) {
      requireThat(this.db.prepare(`SELECT 1 FROM people WHERE id=? AND id NOT IN
        (SELECT id FROM archive WHERE kind='person')`).get(person), 'Choose the learner this account belongs to.');
      requireThat(!this.db.prepare('SELECT 1 FROM learners WHERE person=?').get(person), 'This learner already has an account.', 409);
      this.db.prepare('INSERT INTO learners(login,person,salt,password) VALUES(?,?,?,?)').run(login, person, salt, hash);
      this.db.prepare('INSERT OR IGNORE INTO temporary VALUES(?)').run(login);
    } else this.db.prepare('INSERT INTO users(login,role,salt,password) VALUES(?,?,?,?)').run(login, role, salt, hash);
    return { login, role };
  }
  async verify(input) {
    const login = normalize(input.login);
    const now = Date.now();
    for (const [key, entry] of this.attempts) if (entry.until < now) this.attempts.delete(key);
    for (const key of [login, '*']) {
      const entry = this.attempts.get(key) ?? { count: 0, until: now + 60_000 };
      requireThat(entry.count < (key === '*' ? 50 : 8), 'Wait a minute before signing in again.', 429);
      entry.count++;
      this.attempts.set(key, entry);
    }
    const row = this.user(login);
    const result = await digest(input.password, row?.salt ?? secret());
    requireThat(row && timingSafeEqual(row.password, result) && this.user(login)?.salt === row.salt,
      'Check the username and password.', 401);
    this.attempts.delete(login);
    return this.identity(row);
  }
  identity({ login, role, person, temporary }) {
    return { login, role, ...(role === 'learner' && { person }), ...(temporary && { temporary }) };
  }
  session(user) {
    const key = secret();
    for (const [id, s] of this.sessions) if (s.until < Date.now()) this.sessions.delete(id);
    this.sessions.set(key, { user, until: Date.now() + 8 * 3600_000 });
    return key;
  }
  current(key) {
    const s = this.sessions.get(key);
    if (s?.until > Date.now()) {
      const row = this.user(s.user.login);
      if (row) return this.identity(row);
    }
    this.sessions.delete(key);
    return null;
  }
  revoke(login) {
    for (const [id, s] of this.sessions) if (s.user.login === login) this.sessions.delete(id);
  }
  toggle(input, user) {
    const login = normalize(input.login);
    requireThat(login !== user.login && typeof input.active === 'boolean', 'Choose another account.');
    requireThat(this.db.prepare(`UPDATE ${this.table(login)} SET active=? WHERE login=?`).run(Number(input.active), login).changes, 'Unknown user.');
    this.revoke(login);
  }
  async password(input, user) {
    const prior = this.user(user.login)?.salt;
    await this.verify({ login: user.login, password: input.current });
    const salt = secret();
    const hash = await digest(input.password, salt);
    requireThat(this.db.prepare(`UPDATE ${this.table(user.login)} SET salt=?,password=? WHERE login=? AND active=1 AND salt=?`).run(salt, hash, user.login, prior).changes, 'Sign in again.', 401);
    this.db.prepare('DELETE FROM temporary WHERE login=?').run(user.login);
    this.revoke(user.login);
  }
  // A manager gives someone a password to sign in with once. The owner then chooses their own.
  // Without a managerKey this is the command for whoever runs the computer.
  async reset(input, manager) {
    const login = normalize(input.login);
    requireThat(login !== manager?.login, 'Use Change password for your own account.');
    requireThat(this.list().some(u => u.login === login), 'Unknown user.');
    const salt = secret();
    const hash = await digest(input.password, salt);
    if (manager) requireThat(this.current(input.managerKey)?.role === 'manager', 'Manager access required.', 403);
    this.db.prepare(`UPDATE ${this.table(login)} SET salt=?,password=?${manager ? '' : ',active=1'} WHERE login=?`).run(salt, hash, login);
    this.db.prepare('INSERT OR IGNORE INTO temporary VALUES(?)').run(login);
    this.attempts.delete(login);
    this.revoke(login);
  }
}
