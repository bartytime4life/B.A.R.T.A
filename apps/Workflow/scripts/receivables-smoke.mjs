// Opt-in sibling test. Both fixtures are synthetic. Align one shipment key to exercise the wire format.
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {demoSnapshot} from '../lib/demo.mjs';
import {fabric} from '../lib/fabric.mjs';

const accounting=resolve(import.meta.dirname,'../../Accounting');
const raw=execFileSync(process.env.SALES_SMOKE_PYTHON||'python',['-c',`
from tests.test_shipping import Shipping, invoice, shipment
import sys, subprocess
case = Shipping('test_an_invoice_follows_its_shipment')
try:
    case.setUp()
    case.connect()
    case.send_shipping(shipment(key='SH-8002'))
    case.post('/documents', **invoice(shipment='SH-8002'))
    case.post('/payments', document=1, amount='800', date='2026-01-05', code='1000', request_id='deposit')
    path = case.store.books_dir / f'{case.company}.sqlite3'
    target = case.root / 'selected.json'
    subprocess.run([sys.executable,'src/receivables.py',str(path),'smoky-hill-demo',str(target),'1'],check=True)
    print(target.read_text())
finally:
    case.doCleanups()
`],{cwd:accounting,encoding:'utf8',env:{...process.env,CENTRAL_BACKUP_ON_START:'0'}});
const file=JSON.parse(raw),snapshot=demoSnapshot(),db=openBoard(),board=new Board(db);
try {
  const run=(action,token)=>board.transaction(()=>fabric(db,snapshot,'manager',
    {login:'manager',action,token,file,version:fabric(db,snapshot,'manager').version}));
  const preview=run('preview');
  run('stage',preview.token);
  const order=run('advance').orders.find(r=>r.id==='DS-2002');
  assert.equal(order.balance,100000);
  assert.equal(order.invoices[0].units,4);
  assert.equal(run('preview').changed,false);
  console.log('PASS · Ledger invoice 180000 cents, receipt 80000, remaining 100000, unchanged on replay');
} finally {db.close();}
