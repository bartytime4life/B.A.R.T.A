// Opt-in snapshots only. Never replace a report or write to a producer's folder.
import { existsSync, linkSync, lstatSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readSite } from './reader.mjs';

export function saveReport(root, report) {
  if (report.demo || readSite(root).site !== report.site.site) throw Error('Report site mismatch.');
  const directory = join(root, 'reconcile');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (!lstatSync(directory).isDirectory()) throw Error('Expected a local reconcile folder.');
  const target = join(directory, 'operations-' + report.today + '-' + report.digest + '.json');
  if (existsSync(target)) return false;
  const partial = join(directory, randomUUID() + '.partial');
  writeFileSync(partial, JSON.stringify({ ...report, records: undefined, orders: undefined, dispatch: undefined, sales: undefined, returns: undefined, stockBreakdown: undefined }, null, 2) + '\n',
    { flag: 'wx', mode: 0o600, flush: true });
  try { linkSync(partial, target); }
  catch (error) { if (error.code === 'EEXIST') return false; throw error; }
  finally { unlinkSync(partial); }
  return true;
}

export function isDue(now, zone, lastDate) {
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' });
  const parts = Object.fromEntries(clock.formatToParts(now).map(p => [p.type, p.value]));
  return parts.hour >= 2 && [parts.year, parts.month, parts.day].join('-') !== lastDate;
}

export function schedule(root, first, report) {
  let lastDate;
  function tick() {
    try {
      if (!isDue(new Date(), first.site.time_zone, lastDate)) return;
      const next = report();
      saveReport(root, next);
      lastDate = next.today;
      console.log('Operations review saved for ' + lastDate);
    } catch (error) { console.error('Nightly review failed. Will retry.', error.message); }
  }
  tick();
  setInterval(tick, 60_000).unref();
}
