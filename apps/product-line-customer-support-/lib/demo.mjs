// A made-up maker of bike racks and trailers, with three months of support behind it.
// Addresses end in example.com and phone numbers use 555-01xx, so nobody real can be reached.
import {assemble} from './feeds.mjs'
import {shift,addMonths,localDay} from '../public/domain.js'

export const crew=['maria','devon','priya']

export function seed(store) {
  const real=store.clock, start=real(), today=localDay(start)
  // Moments are given as days ago and a local time, moved off weekends so the sample looks like a working week.
  const when=(ago,time='09:30')=>{
    const [h,m]=time.split(':').map(Number)
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()-ago,h,m)
    while(ago && [0,6].includes(d.getDay())) d.setDate(d.getDate()-1)
    return d>start?start:d
  }
  const at=(ago,time)=>{ const d=when(ago,time); store.clock=()=>d }
  const act=(action,data,actor='maria')=>store.write({action,...data},actor,crew)
  const rev=(table,id)=>store.db.prepare('SELECT rev FROM '+table+' WHERE id=?').get(id).rev

  at(100)
  const week=Object.fromEntries([1,2,3,4,5].map(d=>['day'+d,'on']))
  act('settings',{name:'Prairie Rack Works',signature:'Prairie Rack Works support\n555-0100',opens:'08:00',closes:'17:00',...week,closed:'',urgent:2,high:4,normal:9,low:18,rev:1})
  const [racks,trailers,parts]=['Hitch racks','Trailers','Parts'].map(name=>act('line',{name}).id)
  const product=(line,sku,name,stage,warranty,more={})=>act('product',{line,sku,name,stage,warranty,...more}).id
  const r3=product(racks,'HR-300','Ridgeline 3 hitch rack','active',24,{launched:shift(today,-300),guide:'https://example.com/guides/hr-300',notes:'Holds three bikes, 45 lb each. Fits 2-inch receivers only.'})
  const r2=product(racks,'HR-200','Ridgeline 2 hitch rack','lastorders',24,{launched:shift(today,-1500),lastsale:shift(today,24),ends:addMonths(today,36),successor:r3,notes:'Fits 1¼-inch and 2-inch receivers.'})
  const haul=product(trailers,'TR-80','Haymaker cargo trailer','active',12,{launched:shift(today,-700),notes:'80 lb limit. 16-inch wheels.'})
  const pup=product(trailers,'TR-40','Prairie Pup dog trailer','active',12,{launched:shift(today,-420)})
  const old=product(trailers,'TR-10','Drover trailer','support',12,{launched:shift(today,-2600),lastsale:shift(today,-500),ends:shift(today,41),successor:haul})
  product(parts,'PT-11','Anti-wobble bolt kit','active',0)
  product(racks,'HR-400','Ridgeline 4 hitch rack','planned',24,{launched:shift(today,75)})

  const people=[['Dana Whitlock','','dana@example.com','555-0101'],['Flint Hills Cyclery','Ray Ortiz','service@flinthills.example.com','555-0102'],['Marcus Bell','','marcus@example.com',''],
    ['Tallgrass Outfitters','June Park','june@tallgrass.example.com','555-0104'],['Ines Calloway','','ines@example.com','555-0105'],['Owen Tran','','','555-0106'],['Cottonwood Parks Dept.','Sam Reyes','sam@cottonwood.example.com','555-0107']]
  for(const [name,contact,email,phone] of people) act('customer',{name,contact,email,phone})
  const units=[[r3,'R3-20411','Dana Whitlock',160],[r3,'R3-20458','Marcus Bell',120],[r3,'R3-20502','Flint Hills Cyclery',95],[r3,'R3-20503','Flint Hills Cyclery',95],[r2,'R2-11870','Ines Calloway',800],
    [haul,'H8-3307','Cottonwood Parks Dept.',210],[haul,'H8-3308','Cottonwood Parks Dept.',210],[haul,'H8-3390','Owen Tran',420],[pup,'PP-0914','Tallgrass Outfitters',130],[pup,'PP-0915','Tallgrass Outfitters',130],[old,'DR-0077','Ines Calloway',900]]
  units.forEach(([p,serial,customer,sold],i)=>act('unit',{product:p,serial,customer,sold:shift(today,-sold),reference:'SO-'+(2101+i*7)}))

  const latch=act('issue',{product:r3,title:'Tilt latch sticks in cold weather',symptom:'The rack will not fold up or down below about 20°F. The lever moves but the pin stays put.',affected:'Serial numbers R3-20400 to R3-20599',
    workaround:'Warm the latch with a cloth and hand-warm water, dry it, then work the lever ten times. Use dry lubricant, never grease.',fix:'',severity:'major',status:'workaround'}).id
  const strap=act('issue',{product:pup,title:'Door zipper splits at the corner',symptom:'The lower corner of the door zipper opens while riding.',affected:'Sold before the summer',workaround:'Close both sliders at the top corner.',fix:'',severity:'major',status:'workaround'}).id

  const answers=[[r3,'Which receiver does the Ridgeline 3 fit?','The Ridgeline 3 fits 2-inch receivers only. Please don’t use a 1¼-inch adapter, because adapters lower the weight the hitch can carry.\n\nFor a 1¼-inch receiver, choose the Ridgeline 2.'],
    [r3,'How do I free a tilt latch that sticks in the cold?','Warm the latch with a cloth and hand-warm water, dry it well, then work the lever ten times. A dry lubricant keeps it moving. Please avoid grease, which gets stiffer in the cold.'],
    [haul,'What tire pressure should the Haymaker have?','Keep both tires at 35 psi. Check them before each trip with a full load.'],
    ['','How do I find the serial number?','Look for a silver label. On racks it is under the main tube, near the hitch pin. On trailers it is on the frame, behind the left wheel.'],
    ['','What does the warranty cover?','The warranty covers faults in materials and workmanship from the day you bought it. It doesn’t cover wear, crashes or loads over the limit.\n\nTo start a claim, send us the serial number, a photo of the problem and your proof of purchase.']]
  const ids=answers.map(([product,title,body])=>{ const id=act('answer',{product,title,body},'priya').id; act('approve',{id,rev:rev('answers',id)}); return id })
  at(4,'14:00')
  act('answer',{product:pup,title:'Can I wash the dog trailer cover?',body:'Take the cover off the frame, hand wash it in cool water and let it dry in the air. Don’t use a dryer.'},'devon')

  const open=(ago,time,customer,product,serial,subject,body,more={},actor='devon')=>{ at(ago,time); return act('case',{customer,product,serial,subject,body,kind:'problem',channel:'email',priority:'normal',owner:actor,...more},actor).id }
  const say=(id,ago,time,kind,body,more={},actor='devon')=>{ at(ago,time); act('entry',{id,kind,body,rev:rev('cases',id),...(kind==='reply'?{status:'customer'}:{}),...more},actor) }
  const solve=(id,ago,time,resolution,body,cost='',actor='devon')=>{ at(ago,time); act('solve',{id,resolution,body,cost,rev:rev('cases',id)},actor) }
  const done=(ago,took,customer,product,serial,subject,body,resolution,reply,cost,more={},actor='devon')=>{
    const id=open(ago,'09:10',customer,product,serial,subject,body,more,actor)
    say(id,ago,'11:40','reply','Thanks for writing. I’m looking into this and will come back to you.',{},actor)
    solve(id,Math.max(ago-took,1),'15:20',resolution,reply,cost,actor)
    return id
  }
  done(84,1,'Tallgrass Outfitters',r3,'','Does it fit a 1¼-inch hitch?','A customer has a 1¼-inch receiver. Will this fit with an adapter?','answered','It fits 2-inch receivers only. The Ridgeline 2 is the right choice.','',{kind:'question'},'priya')
  done(76,6,'Cottonwood Parks Dept.',haul,'H8-3307','Wheel bearing grinding','One wheel grinds when it turns.','replaced','We sent a new wheel. No need to return the old one.','38.50',{kind:'warranty'})
  done(63,2,'Owen Tran',haul,'H8-3390','Bent axle after a curb hit','I hit a curb and the axle is bent. Is that covered?','notcovered','Crash damage isn’t covered, but we can sell you an axle at cost.','',{kind:'warranty',channel:'phone'},'priya')
  done(58,4,'Tallgrass Outfitters',pup,'PP-0914','Zipper opens by itself','The door zipper opens at the bottom corner.','replaced','A new cover is on its way.','61.00',{kind:'warranty',issue:strap})
  done(41,1,'Dana Whitlock',r3,'R3-20411','Missing hitch pin','The box had no hitch pin.','replaced','A pin is in the mail today.','9.25',{kind:'order'},'priya')
  done(33,3,'Marcus Bell',r3,'R3-20458','Rack won’t fold','It was cold this morning and the rack would not fold up.','adjusted','Glad the warm cloth worked. We are changing the latch pin and will tell you when it’s ready.','',{issue:latch})
  done(20,5,'Tallgrass Outfitters',pup,'PP-0915','Second trailer with a split zipper','Same as last time, on the other trailer.','replaced','A new cover is on its way.','61.00',{kind:'warranty',issue:strap},'priya')

  let id=open(12,'10:15','Flint Hills Cyclery',r3,'R3-20502','Two racks with a stuck latch','Both demo racks refuse to fold when it’s below 20. We have five more on order and I’d like to know if those are the same.',{issue:latch,priority:'high',reference:'SO-2115'})
  say(id,12,'11:30','reply','Hi Ray, we know about this one. Warm the latch, dry it and use a dry lubricant. New latch pins are being made, and I’ll send you two.',{status:'parts',answer:ids[1],followup:shift(today,-1)})
  say(id,9,'09:20','note','Pins are due from the machine shop this week. Ray needs two now, and we should check the five on order before they ship.')
  id=open(6,'13:05','Ines Calloway',old,'DR-0077','Replacement tow arm for the Drover','Can I still get a tow arm? Mine is worn.',{kind:'question',channel:'phone'},'maria')
  say(id,5,'09:00','reply','We have four tow arms left at $42. Would you like one?',{followup:shift(today,3)},'maria')
  id=open(2,'15:45','Owen Tran',haul,'H8-3390','Hitch arm came loose while riding','The hitch arm came off on a hill. Nobody was hurt, but the trailer rolled into the road.',{safety:'on',channel:'phone',priority:'urgent'},'priya')
  say(id,2,'16:05','reply','Please stop using the trailer. We’re sending a prepaid label today so we can look at the arm.',{status:'open',followup:today},'priya')
  id=open(1,'09:05','Dana Whitlock',r3,'R3-20411','Rack stuck in the down position','It’s 12 degrees here and the rack won’t fold up. I can’t open the back of the car.',{owner:''})
  id=open(1,'14:50','Cottonwood Parks Dept.',haul,'H8-3308','Quote for four more trailers','We’d like four more Haymakers in March. Is there a price for public agencies?',{kind:'question',priority:'low'},'priya')
  say(id,1,'16:10','reply','Hi Sam, yes. I’ve asked our sales team to send you a quote this week.',{followup:shift(today,4)},'priya')
  at(0,'08:00')
  act('case',{customer:'Riley Stone',email:'riley@example.com',product:pup,serial:'PP-1022',subject:'Zipper splits when my dog leans on it',body:'I bought the trailer last spring. The zipper opens at the corner when my dog leans on the door. Do you have a fix?',kind:'warranty',channel:'web',priority:'normal',owner:''},'devon')
  const s=store.db.prepare('SELECT * FROM issues WHERE id=?').get(strap)
  act('issue',{...s,status:'fixed',fix:'New covers have a longer zipper with a corner flap. We send one free to anyone with the old cover.'})
  store.clock=real
}

// What Sales, Shipping and Ledger would share about the same company. It isn't read from any files.
export function sampleSuite(store) {
  const day=n=>shift(store.today(),n), at=n=>new Date(+store.clock()+n*86400000).toISOString()
  const order=(id,number,customer,item,qty,due,status='fulfilled')=>({id,status,item,qty,due:day(due),customer,reference:number,name:''})
  const sent=(id,order,customer,item,qty,shipped,tracking,status='delivered')=>({id,status,customer,shipped:day(shipped),carrier:'UPS',tracking,lines:[{order,item,qty,name:''}]})
  const customers=[['CUS-0001','Dana Whitlock'],['CUS-0002','Flint Hills Cyclery'],['CUS-0003','Cottonwood Parks Dept.'],['CUS-0004','Prairie Rose Rentals']].map(([id,name])=>({id,status:'active',name}))
  const items=[['HR-300','Ridgeline 3 hitch rack'],['TR-80','Haymaker cargo trailer'],['RK-50','Roofline ski rack']].map(([id,name])=>({id,status:'active',name}))
  const suite=assemble('Prairie Rack Works',{desk:{state:'connected',issue:''},shipping:{state:'connected',issue:''},ledger:{state:'connected',issue:''},purchasing:{state:'connected',issue:''}},{
    customers,items,
    orders:[order('DS-3001','SO-2115','CUS-0002','HR-300',2,-95),order('DS-3002','SO-2101','CUS-0001','HR-300',1,-160),order('DS-3003','SO-2164','CUS-0002','HR-300',5,9,'confirmed'),order('DS-3004','SO-2170','CUS-0004','TR-80',2,-4),order('DS-3005','SO-2171','CUS-0004','RK-50',3,-4)],
    shipments:[sent('SH-5001','DS-3001','CUS-0002','HR-300',2,-95,'1Z0000000000000015'),sent('SH-5002','DS-3002','CUS-0001','HR-300',1,-160,'1Z0000000000000022'),sent('SH-5003','DS-3004','CUS-0004','TR-80',2,-4,'1Z0000000000000039','shipped')],
    returns:[{id:'AV-6001',status:'recorded',shipment:'SH-5001',arrived:day(0),at:at(-0.01),lines:[{item:'HR-300',qty:1,damaged:0,name:''}]}]
  })
  return ()=>suite
}
