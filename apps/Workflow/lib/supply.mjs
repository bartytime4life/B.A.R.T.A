// Workflow owns planning notices only. Purchasing owns orders and receipts.
export function openLines(snapshot) {
  if(snapshot.feeds.purchasing?.state!=='verified') throw Error('Verify Purchasing before using supplier notices.');
  const latest=new Map();
  for(const e of snapshot.events) {
    if(e.module!=='purchasing' || e.type!=='purchase_order') continue;
    if(e.rev>(latest.get(e.id)?.rev??0)) latest.set(e.id,e);
  }
  const lines=[];
  for(const {id:po,rev,record:r} of latest.values()) {
    if(!['issued','partially_received'].includes(r.status)) continue;
    for(const l of r.lines) {
      if(!l.item || !l.unit || l.not_for_production || !Number.isSafeInteger(l.line) ||
         !Number.isSafeInteger(l.qty) || !Number.isSafeInteger(l.received_qty) ||
         l.received_qty<0 || l.qty<=l.received_qty) continue;
      lines.push({po,rev,line:l.line,vendor:r.vendor,item:l.item,unit:l.unit,
        remaining:l.qty-l.received_qty,due:r.due_date});
    }
  }
  return lines;
}

export function notices(db,site) {
  const key='pulse:supply:v1';
  function read() {
    const row=db.prepare('SELECT value FROM settings WHERE key=?').get(key);
    const history=row?JSON.parse(row.value):[];
    if(!Array.isArray(history) || history.some((e,i)=>e.v!==1 || e.seq!==i+1 || e.site!==site ||
      !Number.isSafeInteger(e.at) || e.at>(Date.now()) || e.at<(history[i-1]?.at??0) ||
      !(e.eta===null || Number.isSafeInteger(e.eta)))) throw Error('Check supplier notice history.');
    return history;
  }
  function append(input,lines,actor) {
    const history=read(),at=Date.now();
    const {po,line,rev,eta,through}=input;
    if(input.site!==site || !site || history.length!==through || history.length>=4096 ||
      lines.filter(l=>l.po===po && l.line===line && l.rev===rev).length!==1 ||
      !(eta===null || (Number.isSafeInteger(eta) && eta>at && eta<=at+366*86400000)))
      throw Error('Refresh the order, revision and future ETA.');
    const previous=history.findLast(e=>e.po===po && e.line===line);
    if((previous?.eta??null)===eta && (!previous || previous.rev===rev))
      throw Error('No change to this arrival.');
    history.push({v:1,site,seq:through+1,po,line,rev,eta,at,actor});
    db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(key,JSON.stringify(history));
    return {through:history.length};
  }
  return {read,append};
}
