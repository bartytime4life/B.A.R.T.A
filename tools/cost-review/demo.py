"""Run from the repository root with Python and Node 24. Synthetic data only."""
import history as revisions
from review import preview,digest
from copy import deepcopy
import os,subprocess,json,sys,tempfile,sqlite3,hashlib
from pathlib import Path
from contextlib import closing
os.environ['CENTRAL_BACKUP_ON_START']='0'
sys.path.insert(0,str(Path('apps/Accounting').resolve()))
from src import app,payroll
js="""
import {seed} from './lib/demo.mjs'
import {openStore} from './lib/store.mjs'
import {snapshot} from './backup.mjs'
import {exportRun} from './lib/exports.mjs'
import {csv,parseCsv} from './public/domain.js'
import assert from 'node:assert/strict'
const path=process.env.PAYROLL_HOME
const s=openStore(path+'/payroll.sqlite',{today:()=>'2026-06-19'})
seed(s)
const b=s.costs(1), [header,...parts]=parseCsv(b.template)
const sheet=csv([header,...parts.flatMap(([key,,,,,n])=>{
 const units=Number(n), a=Math.ceil(units*2/3)
 return [[key,'J01','D1','C1','direct',a,'E1'],...(units>a?[[key,'J02','D2','C2','indirect',units-a,'E2']]:[])]
})])
s.write({action:'saveCosts',source:b.source,version:b.version,previous:0,sheet,run:1,reason:'Synthetic reconciliation'},'owner')
const copy=openStore(await snapshot(path,path+'/copies'))
assert.deepEqual(copy.costs(1),s.costs(1))
const jobs={}
for (const p of copy.costs(1).saved) jobs[p.job]=(jobs[p.job]??0)+p.cents
const review=copy.costs(1)
s.write({action:'saveCosts',source:b.source,version:review.version,previous:1,sheet:sheet.replaceAll('E1','E2'),run:1,reason:'Recheck references'},'owner')
console.log(JSON.stringify({review,correction:s.costs(1),text:exportRun(s.findRun(1),'ledger',s.settings()).text,jobs,total:b.total,components:b.components.length}))
copy.close()
s.close()
"""
with tempfile.TemporaryDirectory() as temp,closing(app.connect(temp+'/ledger')) as db:
 data=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd='apps/Payroll',env=dict(os.environ,PAYROLL_HOME=temp)))
 raw=data.pop('text')
 app.initialize(db)
 for account in payroll.prepare(db,dict(file=raw),app.field)['missing']:
  app.save(db,'/accounts',dict(account,kind='Liability' if account['code']=='2300' else 'Expense'))
 payload=dict(payroll.prepare(db,dict(file=raw),app.field),payroll_file=raw)
 app.save(db,'/entries',payload)
 try:app.save(db,'/entries',payload)
 except (ValueError,sqlite3.IntegrityError):pass
 else:raise AssertionError('Duplicate accepted')
 b=app.snapshot(db)
 assert len(b['entries'])==1 and b['payroll_sources'][0]['file_sha256']==hashlib.sha256(raw.encode()).hexdigest()
 lines=b['entries'][0]['lines']
 assert sum(int(l['cents']) for l in lines)==0
 total=sum(int(a['balance']) for a in b['accounts'] if a['kind']=='Expense')
 assert sum(data['jobs'].values())==total==data['total'] and not b['entry_jobs']
 for name in ('Mill','Field'):
  app.save(db,'/jobs',dict(name=name))
 b=app.snapshot(db)
 p=data['review']
 def permission(p):
  components={c['key']:c for c in p['components']}
  evidence={}
  for k,c in components.items():
   a=(2*c['units']+2)//3
   for job,amount,center,kind in [('J01',a,'C1','direct'),('J02',c['units']-a,'C2','indirect')]:
    evidence[k,job,'E2' if job=='J02' else 'E'+str(p['previous'])]=(c['worker'],c['unit'],amount,center,kind)
  return dict(company='demo',owner=True,reviewer=True,policy='USD-demo-v1',entry=1,
   file=hashlib.sha256(raw.encode()).hexdigest(),journal=digest(b['entries'][0]),source=p['source'],
   revision=p['previous'],split=digest(p['saved']),evidence=evidence,
   directory={'J01':(1,'Mill','D1','C1'),'J02':(2,'Field','D2','C2')})
 a=permission(p)
 first=preview('demo',p,raw,b,a,[])
 assert sum(row['cents'] for row in first['rows'])==1434920
 assert all(sum(row['cents'] for row in first['rows'] if row['job']==i)==data['jobs'][key]
            for i,key in enumerate(['J01','J02'],1))
 restored=json.loads(json.dumps([first]))
 q=data['correction']
 second=preview('demo',q,raw,b,permission(q),restored)
 assert second['supersedes']==digest(first) and first['rows']==second['rows']
 refused=[]
 def reject(label,run=p,books=b,auth=a,history=(),file=raw):
  try:preview('demo',run,file,books,auth,history)
  except ValueError:refused.append(label)
  else:raise AssertionError(label)
 reject('replay',history=restored)
 reject('out of order',q,auth=permission(q))
 reject('wrong company',auth=dict(a,company='other'))
 reject('owner',auth=dict(a,owner=False))
 reject('reviewer',auth=dict(a,reviewer=False))
 reject('missing evidence',auth=dict(a,evidence={}))
 reject('wrong journal',file=raw+' ')
 reject('missing source',books=dict(b,payroll_sources=[]))
 reject('duplicate source',books=dict(b,payroll_sources=b['payroll_sources']*2))
 reject('ledger reversal',books=dict(b,reversals=[dict(entry=1,id=2)]))
 reject('payroll reversal',run=dict(p,reversal=dict(id=2)))
 reject('assigned',books=dict(b,entry_jobs=[dict(entry=1,job=1)]))
 for change in (dict(active=0),dict(name='Renamed'),dict(id=91)):
  x=deepcopy(b);x['jobs'][0].update(change)
  reject(str(change),books=x)
 for key in ('units','cents'):
  x=deepcopy(p);x['saved'][0][key]+=1
  reject(key,x,auth=permission(x))
 assert app.snapshot(db)==b
 with closing(sqlite3.connect(temp+'/history')) as log, closing(sqlite3.connect(temp+'/restore')) as copy:
  revisions.initialize(log)
  revisions.append(log,first)
  log.backup(copy)
  for bad in (first,dict(second,supersedes=None),dict(second,entry=9),dict(second,rows=[])):
   try:revisions.append(copy,bad)
   except ValueError:pass
   else:raise AssertionError('invalid history accepted')
  revisions.append(copy,second)
  assert revisions.read(copy,'demo',first['source'])==[first,second]
  assert revisions.read(copy,'other',first['source'])==[]
  assert revisions.read(log,'demo',first['source'])==[first]
 print(json.dumps(dict(restored_revisions=2,history_rejections=4,review=first,correction=second,refused=refused,posted_splits=0),indent=2))
