// Sends e-mail through the company's own mail server. Messages wait in the database until the server took them.
import { connect, isIP } from 'node:net';
import { connect as secure } from 'node:tls';
import { hostname } from 'node:os';
import { randomUUID } from 'node:crypto';

const address = s => typeof s === 'string' && s.length <= 120 && /^[^\s<>()",;:\\@\u0000-\u001f\u007f-\uffff]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s);
const local = host => ['127.0.0.1', 'localhost', '[::1]'].includes(host);

export function configuration(env) {
  const { PORTAL_SMTP_URL: raw, PORTAL_MAIL_FROM: from } = env;
  if (!raw && !from) return null;
  // The address holds a password, so it is never repeated in a message.
  const url = raw && URL.parse(raw);
  if (!url || !['smtp:', 'smtps:'].includes(url.protocol) || !url.hostname || !address(from))
    throw Error('Set PORTAL_SMTP_URL, such as smtps://user:password@mail.example.com, and PORTAL_MAIL_FROM, such as portal@example.com, together.');
  const tls = url.protocol === 'smtps:';
  return { host: url.hostname, port: Number(url.port) || (tls ? 465 : 587), tls, from, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password) };
}

const refused = (reply, text) => Object.assign(Error('The mail server answered: ' + text.slice(0, 200)), { code: reply });
const encoded = s => '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=';
/** A header word may hold 75 characters, so a long subject becomes several. */
const subjectLine = s => { const parts = []; let now = ''; for (const c of s.replace(/[\r\n]+/g, ' ')) { if (Buffer.byteLength(now + c) > 42) { parts.push(now); now = ''; } now += c; } return [...parts, now].map(encoded).join('\r\n '); };
const message = (config, m) => ['From: <' + config.from + '>', 'To: <' + m.to + '>', 'Subject: ' + subjectLine(m.subject), 'Date: ' + new Date(m.made).toUTCString().replace('GMT', '+0000'),
  'Message-ID: <' + m.id + '@' + config.from.split('@')[1] + '>', 'Auto-Submitted: auto-generated', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
  Buffer.from(m.text).toString('base64').replace(/.{76}/g, '$&\r\n')].join('\r\n');

/** One connection for all messages. sent(m) or failed(m) is called as the server answers each. */
async function transmit(config, messages, { sent, failed }) {
  let socket, text = '', waiting = null, broken = null;
  const fail = e => { broken ??= e; waiting?.no(broken); waiting = null; };
  const read = () => {
    const end = /^\d{3}(?: .*)?\r?\n/m.exec(text);
    if (!waiting || !end) return;
    const all = text.slice(0, end.index + end[0].length);
    text = text.slice(all.length);
    waiting.ok([Number(end[0].slice(0, 3)), all]);
    waiting = null;
  };
  const listen = s => {
    socket = s;
    s.setTimeout(20e3, () => s.destroy(Error('The mail server does not answer')));
    s.on('data', part => { text += part.toString('latin1'); if (text.length > 65536) s.destroy(Error('The mail server sent too much')); else read(); });
    s.on('error', fail);
    s.on('close', () => fail(Error('The mail server closed the connection')));
  };
  const answer = () => new Promise((ok, no) => { if (broken) return no(broken); waiting = { ok, no }; read(); });
  const say = async (line, ...good) => {
    socket.write(line + '\r\n');
    const [code, all] = await answer();
    if (!good.includes(code)) throw refused(code, all.trim());
    return all;
  };
  const host = config.host.replace(/^\[|\]$/g, ''), name = /^[a-z0-9.-]+$/i.test(hostname()) ? hostname() : 'localhost';
  const called = isIP(host) ? {} : { servername: host };
  const safe = s => new Promise((ok, no) => { s.once('secureConnect', ok); s.once('error', no); });
  try {
    if (config.tls) { const s = secure({ host, port: config.port, ...called }); listen(s); await safe(s); } else listen(connect(config.port, host));
    const [code, all] = await answer();
    if (code !== 220) throw refused(code, all.trim());
    let can = await say('EHLO ' + name, 250);
    if (!config.tls && /^250[ -]STARTTLS\b/im.test(can)) {
      await say('STARTTLS', 220);
      const plain = socket;
      for (const e of ['data', 'error', 'close', 'timeout']) plain.removeAllListeners(e);
      text = ''; // Nothing said before encryption counts after it.
      const s = secure({ socket: plain, host, ...called });
      listen(s);
      await safe(s);
      can = await say('EHLO ' + name, 250);
    } else if (!config.tls && !local(config.host)) throw Error('The mail server offers no encryption');
    if (config.user) {
      if (/^250[ -]AUTH\b.*\bPLAIN\b/im.test(can)) await say('AUTH PLAIN ' + Buffer.from('\0' + config.user + '\0' + config.password).toString('base64'), 235);
      else { await say('AUTH LOGIN', 334); await say(Buffer.from(config.user).toString('base64'), 334); await say(Buffer.from(config.password).toString('base64'), 235); }
    }
    for (const m of messages) {
      try {
        await say('MAIL FROM:<' + config.from + '>', 250);
        await say('RCPT TO:<' + m.to + '>', 250, 251);
        await say('DATA', 354);
        await say(message(config, m) + '\r\n.', 250);
        sent(m);
      } catch (e) {
        if (!e.code || broken) throw e;
        failed(m, e);
        await say('RSET', 250);
      }
    }
    socket.write('QUIT\r\n');
  } finally { socket?.on('error', () => {}); socket?.end(); setTimeout(() => socket?.destroy(), 1000).unref(); }
}

const pauses = [1, 5, 15, 60], day = 864e5;
export function mail(store, config) {
  const { tables } = store;
  let running = null, issue = '', last = '';
  const waiting = () => tables.all('mail');
  const drop = m => store.write(() => tables.del('mail', m.id));
  const later = m => store.write(() => tables.put('mail', m.id, { ...m, tries: m.tries + 1, next: Date.now() + pauses[Math.min(m.tries, pauses.length - 1)] * 60e3 }));
  async function deliver() {
    for (const m of waiting()) if (Date.now() - m.made > day) { issue = 'Some e-mail was given up after a day'; drop(m); }
    const due = waiting().filter(m => m.next <= Date.now()).sort((a, b) => a.made - b.made);
    if (!due.length) return;
    const left = new Set(due);
    try {
      let bad = '';
      await transmit(config, due, {
        sent: m => { left.delete(m); drop(m); last = new Date().toISOString(); },
        // A 5xx answer is final, for example for an address that no longer exists.
        failed: (m, e) => { left.delete(m); bad = e.message; if (e.code >= 500) drop(m); else later(m); },
      });
      issue = bad;
    } catch (e) { issue = e.message; for (const m of left) later(m); }
  }
  return {
    enabled: !!config,
    /** Call it inside the change it belongs to, so that both are stored or neither. */
    add(to, subject, text) {
      if (!config || !address(to)) return;
      const id = randomUUID();
      store.write(() => tables.put('mail', id, { id, to, subject, text, made: Date.now(), next: 0, tries: 0 }));
    },
    send: () => config ? running ??= deliver().catch(e => { issue = e.message; }).finally(() => { running = null; }) : Promise.resolve(),
    busy: () => !!running,
    summary: () => config ? { enabled: true, from: config.from, host: config.host, issue, last, waiting: waiting().length } : { enabled: false },
  };
}
