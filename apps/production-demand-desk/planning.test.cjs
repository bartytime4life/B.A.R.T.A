const assert=require("node:assert/strict");
const fs=require("node:fs");
const plan=require("./core/plan.js");
const script=fs.readFileSync("planning.js","utf8");
const example=JSON.parse(script.split("`")[1]);
const zero=[0,0,0,0], due=[0,0,0,1000];
const run=(opts={})=>plan({...example,forecast:due,orders:zero,strategy:"MTS",...opts});
const actions=opts=>run(opts).rows.filter(r=>r.net);
const wheel=opts=>actions(opts).find(r=>r.name==="Wheel");
assert.deepEqual(actions().map(r=>r.net).sort(),[1000,1000,1000,2000,2000]);
assert.equal(wheel().release,1);
assert.equal(wheel().week,3);
assert.equal(actions()[0].release,3);
assert.equal(run().loads[0].minutes,12000);
assert.equal(actions({strategy:"MTO"}).length,0);
assert.equal(actions({strategy:"ATO"}).length,4);
assert.equal(wheel({strategy:"ATO",orders:due}).net,2000);
assert.equal(run({strategy:"ETO",orders:due}).hold,true);
assert.equal(actions({strategy:"ETO",orders:due,approved:true}).length,5);
const items=structuredClone(example.items);
Object.assign(items[1],{stock:200,safety:50,receipts:{2:100,4:500}});
assert.equal(wheel({items}).net,1750);
assert.equal(run({items}).rows.find(r=>r.name==="Wheel"&&r.week===4).end,550);
Object.assign(items[1],{center:"Assembly",minutes:1,parts:{Bolt:4}});
items[0].parts.Bolt=2;
items.push({name:"Bolt",lead:1,stock:100});
// The original requirements are still available in review mode.
const review={items,policy:{rule:"review"}};
const bolts=actions(review).filter(r=>r.name==="Bolt");
assert.deepEqual(bolts.map(r=>[r.week,r.net]),[[1,6900],[3,2000]]);
// 150 usable wheels, 100 inbound and 25 built from opening bolts before the cutoff.
assert.equal(run({items}).allocations.find(a=>a.status==="Unscheduled").qty,863);
items[1].lead=0;
assert.equal(actions(review).find(r=>r.name==="Bolt").net,8900);
assert.equal(run(review).loads[0].minutes,13750);
assert.ok(run({items}).loads.every(l=>l.minutes<=l.limit));
items[1].parts.Bicycle=1;
assert.throws(()=>run({items}),/Circular/);
assert.throws(()=>run({forecast:[0,0,-1,0]}),/nonnegative/);

class Element{
  children=[];
  append(child){this.children.push(child);child.parentNode=this}
  replaceChildren(){this.children=[]}
  setAttribute(){}
  get valueAsNumber(){return Number(this.value)}
}
const ids=Object.fromEntries([...fs.readFileSync("planning.html","utf8").matchAll(/ id="(\w+)"/g)].map(m=>[m[1],new Element()]));
ids.strategy.value="MTS";
const document={getElementById:id=>ids[id],createElement:()=>new Element()};
require("node:vm").runInNewContext(fs.readFileSync("core/calendar.js","utf8")+"\n"+script,{document,plan});
assert.equal(ids.output.children.length,4,ids.status.textContent);
assert.match(ids.status.textContent,/3 unscheduled/);
ids.single.onclick();
assert.equal(ids.status.className,"",ids.status.textContent);
ids.strategy.value="ETO";
document.oninput();
assert.equal(ids.output.children.length,0);
ids.approved.checked=true;
document.oninput();
assert.equal(ids.output.children.length,4);
console.log("Passed weekly planning and simulated interface checks");
