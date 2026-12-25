// Shared by the server and the browser. No database and no hidden clock in here.
export function localDay(date=new Date()) {
  return new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function shift(day,days) {
  const date=new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+days)
  return date.toISOString().slice(0,10)
}
// Jan 31 plus one month is the last day of February.
export function addMonths(day,months) {
  const [y,m,d]=day.split('-').map(Number)
  const last=new Date(Date.UTC(y,m+months,0)).getUTCDate()
  return new Date(Date.UTC(y,m-1+months,Math.min(d,last))).toISOString().slice(0,10)
}
export const daysBetween=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000)

export const stages={
  planned:'Planned',
  active:'On sale',
  lastorders:'Last orders',
  support:'Support only',
  ended:'Ended'
}
export const issueStates={open:'Looking into it',workaround:'Workaround ready',fixed:'Fixed',wontfix:'Won’t fix'}
export const severities={safety:'Safety',major:'Major',minor:'Minor'}
export const answerStates={draft:'Draft',approved:'Approved'}
export const kinds={question:'Question',problem:'Problem',warranty:'Warranty claim',return:'Return',order:'Order or delivery',complaint:'Complaint',idea:'Idea'}
export const channels={email:'Email',phone:'Phone',person:'In person',web:'Website',chat:'Chat or text'}
export const priorities={urgent:'Urgent',high:'High',normal:'Normal',low:'Low'}
export const statuses={open:'Needs us',customer:'Waiting for customer',parts:'Waiting for parts',solved:'Solved'}
export const resolutions={
  answered:'Question answered',
  adjusted:'Fixed with advice',
  repaired:'Repaired',
  replaced:'Replaced',
  refunded:'Refund or credit',
  notcovered:'Not covered',
  noanswer:'Customer stopped answering',
  duplicate:'Duplicate or mistake'
}
// These close a case without telling the customer anything.
export const silent=['noanswer','duplicate']
export const entryKinds={customer:'Customer said',reply:'We replied',note:'Private note',system:'Change'}

export const roles={
  owner:'Everything, including settings and accounts',
  manager:'Products, known issues, approved answers, safety reviews and all cases',
  agent:'Cases, customers, serial numbers and draft answers',
  viewer:'Reads only'
}
const agent=['case','edit','entry','solve','reopen','told','customer','unit','answer','remind']
export const permitted={
  manager:[...agent,'line','product','issue','approve','safety','import','bring','export'],
  agent,
  viewer:[]
}
export const allowed=(role,action)=>role==='owner' || !!permitted[role]?.includes(action)

export const caseNumber=id=>'CS-'+id
export const money=cents=>'$'+(cents/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})

// Adds working hours to a moment. Nights, days off and closed days don't count.
export function dueAt(from,hours,{opens,closes,days,closed=[]}) {
  let left=hours*3600000, at=new Date(from)
  const clock=(date,time)=>{ const [h,m]=time.split(':').map(Number); return new Date(date.getFullYear(),date.getMonth(),date.getDate(),h,m) }
  for(let n=0;n<1000;n++) {
    const start=clock(at,opens), end=clock(at,closes)
    if(days.includes(at.getDay()) && !closed.includes(localDay(at)) && at<end) {
      if(at<start) at=start
      if(end-at>=left) return new Date(+at+left)
      left-=end-at
    }
    at=new Date(at.getFullYear(),at.getMonth(),at.getDate()+1)
  }
  return at
}

const common=new Set('about after again also and are because been but can could does doesn for from had has have how into its just not off our out that the their them then there they this too was what when where which will with won would you your'.split(' '))
export const words=text=>new Set((String(text).toLowerCase().match(/[a-z0-9]{3,}/g)??[]).filter(w=>!common.has(w)).map(w=>w.replace(/(ing|ed|es|s)$/,'')))
// How many different words two texts share. Enough to put the likely ones first.
export function alike(a,b) {
  const other=words(b)
  return [...words(a)].filter(w=>other.has(w)).length
}

export function csv(rows) {
  return rows.map(row=>row.map(value=>{
    if(typeof value==='number') return String(value)
    const s=String(value??'')
    // Text that a spreadsheet would run as a formula is kept as text.
    const safe=/^\s*[=+@-]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? "'"+s : s
    return /[",\r\n]|^\s|\s$/.test(safe) ? '"'+safe.replaceAll('"','""')+'"' : safe
  }).join(',')).join('\r\n')+'\r\n'
}
export function parseCsv(text) {
  const rows=[[]]
  let rest=String(text??'').replace(/^\uFEFF/,'')
  while(rest) {
    const [all,quoted,bare,end]=rest.match(/^(?:"((?:[^"]|"")*)"[ \t]*|([^",\r\n][^,\r\n]*|))(,|\r?\n|\r|$)/) ?? []
    if(all===undefined) throw Error('Check the quotation marks on line '+rows.length+'.')
    rows.at(-1).push((quoted?.replaceAll('""','"') ?? bare).trim())
    rest=rest.slice(all.length)
    if(end===',' && !rest) rows.at(-1).push('')
    if(end && end!==',') rows.push([])
  }
  return rows.filter(row=>row.some(Boolean))
}
