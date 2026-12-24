import {cost} from './model.mjs';

function cell(value) {
  const text=String(value??'');
  const prefix=/^\s*[=+@-]|^[\t\r\n]/u.test(text)?"'":'';
  return '"'+prefix+text.replaceAll('"','""')+'"';
}

export function ordersCSV(s) {
  const rows=[['Order','Asset','Task','Kind','Priority','Status','Technician','Due',
    'Completed','Downtime minutes','Labor USD','Parts USD','Total USD','Suite reference','Notes']];
  const dollars=n=>(n/100).toFixed(2);
  for(const j of s.jobs) {
    const total=cost(j);
    rows.push([j.id,j.asset,j.title,j.kind,j.priority||'Normal',j.status,j.tech,j.due,
      j.done,j.minutes,dollars(j.labor),dollars(total-j.labor),dollars(total),j.ref,j.note]);
  }
  return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
