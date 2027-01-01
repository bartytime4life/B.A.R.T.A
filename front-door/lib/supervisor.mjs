// Starts, watches and stops the apps. It only ever stops a program it started itself.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { catalog, repository } from './catalog.mjs';
import { find, places, python } from './find.mjs';
import { probe } from './probe.mjs';
import { NetworkError } from './network.mjs';

export class Refused extends Error {}

const keep = 4000; // Characters of output remembered for each app.

// The app's own last error message, so the reason can be read without opening the stack trace under it.
function said(output) {
  const found = [...output.matchAll(/^(?:[A-Za-z]*Error): (.+)$/gm)].at(-1)?.[1].trim();
  return found ? ` It said: ${found.length > 240 ? found.slice(0, 239) + '…' : found}` : '';
}
const suiteSettings = /^(SALES|DESK|PURCHASING|SHIPPING|OPERATIONS|WORKFLOW|LEDGER|CMMS|SAFETY|TRAINING|PAYROLL|PORTAL|SUPPORT|WF|SUITE|CENTRAL|DB|SUPPLIER|ACCOUNTING|TLS|TEAM|QBO|XERO|BARTA|MAINSPRING)_|^(PORT|DEMO_PORT|PUBLIC_ORIGIN)$/i;

export class Supervisor {
  #apps = new Map();
  #scratch = null;

  constructor({ network = null, demo = false, env = process.env, apps = catalog, parents = places(env, demo), startLimit = 60_000, stopLimit = 8000, retry = 2000 } = {}) {
    Object.assign(this, { network, demo, env, parents, startLimit, stopLimit, retry, closing: false });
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
    const port = this.network?.config.ports[app.id] ?? (Number.isInteger(chosen) && chosen > 0 && chosen < 65536 ? chosen : mode.port);
    const origin = this.demo ? null : this.env[mode.originSetting ?? app.originSetting];
    if(this.network && !this.demo && Object.entries(this.env).some(([key,value])=>value && suiteSettings.test(key) && (/(?:_ORIGIN|_CERT|_KEY|TEAM_IP|DB_HOST|LEDGER_URL)$/.test(key) || /_URL$/.test(key) && /^https:/.test(value) || /_(?:BIND|HOST)$/.test(key) && value!=='127.0.0.1')))throw new Refused('Existing team, TLS or database settings need their own approved setup. Local network setup leaves them unchanged and does not start the apps.');
    if(this.network && origin)throw new Refused(`${app.name} already uses a shared address. Keep its HTTPS setup; do not replace it with local network setup.`);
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
    if(this.network) {
      Object.assign(env,this.network.environment());
      if(plan.setting)env[plan.setting]=String(plan.port);
      if(app.id==='purchasing' || app.id==='shipping' || app.id==='desk')env[this.demo?'DEMO_PORT':'PORT']=String(plan.port);
      if(app.id==='accounting' && !this.demo)env.LEDGER_PORT=String(plan.port);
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
    let there = this.network?.held.has(app.id) ? 'free' : await this.#probe(entry);
    // An app with a public address may answer only under that name, so its title can't be read here.
    if (there === 'other' && plan.elsewhere) there = 'app';
    if (there === 'app' && child && entry.child === child) entry.opened = true;
    if (there === 'app') return { ...row, state: 'running', url: plan.url, ours: Boolean(entry.child) };
    if (entry.child && entry.child === child) return { ...row, state: 'starting' };
    if (there === 'other') return { ...row, state: 'blocked', reason: `Another program is using port ${plan.port}. Leave it running and choose another port in Network setup.` };
    if (!folder) return { ...row, state: 'absent', repository: repository(app) };
    const reason = this.#obstacle(app, folder);
    if (reason) return { ...row, state: 'blocked', reason };
    if (failure) return { ...row, state: 'failed', reason: failure + said(entry.output), output: entry.output.trim() };
    return { ...row, state: 'stopped' };
  }

  async #probe(entry) {
    const plan=this.#plan(entry.app);
    if(!this.network)return probe(plan.port,entry.app.title);
    try {
      const response=await fetch(`http://127.0.0.1:${plan.port}/api/suite-identity`,{signal:AbortSignal.timeout(1500),redirect:'error'});
      const value=await response.json();
      return value.installation===this.network.config.id && value.app===entry.app.id ? 'app':'other';
    }catch {return await probe(plan.port,/^$/)==='free'?'free':'other';}
  }

  hasChildren() {return [...this.#apps.values()].some(x=>x.child || x.reserved);}
  async configureNetwork(input) {
    if(!this.network)throw new Refused('Open Network setup first.');
    if(this.configuring || this.hasChildren())throw new Refused('Stop the apps before changing their ports.');
    this.configuring=true;
    let completed;this.networkChange=new Promise(done=>{completed=done;});
    try{
      if((await this.status()).some(x=>x.state==='running'))throw new Refused('Stop the apps before changing their ports.');
      await this.network.configure(input);
    }catch(e){if(e instanceof NetworkError)throw new Refused(e.message);throw e;}finally{this.configuring=false;completed();}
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
    const entry=this.#get(id);
    if(entry.starting)return entry.starting;
    const pending=this.#start(id);entry.starting=pending;
    try{return await pending;}finally{if(entry.starting===pending)entry.starting=null;}
  }

  async #start(id) {
    const entry = this.#get(id);
    if(this.configuring)throw new Refused('Network setup is saving. Try starting the app after it finishes.');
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
      if(this.network)await this.network.release(id);
      this.#launch(entry, now.folder);
      if(this.network) {
        const end=Date.now()+this.startLimit;
        while(!this.closing && entry.child && Date.now()<end && await this.#probe(entry)!=='app')await new Promise(r=>setTimeout(r,80));
        if(this.closing)throw new Refused('B.A.R.T.A is closing.');
        if(!entry.child || await this.#probe(entry)!=='app') {
          await this.#end(entry);
          await this.network.reserve(id).catch(()=>{});
          throw new Refused(`${app.name} did not become ready at its selected address. No other program was stopped. Check Network setup.`);
        }
        entry.opened=true;
      }
    } finally { entry.reserved = false; }
  }

  #launch(entry, folder) {
    const { app } = entry;
    const plan = this.#plan(app);
    const program = app.runtime === 'python' ? python(folder, this.env) : process.execPath;
    entry.output = '';
    entry.failure = null;
    entry.opened = false;
    let args=[...plan.args];
    if(this.network && this.demo && app.id==='operations')args=['server.mjs','--demo','--port',String(plan.port)];
    if(this.network && this.demo && app.id==='accounting')args.push('--port',String(plan.port));
    const child = spawn(program, args, {
      cwd: folder, env: this.#settings(app, plan), windowsHide: true, // A tied app stops when this pipe closes, which happens even if B.A.R.T.A is ended by force.
      stdio: [args.includes('--tied') ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    });
    child.stdin?.on('error', () => {});
    entry.child = child;
    const remember = chunk => { entry.output = (entry.output + chunk).slice(-keep); };
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', remember);
    const timer = setTimeout(async () => {
      if (entry.child !== child || entry.stopping) return;
      let there = await this.#probe(entry);
      // A busy app can miss one answer, so ask a few more times before stopping it.
      for (let tries = 4; there === 'other' && !plan.elsewhere && !entry.opened && tries; tries--) {
        await new Promise(done => setTimeout(done, this.retry));
        there = await this.#probe(entry);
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
    if(this.network && !this.closing)await this.network.reserve(id);
  }

  async startAll() {
    const previous=new Set([...this.#apps].filter(([,x])=>x.child).map(([id])=>id));
    const results = await Promise.allSettled([...this.#apps.keys()].map(id => this.start(id)));
    if(this.network && results.some(x=>x.status==='rejected')) {
      await Promise.all([...this.#apps].filter(([id])=>!previous.has(id)).map(async ([id,x])=>{await this.#end(x);await this.network.reserve(id).catch(()=>{});}));
      throw new Refused('The apps could not all start. The apps started by this attempt were stopped. Check the reported conflicts before trying again.');
    }
    const broken = results.find(result => result.status === 'rejected' && !(result.reason instanceof Refused));
    if (broken) throw broken.reason;
  }

  async stopAll() {
    await Promise.all([...this.#apps].map(async ([id,entry])=>{await this.#end(entry);if(this.network && !this.closing)await this.network.reserve(id);}));
  }

  async close() {
    this.closing = true;
    await this.networkChange;
    await this.stopAll();
    await Promise.allSettled([...this.#apps.values()].map(x=>x.starting).filter(Boolean));
    if (this.#scratch) rmSync(this.#scratch, { recursive: true, force: true, maxRetries: 4 });
    this.#scratch = null;
    await this.network?.close();
  }
}
