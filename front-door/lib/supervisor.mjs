// Starts, watches and stops the apps. It only ever stops a program it started itself.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { catalog, repository } from './catalog.mjs';
import { find, places, python } from './find.mjs';
import { probe } from './probe.mjs';

export class Refused extends Error {}

const keep = 4000; // Characters of output remembered for each app.
const suiteSettings = /^(SALES|DESK|PURCHASING|SHIPPING|OPERATIONS|WORKFLOW|LEDGER|CMMS|SAFETY|TRAINING|PAYROLL|PORTAL|SUPPORT|WF|SUITE|CENTRAL|DB|SUPPLIER|ACCOUNTING|TLS|TEAM|QBO|XERO|BARTA|MAINSPRING)_|^(PORT|DEMO_PORT|PUBLIC_ORIGIN)$/i;

export class Supervisor {
  #apps = new Map();
  #scratch = null;

  constructor({ demo = false, env = process.env, apps = catalog, parents = places(env, demo), startLimit = 60_000, stopLimit = 8000, retry = 2000 } = {}) {
    Object.assign(this, { demo, env, parents, startLimit, stopLimit, retry, closing: false });
    for (const app of apps) this.#apps.set(app.id, { app, child: null, opened: false, output: '', failure: null, stopping: null });
  }

  #get(id) {
    const entry = this.#apps.get(id);
    if (!entry) throw new Refused('Unknown app.');
    return entry;
  }

  #plan(app) {
    const mode = this.demo ? app.sample : typeof app.live === 'function' ? app.live(this.env) : app.live;
    const setting = mode.portSetting ?? app.portSetting;
    // PORT is shared by several apps, so a value meant for one of them must not move the others.
    const chosen = !this.demo && setting && setting !== 'PORT' ? Number(this.env[setting]) : NaN;
    const port = Number.isInteger(chosen) && chosen > 0 && chosen < 65536 ? chosen : mode.port;
    const origin = this.demo ? null : this.env[mode.originSetting ?? app.originSetting];
    const url = origin && /^https?:\/\//.test(origin) ? origin : `http://127.0.0.1:${port}${mode.path ?? '/'}`;
    return { ...mode, port, setting, url, elsewhere: Boolean(origin) };
  }

  #settings(app, plan) {
    // Sample apps must never see the settings that point at real records.
    const env = this.demo
      ? Object.fromEntries(Object.entries(this.env).filter(([name]) => !suiteSettings.test(name)))
      : { ...this.env };
    if (plan.setting === 'PORT' || (this.demo && plan.setting)) env[plan.setting] = String(plan.port);
    else if (!this.demo) delete env.PORT;
    if (this.demo) {
      env.CENTRAL_BACKUP_ON_START = '0';
      if (app.sampleSettings) {
        this.#scratch ??= mkdtempSync(join(tmpdir(), 'barta-sample-'));
        const folder = join(this.#scratch, app.id);
        mkdirSync(folder, { recursive: true });
        Object.assign(env, app.sampleSettings(folder));
      }
    }
    return env;
  }

  async #look(entry) {
    const { app, child, failure, stopping } = entry;
    const plan = this.#plan(app);
    const folder = find(app, this.parents);
    const row = { id: app.id, group: app.group, name: app.name, about: app.about, port: plan.port, folder };
    if (this.demo && app.sampleNote) row.note = app.sampleNote;
    if (stopping) return { ...row, state: 'stopping' };
    let there = await probe(plan.port, app.title);
    // An app with a public address may answer only under that name, so its title can't be read here.
    if (there === 'other' && plan.elsewhere) there = 'app';
    if (there === 'app' && child && entry.child === child) entry.opened = true;
    if (there === 'app') return { ...row, state: 'running', url: plan.url, ours: Boolean(entry.child) };
    if (entry.child && entry.child === child) return { ...row, state: 'starting' };
    if (there === 'other') return { ...row, state: 'blocked', reason: `Another program is using port ${plan.port}. Close it, then try again.` };
    if (!folder) return { ...row, state: 'absent', repository: repository(app) };
    const reason = this.#obstacle(app, folder);
    if (reason) return { ...row, state: 'blocked', reason };
    if (failure) return { ...row, state: 'failed', reason: failure, output: entry.output.trim() };
    return { ...row, state: 'stopped' };
  }

  #obstacle(app, folder) {
    const reason = app.blocked?.({ env: this.env, demo: this.demo, folder });
    if (reason) return reason;
    if (app.runtime === 'python' && !python(folder, this.env))
      return `It needs one setup step. Open its own ${this.demo ? 'Demo' : 'Launch'}.cmd once, then come back.`;
    return null;
  }

  status() {
    return Promise.all([...this.#apps.values()].map(entry => this.#look(entry)));
  }

  async start(id) {
    const entry = this.#get(id);
    if (this.closing) throw new Refused('B.A.R.T.A is closing.');
    if (entry.child) return;
    // Reserve the slot before waiting, so two quick clicks can't start two copies.
    if (entry.reserved) return;
    entry.reserved = true;
    try {
      const { app } = entry;
      const now = await this.#look(entry);
      if (now.state === 'running') return;
      if (now.state === 'absent') throw new Refused(`${app.name} isn’t installed on this computer.`);
      if (now.state === 'blocked') throw new Refused(now.reason);
      if (this.closing) throw new Refused('B.A.R.T.A is closing.');
      this.#launch(entry, now.folder);
    } finally { entry.reserved = false; }
  }

  #launch(entry, folder) {
    const { app } = entry;
    const plan = this.#plan(app);
    const program = app.runtime === 'python' ? python(folder, this.env) : process.execPath;
    entry.output = '';
    entry.failure = null;
    entry.opened = false;
    const child = spawn(program, plan.args, {
      cwd: folder, env: this.#settings(app, plan), windowsHide: true, // A tied app stops when this pipe closes, which happens even if B.A.R.T.A is ended by force.
      stdio: [plan.args.includes('--tied') ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    });
    child.stdin?.on('error', () => {});
    entry.child = child;
    const remember = chunk => { entry.output = (entry.output + chunk).slice(-keep); };
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', remember);
    const timer = setTimeout(async () => {
      if (entry.child !== child || entry.stopping) return;
      let there = await probe(plan.port, app.title);
      // A busy app can miss one answer, so ask a few more times before stopping it.
      for (let tries = 4; there === 'other' && !plan.elsewhere && !entry.opened && tries; tries--) {
        await new Promise(done => setTimeout(done, this.retry));
        there = await probe(plan.port, app.title);
      }
      if (there === 'app' || (there === 'other' && (plan.elsewhere || entry.opened))) return;
      if (entry.child !== child || entry.stopping) return;
      entry.failure = there === 'free' ? 'It didn’t open in time, so B.A.R.T.A stopped it.'
        : 'It opened but didn’t show its page in time, so B.A.R.T.A stopped it.';
      this.#end(entry);
    }, this.startLimit);
    timer.unref();
    const gone = message => {
      clearTimeout(timer);
      if (entry.child !== child) return;
      entry.child = null;
      if (message && !entry.stopping) entry.failure ??= message;
    };
    child.on('error', error => gone(`It couldn’t be started: ${error.message}`));
    // An app that restarts itself after an update exits cleanly and comes back on the same port.
    child.on('exit', (code, signal) => gone(code ? `It stopped with an error (code ${code}).`
      : signal ? `Something outside B.A.R.T.A stopped it (${signal}).` : null));
  }

  #end(entry) {
    const { child } = entry;
    if (!child) return Promise.resolve();
    return entry.stopping ??= new Promise(done => {
      const force = setTimeout(() => child.kill('SIGKILL'), this.stopLimit);
      const finish = () => { clearTimeout(force); entry.stopping = null; done(); };
      if (child.exitCode !== null || child.signalCode !== null) return finish();
      child.once('exit', finish);
      // Windows ends an app at once, with no time to tidy up. A tied app closes itself and deletes its records first.
      if (child.stdin) child.stdin.end(); else child.kill('SIGTERM');
    });
  }

  async stop(id) {
    const entry = this.#get(id);
    if (!entry.child) {
      const { state } = await this.#look(entry);
      if (state === 'running') throw new Refused(`${entry.app.name} was opened outside B.A.R.T.A. Close it where it was opened.`);
      return;
    }
    await this.#end(entry);
  }

  async startAll() {
    const results = await Promise.allSettled([...this.#apps.keys()].map(id => this.start(id)));
    const broken = results.find(result => result.status === 'rejected' && !(result.reason instanceof Refused));
    if (broken) throw broken.reason;
  }

  async stopAll() {
    await Promise.all([...this.#apps.values()].map(entry => this.#end(entry)));
  }

  async close() {
    this.closing = true;
    await this.stopAll();
    if (this.#scratch) rmSync(this.#scratch, { recursive: true, force: true, maxRetries: 4 });
    this.#scratch = null;
  }
}
