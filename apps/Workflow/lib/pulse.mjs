import { DatabaseSync } from 'node:sqlite';
import { isAbsolute } from 'node:path';
import { statSync } from 'node:fs';
import { replayEvents } from '../public/pulse.js';

// The host chooses both identities and the complete mapping. Never accept
// paths or asset aliases from a browser, ticket, or uploaded planning file.
export function maintenanceReader(setting,workspace) {
  let previous=[],revision=-1;
  return function read(now=Date.now()) {
    const {path,source,site,assets}=JSON.parse(setting);
    if (!workspace || workspace!==site || !source || !isAbsolute(path) || statSync(path).size>33554432 ||
      !assets || Array.isArray(assets) || !Object.keys(assets).length ||
      Object.keys(assets).some(a=>!/^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(a)) ||
      Object.values(assets).some(m=>typeof m!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(m)) ||
      new Set(Object.values(assets)).size!==Object.keys(assets).length) throw Error('Configuration mismatch');
    const db=new DatabaseSync(path,{readOnly:true});
    try {
      const row=db.prepare(`SELECT rev,json_extract(data,'$.site') AS source,
        json_extract(data,'$.workflow') AS pin,json_extract(data,'$.availability') AS history,
        json_extract(data,'$.assets') AS machines FROM desk WHERE id=1`).get();
      if(row.source!==source || (row.pin && JSON.parse(row.pin)[0]!==workspace) ||
         !Number.isSafeInteger(row.rev) || row.rev<revision || !row.history) throw Error('Source mismatch');
      const rows=JSON.parse(row.history);
      const events=replayEvents(rows,rows.length,now);
      if(previous.some((e,i)=>JSON.stringify(e)!==JSON.stringify(events[i])) ||
        events.some(e=>!Object.hasOwn(assets,e.asset))) throw Error('Reconcile history');
      const machines=JSON.parse(row.machines);
      for(const asset of Object.keys(assets)) {
        const found=machines.filter(m=>m.id===asset);
        if(found.length!==1 || !!found[0].unavailable!==!!events.findLast(e=>e.asset===asset)?.down)
          throw Error('Reconcile equipment');
      }
      previous=events;
      revision=row.rev;
      return {workspace,sample:false,assets,through:events.length,events,now};
    } finally {db.close();}
  };
}
