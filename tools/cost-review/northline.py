"""Only the completed Northline trial. No live sources or posting."""
import json
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from order import trace


def require(value, message):
    if not value:
        raise ValueError(message)


def review(db, report, controls):
    links = trace(report, controls)
    require(list(links['orders']) == ['SO-1001'], 'unexpected order scope')
    refs = links['orders']['SO-1001']
    require(all(len(v) == 1 for v in links['reverse'].values()), 'shared cost')
    current = {r['id']: max(r['versions'], key=lambda x: x['rev'])['values']
               for r in report['records']}
    require(len(refs) == len(set(refs)), 'duplicate reference')
    require(db.execute('SELECT count(*) FROM journal').fetchone()[0] == 6, 'unexpected postings')
    require(not db.execute('SELECT 1 FROM documents WHERE void_entry IS NOT NULL').fetchone(),
            'voided document')
    require(not db.execute('SELECT 1 FROM lines GROUP BY entry HAVING SUM(cents) != 0').fetchone(),
            'unbalanced journal')
    signal = current['DS-0001']
    require(signal['currency'] == 'USD' and signal['status'] == 'fulfilled', 'sale')
    invoices = list(db.execute("""SELECT s.shipment,d.id,d.total,i.quantity,i.price
        FROM invoice_shipments s JOIN documents d ON s.document=d.id
        JOIN document_items i ON i.document=d.id
        WHERE d.kind='invoice' AND i.code='4000' ORDER BY s.shipment"""))
    require(len(invoices) == 2 and {r[0] for r in invoices} == {'SH-0001','SH-0002'}
            and len({r[1] for r in invoices}) == 2, 'shipment coverage')
    sources = {}
    for shipment, entry, amount, qty, price in invoices:
        shipped = current[shipment]
        row, = shipped['lines']
        require(shipment in refs and shipped['status'] == 'shipped'
                and row['demand_signal'] == 'DS-0001' and row['qty'] == qty
                and price == signal['price'] and qty * price == amount, 'shipment mismatch')
        sources[shipment] = entry
    require(sum(i[3] for i in invoices) == signal['qty'], 'quantity difference')
    revenue = sum(i[2] for i in invoices)
    bill, = db.execute("""SELECT b.purchase_order,d.id,d.total,i.quantity,i.price
        FROM bill_orders b JOIN documents d ON b.document=d.id
        JOIN document_items i ON i.document=d.id WHERE d.kind='bill' AND i.code='5000'""")
    po, entry, invoiced, quantity, unit = bill
    order, = report['orders']
    require(po in refs and order['po'] == po and order['received'] == quantity
            and quantity * unit == invoiced == current['VI-0001']['total']
            and order['price'] == unit and order['item'] == 'RAIL', 'bill mismatch')
    sources[po] = entry
    payment, = db.execute('SELECT id,cents FROM payments WHERE document=?', (entry,))
    require('PAY-0001' in refs and current['PAY-0001']['amount'] == payment[1]
            and current['PAY-0001']['vendor_invoice'] == 'VI-0001', 'payment mismatch')
    sources['PAY-0001'] = payment[0]
    stock, = db.execute("SELECT id FROM journal WHERE request_id='stock'")
    sources['retained rails'] = stock[0]
    held = current['RAIL@MAIN/GENERAL']['qty'] * unit
    material = invoiced - held
    require(0 <= held <= invoiced and held == links['inventory']['ledger'], 'stock mismatch')
    require(invoiced-payment[1] == links['payables']['ledger'], 'payables mismatch')
    def check_lines(key, expected):
        require(dict(db.execute('SELECT code,cents FROM lines WHERE entry=?',(key,))) == expected,
                'journal difference')
    for _, key, amount, _, _ in invoices:
        check_lines(key, {'4000':-amount,'1100':amount})
    check_lines(entry, {'5000':invoiced,'2000':-invoiced})
    check_lines(stock[0], {'1200':held,'5000':-held})
    check_lines(payment[0], {'1000':-payment[1],'2000':payment[1]})
    capital, = db.execute("SELECT id FROM journal WHERE request_id='capital'")
    check_lines(capital[0], {'1000':1000000,'3000':-1000000})
    require(len(set(sources.values()) | {capital[0]}) == 6, 'duplicate attribution')
    return dict(order='SO-1001', revenue=revenue, material=material, inventory=held,
                vendor_paid=payment[1], payable=invoiced-payment[1], receivable=revenue,
                after_material=revenue-material, source_to_entry=sources,
                entry_to_source={v:k for k,v in sources.items()},
                net_profit='ABSTAIN', missing=['labor','overhead','repairs','warranty'])


def run(root):
    require(root.name.startswith('Northline-TEST-'), 'use the disposable trial')
    report = json.loads((root/'review.json').read_text())
    controls = json.loads((root/'export/controls.json').read_text())
    path = root/'site/ledger/ledger.sqlite3'
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)) as source, \
            closing(sqlite3.connect(':memory:')) as db:
        source.backup(db)
        result = review(db, report, controls)
        require(result['after_material'] == 374400, 'expected fixture result')
        for sql in ["DELETE FROM invoice_shipments", "UPDATE payments SET cents=cents+1",
                    "UPDATE lines SET cents=-cents WHERE entry=3", "DELETE FROM bill_orders",
                    "UPDATE document_items SET quantity=quantity+1"]:
            db.execute(sql)
            try:
                review(db, report, controls)
            except ValueError:
                pass
            else:
                raise AssertionError(sql)
            finally:
                db.rollback()
        require(review(db, report, controls) == result, 'rollback difference')
        return result


if __name__ == '__main__':
    print(json.dumps(run(Path(sys.argv[1]).resolve()), indent=2))
