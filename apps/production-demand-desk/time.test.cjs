const test=require("node:test");
const assert=require("node:assert/strict");
const clock=require("./core/time.js");
const plan=require("./core/plan.js");
const Ops=require("./core/operations.js");
const spring={weekStart:"2026-03-02",timeZone:"America/Chicago"};
const fall={...spring,weekStart:"2026-10-26"};
const shift={name:"Day",day:7,start:"00:00",end:"04:00"};
const item={name:"Kit",minutes:10,center:"Shop",lead:0};
function sunday(zone){
  return plan({...zone,capacity:{Shop:240},items:[item],calendars:[{center:"Shop",shifts:[shift]}],
    strategy:"MTS",orders:[0],forecast:[30]});
}
test("actual elapsed minutes on spring and autumn Sundays",()=>{
  assert.equal(sunday(spring).loads[0].minutes,180);
  assert.equal(sunday(fall).loads[0].minutes,300);
  assert.deepEqual(sunday(fall).loads[0].shifts[0].runs[0].times.slice(1),
    ["2026-11-01 00:00 UTC-05:00","2026-11-01 04:00 UTC-06:00"]);
  assert.equal(sunday({...spring,timeZone:"Asia/Kolkata"}).loads[0].minutes,240);
  assert.throws(()=>sunday({...spring,weekStart:"2026-03-03"}),/Monday/);
  assert.throws(()=>sunday({...spring,timeZone:"Unknown/Zone"}));
});
test("missing and repeated supplier times, local Monday boundaries",()=>{
  const c=clock(fall),repeat="2026-11-01T01:30";
  assert.equal(c.arrival(repeat,"second")-c.arrival(repeat,"first"),60);
  assert.throws(()=>clock(spring).arrival("2026-03-08T02:15"),/does not exist/);
  assert.equal(c.base(2)-c.base(1),10140);
  assert.equal(clock(spring).base(2)-clock(spring).base(1),10020);
  assert.deepEqual(c.locate(c.arrival("2026-11-02T00:00")),{week:2,at:0});
});
const config={...spring,horizon:2,observed:2,threshold:2,name:"Shop",profile:"manufacture",budget:0,rate:0,currency:"USD",
  capacity:{Shop:480},calendars:[{center:"Shop",shifts:[{...shift,day:1,start:"08:00",end:"16:00"}]}],
  products:[{name:"Kit",stocked:true,unit:"kit",approved:false,forecast:[10,0],strategy:"MTS"}],
  items:[{...item,parts:{Part:1}},{name:"Part",lead:0,cost:1}]};
function desk(){
  let d=Ops.change(Ops.create(config),{type:"supplier",name:"West"});
  return Ops.change(d,{type:"purchase",supplier:"West",placed:1,qty:10,item:"Part",price:10,
    arrival:"2026-03-02T10:00",arrivalZone:"America/Los_Angeles"});
}
test("cross-zone ETA, partial receipt, locked conflict and rescheduled delivery",()=>{
  let d=desk();
  const runs=()=>Ops.analyze(d).result.loads[0].shifts[0].runs;
  assert.equal(runs()[0].start,720);
  d=Ops.change(d,{type:"receive",id:1,location:"Main",qty:5});
  assert.deepEqual(runs().map(r=>[r.start,r.qty]),[[480,5],[720,5]]);
  const fixed=Ops.change(d,{type:"lock",id:"fixed",item:"Kit",qty:10,start:1,shift:"Day",at:"08:00"});
  assert.match(Ops.analyze(fixed).result.conflicts[0].reason,/after locked start/);
  const ts=d.purchases[0].arrivalMinute;
  d=Ops.change(d,{type:"config",config:{...config,timeZone:"America/New_York"}});
  assert.equal(d.purchases[0].arrivalMinute,ts);
  assert.equal(runs()[1].start,780);
  d=Ops.change(d,{type:"arrival",id:1,arrival:"2026-03-02T17:00"});
  assert.equal(Ops.analyze(d).result.loads[1].week,2);
});
