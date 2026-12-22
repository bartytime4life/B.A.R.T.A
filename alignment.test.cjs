// The shared alignment spec in docs/alignment must match its checksums, so the
// copies in the three repositories stay identical.
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const fs=require("node:fs");
const path=require("node:path");
const {test}=require("node:test");

const dir=path.join(__dirname,"docs","alignment");
const text=name=>fs.readFileSync(path.join(dir,name),"utf8").replaceAll("\r\n","\n");
const json=name=>JSON.parse(text(name));
const sha=s=>createHash("sha256").update(s).digest("hex");
const sums=json("CHECKSUMS.json");

test("alignment spec files match their checksums",()=>{
  const names=fs.readdirSync(dir).filter(n=>n!=="CHECKSUMS.json").sort();
  assert.deepEqual(names,Object.keys(sums.files).sort());
  for(const n of names)assert.equal(sha(text(n)),sums.files[n],n);
  assert.equal(sha(names.map(n=>n+" "+sums.files[n]+"\n").join("")),sums.set);
});

test("alignment spec is consistent with itself",()=>{
  const {modules,records}=json("ownership.json");
  for(const [name,r] of Object.entries(records)){
    assert.ok(modules.includes(r.owner),name);
    assert.ok(!r.readers.includes(r.owner),name);
  }
  const ids=json("ids.json");
  for(const prefix of Object.keys(ids.prefixes))assert.match(prefix+"-0001",new RegExp(ids.pattern));
  const statuses=json("statuses.json");
  for(const list of Object.values(statuses.records)){
    assert.equal(new Set(list).size,list.length);
    for(const s of list)assert.match(s,new RegExp(statuses.format));
  }
  for(const n of Object.keys(sums.files))if(n.endsWith(".json"))assert.equal(json(n).version??json(n).spec,sums.version,n);
});
