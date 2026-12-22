// Wall times define recurring shifts. Scheduling uses elapsed minutes
// since the instant of each local Monday midnight.
function deskClock({weekStart,timeZone="UTC"}={}){
  const minute=60000, span=10080;
  if(!weekStart&&timeZone!=="UTC")throw Error("Choose a Monday for Week 1.");
  const anchor=Date.parse((weekStart??"2024-01-01")+"T00:00Z")/minute;
  const iso=n=>new Date(n*minute).toISOString().slice(0,16);
  if(!Number.isFinite(anchor)||new Date(anchor*minute).getUTCDay()!==1||
     (weekStart&&iso(anchor).slice(0,10)!==weekStart))throw Error("Week 1 must start on a Monday.");
  if(typeof timeZone!=="string"||!timeZone.trim())throw Error("Choose a time zone.");
  const fmt=new Intl.DateTimeFormat("en-GB",{timeZone,year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const offsets=new Map(),resolved=new Map();
  function offset(t){
    if(timeZone==="UTC")return 0;
    if(!offsets.has(t)){
      const v=Object.fromEntries(fmt.formatToParts(t*minute).map(p=>[p.type,p.value]));
      offsets.set(t,Date.UTC(+v.year,+v.month-1,+v.day,+v.hour,+v.minute)/minute-t);
    }
    return offsets.get(t);
  }
  function resolve(wall,choice="first",strict=false){
    if(timeZone==="UTC")return wall;
    if(!strict&&resolved.has(wall))return resolved.get(wall);
    const candidates=[...new Set([offset(wall-1440),offset(wall+1440)])].map(o=>wall-o).sort((a,b)=>a-b);
    const valid=candidates.filter(t=>t+offset(t)===wall);
    if(!valid.length&&strict)throw Error("This local arrival time does not exist during the daylight-saving transition.");
    // Gaps advance by the offset change. Folds default to the first occurrence.
    const t=valid.length?(choice==="second"?valid.at(-1):valid[0]):candidates.at(-1);
    if(!strict)resolved.set(wall,t);
    return t;
  }
  const monday=w=>anchor+(w-1)*span;
  const base=w=>resolve(monday(w));
  const elapsed=(w,wall)=>resolve(monday(w)+wall)-base(w);
  function local(t){
    const o=offset(t),abs=Math.abs(o);
    return iso(t+o).replace("T"," ")+" UTC"+(o<0?"-":"+")+String(Math.floor(abs/60)).padStart(2,"0")+":"+String(abs%60).padStart(2,"0");
  }
  function arrival(value,choice){
    const wall=Date.parse(value+"Z")/minute;
    if(!Number.isInteger(wall)||iso(wall)!==value)throw Error("Enter an arrival date and time to the minute.");
    return resolve(wall,choice,true);
  }
  // Other modules exchange a week as the date of its Monday, never as a number.
  function date(week){
    if(!weekStart)throw Error("Set a planning Monday before sharing dates.");
    return iso(monday(week)).slice(0,10);
  }
  function weekOf(value){
    const day=/^\d{4}-\d\d-\d\d$/.test(value)?Date.parse(value+"T00:00Z")/minute:NaN;
    if(!Number.isInteger(day)||iso(day).slice(0,10)!==value)throw Error("Enter a date as YYYY-MM-DD.");
    if(!weekStart)throw Error("Set a planning Monday before using dates.");
    return Math.floor((day-anchor)/span)+1;
  }
  function locate(t){
    if(!Number.isSafeInteger(t)||!weekStart)throw Error("Set a planning Monday before scheduling deliveries.");
    const week=Math.floor((t+offset(t)-anchor)/span)+1;
    return {week,at:t-base(week)};
  }
  return {base,elapsed,local,arrival,locate,date,weekOf,dated:!!weekStart,
    wall:(week,value)=>base(week)+value+offset(base(week)+value)-monday(week)};
}
if(typeof module!=="undefined")module.exports=deskClock;
