import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { requireThat } from './problem.mjs';
import { duties } from './steps.mjs';

const derive = promisify(scrypt);
const secret = () => randomBytes(32).toString('hex');
const fingerprint = code => createHash('sha256').update(String(code ?? '').toLowerCase().replace(/[^0-9a-f]/g, '')).digest('hex');
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2 };
const roles = ['manager','member','viewer'];

function normalize(login) {
  requireThat(typeof login === 'string' && /^[a-zA-Z0-9_.-]{2,48}$/.test(login),
    'Use 2–48 letters, digits, dots, underscores or hyphens for the username.');
  return login.toLowerCase();
}

function normalizeDuties(list = []) {
  requireThat(Array.isArray(list) && list.every(d => typeof d === 'string' && Object.hasOwn(duties, d)), 'Select duties from the list.');
  return JSON.stringify([...new Set(list)]);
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
      password BLOB NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      duties TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT NOT NULL)`);
  }
  empty() { return !this.db.prepare('SELECT 1 FROM users LIMIT 1').get(); }
  list() { return this.db.prepare('SELECT login,role,active,duties FROM users ORDER BY login').all()
    .map(u => ({ ...u, duties:JSON.parse(u.duties) })); }
  user(login) { return this.db.prepare('SELECT * FROM users WHERE login=? AND active=1').get(login); }
  async create(input, first = false) {
    const login = normalize(input.login);
    const role = first ? 'manager' : input.role;
    requireThat(roles.includes(role), 'Select a team role.');
    const work = normalizeDuties(role === 'viewer' ? [] : input.duties);
    const salt = secret();
    const hash = await digest(input.password, salt);
    requireThat(!first || this.empty(), 'Setup has already finished.', 409);
    requireThat(this.db.prepare('INSERT OR IGNORE INTO users(login,role,salt,password,duties) VALUES(?,?,?,?,?)')
      .run(login, role, salt, hash, work).changes, 'That username is taken.', 409);
    return { login, role };
  }
  throttle(login) {
    const now = Date.now();
    for (const [key, entry] of this.attempts) if (entry.until < now) this.attempts.delete(key);
    for (const key of [login, '*']) {
      const entry = this.attempts.get(key) ?? { count: 0, until: now + 60_000 };
      requireThat(entry.count < (key === '*' ? 50 : 8), 'Wait a minute before signing in again.', 429);
      entry.count++;
      this.attempts.set(key, entry);
    }
  }
  async verify(input) {
    const login = normalize(input.login);
    this.throttle(login);
    const row = this.user(login);
    const result = await digest(input.password, row?.salt ?? secret());
    requireThat(row && timingSafeEqual(row.password, result) && this.user(login)?.salt === row.salt,
      'Check the username and password.', 401);
    this.attempts.delete(login);
    return { login, role: row.role };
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
      if (row) return { login: row.login, role: row.role, duties: JSON.parse(row.duties) };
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
    requireThat(this.db.prepare('UPDATE users SET active=? WHERE login=?').run(Number(input.active), login).changes, 'Unknown user.');
    if (!input.active) this.forget(login);
    this.revoke(login);
  }
  setDuties(input) {
    const row = this.user(normalize(input.login));
    requireThat(row, 'Unknown or disabled user.');
    requireThat(row.role !== 'viewer', 'Read-only members have no duties.');
    this.db.prepare('UPDATE users SET duties=? WHERE login=?').run(normalizeDuties(input.duties), row.login);
  }
  async password(input, user) {
    await this.verify({ login: user.login, password: input.current });
    const salt = secret();
    const hash = await digest(input.password, salt);
    this.db.prepare('UPDATE users SET salt=?,password=? WHERE login=? AND active=1').run(salt, hash, user.login);
    this.revoke(user.login);
  }
  // Kept in settings, because earlier releases refuse a database with a table they don't know.
  recovery(login) { return this.db.prepare("SELECT value->>'made' AS made FROM settings WHERE key=?").get('recovery:' + login)?.made ?? null; }
  forget(login) { this.db.prepare('DELETE FROM settings WHERE key=?').run('recovery:' + login); }
  // The way back in for a manager who forgets the password. Making a code takes the
  // password, so a screen left open is not enough. A new code replaces the last one.
  async recoveryCode(input, user) {
    const prior = this.user(user.login)?.salt;
    await this.verify({ login: user.login, password: input.current });
    const row = this.user(user.login);
    requireThat(row?.role === 'manager' && row.salt === prior, 'Manager access required.', 403);
    const code = randomBytes(10).toString('hex');
    this.db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)')
      .run('recovery:' + user.login, JSON.stringify({ code:fingerprint(code), made:new Date().toISOString() }));
    return code.match(/.{4}/g).join('-');
  }
  // A code works once. Every open session of the account ends.
  async recover(input) {
    const login = normalize(input.login);
    this.throttle(login);
    const salt = secret();
    const hash = await digest(input.password, salt);
    requireThat(this.db.prepare(`UPDATE users SET salt=?,password=? WHERE login=? AND active=1 AND role='manager'
      AND EXISTS (SELECT 1 FROM settings WHERE key='recovery:' || login AND value->>'code'=?)`).run(salt, hash, login, fingerprint(input.code)).changes,
      'Check the username and recovery code. A code works once.', 401);
    this.forget(login);
    this.attempts.delete(login);
    this.revoke(login);
    return { login, role: 'manager' };
  }
}
