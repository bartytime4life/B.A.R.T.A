// Workflow reads this exact 13-column, quoted UTF-8 export. Keep internal
// notes, addresses and line-level details out of the download.
export function ordersCsv(orders) {
  const cell = v => {
    const s = String(v??'');
    const safe = /^[\s]*[=+\-@]/.test(s) ? "'"+s : s;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const rows=[['Order','Customer','Ledger ID','Customer PO','Due','Stage','USD before tax and freight','Desk reference','Demand signals','Dispatches','Material needs','Purchasing records','Review'],
    ...orders.map(o=>[o.id,o.customer,o.customerId,o.po,o.dueDate,o.stage,(o.total/100).toFixed(2),o.reference,
      o.signals.map(s=>s.id).join(' '),o.shipments.map(s=>s.id).join(' '),o.materials.map(m=>m.id).join(' '),
      [...new Set(o.materials.flatMap(m=>m.documents.map(d=>d.id)))].join(' '),o.review||o.issue?'Yes':'No'])];
  return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}
