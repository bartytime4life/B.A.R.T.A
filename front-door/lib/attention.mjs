// Counts what is late or waiting, from the report Operations makes of the records the apps share.
// Operations has no sign-in on this computer either, so nothing is shown here that a sign-in protects.
import { get } from 'node:http';

const limit = 32 * 1024 * 1024;

function read(url) {
  return new Promise((done, fail) => {
    const request = get(url, { agent: false, timeout: 10_000 }, reply => {
      if (reply.statusCode !== 200) { reply.resume(); return fail(Error('No report.')); }
      const parts = [];
      let size = 0;
      reply.on('data', part => { size += part.length; if (size > limit) request.destroy(Error('Too large.')); else parts.push(part); });
      reply.on('end', () => { try { done(JSON.parse(Buffer.concat(parts))); } catch (error) { fail(error); } });
      reply.on('error', fail);
    });
    request.on('timeout', () => request.destroy(Error('No answer.')));
    request.on('error', fail);
  });
}

/** What a person should look at first. `url` is where Operations opens. */
export function summary(report, url) {
  const at = page => new URL('#' + page, url).href;
  const past = line => line.due && line.due < report.today;
  const say = (count, one, many, page, urgent = false) => ({ count, text: count === 1 ? one : many, url: at(page), urgent });
  const orders = new Set(report.orders.filter(line => line.active && past(line)).map(line => line.po)).size;
  // A remaining amount of null means Operations can't tell yet, so that order still counts.
  const sales = report.dispatch.filter(line => line.status === 'confirmed' && past(line) && line.remaining !== 0).length;
  const unread = Object.values(report.feeds).filter(feed => feed.state === 'invalid').length;
  const items = [
    say(sales, 'customer order past its date', 'customer orders past their dates', 'dispatch', true),
    say(orders, 'purchase order past due', 'purchase orders past due', 'orders', true),
    say(report.metrics.dock?.length ?? 0, 'delivery without a receipt', 'deliveries without a receipt', 'overview'),
    say(report.findings.length, 'record to put right', 'records to put right', 'overview'),
    say(unread, 'app whose shared files can’t be read', 'apps whose shared files can’t be read', 'checks', true),
  ];
  return { items: items.filter(item => item.count) };
}

/** Asks Operations at most once a minute, and never makes the page wait for it. */
export function attention({ every = 60_000, ask = read } = {}) {
  let found = null, asked = -Infinity, busy = false;
  return async (apps, demo) => {
    const app = apps.find(app => app.id === 'operations');
    if (app?.state !== 'running' || !app.url.startsWith('http://127.0.0.1:')) { found = null; asked = -Infinity; return null; }
    if (!busy && performance.now() - asked > every) {
      busy = true;
      asked = performance.now();
      ask(new URL('/api/report', app.url))
        // Operations without a folder shows its own sample. Those counts must never pass for real ones.
        .then(report => { found = Boolean(report.demo) === demo ? summary(report, app.url) : null; })
        .catch(() => { found = null; })
        .finally(() => { busy = false; });
    }
    return found;
  };
}
