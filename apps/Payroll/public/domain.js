// Shared by the server and the browser. Money is whole cents and hours are
// hundredths of an hour, so nothing here adds up fractions.
export function localDay(date=new Date()) {
  return new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function shift(day,days) {
  const date=new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+days)
  return date.toISOString().slice(0,10)
}
export const weekday=day=>new Date(day+'T00:00:00Z').getUTCDay()
export const monthEnd=day=>new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7),0)).toISOString().slice(0,10)
export const daysBetween=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000)

export const periods={weekly:52,biweekly:26,semimonthly:24,monthly:12}
export const frequencies={weekly:'Every week',biweekly:'Every two weeks',semimonthly:'Twice a month',monthly:'Once a month'}
export const filingStatuses={single:'Single or married filing separately',joint:'Married filing jointly',head:'Head of household'}
export const deductionKinds={
  cafeteria:'Before all taxes (Section 125 health, HSA)',
  deferral:'Before income tax only (401(k), 403(b))',
  after:'After taxes (Roth, garnishment, loan)'
}
export const roles={
  owner:'Everything, including settings and accounts',
  preparer:'People, hours and submitting payroll',
  approver:'Reviews and approves payroll',
  viewer:'Reads and exports, for an accountant'
}
export const runStates={draft:'Draft',review:'Waiting for approval',approved:'Approved',paid:'Paid'}
export const timeOff={pto:'Paid time off',sick:'Sick',holiday:'Holiday'}

export const money=cents=>(cents<0?'−':'')+'$'+(Math.abs(cents)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
export const plain=cents=>(cents/100).toFixed(2)
export const taxName=d=>({federal:'Federal income tax, Social Security and Medicare',futa:'Federal unemployment tax (FUTA)',suta:'State unemployment tax',state:(d.name??d.key.split(':')[1])+' income tax'})[d.kind]??d.key

// The workweeks that end inside a pay period. Overtime belongs to a whole
// workweek, so a week split by a pay period is paid when it ends.
export function weeksIn(start,end,weekStart) {
  const weeks=[]
  let day=shift(start,-6)
  while(weekday(day)!==weekStart) day=shift(day,1)
  for(;shift(day,6)<=end;day=shift(day,7)) weeks.push(day)
  return weeks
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
