import { readFeeds } from './feeds.mjs';

// The practice copy starts with nothing in it.
export function empty() {
  const feed = readFeeds();
  feed.site = { name:'Practice copy', site:'practice', time_zone:'America/Chicago', currency:'USD' };
  return feed;
}

export function seed(orders) {
  const feed = readFeeds();
  const today = new Intl.DateTimeFormat('sv-SE',{ timeZone:'America/Chicago' }).format(new Date());
  const date = n => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0,10);
  feed.site = { name:'Prairie Cycle Works', site:'sample', time_zone:'America/Chicago', currency:'USD' };
  feed.customers = ['Flint Hills Outfitters','Riverbend Bikes','Summit Trail Co.','Wheatland Rentals','Blue Stem Supply','Tallgrass Tours','Cedar Creek Cycles']
    .map((name,i) => ({ id:'CUS-000'+(i+1), name, address:(100 + i*12)+' Example Avenue, Salina, KS', termsDays:30 }));
  feed.items = ['Frame tube','Wheel set','Chain','Gear shifter','Brake cable'].map((name,i) => ({
    id:['TUBE','WHEELS','CHAIN','GEAR','CABLE'][i],name,unit:'ea',available:[42,8,0,19,120][i] }));
  const examples = [
    [5, 'Trail 29', 8, 92000, 12, 'sent'], [6,'City commuter',4,64500,2,'quote'],
    [1,'Roadster',8,79000,3,'confirmed'], [4,'City commuter',12,64500,7,'sent'],
    [3,'Trail 29',5,92000,14,'quote'], [2,'Cargo bike',2,149000,5,'confirmed'],
    [1,'City commuter',6,64500,10,'quote'], [0,'Trail 29',10,92000,6,'sent']
  ];
  for (const [i,item,qty,price,days,stage] of examples) {
    const c = feed.customers[i];
    const o = orders.create({ request: 'example-' + orders.list().length, customer: c.name,
      customerId:c.id, shipTo:c.address, po:'PO-' + (2180 + orders.list().length), dueDate:date(days),
      lines:[{item,qty,price}] }, 'alex', feed);
    if (stage === 'quote') continue;
    const saved = orders.change({ ...o, action:'confirm' }, 'alex', feed);
    if (stage === 'confirmed') continue;
    saved.stage = 'sent';
    saved.accepted = 1;
    orders.write(saved, 'alex', 'Sample handoff');
    const id = 'DS-000'+(i+1);
    const shipment = 'SH-000'+(i+1);
    const units = i===0 ? 4 : i===5 ? qty : i===4 ? 2 : 0;
    const returned = i===4;
    if (returned) feed.customerReturns.push({ id:'AV-0001', shipment, date:date(0),
      lines:[{line:1, sourceLine:1, demandSignal:id, item, qty:1, damaged:1}] });
    if (i===0) {
      feed.requirements.push({id:'MR-1001',item:'WHEELS',qty:2,needDate:date(3),status:'open',sources:[id]});
      feed.purchases.push({id:'PR-1001',status:'converted',lines:[{mr:'MR-1001',item:'WHEELS'}]},
        {id:'PO-4001',status:'issued',lines:[{mr:'MR-1001',item:'WHEELS'}]});
    }
    feed.sales.push({id, orderReference:o.reference, status:units===qty?'fulfilled':'confirmed', customer:c.id,
      description:item,item,price,currency:'USD',dueDate:o.dueDate,qty,fulfilledQty:units-(returned?1:0),
      shipmentsKnown:true,shipments:units?[shipment]:[],returns:returned?['AV-0001']:[]});
    if (units) feed.shipments.push({id:shipment, status:'shipped', customer:c.id,
      shippedDate:date(0),carrier:'Prairie Freight',tracking:'DEMO-'+i,lines:[{line:1,demandSignal:id,qty:units,item,stockModule:'desk'}]});
  }
  feed.operations = {today:date(0),findings:2,high:0};
  for (const v of Object.values(feed.feeds)) v.state = 'sample';
  return feed;
}
