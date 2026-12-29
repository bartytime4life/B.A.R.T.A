// Driven only by recovery_records.py in a new fictional workspace.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createOutbox } from '../apps/bartytime4life-Shipping---Receiving/outbox.mjs';
import { openBoard } from '../apps/Workflow/lib/storage.mjs';
import { Accounts } from '../apps/Workflow/lib/accounts.mjs';
import { Board } from '../apps/Workflow/lib/board.mjs';
import { openStore } from '../apps/Employee-portal/store.mjs';
import { createEngine } from '../apps/Employee-portal/public/engine.js';

const [mode, root] = process.argv.slice(2);
assert.ok(['seed', 'retry'].includes(mode));
const seed = mode === 'seed';
assert.equal(root, join(process.env.BARTA_EXERCISE_ROOT, seed ? 'original' : 'restored/data'));
const site = join(root, 'site');
if (seed) {
  mkdirSync(join(site, 'shipping'), {recursive:true});
  mkdirSync(join(root, 'portal/files'), {recursive:true});
  writeFileSync(join(site, 'site.json'), JSON.stringify({site:'workshop', currency:'USD', spec:'0.2.3'}));
}
assert.equal(JSON.parse(readFileSync(join(site, 'site.json'))).site, 'workshop');
const order = {id:'SH-8002', status:'shipped', lines:[{item:'KIT', demand_signal:'DS-2002', qty:2}]};
const db = new DatabaseSync(join(site, 'shipping/shipping.sqlite'));
try {
  // Minimal dock tables for Central. Use the actual Shipping publisher for both attempts.
  if (seed) {
    db.exec('CREATE TABLE arrival(id); CREATE TABLE sessions(id); CREATE TABLE shipment(data)');
    db.prepare('INSERT INTO shipment VALUES (?)').run(JSON.stringify(order));
  }
  assert.deepEqual(db.prepare('SELECT data FROM shipment').all().map(r=>JSON.parse(r.data)), [order]);
  const publisher = createOutbox(db, join(site, 'outbox/shipping'), 'workshop');
  db.exec('BEGIN');
  publisher.stage('shipment', [order], 'fictional');
  db.exec('COMMIT');
  publisher.flush();
  assert.equal(db.prepare('SELECT count(*) n FROM outbox_file').get().n, 1);
} finally { db.close(); }

const portal = openStore(join(root, 'portal/portal.sqlite'));
try {
  const engine = createEngine(portal.tables);
  const bytes = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
  if (seed) portal.write(()=>{
    const photo = engine.addFile({login:'lead'}, {name:'kit.gif',image:true,type:'image/gif',size:bytes.length});
    portal.tables.put('item','example',{id:'example',data:{photo}});
    writeFileSync(join(root, 'portal/files', photo), bytes);
  });
  const id = portal.tables.get('item','example').data.photo;
  assert.equal(engine.file(id).size, bytes.length);
  assert.deepEqual(readFileSync(join(root, 'portal/files', id)), bytes);
} finally { portal.close(); }

const workflow = openBoard(join(root,'workflow'), site);
try {
  const accounts = new Accounts(workflow);
  if (seed) {
    await accounts.create({login:'lead',password:randomUUID()}, true);
    await accounts.create({login:'dock',role:'member',duties:['shipper'],password:randomUUID()});
  }
  const lead = accounts.user('lead');
  const board = new Board(workflow);
  const input = {request:'kit-check-8002',title:'Check two kits',duty:'shipper',ref:order.id};
  const task = board.create(input,lead);
  if (seed) board.change({id:task.id,action:'assign',assignee:'dock',version:task.version},lead,accounts);
  assert.throws(()=>board.create({...input,title:'Different shipment'},lead), /different task/);
  const current = board.get(task.id);
  assert.equal(current.assignee,'dock');
  assert.equal(board.list().length,1);
  const history = board.history(task.id);
  assert.equal(history.length,2);
  console.log(JSON.stringify({task:current.id,version:current.version,assigned:current.assignee,
    history,shipment:order.id,units:order.lines[0].qty,batches:1,pictures:1}));
} finally { workflow.close(); }
