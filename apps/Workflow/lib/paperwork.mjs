import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireThat } from './problem.mjs';
import { duties } from './steps.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
const read = (db,key) => JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value ?? 'null');
const put = (db,key,value) => db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(key,JSON.stringify(value));
const address = s => typeof s === 'string' && s.length <= 254 && /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s);
function field(s,max) {
  requireThat(typeof s === 'string' && s.trim() && s.length <= max && !s.includes('\0'), 'Check the required fields and lengths.');
  return s.trim();
}
export const tokens = ['title','detail','action','app','duty','assignee','due','refs','sales','evidence','outcome','task','author'];
export const templates = db => read(db,'paper.templates') ?? [];
export function editTemplate(db,input) {
  const list = templates(db);
  const i = list.findIndex(t => t.id === input.id);
  requireThat(!input.id || (i >= 0 && list[i].revision === input.revision), 'Template changed. Refresh before editing.',409);
  if (input.remove === true) {
    requireThat(i >= 0,'Select a template.');
    list.splice(i,1);
  } else {
    const name = field(input.name,80), body = field(input.body,6000);
    requireThat(!list.some((t,j) => i !== j && t.name.toLowerCase() === name.toLowerCase()),'Choose a unique name.');
    requireThat(!/[{}]/.test(body.replace(/\{\{(\w+)\}\}/g, (raw,k) => tokens.includes(k) ? '' : raw)), 'Use the listed placeholders with double braces.');
    requireThat(i >= 0 || list.length < 100,'Remove an unused template first.');
    list[i < 0 ? list.length : i] = { id:list[i]?.id ?? randomUUID(), revision:randomUUID(), name, body };
  }
  put(db,'paper.templates',list);
}
export function renderTemplate(db,input,form,task,author) {
  if (!input.template) return null;
  const t = templates(db).find(t => t.id === input.template && t.revision === input.revision);
  requireThat(t,'Template changed. Refresh and review the new version.',409);
  const values = { ...form, app:form.app || (form.source === 'finding' ? 'Operations' : 'Workflow'),
    duty:duties[form.duty], task, author };
  const text = t.body.replace(/\{\{(\w+)\}\}/g, (_,k) => {
    const value = values[k];
    return (Array.isArray(value) ? value.join(', ') : value) || '(none)';
  });
  requireThat(text.length <= 32000,'Shorten the document or reduce repeated fields.');
  return { id:t.id, revision:t.revision, name:t.name, text };
}
function signature(input,document) {
  const name = field(input.signature,100);
  requireThat(input.consent === true && !/[\r\n]/.test(name),'Type your name and agree to sign electronically.');
  return { name, consent:'I agree to sign this document electronically.', digest:hash(JSON.stringify(document)) };
}
export function signReview(input,entry) {
  return signature(input,{ id:entry.id, task:entry.task, actor:entry.actor, at:entry.at, form:entry.form });
}

export function mailConfig(env) {
  if (!env.WORKFLOW_MAIL_HOST) return null;
  const from = env.WORKFLOW_MAIL_FROM, user = env.WORKFLOW_MAIL_USER, password = env.WORKFLOW_MAIL_PASSWORD;
  let recipients;
  try { recipients = JSON.parse(env.WORKFLOW_MAIL_RECIPIENTS || '{}'); }
  catch { throw Error('Write WORKFLOW_MAIL_RECIPIENTS as JSON, such as {"alex":"alex@example.test"}.'); }
  const port = Number(env.WORKFLOW_MAIL_PORT || 465);
  if (!address(from) || !user || !password || ![465,587].includes(port) ||
      !recipients || Array.isArray(recipients) || typeof recipients !== 'object' || !Object.values(recipients).every(address))
    throw Error('Check Workflow SMTP settings and the recipient directory.');
  return { recipients, external:env.WORKFLOW_EXTERNAL_SIGNING === '1', send(message) {
    return new Promise((resolve,reject) => {
      const child = spawn(env.WORKFLOW_PYTHON || (process.platform === 'win32' ? 'python.exe' : 'python3'),
        ['-I',fileURLToPath(new URL('./notify.py',import.meta.url))],{ windowsHide:true,timeout:30000,stdio:['pipe','ignore','ignore'] });
      child.once('error',reject);
      child.stdin.on('error',reject);
      child.once('close',code => code === 0 ? resolve() : reject(Error('SMTP failed')));
      child.stdin.end(JSON.stringify({ host:env.WORKFLOW_MAIL_HOST, port, from, user, password, ...message }));
    });
  }};
}

export function queueMail(db,mail,event,paper,kind,actor) {
  if (!mail) return;
  const targets = kind === 'Awaiting review' ?
    db.prepare("SELECT login FROM users WHERE active=1 AND role='manager'").all().map(u => u.login) : [actor];
  for (const login of targets) {
    const to = Object.hasOwn(mail.recipients,login) && mail.recipients[login];
    if (to) put(db,'mail:'+event+':'+login,{ login,to,paper,kind,attempts:0,next:0 });
  }
}
export function mailer(db,mail,origin) {
  let busy = false, closed = false;
  async function flush() {
    if (!mail || busy || closed) return;
    busy = true;
    try {
      for (const { key,value } of db.prepare("SELECT key,value FROM settings WHERE key GLOB 'mail:*'").all()) {
        const job = JSON.parse(value);
        if (job.next > Date.now() || job.attempts >= 5) continue;
        const account = db.prepare('SELECT role FROM users WHERE active=1 AND login=?').get(job.login);
        if (!account || mail.recipients[job.login] !== job.to || (job.kind === 'Awaiting review' && account.role !== 'manager')) {
          db.prepare('DELETE FROM settings WHERE key=?').run(key);
          continue;
        }
        try {
          await mail.send({to:job.to,subject:'Workflow #'+job.paper+' - '+job.kind,
            text:'Paperwork #'+job.paper+' - '+job.kind+'. Open Paperwork in Workflow.'+(origin ? '\n'+origin+'/' : '')});
        } catch {
          if (closed) return;
          job.next = Date.now()+60000 * 2 ** job.attempts++;
          put(db,key,job);
          continue;
        }
        if (closed) return;
        db.prepare('DELETE FROM settings WHERE key=?').run(key);
      }
    } finally { busy = false; }
  }
  const run = () => flush().catch(() => console.error('Workflow mail queue unavailable.'));
  const timer = mail && setInterval(run,30000).unref();
  return { run, close(){ closed=true; clearInterval(timer); } };
}

export function externalState(db,id) {
  const invitation = read(db,'invite:'+id);
  if (!invitation) return null;
  const { to,expires,signed } = invitation;
  return { to,expires,signed };
}
export async function invite(board,mail,origin,input,user) {
  const db = board.db;
  requireThat(mail?.external && origin,'Enable external signing and HTTPS first.');
  requireThat(Number.isSafeInteger(input.paper) && address(input.to) && input.share === true,'Confirm the recipient and document.');
  const [p] = board.papers(input.paper);
  requireThat(p?.signature && p.form.document,'Choose a signed custom document.');
  const key = 'invite:'+p.id;
  requireThat(!read(db,key)?.signed,'Already signed.',409);
  const token = randomBytes(32).toString('hex');
  const item = { to:input.to, expires:Date.now()+72*3600000, digest:hash(token), paper:p.id };
  board.transaction(() => {
    put(db,key,item);
    board.log(p.task,user.login,'Requested external signature on paperwork #'+p.id);
  });
  try {
    await mail.send({to:item.to,subject:'Workflow signature request #'+p.id,
      text:'Review and sign within 72 hours. Keep this private link to yourself.\n'+origin+'/sign#'+p.id+'.'+token});
  } catch {
    if (db.isOpen && read(db,key)?.digest === item.digest) db.prepare('DELETE FROM settings WHERE key=?').run(key);
    requireThat(false,'Invitation delivery failed. Check email settings and resend.',502);
  }
}
export function guest(board,mail,input) {
  const db = board.db;
  const match = typeof input.link === 'string' && /^([1-9]\d{0,14})\.([a-f0-9]{64})$/.exec(input.link);
  const key = match && 'invite:'+match[1];
  const item = key && read(db,key);
  requireThat(mail?.external && item && item.expires > Date.now() && item.digest === hash(match[2]),'This invitation is invalid, expired or already used.',403);
  const [p] = board.papers(item.paper);
  const { name,text } = p.form.document;
  const document = { paper:p.id,name,text };
  if (input.action === 'view') return document;
  requireThat(input.action === 'sign','Choose a signing action.');
  const signed = { ...signature(input,document), at:board.now() };
  board.transaction(() => {
    put(db,key,{ to:item.to,signed });
    board.log(p.task,null,'External signature recorded for paperwork #'+p.id);
    queueMail(db,mail,'external-'+p.id,p.id,'External signature received',p.actor);
  });
  return { ok:true };
}
