// Fictional data. This deliberately has no dependencies on a site or another checkout.
export function sample() {
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Chicago'}).format(new Date());
  const day = delta => new Date(Date.parse(today) + delta * 86400000).toISOString().slice(0,10);
  const site = {site:'example-works', name:'Prairie Works', time_zone:'America/Chicago', currency:'USD', spec:'0.2.3'};
  const events = [];
  function add(module, type, id, record) {
    events.push({module, type, id, record:{id,...record}, rev:1, at:day(-1)+'T16:00:00Z'});
  }
  const dispatch = [];
  function sale(n, item, qty, shipped, packed, days, reference) {
    const id = 'DS-210' + n, due = day(days), refs = [id];
    const status = shipped === qty ? 'fulfilled' : 'confirmed';
    const shipment = 'SH-810' + n;
    const lines = amount => [{line:1,demand_signal:id, item, qty:amount, stock_module:'desk'}];
    if (shipped) {
      refs.push(shipment);
      add('shipping', 'shipment', shipment, {kind:'sale',status:'shipped', shipped_date:day(-1), lines:lines(shipped)});
    }
    if (packed) {
      refs.push('SH-820'+n);
      add('shipping','shipment','SH-820'+n,{kind:'sale',status:'packed', shipped_date:null,lines:lines(packed)});
    }
    add('desk','demand_signal',id,{item,qty,kind:'sale',order_reference:reference,due_date:due,status,
      fulfilled_qty:shipped,shipments:shipped ? [shipment] : [],returns:[]});
    dispatch.push({id,item,qty,due,shipped,packed,refs,status,fulfilled:shipped,returned:0,remaining:qty-shipped-packed,
      note:shipped ? shipped + ' units shipped and already counted by Demand Desk.' : 'No units shipped yet.'});
  }
  sale(1,'PUMP-KIT',24,12,4,0,'SO-1042-8a10bcde');
  sale(2,'VALVE-08',18,0,0,2,'SO-1043-db0afe08');
  sale(3,'FILTER-XL',36,0,6,4,'SO-1044-03dc7109');
  sale(4,'LIFT-ARM',10,10,0,-1,'SO-1041-310ace8d');
  for (const [i,item,qty,status] of [[1,'SEAL',48,'ordered'],[2,'CASTING',18,'ordered'],[3,'MESH',36,'open']]) {
    const mr = 'MR-120'+i, pr = 'PR-300'+i;
    add('desk','material_requirement',mr,{item,qty,status,need_date:day(i),release_date:day(i-3),sources:['DS-210'+i]});
    add('purchasing','requisition',pr,{status:i===3?'requested':'converted',lines:[{line:1,item,qty,mr}]});
  }
  const orders = [
    {po:'PO-4001',line:1,mr:'MR-1201',item:'SEAL',qty:48,received:36,receipts:36,dock:36,billed:42,
      due:day(-1),price:1500,active:true,status:'partially_received',refs:['DS-2101','MR-1201','PR-3001','PO-4001','AV-5001','GR-6001','VI-7001']},
    {po:'PO-4002',line:1,mr:'MR-1202',item:'CASTING',qty:18,received:0,receipts:0,dock:18,billed:0,
      due:day(-2),price:1850,active:true,status:'issued',refs:['DS-2102','MR-1202','PR-3002','PO-4002','AV-5002']}
  ];
  for (const [i,po] of orders.entries()) {
    add('purchasing','purchase_order',po.po,{status:po.status,due_date:po.due,requisition:po.refs[2],
      lines:[{line:1,item:po.item,mr:po.mr,qty:po.qty,received_qty:po.received}]});
    add('shipping','arrival',po.refs[4],{status:'recorded',kind:'purchase',arrived_date:day(-1-i),purchase_order:po.po,
      lines:[{line:1,po_line:1,item:po.item,qty:po.dock,damaged_qty:0}]});
  }
  add('purchasing','receipt','GR-6001',{status:'posted',arrival:'AV-5001',purchase_order:'PO-4001',
    lines:[{po_line:1,item:'SEAL',qty:36}]});
  add('ledger','vendor_invoice','VI-7001',{status:'on_hold',due_date:day(6),lines:[{line:1,purchase_order:'PO-4001',po_line:1,qty:42,price:1500}]});
  const feeds = {};
  for (const [module,rows] of Map.groupBy(events,e=>e.module)) {
    feeds[module] = {state:'verified',records:rows.length,types:[...new Set(rows.map(e=>e.type))],issues:[],latestAt:rows.at(-1).at};
  }
  const findings = [
    {code:'R07',title:'Check the six extra seals on the bill',detail:'VI-7001 lists 42 seals. The dock and Purchasing each recorded 36 against PO-4001.',
      action:'Compare the vendor bill and the posted receipt in Ledger before releasing payment.',
      refs:['PO-4001','VI-7001'],resolver:'payables_clerk',severity:'high',key:'seal'},
    {code:'R03',title:'Review the revised casting requirement',detail:'MR-1202 increased from 12 to 18 castings after the original order was issued.',
      action:'Confirm the revised quantity in Demand Desk against the amended purchase order.',
      refs:['MR-1202','PO-4002'],resolver:'planner',severity:'medium',key:'casting'}
  ];
  const report = {schema:'operations.report/1',site,today,feeds,findings,dispatch,orders,returns:[],
    metrics:{dock:['AV-5002']},checks:findings.map(f=>({code:f.code,title:f.title,state:'checked',note:f.detail}))};
  return {snapshot:{site,events,feeds}, report};
}

export function seed(store, tasks, today) {
  const promise = store.list(tasks).find(t=>t.id==='sales:SO-1042-8a10bcde');
  store.save(tasks,{...promise,owner:'taylor',status:'doing',note:'Left a message with the buyer.'},'taylor');
  const delivery = store.list(tasks).find(t=>t.id==='inbound:PO-4001');
  store.save(tasks,{...delivery,owner:'jordan',status:'blocked',note:'Waiting on a revised delivery window from the supplier.'},'jordan');
  for (const [app,title,detail,priority,ref,offset,owner,status,note] of [
    ['operations','Review the afternoon production schedule','Check staffing and dock space before moving the next build forward.','medium','DS-2102',0,'alex','doing','Assembly has one open slot at 3 pm.'],
    ['shipping','Attach the signed packing slip','File the carrier copy for the completed lift arm shipment.','low','SH-8104',-1,'alex','done','Signed copy filed with the dock record.']
  ]) {
    const due = new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    const task = store.save(tasks,{app,title,detail,priority,due,refs:[ref],owner},'alex');
    store.save(tasks,{...task,status,note},owner);
  }
}
