import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

export function requireInput(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), {status});
}

const derive = promisify(scrypt);
const token = () => randomBytes(32).toString('hex');
const keyFor = (password, salt) => derive(password, salt, 64, {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2});
const view = ({login, role}) => ({login, role});

function name(value) {
  requireInput(typeof value === 'string' && /^[a-zA-Z0-9_.-]{2,40}$/.test(value),
    'Use 2–40 letters, digits, dots, hyphens or underscores for the login.');
  return value.toLowerCase();
}

export class Accounts {
  sessions = new Map();
  attempts = new Map();
  constructor(db) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS accounts (
      login TEXT PRIMARY KEY, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      salt TEXT NOT NULL, verifier BLOB NOT NULL
    )`);
  }
  empty() { return !this.db.prepare('SELECT 1 FROM accounts LIMIT 1').get(); }
  list() { return this.db.prepare('SELECT login,role,active FROM accounts ORDER BY login').all(); }
  active(login) { return this.db.prepare('SELECT * FROM accounts WHERE login=? AND active=1').get(login); }
  issue(user) {
    const now = Date.now();
    for (const [key,s] of this.sessions) if (now >= s.expires) this.sessions.delete(key);
    const id = token();
    this.sessions.set(id, {user:view(user), expires:now + 8*3600_000});
    return id;
  }
  current(id) {
    const session = this.sessions.get(id);
    if (session && session.expires > Date.now()) return session.user;
    this.sessions.delete(id);
    return null;
  }
  revoke(login) {
    for (const [id,s] of this.sessions) if (s.user.login === login) this.sessions.delete(id);
  }
  async create(input, first = false, actorId = null) {
    const login = name(input.login), role = first ? 'admin' : input.role;
    requireInput(['admin','operator','viewer'].includes(role), 'Select a role.');
    const {password} = input;
    requireInput(typeof password === 'string' && password.length >= 12 && password.length <= 256,
      'Use a password with 12–256 characters.');
    const salt = token(), verifier = await keyFor(password, salt);
    if (first) requireInput(this.empty(), 'Setup is already complete.', 409);
    else requireInput(this.current(actorId)?.role === 'admin', 'Admin access required.', 403);
    const result = this.db.prepare('INSERT OR IGNORE INTO accounts(login,role,salt,verifier) VALUES(?,?,?,?)')
      .run(login, role, salt, verifier);
    requireInput(result.changes, 'This login already exists.', 409);
    return {login,role};
  }
  async verify(input) {
    const login = name(input.login), now = Date.now();
    for (const [key,rule] of this.attempts) if (rule.end <= now) this.attempts.delete(key);
    for (const key of ['*', login]) {
      const rule = this.attempts.get(key) ?? {used:0, end:now+60_000};
      requireInput(++rule.used <= (key === '*' ? 50 : 8), 'Please wait one minute and retry.', 429);
      this.attempts.set(key, rule);
    }
    const row = this.active(login);
    const password = typeof input.password === 'string' && input.password.length <= 256 ? input.password : '';
    const key = await keyFor(password, row?.salt ?? token());
    requireInput(row && timingSafeEqual(row.verifier, key) && row.salt === this.active(login)?.salt,
      'Check your login and password.', 401);
    this.attempts.delete(login);
    return view(row);
  }
  toggle(input, actor) {
    const login = name(input.login);
    requireInput(login !== actor, 'You cannot disable your own account.');
    requireInput(typeof input.active === 'boolean', 'Choose an account state.');
    const result = this.db.prepare('UPDATE accounts SET active=? WHERE login=? AND active=?')
      .run(Number(input.active), login, Number(!input.active));
    requireInput(result.changes, 'Account changed. Refresh and retry.', 409);
    this.revoke(login);
  }
  async password({current, password}, id) {
    const user = this.current(id);
    await this.verify({login:user.login, password:current});
    requireInput(typeof password === 'string' && password.length >= 12 && password.length <= 256,
      'Use a password with 12–256 characters.');
    const salt = token(), hash = await keyFor(password, salt);
    requireInput(this.current(id), 'Please sign in again.', 401);
    this.db.prepare('UPDATE accounts SET salt=?,verifier=? WHERE login=?').run(salt,hash,user.login);
    this.revoke(user.login);
  }
}
