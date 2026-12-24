import {plus} from './model.mjs';

const same=name=>name.trim().replace(/\s+/g,' ').toLowerCase();
const setup='Set CMMS_TRAINING_URL, CMMS_TRAINING_LOGIN and CMMS_TRAINING_PASSWORD, then restart.';

// Keep only what the check needs. Evidence, credit hours, roles and reasons stay in Training.
function roster(d) {
  return {source:d.workspace,
    courses:d.courses.map(c=>({id:c.id,name:c.name,archived:!!c.archived})),
    people:d.people.map(p=>({name:p.name,archived:!!p.archived,
      courses:d.assignments.filter(a=>a.person===p.id)
        .map(a=>({id:a.course,passed:a.passed,until:a.due,ended:!!a.ended}))}))};
}

// Reads Training with its own viewer account. Never writes, and never stops work orders from loading.
export function training(env,life=30000) {
  const {CMMS_TRAINING_URL:url,CMMS_TRAINING_LOGIN:login,CMMS_TRAINING_PASSWORD:password}=env;
  if(!url && !login && !password) return null;
  let cookie='',latest,expires=0,running;
  async function call(body) {
    const res=await fetch(url+'/api',{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(4000),
      headers:{origin:url,'content-type':'application/json',cookie},body:JSON.stringify(body)});
    if([400,401,429].includes(res.status)) return {user:null};
    if(!res.ok) throw Error();
    if(body) cookie=res.headers.get('set-cookie')?.split(';')[0]||'';
    return res.json();
  }
  async function load() {
    let u;
    try {u=new URL(url);} catch {return {issue:setup};}
    if(!login || !password) return {issue:setup};
    if(u.origin!==url || !(u.protocol==='https:' || (u.protocol==='http:' && u.hostname==='127.0.0.1')))
      return {issue:'CMMS_TRAINING_URL must be http://127.0.0.1:4400 or a private HTTPS address, with no slash at the end.'};
    try {
      let d=cookie?await call():{};
      if(!d.user) d=await call({action:'login',login,password});
      if(!d.user) return {issue:'Training refused the sign-in.'};
      if(d.demo) return {issue:'That address is the Training sample.'};
      return roster(d);
    } catch {return {issue:'Training didn’t answer as expected. Check that it is running.'};}
  }
  return {async read() {
    if(latest && Date.now()<expires) return latest;
    running??=load().then(r=>{latest=r;expires=Date.now()+life;return r;}).finally(()=>{running=null;});
    return running;
  }};
}

// The same rule as Training: a pass counts through its renewal date, unless the assignment ended.
function standing(person,id,today,due) {
  const a=person.courses.find(x=>x.id===id);
  if(!a) return [false,'No training on record'];
  if(a.ended) return [false,'Assignment ended in Training'];
  if(!a.passed) return [false,'Not passed yet'];
  if(!a.until) return [true,'Qualified'];
  if(a.until<today) return [false,'Expired after '+a.until];
  if(a.until<due) return [false,'Expires after '+a.until+', before this job is due'];
  return [true,'Qualified until '+a.until];
}

// ok is true, false for a warning, or null when nobody can tell.
export function checks(job,needs,data,today) {
  return needs.map(need=>{
    const say=(ok,text)=>({name:need.name,ok,text});
    if(!data) return say(null,'Not checked. Training isn’t connected.');
    if(data.issue) return say(null,'Not checked. '+data.issue);
    const course=data.courses.find(c=>c.id===need.id);
    if(need.source!==data.source || !course) return say(null,'Not checked. Choose it again on the equipment page.');
    need={...need,name:course.name};
    if(course.archived) return say(null,'Not checked. The course is archived in Training.');
    if(same(job.tech)==='unassigned') return say(null,'Needed. Nobody is assigned yet.');
    const people=data.people.filter(p=>same(p.name)===same(job.tech));
    const active=people.filter(p=>!p.archived);
    if(!active.length) return say(false,people.length?'Archived in Training':'No learner with this name in Training');
    const results=active.map(p=>standing(p,need.id,today,job.due));
    const problem=results.find(([ok])=>!ok);
    if(problem && active.length>1) return say(false,active.length+' learners share this name. Check Matrix in Training.');
    return say(...(problem||results[0]));
  });
}

export function sampleTraining(day) {
  return {read:async()=>({courses:[{id:1,name:'Equipment isolation'},{id:2,name:'Machine guarding'}],
    people:[
      {name:'Jordan',courses:[{id:1,passed:plus(day,-385),until:plus(day,-20)},{id:2,passed:plus(day,-90),until:null}]},
      {name:'Morgan',courses:[{id:1,passed:plus(day,-165),until:plus(day,200)},{id:2,passed:plus(day,-90),until:null}]}
    ]})};
}
