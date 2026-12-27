// Use Training's actual store and domain rules against a temporary synthetic workspace.
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {crewEvidence} from '../lib/crew.mjs';

const root=resolve(process.argv[2]??join(import.meta.dirname,'../..'));
const {openStore}=await import(pathToFileURL(join(root,'Continuing-Education-Training/store.mjs')));
const dir=mkdtempSync(join(tmpdir(),'crew-smoke-'));
const training=join(dir,'training.sqlite'),path=join(dir,'shift.json');
const store=openStore(training);
try {
  const write=(action,x)=>store.write({...x,action,version:store.read().version});
  write('course',{name:'Training fixture',days:365,hours:1});
  const link={sale:'SO-1001-1234abcd',units:3,demand:'DS-1001'};
  const now=Date.parse('2026-01-02T08:00:00Z');
  const stations=[1,2].map(person=>({operator:'O'+person,asset:'M'+person,person,skill:'TEST',
    available:true,restricted:false,maintenanceReleased:true,courses:[1]}));
  writeFileSync(path,JSON.stringify({version:1,site:'test',training,zone:'UTC',workspace:store.workspace,
    slots:[{...link,stations,start:'2026-01-02T08:00:00Z',end:'2026-01-02T16:00:00Z',facility:'F',
      released:true,review:'TEST',lot:{sku:'SKU',id:'L',opening:6,reserve:6,perUnit:2,available:true}}]}));
  const read=()=>crewEvidence(path,'test',link,now);
  for(const person of [1,2]) {
    write('person',{name:'Sample '+person,role:'Test',goal:1});
    write('assign',{person,course:1,due:'2026-01-01'});
    assert.throws(read,/pass/);
    write('record',{assignment:person,day:'2026-01-01',outcome:'Passed',hours:1,instructor:'Sample',evidence:'Fixture'});
  }
  assert.equal(read().team.length,2);
  const version=store.read().version;
  read();assert.equal(store.read().version,version);
  write('archive',{kind:'person',id:2});
  assert.throws(read,/pass/);
  console.log('PASS · two Training passes required, archive revokes eligibility, no write by reader');
} finally {store.close();rmSync(dir,{recursive:true,force:true});}
