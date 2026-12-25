import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { need as requireThat } from './problem.mjs';
// Adapted from the accounts in the suite's Workflow and Training apps.

const derive = promisify(scrypt);
const secret = () => randomBytes(32).toString('hex');
const fingerprint = code => createHash('sha256').update(String(code ?? '').toLowerCase().replace(/[^0-9a-f]/g, '')).digest('hex');
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2 };
const roles = ['owner','preparer','approver','viewer'];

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
    );
    -- One code for each owner who made one. Only its fingerprint is kept.
    CREATE TABLE IF NOT EXISTS recovery (login TEXT PRIMARY KEY, code TEXT NOT NULL, made TEXT NOT NULL)`);
  }
  empty() { return !this.db.prepare('SELECT 1 FROM users LIMIT 1').get(); }
  list() { return this.db.prepare('SELECT login,role,active FROM users ORDER BY login').all(); }
  user(login) { return this.db.prepare('SELECT * FROM users WHERE login=? AND active=1').get(login); }
  async create(input, first = false) {
    const login = normalize(input.login);
    const role = first ? 'owner' : input.role;
    requireThat(roles.includes(role), 'Select a team role.');

    const salt = secret();
    const hash = await digest(input.password, salt);
    if (!first) requireThat(this.current(input.managerKey)?.role === 'owner', 'Owner access required.', 403);
    requireThat(!first || this.empty(), 'Setup has already finished.', 409);
    requireThat(this.db.prepare('INSERT OR IGNORE INTO users(login,role,salt,password) VALUES(?,?,?,?)')
      .run(login, role, salt, hash).changes, 'That username is taken.', 409);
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
      if (row) return { login: row.login, role: row.role };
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
  async password(input, user) {
    const prior = this.user(user.login)?.salt;
    await this.verify({ login: user.login, password: input.current });
    const salt = secret();
    const hash = await digest(input.password, salt);
    requireThat(this.db.prepare('UPDATE users SET salt=?,password=? WHERE login=? AND active=1 AND salt=?').run(salt, hash, user.login, prior).changes, 'Sign in again.', 401);
    this.revoke(user.login);
  }
  recovery(login) { return this.db.prepare('SELECT made FROM recovery WHERE login=?').get(login)?.made ?? null; }
  forget(login) { this.db.prepare('DELETE FROM recovery WHERE login=?').run(login); }
  // The way back in for a owner who forgets the password. Making a code takes the
  // password, so a screen left open is not enough. A new code replaces the last one.
  async recoveryCode(input, user) {
    const prior = this.user(user.login)?.salt;
    await this.verify({ login: user.login, password: input.current });
    const row = this.user(user.login);
    requireThat(row?.role === 'owner' && row.salt === prior, 'Owner access required.', 403);
    const code = randomBytes(10).toString('hex');
    this.db.prepare('INSERT OR REPLACE INTO recovery VALUES(?,?,?)').run(user.login, fingerprint(code), new Date().toISOString());
    return code.match(/.{4}/g).join('-');
  }
  // A code works once. Every open session of the account ends.
  async recover(input) {
    const login = normalize(input.login);
    this.throttle(login);
    const salt = secret();
    const hash = await digest(input.password, salt);
    requireThat(this.db.prepare(`UPDATE users SET salt=?,password=? WHERE login=? AND active=1 AND role='owner'
      AND login IN (SELECT login FROM recovery WHERE code=?)`).run(salt, hash, login, fingerprint(input.code)).changes,
      'Check the username and recovery code. A code works once.', 401);
    this.forget(login);
    this.attempts.delete(login);
    this.revoke(login);
    return { login, role: 'owner' };
  }
}
