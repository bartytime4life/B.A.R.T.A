// The data root code must give the answers listed in the shared spec, refuse unsafe
// folders and never start empty beside existing data.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {checkSite,locate,synced}=require("./dataroot.cjs");
const start=require("./server.cjs");

const spec=name=>fs.readFileSync(path.join(__dirname,"docs","alignment",name),"utf8");
const cases=JSON.parse(spec("data-root.cases.json"));
const place=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"desk-root-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
};

test("site.json cases from the shared spec",()=>{
  for(const c of cases.sites){
    if(c.valid)assert.equal(checkSite(c.site),c.site,c.why);
    else assert.throws(()=>checkSite(c.site),/site\.json is not valid/,c.why);
  }
  for(const value of cases.not_an_object)assert.throws(()=>checkSite(value),/site\.json is not valid/);
});

test("synced folder cases from the shared spec",()=>{
  for(const c of cases.paths)assert.equal(!!synced(c.path),c.synced,c.path);
});

test("a data root places the database and backups",t=>{
  const root=place(t),at=locate(root,"desk","desk.sqlite",path.join(root,"none"));
  assert.deepEqual(at,{db:path.join(root,"desk","desk.sqlite"),backups:path.join(root,"snapshots","desk"),site:null});
  assert.ok(fs.existsSync(path.join(root,"desk")));
  fs.writeFileSync(path.join(root,"site.json"),"\uFEFF"+spec("site.example.json"));
  assert.equal(locate(root,"desk","desk.sqlite").site.site,"prairie-test");
});

test("unsafe data roots are refused",t=>{
  const root=place(t),cloud=path.join(root,"Dropbox","site");
  assert.throws(()=>locate("relative/folder","desk","desk.sqlite"),/full path/);
  assert.throws(()=>locate(cloud,"desk","desk.sqlite"),/synced folder/);
  assert.ok(!fs.existsSync(cloud));
  fs.writeFileSync(path.join(root,"site.json"),"{");
  assert.throws(()=>locate(root,"desk","desk.sqlite"),/could not be read/);
  fs.writeFileSync(path.join(root,"site.json"),JSON.stringify({...cases.sites[0].site,currency:"EUR"}));
  assert.throws(()=>locate(root,"desk","desk.sqlite"),/currency/);
});

test("the server's database and backups follow the settings",t=>{
  const root=place(t),program=path.join(root,"program"),data=path.join(root,"data"),own=path.join(root,"own.sqlite");
  fs.mkdirSync(program);
  assert.deepEqual(start.paths({},program),{db:path.join(program,"desk.sqlite"),backups:path.join(program,"backups")});
  assert.deepEqual(start.paths({DESK_DATA_ROOT:data},program),
    {db:path.join(data,"desk","desk.sqlite"),backups:path.join(data,"snapshots","desk")});
  assert.equal(start.paths({DESK_DATA_ROOT:data,DESK_BACKUP_DIR:"elsewhere"},program).backups,"elsewhere");
  assert.deepEqual(start.paths({DESK_DATA_ROOT:path.join(root,"Dropbox"),DESK_DB:own},program),
    {db:own,backups:path.join(program,"backups")});
  assert.throws(()=>start.paths({DESK_DATA_ROOT:path.join(root,"OneDrive - Test")},program),/synced folder/);
  // Existing data beside the server stops an empty start in a new data root.
  fs.writeFileSync(path.join(program,"desk.sqlite"),"data");
  const fresh=path.join(root,"fresh");
  assert.throws(()=>start.paths({DESK_DATA_ROOT:fresh},program),/Existing data was found/);
  assert.ok(!fs.existsSync(fresh));
  // Once the database has been moved, the data root is used.
  fs.writeFileSync(path.join(data,"desk","desk.sqlite"),"moved");
  assert.equal(start.paths({DESK_DATA_ROOT:data},program).db,path.join(data,"desk","desk.sqlite"));
});
