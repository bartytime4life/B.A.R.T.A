// One site, one station and one day. All money is incremental whole USD.
// The only allocator is the one used by the shared packing planner.
import { shiftImpact } from './packing.js';

const natural = n => Number.isSafeInteger(n) && n >= 0;
const date = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)
  && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
export const offers = [
  ['restore', 'Restore uptime', 'Maintenance', 'minutes'],
  ['extra', 'Overtime', 'Operations', 'minutes'],
  ['rush', 'Expedite supply', 'Purchasing', 'units']
];

export function compareRecovery(s) {
  if (s.version !== 1 || s.currency !== 'USD' || !date(s.day) || !natural(s.minutes) ||
      s.minutes > 1440 || !natural(s.down) || s.down > s.minutes || !natural(s.budget) ||
      !['cost','service'].includes(s.goal) || !Array.isArray(s.lines) || !s.lines.length ||
      !Array.isArray(s.gaps)) throw Error('Check the shift date, minutes, USD budget and lines.');
  const ids = new Set();
  const gaps = [...s.gaps];
  for (const l of s.lines) {
    if (!l || (l.hold && l.available !== 0) || typeof l.id !== 'string' || !l.id.trim() || ids.has(l.id) || !natural(l.left) || !l.left ||
        !natural(l.rate) || !l.rate || !natural(l.available) || l.available > l.left ||
        (l.cost != null && !natural(l.cost))) throw Error('Check duplicate references, rates, stock and prices.');
    ids.add(l.id);
    if (l.due != null && typeof l.due !== 'string') throw Error('Invalid deadline.');
    if (!date(l.due)) gaps.push('Missing deadline · ' + l.id);
    else if (l.due <= s.day && l.cost == null) gaps.push('Missing late cost · ' + l.id);
  }
  if (s.first && !ids.has(s.first)) throw Error('Unknown priority line.');
  if (s.checked !== true) gaps.push('Confirm current dates, unique stock allocations and station availability.');
  const target = s.lines.find(l => l.id === s.target);
  const blocked = [], enabled = [];
  for (const [key, label, owner] of offers) {
    const bid = s[key];
    if (!bid) continue;
    if (!natural(bid.amount)) throw Error('Enter whole nonnegative quantities.');
    if (!bid.amount) continue;
    const reason = bid.confirmed !== true ? 'availability unconfirmed' : !natural(bid.price) ? 'missing price' :
      bid.price > s.budget ? 'over budget' :
      key === 'restore' && bid.amount > s.down ? 'exceeds outage' :
      key === 'extra' && bid.amount + s.minutes > 1440 ? 'outside the day' :
      key === 'rush' && (!target || target.hold || target.rushBlocked || bid.amount > target.left - target.available) ? 'check target, hold or shortage' : '';
    if (reason) blocked.push(label + ' · ' + reason);
    else enabled.push({key, label, owner, amount:bid.amount, price:bid.price});
  }
  const choices = [], baseline = s.first || '';
  // Bounded enumeration. A priority change is one first pick, not a full permutation.
  for (let mask = 0; mask < 2 ** enabled.length; mask++) {
    const actions = enabled.filter((_, i) => mask & (1 << i));
    const spend = actions.reduce((sum,a) => sum + BigInt(a.price), 0n);
    if (spend > BigInt(s.budget)) {
      blocked.push(actions.map(a => a.label).join(' + ') + ' · over budget');
      continue;
    }
    const amount = name => actions.find(a => a.key === name)?.amount ?? 0;
    const minutes = s.minutes + amount('extra'), down = s.down - amount('restore');
    const lines = s.lines.map(l => l === target ? {...l, available:l.available + amount('rush')} : l);
    const eligible = lines.filter(l => l.available).sort((a,b) => a.id.localeCompare(b.id));
    const priorities = new Set([baseline]);
    if (s.reorder === true) {
      priorities.add('');
      for (const l of eligible.slice(0,12)) priorities.add(l.id);
    }
    const seen = new Set();
    for (const first of priorities) {
      const plan = shiftImpact(minutes, down, s.day, lines, first);
      const signature = JSON.stringify(plan.rows.map(r => r.id));
      if (seen.has(signature)) continue;
      seen.add(signature);
      const names = actions.map(a => a.label);
      if (first !== baseline) names.push(first ? first + ' first' : 'Earliest due');
      const total = plan.exposure == null ? null : spend + plan.exposure;
      choices.push({name:names.join(' + ') || 'No intervention', first, actions, spend, total,
        minutes, down, ...plan, key:mask + '/' + first});
    }
  }
  const original = choices[0];
  const cheaper = (a,b) => a === b ? 0 : a < b ? -1 : 1;
  function rank(a,b) {
    if (a.total == null || b.total == null) return Number(a.total == null) - Number(b.total == null);
    const cost = cheaper(a.total,b.total), service = a.dueShort - b.dueShort;
    return (s.goal === 'service' ? service || cost : cost || service) || cheaper(a.spend,b.spend);
  }
  for (const a of choices) {
    a.delta = original.total == null || a.total == null ? null : original.total - a.total;
    a.dominated = a.total != null && choices.some(b => b.total != null && b.total <= a.total &&
      b.dueShort <= a.dueShort && b.spend <= a.spend &&
      (b.total < a.total || b.dueShort < a.dueShort || b.spend < a.spend));
  }
  const ranked = [...choices].sort(rank);
  return {original, choices, ranked, blocked, gaps:[...new Set(gaps)],
    limited:s.reorder === true && s.lines.length > 12,
    best:gaps.length ? null : ranked[0]};
}
