export function evidenceGaps(feeds, unknown) {
  const gaps = unknown.length ? ['Dispatch unknown for ' + unknown.join(', ')] : [];
  for (const name of ['desk', 'shipping', 'purchasing']) {
    const feed = feeds?.[name];
    if (!['verified','sample'].includes(feed?.state) || feed.stale) gaps.push('Review ' + name + ' feed');
  }
  if (feeds?.operations?.stale || feeds?.operations?.state === 'invalid') gaps.push('Refresh Operations');
  return gaps;
}
