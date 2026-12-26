// Counts what is late or waiting, from the report Operations makes of the records the apps share.
// Operations has no sign-in on this computer either, so nothing is shown here that a sign-in protects.
import { get } from 'node:http';

const limit = 32 * 1024 * 1024;

function read(url, signal) {
  return new Promise((done, fail) => {
    const request = get(url, { agent: false, signal, timeout: 10_000 }, reply => {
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
  // Operations subtracts packed units from remaining before they leave the dock.
  // Keep uncertain quantities visible for review. Count a partial pack only once.
  const waiting = report.dispatch.filter(line => line.status === 'confirmed' && line.due &&
    (line.remaining !== 0 || line.packed > 0));
  const sales = waiting.filter(past).length;
  const today = waiting.filter(line => line.due === report.today).length;
  const unread = Object.values(report.feeds).filter(feed => feed.state === 'invalid').length;
  const items = [
    say(sales, 'sale line past due', 'sale lines past due', 'dispatch', true),
    say(today, 'sale line due today', 'sale lines due today', 'dispatch'),
    say(orders, 'purchase order past due', 'purchase orders past due', 'orders', true),
    say(report.metrics.dock?.length ?? 0, 'delivery without a receipt', 'deliveries without a receipt', 'overview'),
    say(report.findings.length, 'record to put right', 'records to put right', 'overview'),
    say(unread, 'app whose shared files can’t be read', 'apps whose shared files can’t be read', 'checks', true),
  ];
  return { items: items.filter(item => item.count) };
}

/** Asks Operations at most once a minute, and never makes the page wait for it. */
export function attention({ every = 60_000, ask = read } = {}) {
  let current;
  return async (apps, demo) => {
    const app = apps.find(app => app.id === 'operations');
    const url = app?.state === 'running' && app.url?.startsWith('http://127.0.0.1:') ? app.url : null;
    if (current && (current.url !== url || current.demo !== demo)) {
      current.request?.abort();
      current = null;
    }
    if (!url) return null;

    // A late callback can only update its own run, even if the same port is reused.
    const run = current ??= { url, demo, found: null, asked: -Infinity, request: null };
    const now = performance.now();
    if (!run.request && now - run.asked > every) {
      run.request = new AbortController();
      run.asked = now;
      ask(new URL('/api/report', url), run.request.signal)
        // Operations without a folder shows its own sample. Only accept an explicit match.
        .then(report => { run.found = report.demo === demo ? summary(report, url) : null; })
        .catch(() => { run.found = null; })
        .finally(() => { run.request = null; });
    }
    return run.found;
  };
}
