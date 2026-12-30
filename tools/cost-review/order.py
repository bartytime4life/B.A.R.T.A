"""Follow the Northline rehearsal, including the reverse index for shared sources."""
import json
from pathlib import Path
import sys


def trace(report, controls):
    if (report['site']['site'] != 'northline-test' or controls['site'] != 'northline-test'
            or report['exportId'] != controls['exportId'] or controls['currency'] != 'USD'
            or report['findings'] or not report['checks']
            or any(c['state'] != 'checked' for c in report['checks'])):
        raise ValueError('unverified company or export')
    for name in ['inventory', 'payables']:
        if controls[name]['source'] != controls[name]['ledger']:
            raise ValueError(name)
    index = {r['id']: r for r in report['records']}
    if len(index) != len(report['records']):
        raise ValueError('duplicate record')
    reverse, orders = {}, {}
    for order in report['sales']:
        refs = order['refs']
        if order['id'] in orders or not refs or set(refs)-index.keys():
            raise ValueError('orphan or duplicate order')
        orders[order['id']] = refs
        for ref in refs:
            reverse.setdefault(ref, []).append(order['id'])
    return dict(orders=orders, reverse=reverse, inventory=controls['inventory'],
                payables=controls['payables'], checks=len(report['checks']),
                margin='ABSTAIN — no matched net revenue and historical cost by shipment')


if __name__ == '__main__':
    root = Path(sys.argv[1])
    report = json.loads((root/'review.json').read_text())
    controls = json.loads((root/'export/controls.json').read_text())
    result = trace(report, controls)
    assert result['reverse']['PAY-0001'] == ['SO-1001']
    for bad in [dict(controls, exportId='stale'), dict(controls, payables=dict(source=1, ledger=2))]:
        try:
            trace(report, bad)
        except ValueError:
            continue
        raise AssertionError('mismatch accepted')
    try:
        trace(dict(report, records=[]), controls)
    except ValueError:
        pass
    else:
        raise AssertionError('orphan accepted')
    print(json.dumps(result))
