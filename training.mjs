// Reads who is trained from Continuing Education & Training, with its own viewer account. Never writes.
const setup='Set SAFETY_TRAINING_URL, SAFETY_TRAINING_LOGIN and SAFETY_TRAINING_PASSWORD, then restart.'

// Keep only what the page shows. Evidence, hours and scores stay in Training.
export function roster(d) {
  const courses=d.courses.filter(c=>!c.archived).map(c=>({id:c.id,name:c.name}))
  return {courses,people:d.people.filter(p=>!p.archived).map(p=>({name:p.name,
    courses:d.assignments.filter(a=>a.person===p.id && !a.ended && courses.some(c=>c.id===a.course))
      .map(a=>({id:a.course,passed:a.passed||null,until:a.due||null}))}))}
}

export function training(env,life=30000) {
  const {SAFETY_TRAINING_URL:url,SAFETY_TRAINING_LOGIN:login,SAFETY_TRAINING_PASSWORD:password}=env
  if(!url && !login && !password) return null
  let cookie='', latest, expires=0, running
  async function call(body) {
    const res=await fetch(url+'/api',{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(4000),
      headers:{origin:url,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
    if([400,401,429].includes(res.status)) return {user:null}
    if(!res.ok) throw Error('Training request failed')
    if(body) cookie=res.headers.get('set-cookie')?.split(';')[0]??''
    return res.json()
  }
  async function load() {
    const target=URL.parse(url)
    if(!target || !login || !password) return {issue:setup}
    if(target.origin!==url || !(target.protocol==='https:' || (target.protocol==='http:' && target.hostname==='127.0.0.1')))
      return {issue:'SAFETY_TRAINING_URL must be http://127.0.0.1:4400 or a private HTTPS address, with no slash at the end.'}
    try {
      let data=cookie?await call():{}
      if(!data.user) data=await call({action:'login',login,password})
      if(!data.user) return {issue:'Training refused the sign-in.'}
      if(data.demo) return {issue:'That address is the Training sample.'}
      return {url,...roster(data)}
    } catch { return {issue:'Training didn’t answer as expected. Check that it is running.'} }
  }
  return async()=>{
    if(latest && Date.now()<expires) return latest
    running??=load().then(r=>{latest=r;expires=Date.now()+life;return r}).finally(()=>{running=null})
    return running
  }
}
