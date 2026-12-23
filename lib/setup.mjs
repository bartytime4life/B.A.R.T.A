const sources = {
  desk: ['Demand Desk', 'Select the publishing desk and use Publish now.'],
  purchasing: ['Purchasing Manager', 'Check the shared folder and publish from a real workspace.'],
  shipping: ['Shipping & Receiving', 'Check the shared folder in the runnable dock.'],
  ledger: ['Ledger', 'Enable customer sharing in Ledger if the team may see customer details.'],
  operations: ['Operations', 'Run Operations with --watch --report to save a summary.']
};

function quantity(count, label) {
  return count + ' ' + label + (count === 1 ? '' : 's');
}

function publication(snapshot, source, count) {
  if (source === 'operations')
    return 'Saved summary loaded with ' + quantity(count, 'finding') + '. Rerun Operations for current checks.';
  const records = quantity(count, 'distinct record') + '.';
  if (source === 'ledger') return records + ' ' + (snapshot.customers.length
    ? quantity(snapshot.customers.length, 'active customer') + '.' : 'No active customers shared. Check Ledger sharing.');
  if (source === 'purchasing') return records + ' ' + (snapshot.items.length
    ? quantity(snapshot.items.length, 'active item') + '.' : 'No active items shared. Check Purchasing.');
  return records + ' Published files verified.';
}

// Keep the browser and CLI reports safe to share. Only include fixed messages
// and aggregate counts, never a config object, site, record or exception.
export function setupSummary(config, snapshot) {
  if (config.demo) return { ok: true, mode: 'demo', checks: [
    { name: 'Demo', state: 'sample', note: 'Sample data only. Shared files and order sending are disabled.' }
  ] };
  const mode = config.tls ? 'https' : config.origin ? 'proxy' : 'local';
  const access = {
    local: 'Local access only. For team access, configure private HTTPS after creating the first manager.',
    proxy: 'HTTPS origin configured. Keep Sales on loopback behind the private proxy.',
    https: 'Direct HTTPS configured. Check certificate trust from each team device.'
  };
  const links = Object.keys(config.links ?? {}).length;
  const checks = [
    { name: 'Access', state: 'ok', note: access[mode] },
    snapshot.site
      ? { name: 'Shared site', state: 'ok', note: 'Site settings loaded from site.json.' }
      : { name: 'Shared site', state: 'advice', note: 'Set SALES_DATA_ROOT to the shared site folder to read published files.' },
    config.desk
      ? { name: 'Desk sending', state: 'ok', note: 'Configured. Confirm the desk and matching token on the host before sending.' }
      : { name: 'Desk sending', state: 'advice', note: 'Off. Set SALES_DESK_ID and DESK_POS_TOKEN to send orders.' },
    links
      ? { name: 'App links', state: 'ok', note: quantity(links, 'launch link') + ' configured. Test each in the browser.', count: links }
      : { name: 'App links', state: 'advice', note: 'Use private HTTPS addresses in the optional Sales link settings.' }
  ];
  if (snapshot.site) for (const [source, [name, advice]] of Object.entries(sources)) {
    const { state, count } = snapshot.feeds[source];
    if (state === 'invalid') {
      checks.push({ source, name, state: 'error', note: source === 'operations'
        ? 'Cannot load the saved summary. Check access and run Operations again.'
        : 'Cannot verify published files. Retry after publication, then check access and repair in the source app.' });
    } else if (state === 'verified') {
      checks.push({ source, name, state: 'ok', count, note: publication(snapshot, source, count) });
    } else {
      checks.push({ source, name, state: 'advice', note: 'No publication found. ' + advice });
    }
  }
  return { ok: !checks.some(row => row.state === 'error'), mode, checks };
}
