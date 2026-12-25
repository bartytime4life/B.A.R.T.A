// Sign-in. Passwords are kept apart from profiles and never reach the pages.
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { need, newId } from './public/engine.js';

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2 };
const secret = () => randomBytes(32).toString('hex');
const hash = s => createHash('sha256').update(s).digest('hex');
const clean = code => String(code ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const twoWeeks = 14 * 864e5, eightHours = 8 * 3600e3;

async function digest(password, salt) {
  need(typeof password === 'string' && password.length >= 10 && password.length <= 256, 'Choose a password with at least 10 characters.');
  return (await derive(password, salt, 64, options)).toString('hex');
}

export class Accounts {
  constructor(store, engine) { Object.assign(this, { store, engine, sessions: new Map(), attempts: new Map() }); }
  row(login) { return this.store.tables.get('credential', login) ?? {}; }
  put(login, value) { this.store.write(() => this.store.tables.put('credential', login, value)); }

  throttle(login) {
    const now = Date.now();
    for (const [key, e] of this.attempts) if (e.until < now) this.attempts.delete(key);
    for (const [key, max] of [['*', 60], ['@' + login, 8]]) {
      const e = this.attempts.get(key) ?? { count: 0, until: now + 60e3 };
      need(e.count < max, 'Too many tries. Wait a minute.', 429);
      e.count++;
      this.attempts.set(key, e);
    }
  }
  async verify(input) {
    const login = String(input.login ?? '').trim().toLowerCase().slice(0, 48);
    this.throttle(login);
    const row = this.row(login);
    // Unknown names take as long as known ones.
    const given = await derive(String(input.password ?? '').slice(0, 256), row.salt ?? secret(), 64, options);
    need(row.password && timingSafeEqual(Buffer.from(row.password, 'hex'), given) && this.engine.person(login)?.active &&
      this.row(login).salt === row.salt, 'Check the username and password.', 401);
    this.attempts.delete('@' + login);
    return login;
  }
  async setPassword(login, password) {
    const salt = secret(), value = await digest(password, salt), { recovery } = this.row(login);
    this.put(login, { salt, password: value, ...(recovery ? { recovery } : {}) });
    this.revoke(login);
  }
  /** A start code lets somebody choose a password without e-mail. It works once, for two weeks. */
  code(login) {
    const code = newId(10);
    this.put(login, { ...this.row(login), code: hash(code), until: Date.now() + twoWeeks });
    return code.slice(0, 5) + '-' + code.slice(5);
  }
  /** The way back in for an administrator who forgets the password. It works once and has no end date. */
  recoveryCode(login) {
    const code = newId(20);
    this.put(login, { ...this.row(login), recovery: { code: hash(code), made: new Date().toISOString() } });
    return code.match(/.{4}/g).join('-');
  }
  recovery(login) { return this.row(login).recovery?.made ?? null; }
  forget(login) { const { recovery, ...row } = this.row(login); if (recovery) this.put(login, row); }
  /** Takes a start code, or an administrator's recovery code. */
  async redeem(input) {
    const login = String(input.login ?? '').trim().toLowerCase().slice(0, 48);
    this.throttle(login);
    const given = hash(clean(input.code)), valid = () => {
      const row = this.row(login), person = this.engine.person(login);
      return person?.active && (row.code === given && row.until > Date.now() || person.role === 'admin' && row.recovery?.code === given);
    };
    need(valid(), 'Check the username and code. A code works once, and a start code lasts two weeks.', 401);
    const salt = secret(), value = await digest(input.password, salt);
    need(valid(), 'That code was just used.', 409);
    this.put(login, { salt, password: value });
    this.revoke(login);
    return login;
  }
  hasPassword(login) { return !!this.row(login).password; }
  open(login) {
    const key = secret();
    for (const [id, s] of this.sessions) if (s.until < Date.now()) this.sessions.delete(id);
    this.sessions.set(key, { login, until: Date.now() + eightHours });
    return key;
  }
  current(key) {
    const s = this.sessions.get(key);
    if (s?.until > Date.now()) {
      const p = this.engine.person(s.login);
      if (p?.active) return p;
    }
    this.sessions.delete(key);
    return null;
  }
  revoke(login) { for (const [id, s] of this.sessions) if (s.login === login) this.sessions.delete(id); }
}
