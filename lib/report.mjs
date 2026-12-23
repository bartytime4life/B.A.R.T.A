// Read the summary Operations saves with --watch. It is another app's file, so
// check its site, name and shape before turning a finding into someone's task.
import { hash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const limit = 16 * 1024 ** 2;
const text = v => typeof v === 'string' && v.trim().length > 0;
const states = ['checked','partial','unavailable'];

export const siteDate = (zone, now = new Date()) => new Intl.DateTimeFormat('sv-SE',
  { timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit' }).format(now);

// Operations signs its summary with this digest of the files it read.
export const digestOf = (site, today, { feeds, events }) =>
  hash('sha256', JSON.stringify([site, today, feeds, events]));

export function validReport(data, site) {
  return data?.schema === 'operations.report/1' && data.site?.site === site.site &&
    data.site.currency === site.currency && /^\d{4}-\d\d-\d\d$/.test(data.today) &&
    data.feeds !== null && typeof data.feeds === 'object' &&
    Array.isArray(data.checks) && data.checks.every(c => text(c?.code) && states.includes(c.state)) &&
    Array.isArray(data.findings) && data.findings.every(f =>
      [f?.code, f?.title, f?.detail, f?.action, f?.resolver].every(text) &&
      ['low','medium','high'].includes(f.severity) && Array.isArray(f.refs) && f.refs.every(text));
}

export function readReport(root, site) {
  const none = { state:'missing', issue:null, report:null };
  const dir = join(root, 'reconcile');
  const info = lstatSync(dir, { throwIfNoEntry:false });
  if (!info) return none;
  try {
    if (!info.isDirectory()) throw Error('link');
    const names = readdirSync(dir).filter(n => /^operations-\d{4}-\d\d-\d\d-[a-f0-9]{64}\.json$/.test(n));
    if (!names.length) return none;
    const [{ name }] = names.map(name => ({ name, time:lstatSync(join(dir, name)).mtimeMs }))
      .sort((a,b) => b.name.slice(11,21).localeCompare(a.name.slice(11,21)) || b.time - a.time);
    const fd = openSync(join(dir, name), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    let raw;
    try {
      const file = fstatSync(fd);
      if (!file.isFile() || file.size > limit) throw Error('file');
      raw = readFileSync(fd, 'utf8');
    } finally { closeSync(fd); }
    const report = JSON.parse(raw);
    if (report.demo !== false || !validReport(report, site) ||
        name !== `operations-${report.today}-${report.digest}.json`) throw Error('shape');
    return { state:'verified', issue:null, report };
  } catch {
    return { state:'invalid', issue:'The latest Operations summary could not be verified. Save a new one from Operations.', report:null };
  }
}
