// Optional two-app exercise. Both databases and all shared records are temporary.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {copyFileSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import start from "../server.cjs";
import Ops from "../core/operations.js";

if(!process.argv[2])throw Error("Supply the path to a local Shipping & Receiving checkout with customer returns.");
const {createStore}=await import(pathToFileURL(resolve(process.argv[2],"store.mjs")));
const root=mkdtempSync(join(tmpdir(),"desk-dock-"));
let server,dock;
try{
  copyFileSync(new URL("../docs/alignment/site.example.json",import.meta.url),join(root,"site.json"));
  const site=JSON.parse(readFileSync(join(root,"site.json"),"utf8"));
  dock=createStore({root,site,database:join(root,"shipping.sqlite"),backups:join(root,"backups")});
  const user=dock.who(dock.first({name:"Test operator",login:"operator",password:randomUUID()}));
  const state=()=>dock.state(user);
  const send=(type,values)=>dock.act(user,type,{key:randomUUID(),date:state().today,...values});
  server=start(join(root,"desk.sqlite"),0,null,{dataRoot:root,shippingEvery:50,provision:false,env:{}});
  await once(server,"listening");
  const origin="http://127.0.0.1:"+server.address().port;
  async function api(path,payload){
    const res=await fetch(origin+"/api/"+path,payload&&{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const value=await res.json();
    if(!res.ok)throw Error(value);
    return value;
  }
  const desk=async()=>(await api("desks"))[0];
  const act=async action=>api("desks",{id:"bikes",version:(await desk())?.version??0,action});
  const publish=()=>api("outbox",{command:"publish"});
  async function waitFor(check){
    for(let i=0;i<100;i++){
      const status=await api("shipping");
      assert.deepEqual(status.problems,[]);
      if(await check(status))return;
      await sleep(50);
    }
    assert.fail("Desk did not receive the expected Shipping & Receiving update.");
  }
  const sale={source:"Counter",id:"receipt-1"};
  await act({type:"create",config:{name:"Bikes",profile:"manufacture",unit:"bike",stocked:true,
    currency:site.currency,timeZone:site.time_zone,weekStart:"2027-01-04",observed:4,threshold:1.5,
    strategy:"MTS",approved:false,budget:1e7,rate:6000,forecast:[0,0,0,0],capacity:{Shop:10000},
    items:[{name:"Bike",id:"BIKE",lead:0,minutes:10,center:"Shop",parts:{}}]}});
  await act({type:"sale",...sale,item:"Bike",week:2,qty:10,price:45000});
  await api("outbox",{command:"enable",id:"bikes"});
  const left=()=>state().shipping.sales[0]?.lines[0].left??0;
  assert.equal(left(),10);
  const {id:shipment}=send("shipment",{sale:"DS-0001",ship_to:"12 Main St",sent:true,lines:[{demand_signal:"DS-0001",qty:4}]});
  await waitFor(s=>s.waiting.some(v=>v.id===shipment));
  const acknowledge={type:"shipment",shipment,recorded:true};
  assert.equal(left(),6);
  await assert.rejects(act(acknowledge),/Only 0 of 4/);
  await publish();
  assert.equal(left(),6);
  assert.equal(state().shipping.shipments[0].counted,false);
  for(let i=0;i<2;i++){
    await act({type:"adjust",item:"Bike",qty:2,location:"Main",direction:"in",reason:"Finished"});
    await act({type:"fill",...sale,qty:2,location:"Main"});
  }
  await act(acknowledge);
  await publish();
  assert.equal(state().shipping.shipments[0].counted,true);
  assert.equal(left(),6);
  const {id:arrival}=send("customerReturn",{shipment,lines:[{line:1,qty:2,damaged_qty:1}]});
  await waitFor(s=>s.waiting.some(v=>v.id===arrival));
  await assert.rejects(act({type:"return",arrival,recorded:true}),/Only 0 of 2/);
  await act({type:"return",arrival,refund:false,location:"Main"});
  await publish();
  assert.equal(state().arrivals[0].progress,"counted");
  assert.equal(left(),8);
  assert.equal(Ops.balance((await desk()).data,"Bike"),1);
  send("cancel",{id:arrival,reason:"Wrong receipt"});
  await waitFor(async()=>!(await desk()).data.returns.length);
  await publish();
  assert.equal(left(),6);
  assert.equal(Ops.balance((await desk()).data,"Bike"),0);
  assert.deepEqual(state().checks,[]);
  console.log("Desk and Shipping & Receiving agree on open units, acknowledgements, damaged goods and cancellation.");
}finally{
  if(server)await new Promise(done=>{server.close(done);server.closeAllConnections()});
  dock?.close();
  rmSync(root,{recursive:true,force:true});
}
