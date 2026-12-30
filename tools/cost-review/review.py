"""Private in-memory rehearsal. No posting, authentication or transport."""
from collections import Counter
from hashlib import sha256
import json


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def preview(company, payroll, raw, books, approval, history):
    """Trusted local snapshots only. Approval is an independently supplied fixture."""
    fingerprint = sha256(raw.encode()).hexdigest()
    check(company and approval['company'] == company and approval['owner'] is True
          and approval['reviewer'] is True and approval['policy'] == 'USD-demo-v1', 'authority')
    check(payroll['approvedAt'] and approval['source'] == payroll['source']
          and approval['file'] == fingerprint and approval['revision'] == payroll['previous']
          and approval['split'] == digest(payroll['saved']), 'source')
    check(not payroll.get('reversal') and not payroll['offset'], 'reversal requires separate review')
    matches = [p for p in books['payroll_sources'] if p['file_sha256'] == fingerprint]
    check(len(matches) == 1, 'missing or duplicate source')
    entry = matches[0]['entry']
    check(entry == approval['entry'] and not any(r['entry'] == entry for r in books['reversals'])
          and not any(r['entry'] == entry for r in books['entry_jobs']), 'entry already assigned or reversed')
    journal, = [e for e in books['entries'] if e['id'] == entry]
    check(journal['day'] == payroll['payday'] and digest(journal) == approval['journal'], 'journal')
    prior = [r for r in history if r['company'] == company and
             (r['source'] == payroll['source'] or r['file'] == fingerprint or r['entry'] == entry)]
    check(all(r['source'] == payroll['source'] and r['file'] == fingerprint and r['entry'] == entry
              and r['revision'] == i for i, r in enumerate(prior, 1))
          and payroll['previous'] == len(prior)+1, 'duplicate or stale revision')
    jobs = {j['id']: j for j in books['jobs'] if j['active']}
    components = {c['key']: c for c in payroll['components']}
    totals, units, grouped = Counter(), Counter(), Counter()
    for part in payroll['saved']:
        c = components[part['key']]
        job, name, dept, center = approval['directory'][part['job']]
        check(job in jobs and jobs[job]['name'] == name and dept == part['department']
              and center == part['center'], 'review job directory')
        check(type(part['units']) is int and part['units'] > 0 and type(part['cents']) is int
              and part['cents'] >= 0 and part['kind'] in ('direct', 'indirect'), 'allocation')
        label = {'Employer taxes': '6550', 'Reimbursement': '6600'}.get(c['label'], '6500')
        record = approval['evidence'].get((part['key'], part['job'], part['evidence']))
        check(record == (c['worker'], c['unit'], part['units'], center, part['kind']), 'missing evidence')
        totals[c['key']] += part['cents']
        units[c['key']] += part['units']
        grouped[job, label, part['kind']] += part['cents']
    check(set(totals) == set(components) and all(totals[k] == c['cents'] and units[k] == c['units']
          for k, c in components.items()), 'component difference')
    expenses = {a['code'] for a in books['accounts'] if a['kind'] == 'Expense'}
    posted, expected = Counter(), Counter()
    for line in journal['lines']:
        if line['code'] in expenses:
            posted[line['code']] += int(line['cents'])
    for (_, code, _), amount in grouped.items():
        expected[code] += amount
    check(expected == posted and sum(posted.values()) == payroll['total']
          and sum(int(l['cents']) for l in journal['lines']) == 0, 'expense difference')
    return dict(schema=1, company=company, source=payroll['source'], revision=payroll['previous'],
                supersedes=digest(prior[-1]) if prior else None, currency='USD', policy=approval['policy'],
                file=fingerprint, entry=entry, state='HOLD', reversal=None, unassigned=payroll['total'],
                rows=[dict(job=j, account=a, kind=k, cents=v) for (j,a,k),v in sorted(grouped.items())])
