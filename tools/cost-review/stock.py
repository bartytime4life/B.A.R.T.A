"""Synthetic serial subledger. Attribution only, no posting or tax policy."""
from collections import Counter
import json
from datetime import date

def replay(events, through):
    units, seen, timeline = {}, set(), []
    basis = 0
    # Stable order breaks same-day ties by supplied journal sequence.
    for day, ref, ids, before, after, cents in sorted(events, key=lambda e: date.fromisoformat(e[0])):
        if day > through:
            continue
        if (ref in seen or not ids or len(ids) != len(set(ids)) or type(cents) is not int
                or cents < 0 or not after or not ref):
            raise ValueError('invalid event')
        seen.add(ref)
        for index, serial in enumerate(sorted(ids)):
            location, value, chain = units.get(serial, (None, 0, []))
            if location != before or (location == 'vendor'):
                raise ValueError('serial unavailable')
            if before and before != after and cents:
                raise ValueError('separate costs from transfers')
            extra = cents // len(ids) + int(index < cents % len(ids))
            units[serial] = after, value + extra, chain + [ref]
        basis += cents
        balances, counts = Counter(), Counter()
        for location, value, _ in units.values():
            balances[location] += value
            counts[location] += 1
        assert sum(balances.values()) == basis
        timeline.append(dict(date=day, event=ref, cents=balances, quantity=counts))
    return dict(history=timeline, serials=units)


def example():
    events = [
        ['2026-12-01','receipt','ABCDEF',None,'north',6000],
        ['2026-12-03','landed freight','ABCDEF','north','north',605],
        ['2026-12-04','transfer','ABC','north','south',0],
        ['2026-12-07','partial shipment','AB','south','sold',0],
        ['2026-12-08','material issue','DE','north','WIP',0],
        ['2026-12-09','labor','DE','WIP','WIP',503],
        ['2026-12-10','overhead','DE','WIP','WIP',101],
        ['2026-12-11','finish','D','WIP','finished',0],
        ['2027-01-02','return','B','sold','south',0],
        ['2026-12-06','vendor credit','F','north','vendor',0]]
    closed = replay(events, '2026-12-31')
    final = replay(events, '2027-01-02')
    assert closed['history'][-1]['cents'] == dict(sold=2202, south=1101, finished=1404, WIP=1402, vendor=1100)
    assert final['history'][-1]['cents'] == dict(sold=1101, south=2202, finished=1404, WIP=1402, vendor=1100)
    assert replay(json.loads(json.dumps(events)), '2027-01-02') == final
    for bad in [events[0], ['2027-01-02','wrong location','A','north','sold',0],
                ['2027-01-02','double return','B','sold','south',0]]:
        try:
            replay(events+[bad], '2027-01-02')
        except ValueError:
            continue
        raise AssertionError('invalid history accepted')
    return final


if __name__ == '__main__':
    print(json.dumps(example()))
