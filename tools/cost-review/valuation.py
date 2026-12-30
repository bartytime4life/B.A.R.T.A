"""Compare a fixed rail production order. All money is integer cents."""
import json


def allocate(total, count, used):
    if not 0 <= used <= count or count <= 0 or total < 0:
        raise ValueError('invalid quantity')
    return (total * used * 2 + count) // (count * 2)


def run(method):
    # Two receipts of 10 rails, $1 freight on each. The serial pick takes B first.
    lots = [(10, 10000+100), (10, 14000+100)]
    # Two rails per assembly, two assemblies per rack. Three racks built.
    issued = 2 * 2 * 3
    total = sum(cost for qty, cost in lots)
    if method in ('FIFO', 'B first'):
        remaining = issued
        material = 0
        for qty, cost in (lots if method == 'FIFO' else reversed(lots)):
            take = min(remaining, qty)
            material += allocate(cost, qty, take)
            remaining -= take
        if remaining:
            raise ValueError('short stock')
    elif method == 'Average':
        material = allocate(total,20,issued)
    else:
        raise ValueError('unknown method')
    labor, overhead = 6000, 3000
    # Two completed, one unfinished. Equal conversion cost for this example only.
    batch = material + labor + overhead
    complete = allocate(batch,3,2)
    returned = allocate(complete,2,1)
    amounts = dict(raw=total-material, wip=batch-complete, finished=returned,
                   cost_of_sales=complete-returned)
    if sum(amounts.values()) != total + labor + overhead:
        raise ValueError('cost conservation')
    return dict(method=method, issued=issued, material=material, labor=labor,
                overhead=overhead, net_sale=25000, result=25000-amounts['cost_of_sales'], **amounts)


if __name__ == '__main__':
    comparison = [run(m) for m in ('FIFO','Average','B first')]
    assert [r['material'] for r in comparison] == [12920,14520,16120]
    assert [r['cost_of_sales'] for r in comparison] == [7306,7840,8373]
    print(json.dumps(comparison,indent=2))
