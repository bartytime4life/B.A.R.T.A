import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {openBoard} from '../lib/storage.mjs';
import {Board} from '../lib/board.mjs';
import {readSnapshot} from '../lib/reader.mjs';
import {observer} from '../lib/observer.mjs';
import {publications} from './observer-fixture.mjs';
import {yearLab} from './year-lab.mjs';

const rows=[];
for(const n of process.argv.includes('--smoke')?[100,1000]:[100,1000,10000,100000,...(process.argv.includes('--million')?[1000000]:[])]) {
  const dir=mkdtempSync(join(tmpdir(),'publisher-')),root=join(dir,'site');
  const db=openBoard(join(dir,'home'));
  try {
    const {site,append}=publications(root,n),service=observer(db,new Board(db),root,site);
    const size=()=>db.prepare('SELECT page_count*page_size AS n FROM pragma_page_count,pragma_page_size').get().n;
    const changes=()=>db.prepare('SELECT total_changes() n').get().n;
    function measure(fn) {
      const start=performance.now(),cpu=process.cpuUsage(),before=changes();
      const value=fn(),time=performance.now()-start,used=process.cpuUsage(cpu);
      return {value,ms:+time.toFixed(2),cpu:+((used.user+used.system)/1000).toFixed(2),writes:changes()-before};
    }
    function cycle() {
      let read=0,count=0;
      for(const {id} of service.status().feeds) {
        let v;
        do {
          v=service.tick(id);
          assert.ok(['observed','catching up'].includes(v.state));
          read+=v.read;
        } while(v.pending);
        count+=v.count;
      }
      return {read,count};
    }
    const initial=size(),cold=measure(cycle),idle=measure(cycle);
    assert.equal(idle.value.read,0);
    append(0,1,2);
    const delta=measure(cycle);
    assert.equal(delta.value.read,1);
    const full=measure(()=>{const snap=readSnapshot(root);assert.ok(Object.values(snap.feeds).every(f=>f.state==='verified'));return snap.events.length;});
    assert.equal(full.value,delta.value.count);
    const row={n,cold,idle,delta,full,growth:size()-initial,peakMiB:Math.round(process.resourceUsage().maxRSS/1024)};
    rows.push(row);console.log(JSON.stringify(row));
  } finally {db.close();rmSync(dir,{recursive:true,force:true});}
}
const output=process.argv.find(p=>p.endsWith('.html'));
if(output) {
  const panel=`<section><small>7Z / PUBLISHER LAB · RECORDED RESULTS</small>
<h2>What did one correction cost?</h2>
<p>Choose a synthetic workload. Each run added one revision to a Demand Desk outbox and checked all four publishers. The observer reads manifests and file metadata even when it skips unchanged rows.</p>
<label>Added demand IDs<select id="workload">${rows.map(({n},i)=>'<option value="'+i+'">'+n.toLocaleString('en-US')+'</option>').join('')}</select></label>
<div id="comparison7z" aria-live="polite"></div>
<p>One local run per size. The full reader returns all events. Observation retains fingerprints and counts for review. These timings exclude approval, HTTP, business reconciliation and browser rendering. Peak memory covers the entire benchmark process to that point.</p>
<details><summary>Inspect measurement data</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere" id="raw7z"></pre></details></section>`;
  const render=`const recorded=${JSON.stringify(rows)},select7z=document.getElementById('workload');
  select7z.onchange=()=>{
    const r=recorded[+select7z.value],p=document.getElementById('comparison7z');
    p.replaceChildren();
    for(const [label,metric,count] of [['Full read',r.full,r.full.value],['One correction',r.delta,1],['Unchanged',r.idle,0],['Initial ingestion',r.cold,r.cold.value.read]]) {
      const line=document.createElement('p');line.textContent=label+' · '+count+(count===1?' row · ':' rows · ')+metric.ms+' ms elapsed · '+metric.cpu+' ms CPU · '+metric.writes+' SQLite changes';p.append(line);
      const bar=document.createElement('progress');bar.style.width='100%';bar.max=r.full.value;bar.value=count;bar.setAttribute('aria-label',label+' rows');p.append(bar);
    }
    const note=document.createElement('p');note.textContent='Database growth '+(r.growth/1048576).toFixed(2)+' MiB · peak '+r.peakMiB+' MiB';p.append(note);
    document.getElementById('raw7z').textContent=JSON.stringify(r,null,2);
  };select7z.onchange();`;
  writeFileSync(output,yearLab().replace('<section>',panel+'<section>').replace('<script type="module">','<script type="module">'+render+'\n'),{flag:'wx'});
}
