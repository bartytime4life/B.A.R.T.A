export function localDay(date = new Date()) {
  return new Date(date - date.getTimezoneOffset()*60000).toISOString().slice(0,10)
}

export function shift(day, days) {
  const date = new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+days)
  return date.toISOString().slice(0,10)
}

// The requirement role that covers all learners.
export const everyone='Everyone'
// Corrections and rules that change what other people have to do.
export const managerActions=['import','void','change','end','archive','restore','require','unrequire']

export function status(row, today) {
  if (row.ended) return 'Ended'
  if (!row.due) return 'Current'
  if (row.due < today) return 'Overdue'
  if (row.due <= shift(today,30)) return 'Due soon'
  return row.passed ? 'Current' : 'Assigned'
}

// A pass counts until its renewal date has gone by.
export function qualified(row, today) {
  return !!row.passed && !row.ended && (!row.due || row.due >= today)
}

export function earned(records, person, year) {
  return records.filter(r=>r.person===person && r.outcome==='Passed' && !r.voided && r.day.startsWith(year))
    .reduce((sum,r)=>sum+Math.round(r.hours*100),0)/100
}

export function csv(rows) {
  return rows.map(row=>row.map(value=>{
    const s=String(value??'')
    return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"','""') + '"'
  }).join(',')).join('\r\n')
}

function parse(text) {
  const rows=[[]]
  let rest=text.replace(/^\uFEFF/,'')
  while(rest) {
    const [all,quoted,plain,end]=rest.match(/^(?:"((?:[^"]|"")*)"[ \t]*|([^",\r\n][^,\r\n]*|))(,|\r?\n|\r|$)/) ?? []
    if(all===undefined) throw Error('Check the quotation marks on line '+rows.length+'.')
    rows.at(-1).push((quoted?.replaceAll('""','"') ?? plain).trim())
    rest=rest.slice(all.length)
    if(end===',' && !rest) rows.at(-1).push('')
    if(end && end!==',') rows.push([])
  }
  return rows.filter(row=>row.some(Boolean))
}

// Reads a spreadsheet saved as CSV, including the app's own People export.
export function peopleFrom(text) {
  const [head=[],...rows]=parse(String(text??''))
  const find=(...names)=>head.findIndex(h=>names.includes(h.toLowerCase()))
  const at={name:find('name','full name'),role:find('role','job title'),
    company:find('company','contractor','contractor company'),goal:find('goal','annual goal')}
  if(at.name<0 || at.role<0) throw Error('Start with a heading row that has Name and Role.')
  const get=(row,i)=>(row[i]??'').replace(/^'(?=\s*[=+@-])/,'')
  return rows.map(row=>({name:get(row,at.name),role:get(row,at.role),company:get(row,at.company),goal:get(row,at.goal)||0}))
}
