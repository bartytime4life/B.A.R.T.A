import { createSecureContext } from 'node:tls';
import { configuration } from '../lib/config.mjs';
import { readFeeds } from '../lib/feeds.mjs';
import { setupSummary } from '../lib/setup.mjs';

function failure(name, note) {
  return { ok: false, mode: 'invalid', checks: [{ name, state: 'error', note }] };
}

function inspect() {
  let config;
  try {
    config = configuration(process.env);
    if (config.tls) createSecureContext(config.tls);
  } catch (error) {
    // URL and file errors can include private inputs. Never print the exception.
    if (error.message.includes('SALES_DESK_ID'))
      return failure('Desk sending', 'Check SALES_DESK_ID and DESK_POS_TOKEN or unset the desk ID to disable sending.');
    if (error.message.startsWith('More than one Sales folder'))
      return failure('Sales home', 'More than one Sales folder has orders. Set SALES_HOME to the one to use.');
    if (error.message.includes('SALES_HOME'))
      return failure('Sales home', 'Use an absolute local directory for SALES_HOME.');
    if (error.message.includes('SALES_DATA_ROOT'))
      return failure('Shared site', 'Set SALES_DATA_ROOT to the site folder or unset it for standalone use.');
    if (error.message.includes('between 1 and 65535'))
      return failure('Ports', 'Set SALES_PORT and SALES_DESK_PORT to valid ports between 1 and 65535.');
    if (error.code === 'ERR_INVALID_URL' || error.message.includes('HTTPS origin'))
      return failure('Addresses', 'Check SALES_ORIGIN and app links. Use HTTPS origins without paths or trailing slashes.');
    return failure('HTTPS', 'Check SALES_BIND, SALES_ORIGIN and the listening port. Direct HTTPS needs a readable, matching SALES_CERT and SALES_KEY.');
  }
  let snapshot;
  try {
    snapshot = readFeeds(config.root);
  } catch {
    return failure('Shared site', 'Check SALES_DATA_ROOT, read access and the USD 0.2.x site.json. Use an absolute, unsynced local folder.');
  }
  return setupSummary(config, snapshot);
}

const args = process.argv.slice(2);
const report = args.every(arg => arg === '--json') ? inspect()
  : failure('Usage', 'Run node scripts/check-site.mjs [--json].');
if (args.includes('--json')) {
  console.log(JSON.stringify(report));
} else {
  console.log('Sales setup check · Reads settings and published files only. No database or network tests.');
  for (const check of report.checks) console.log('[' + check.state + ']', check.name, '—', check.note);
}
if (!report.ok) process.exitCode = 2;
