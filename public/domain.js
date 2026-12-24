export function localDay(date = new Date()) {
  return new Date(date - date.getTimezoneOffset()*60000).toISOString().slice(0,10)
}

export function shift(day, days) {
  const date = new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+days)
  return date.toISOString().slice(0,10)
}

export function status(row, today) {
  if (!row.due) return 'Current'
  if (row.due < today) return 'Overdue'
  if (row.due <= shift(today,30)) return 'Due soon'
  return row.passed ? 'Current' : 'Assigned'
}

export function earned(records, person, year) {
  return records.filter(r=>r.person===person && r.outcome==='Passed' && r.day.startsWith(year))
    .reduce((sum,r)=>sum+Math.round(r.hours*100),0)/100
}

export function csv(rows) {
  return rows.map(row=>row.map(value=>{
    const s=String(value??'')
    return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"','""') + '"'
  }).join(',')).join('\r\n')
}
