// Only a reference and scheduling metadata leave the register.
export function task(row) {
  return {action:'create', request:row.request, duty:'site_admin', ref:row.id,
    title:'Review safety record '+row.id, due:row.due, urgent:row.priority==='High',
    detail:'Review the local Compliance & Safety register with the record owner.'}
}

export async function send(env,row) {
  const base=env.WF_URL
  const url=new URL(base)
  if(url.origin!==base || !(url.protocol==='https:' ||
    (url.protocol==='http:' && url.hostname==='127.0.0.1'))) throw Error('Invalid Workflow URL')
  let cookie=''
  async function call(path,body) {
    const res=await fetch(base+'/api/'+path,{method:body?'POST':'GET',redirect:'error',
      signal:AbortSignal.timeout(10000),headers:{origin:base,cookie,'content-type':'application/json'},
      body:JSON.stringify(body)})
    if(!res.ok) throw Error('Workflow request failed')
    if(path==='login') cookie=res.headers.get('set-cookie')?.split(';')[0]
    return res.json()
  }
  try {
    await call('login',{login:env.WF_LOGIN,password:env.WF_PASSWORD})
    if(!cookie) throw Error('Missing session')
    const data=await call('refresh')
    if(data.demo || data.site?.site!==env.WF_SITE) throw Error('Unexpected site')
    const {id}=await call('tasks',task(row))
    if(!Number.isSafeInteger(id) || id<1) throw Error('Unconfirmed')
    return id
  } finally {
    if(cookie) await call('logout',{}).catch(()=>{})
  }
}
