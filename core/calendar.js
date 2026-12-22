// Named shift blocks repeat weekly. An exception replaces the overtime
// allowance for that shift and removes unavailable minutes for one week.
function clockLabel(value){
  if(value==null)return "—";
  const day=Math.floor(value/1440);
  return (day>=7?"W+"+Math.floor(day/7)+" ":"")+["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][day%7]+" "+
    String(Math.floor(value/60)%24).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
}
function makeCalendar({capacity,horizon,index,calendars=[],locks=[],clock}){
  function check(ok,message){if(!ok)throw Error(message)}
  function minutes(n){
    check(Number.isSafeInteger(n)&&n>=0&&n<=1e9,"Use whole minutes between 0 and 1 billion.");
    return n;
  }
  const validName=v=>typeof v==="string"&&v.trim()===v&&v.length&&v.length<=120;
  const centers=new Map(), lockIds=new Set();
  check(Array.isArray(calendars)&&Array.isArray(locks),"Invalid calendar or lock list");
  for(const cfg of calendars){
    check(Object.hasOwn(capacity,cfg.center)&&!centers.has(cfg.center),"Unknown or duplicate calendar center");
    centers.set(cfg.center,cfg);
  }
  for(const item of index.values())minutes(item.setup??0);
  const weeks=new Map();
  function time(s){
    check(typeof s==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s),"Enter times in HH:MM format");
    return Number(s.slice(0,2))*60+Number(s.slice(3));
  }
  function offset(start,value){
    return start+(time(value)-start%1440+1440)%1440;
  }
  const overlap=(a,b,c,d)=>Math.max(0,Math.min(b,d)-Math.max(a,c));
  for(const [center,base] of Object.entries(capacity)){
    const cfg=centers.get(center)??{};
    const shifts=cfg.shifts??[];
    check(Array.isArray(shifts),"Invalid shift list");
    const pattern=shifts.length?shifts:[{name:"Standard",minutes:base}];
    const names=new Set(),exceptions=new Map(),pairs=new Map();
    for(const shift of pattern){
      check(validName(shift.name)&&!names.has(shift.name),"Shift names must be unique within a center");
      names.add(shift.name);minutes(shift.overtime??0);
      if(shift.start!==undefined||shift.end!==undefined){
        check(Number.isInteger(shift.day)&&shift.day>=1&&shift.day<=7,"Choose a weekday from 1 to 7");
        check(time(shift.start)!==time(shift.end),"Shift start and end must differ");
      }else minutes(shift.minutes);
    }
    for(const e of cfg.exceptions??[]){
      check(Number.isInteger(e.week)&&e.week>=1&&e.week<=horizon&&names.has(e.shift),
        "Keep every calendar exception inside the horizon and on a valid shift.");
      const key=JSON.stringify([e.week,e.shift]);
      check(!exceptions.has(key),"Duplicate shift exception");
      exceptions.set(key,e);
    }
    minutes(cfg.changeover??0);
    for(const t of cfg.transitions??[]){
      const key=JSON.stringify([t.from,t.to]);
      check(t.from!==t.to&&index.get(t.from)?.center===center&&index.get(t.to)?.center===center&&!pairs.has(key),
        "Changeover pairs must be unique items on the same center.");
      pairs.set(key,minutes(t.minutes));
    }
    const intervals=cfg.intervals??[];
    check(Array.isArray(intervals),"Invalid downtime intervals");
    for(const i of intervals)check(names.has(i.shift)&&Number.isInteger(i.week)&&i.week>=0&&i.week<=horizon,"Check downtime week and shift");
    const days=new Map();
    weeks.set(center,days);
    let previousEnd=-Infinity;
    for(let week=1;week<=horizon;week++){
      let cursor=0;
      const blocks=pattern.map(s=>{
        const e=exceptions.get(JSON.stringify([week,s.name]));
        const lost=minutes(e?.downtime??0), overtime=minutes(e?.overtime??s.overtime??0);
        const timed=s.start!==undefined;
        const wall=timed?(s.day-1)*1440+time(s.start):clock.wall(week,cursor);
        const start=timed?clock.elapsed(week,wall):cursor;
        const end=timed?Math.max(start,clock.elapsed(week,offset(wall,s.end))):start+s.minutes, until=end+overtime;
        cursor=Math.max(cursor,until);
        const cuts=[[start,Math.min(until,start+lost)]];
        for(const i of intervals){
          if(i.shift!==s.name||i.week&&i.week!==week)continue;
          check(timed,"Set clock times on the shift before adding an interval");
          const a=offset(wall,i.start),z=offset(a,i.end);
          const from=clock.elapsed(week,a),to=clock.elapsed(week,z);
          check(a<z&&z<=offset(wall,s.end)+overtime,"Downtime must fall inside "+s.name+" including approved overtime.");
          if(from<to)cuts.push([from,Math.min(to,until)]);
        }
        let pos=start,regular=0,limit=0;
        const windows=[];
        for(const [a,b] of cuts.sort((x,y)=>x[0]-y[0]).concat([[until,until]])){
          if(pos<a){
            windows.push([pos,a]);limit+=a-pos;regular+=overlap(pos,a,start,end);
          }
          pos=Math.max(pos,b);
        }
        return {name:s.name,wall,start,end,until,windows,timed,regular,overtime,downtime:until-start-limit,limit,used:0,runs:[]};
      }).sort((a,b)=>a.start-b.start);
      if(blocks.some(b=>b.timed)){
        for(const b of blocks){
          check(b.start+clock.base(week)>=previousEnd,"Overlapping shifts or overtime at "+center+" in W"+week);
          previousEnd=b.until+clock.base(week);
        }
      }
      const limit=blocks.reduce((v,b)=>v+b.limit,0);
      days.set(week,{center,week,blocks,limit,pairs,changeover:cfg.changeover??0});
    }
  }
  const get=(center,week)=>weeks.get(center)?.get(week);
  for(const l of locks){
    const item=index.get(l.item);
    check(validName(l.id)&&!lockIds.has(l.id),"Enter a unique production order ID");
    lockIds.add(l.id);
    check(item?.center&&l.center===item.center&&Number.isInteger(l.start)&&l.start>=1&&
      l.finish===l.start+item.lead&&l.finish<=horizon&&get(l.center,l.start)?.blocks.some(b=>b.name===l.shift),
      "Unlock "+l.id+" before changing its item, center, shift, lead time or horizon.");
    check(Number.isSafeInteger(l.qty)&&l.qty>0&&l.qty<=1e9,"Invalid locked quantity");
    if(l.at){
      const b=get(l.center,l.start).blocks.find(v=>v.name===l.shift);
      const at=offset(b.wall,l.at);
      check(b.timed&&clock.elapsed(l.start,at)<b.until&&(!l.pinnedDay||l.pinnedDay===Math.floor(at/1440)+1),
        "Unlock "+l.id+" before moving its pinned start outside the shift or to another day.");
    }
  }
  function overhead(day,last,item){
    const setup=last===item.name?0:item.setup??0;
    const change=last&&last!==item.name?day.pairs.get(JSON.stringify([last,item.name]))??day.changeover:0;
    return {setup,change};
  }
  // Regular time across the center is offered before overtime. A single
  // unit and its setup must fit in the same shift. Locked runs stay intact.
  function place(item,week,qty,undo,lock,unlimited=false,ready=0){
    const day=get(item.center,week);
    if(!day)return 0;
    const blocks=lock?day.blocks.filter(b=>b.name===lock.shift):day.blocks;
    let remaining=qty;
    for(const phase of [0,1,2]){
      if(phase===2&&!unlimited)break;
      for(const b of blocks){
        const cap=phase===0&&!lock?b.end:b.until;
        const pinned=lock?.at;
        const windows=[];
        if(phase!==2)for(const [a,z] of b.windows){
          let pos=a;
          for(const r of b.runs){
            if(r.end<=pos||r.start>=z)continue;
            if(!lock&&r.start>pos)windows.push([pos,r.start]);
            pos=Math.max(pos,r.end);
          }
          if(pos<z)windows.push([pos,z]);
        }
        if(lock||phase===2)windows.push([b.start,Infinity]);
        for(const [left,right] of windows){
        const earliest=Math.max(left,ready,lock||phase===2?b.runs.at(-1)?.end??0:0);
        const start=pinned?clock.elapsed(week,offset(b.wall,pinned)):earliest;
        if(pinned&&start<(b.runs.at(-1)?.end??b.start))throw Error("Locked orders overlap in "+b.name);
        const next=b.runs.find(r=>r.start>=start);
        const previous=b.runs.findLast(r=>r.end<=start);
        const {setup,change}=overhead(day,previous?.name,item);
        const transition=next&&overhead(day,item.name,index.get(next.name));
        // Do not displace a reserved setup or invalidate its changeover.
        if(next&&(transition.setup>next.setup||transition.change>next.change))continue;
        const available=right===Infinity?Infinity:Math.min(right,cap)-start;
        const units=Math.min(remaining,Math.floor((available-setup-change)/item.minutes));
        if(lock&&(units<remaining||start<left))continue;
        if(units<=0)continue;
        const run=units*item.minutes, minutes=setup+change+run;
        check(Number.isSafeInteger(b.used+minutes),"Shift load exceeds numeric range");
        if(undo)undo.push([b,"used",b.used],[b,"runs",b.runs]);
        b.used+=minutes;
        const end=start+minutes;
        const blocked=minutes-b.windows.reduce((v,[a,z])=>v+overlap(a,z,start,end),0);
        b.runs=[...b.runs,{name:item.name,qty:units,setup,change,run,minutes,lock:lock?.id,start,end,blocked,
          processingStart:start+setup+change,overtimeUsed:overlap(start,end,b.end,b.until)}].sort((a,z)=>a.start-z.start);
        remaining-=units;
        if(!remaining)return qty;
        }
      }
    }
    return qty-remaining;
  }
  function loads(){
    const result=[];
    for(const days of weeks.values())for(const day of days.values()){
      const {center,week,blocks,limit}=day;
      const contributions=[], shifts=[];
      let minutes=0,overtime=0,overload=0,setup=0,change=0;
      for(const b of blocks){
        const extra=b.runs.reduce((n,r)=>n+r.overtimeUsed,0);
        const excess=b.runs.reduce((n,r)=>n+r.blocked,0);
        minutes+=b.used;overtime+=extra;overload+=excess;
        for(const r of b.runs){
          if(clock.dated){
            r.times=[r.start,r.processingStart,r.end].map(t=>clock.local(clock.base(week)+t));
          }
          setup+=r.setup;change+=r.change;
          let total=contributions.find(t=>t.name===r.name);
          if(!total){total={name:r.name,minutes:0};contributions.push(total)}
          total.minutes+=r.minutes;
        }
        shifts.push({...b,overtimeUsed:extra,overload:excess});
      }
      if(minutes)result.push({center,week,limit,minutes,contributions,shifts,setup,change,overtime,overload});
    }
    return result.sort((a,b)=>a.week-b.week);
  }
  function ordered(list){
    return [...list].sort((a,b)=>{
      const value=l=>l.at?offset(get(l.center,l.start).blocks.find(v=>v.name===l.shift).wall,l.at):Infinity;
      return value(a)-value(b);
    });
  }
  return {get,place,loads,ordered,clock};
}
if(typeof module!=="undefined")module.exports=makeCalendar;
