const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {spawnSync}=require("node:child_process");
function run(t,code,limit){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-log-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,"server.log");
  const setup=`require(${JSON.stringify(path.join(__dirname,"log.cjs"))})(${JSON.stringify(file)},${limit});`;
  return {file,result:spawnSync(process.execPath,["-e",setup+code],{encoding:"utf8"})};
}
test("logs messages and the reason for a crash without hiding either",t=>{
  const {file,result}=run(t,`console.log("Started");console.error("Backup failed: %s","disk");setTimeout(()=>{throw Error("boom")})`);
  assert.equal(result.status,1);
  assert.match(result.stdout,/Started/);
  assert.match(result.stderr,/boom/);
  const text=fs.readFileSync(file,"utf8");
  assert.match(text,/INFO Started\n.*ERROR Backup failed: disk\n.*CRASH Error: boom\n[^]*INFO Server stopped with code 1\n$/);
});
test("keeps one older log and survives an unwritable path",t=>{
  const {file}=run(t,`for(let i=0;i<20;i++)console.log("line "+i)`,100);
  assert.ok(fs.statSync(file).size<250&&fs.statSync(file+".old").size<250);
  assert.match(fs.readFileSync(file,"utf8"),/stopped with code 0/);
  const {result}=run(t,`require(${JSON.stringify(path.join(__dirname,"log.cjs"))})("/no/such/folder/server.log");console.log("still here")`);
  assert.equal(result.status,0);
});
