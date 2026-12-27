const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {build,titles}=require("./scripts/docs/wiki.cjs");
const read=file=>fs.readFileSync(path.join(__dirname,file),"utf8").replaceAll("\r\n","\n");
const guides=["README.md",...Object.keys(titles).map(name=>"docs/"+name)];
const outsideCode=text=>text.replace(/^```[\s\S]*?^```/gm,"");
const slug=text=>text.toLowerCase().replace(/[`*]/g,"").replace(/[^\p{L}\p{N}_\- ]/gu,"").trim().replaceAll(" ","-");
const anchors=file=>{
  const text=outsideCode(read(file));
  return new Set([...text.matchAll(/^#+ (.+)$/gm)].map(m=>slug(m[1])).concat([...text.matchAll(/id="([^"]+)"/g)].map(m=>m[1])));
};

test("every guide is listed and its links, anchors and images exist",()=>{
  assert.deepEqual(fs.readdirSync(path.join(__dirname,"docs")).filter(n=>n.endsWith(".md")).sort(),Object.keys(titles).sort());
  for(const file of guides){
    const text=outsideCode(read(file));
    const links=[...text.matchAll(/\]\(([^)\s]+)\)/g),...text.matchAll(/src="([^"]+)"/g)].map(m=>m[1]);
    for(const link of links.filter(l=>!/^https?:/.test(l))){
      const [name,anchor]=link.split("#");
      const target=name?path.posix.join(path.posix.dirname(file),name):file;
      assert.ok(fs.existsSync(path.join(__dirname,target)),`${file}: ${link}`);
      if(anchor&&target.endsWith(".md"))assert.ok(anchors(target).has(anchor),`${file}: ${link}`);
    }
  }
});

test("the help inside the desk covers every page and links to real guides",()=>{
  const help=read("help.html"),desk=read("desk.js");
  const ids=new Set([...help.matchAll(/<article id="([^"]+)"/g)].map(m=>m[1]));
  const list=name=>JSON.parse(desk.match(new RegExp(`const ${name}=(\\[[^\\]]+\\])`))[1]);
  const topics=list("helpTopics");
  assert.equal(topics.length,list("pages").length);
  const wanted=[...topics,...[...help.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]),
    ...["desk.js","operations.html","planning.html","index.html"].flatMap(file=>[...read(file).matchAll(/help\.html#([\w-]+)/g)].map(m=>m[1]))];
  for(const id of wanted)assert.ok(ids.has(id),id);
  for(const [,file] of help.matchAll(/blob\/main\/apps\/production-demand-desk\/([^"#]+)/g))assert.ok(fs.existsSync(path.join(__dirname,file)),file);
  assert.match(read("server.cjs"),/"help\.html"/);
});

test("the wiki has every guide and no relative links",t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),"desk-wiki-"));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const pages=build(folder);
  assert.equal(fs.readdirSync(folder).length,Object.keys(titles).length+2);
  const names=new Set(Object.keys(pages).map(n=>n.slice(0,-3)));
  for(const [name,text] of Object.entries(pages))for(const [,link] of outsideCode(text).matchAll(/\]\(([^)\s]+)\)/g)){
    assert.match(link,/^(https?:\/\/|#)/,`${name}: ${link}`);
    const wiki=link.match(/\/wiki\/([^#]+)/);
    if(wiki)assert.ok(names.has(wiki[1]),link);
  }
});

test("the offline buyer comparison and guide use the current schedule",()=>{
  const {files,firm,planned}=require("./scripts/docs/compare.cjs");
  for(const [name,body] of Object.entries(files))
    assert.equal(read("docs/"+name),body,"Regenerate with node scripts/docs/compare.cjs");
  assert.deepEqual([firm.total,firm.scheduled,firm.open,planned.scheduled,planned.open],[514,250,264,514,0]);
  assert.deepEqual(firm.parts.map(([,qty])=>qty),[186,0,78]);
  assert.deepEqual(firm.weeks.find(w=>w.open),{week:9,due:34,open:34});
  assert.deepEqual([planned.lines,planned.proposals],[43,4871960]);
  assert.deepEqual(firm.weeks.map(w=>w.due),planned.weeks.map(w=>w.due));
  for(const s of [firm,planned]){
    assert.equal(s.weeks.reduce((sum,w)=>sum+w.due,0),s.total);
    assert.equal(s.weeks.reduce((sum,w)=>sum+w.open,0),s.open);
  }
});

test("sample figures and charts in the guides match the desk's own plan",()=>{
  const {facts,charts}=require("./scripts/docs/charts.cjs");
  const money=n=>"$"+n.toLocaleString("en-US"),tour=read("docs/tour.md");
  assert.deepEqual([facts.overloadsBefore,facts.overloadsAfter,facts.moved,facts.late],[3,0,5,0]);
  for(const text of [`${facts.proposals} proposed orders worth ${money(facts.proposalValue)}`,`booked ${money(facts.booked)}`,`has ${money(facts.budgetLeft)} of`])
    assert.ok(tour.includes(text),text);
  for(const [name,svg] of Object.entries(charts))assert.equal(read("docs/img/"+name),svg,`Run node scripts/docs/charts.cjs. ${name} is out of date.`);
});
