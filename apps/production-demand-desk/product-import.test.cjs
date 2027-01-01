// Products and their parts come in from one spreadsheet, for a business that is moving in.
const test=require("node:test");
const assert=require("node:assert/strict");
const Ops=require("./core/operations.js");
const config={name:"Shop",unit:"lamp",profile:"manufacture",currency:"USD",observed:4,threshold:1.5,budget:1e6,rate:3000,
  capacity:{Bench:2400,Paint:2400},weekStart:"2027-01-04",timeZone:"America/Chicago",horizon:6,
  products:[{name:"Lamp",unit:"lamp",stocked:true,strategy:"MTS",approved:false,forecast:[0,0,0,0,0,0]}],
  items:[{name:"Lamp",lead:1,minutes:18,center:"Bench",parts:{Shade:1}},{name:"Shade",lead:2,cost:425}]};
const read=(text,known)=>Ops.importProducts(Ops.create(config).config,text,known);

test("a file adds products, their parts and the new parts' costs",()=>{
  const found=read('\uFEFFProduct,Unit,Work center,Minutes per unit,Lead weeks,Part,Per unit,Part cost,Part lead weeks\r\n'+
    '"Table, oak",each,Paint,90,2,Leg,4,"$3.50",3\r\n"Table, oak",,,,,Top,1,"1,040.00",\r\n"Table, oak",,,,,Shade,2,,\r\nLamp,,,,,Bulb,1,1,\r\nStool,,,30,,,,,\r\n');
  assert.deepEqual([found.added,found.parts,found.skipped],[["Table, oak","Stool"],["Leg","Top"],["Lamp"]]);
  const item=name=>found.config.items.find(i=>i.name===name);
  assert.deepEqual(item("Table, oak"),{name:"Table, oak",center:"Paint",minutes:90,lead:2,parts:{Leg:4,Top:1,Shade:2}});
  assert.deepEqual([item("Leg"),item("Top")],[{name:"Leg",cost:350,lead:3},{name:"Top",cost:104000,lead:1}]);
  // A product with no parts and no work center takes the first center. A product already here is untouched.
  assert.deepEqual(item("Stool"),{name:"Stool",center:"Bench",minutes:30,lead:1,parts:{}});
  assert.deepEqual(item("Lamp").parts,{Shade:1});
  assert.equal(item("Bulb"),undefined);
  // The desk accepts the result and costs the new product: 90 minutes at $30 an hour, 4 legs, a top and 2 shades.
  const d=Ops.change(Ops.create(config),{type:"config",config:found.config});
  assert.equal(Ops.analyze(d).costs.get("Table, oak"),4500+4*350+104000+2*425);
  assert.deepEqual(d.config.products.find(p=>p.name==="Stool"),{name:"Stool",unit:"each",stocked:true,forecast:[0,0,0,0,0,0],strategy:"MTS",approved:false});
});

test("a part Purchasing Manager keeps brings its item ID and cost",()=>{
  const known=[{id:"LEG-01",name:"Leg",cost:375},{id:"TOP-9",name:"Oak top",cost:9000}];
  const found=read("Product,Minutes,Part,Qty,Part ID\nTable,90,Leg,4,\nTable,,Top,1,TOP-9\n",known);
  assert.deepEqual(found.config.items.slice(-2),[{name:"Leg",id:"LEG-01",cost:375,lead:1},{name:"Top",id:"TOP-9",cost:9000,lead:1}]);
  // A part ID in the file decides, even when another item there has the part's name.
  const valves=[{id:"VALVE-OLD",name:"Valve",cost:100},{id:"VALVE-NEW",name:"Valve stainless",cost:900}];
  assert.deepEqual(read("Product,Minutes,Part,Part ID\nPump,5,Valve,VALVE-NEW\n",valves).config.items.at(-1),{name:"Valve",id:"VALVE-NEW",cost:900,lead:1});
});

test("a wrong row stops the file and says which line",()=>{
  const bad=(text,message)=>assert.throws(()=>read(text),message);
  bad("Name,Minutes\nTable,5\n",/Add a column named Product/);
  bad("Product,Minutes per unit\n",/1 to 2,000 rows/);
  bad("Product,Minutes per unit\nTable,\n",/Line 2: check the minutes per unit/);
  bad("Product,Minutes per unit\nTable,2.5\n",/Line 2: minutes per unit is a whole number/);
  bad('Product,Minutes per unit\nTable,"1,2,3"\n',/Line 2: check the minutes per unit/);
  bad("Product,Minutes per unit,Work center\nTable,5,Weld\n",/Line 2: there is no work center named Weld\. This desk has Bench, Paint/);
  bad("Product,Minutes per unit,Part\nTable,5,Leg\n",/Line 2: Leg is new, so give its cost/);
  bad("Product,Minutes per unit,Part,Part cost\nTable,5,Leg,1\nTable,,Leg,1\n",/Line 3: Leg is listed twice for Table/);
  bad("Product,Minutes per unit,Part,Part cost\nTable,5,Lamp,1\n",/Line 2: Lamp is a product/);
  bad("Product,Minutes per unit\nShade,5\n",/Line 2: Shade is already a part/);
  bad("Product,Minutes per unit,Minutes\nTable,5,5\n",/Two columns could be minutes per unit/);
  bad('Product,Minutes per unit\n"Table,5\n',/never closed/);
});
