const assert = require('node:assert/strict');
const fs = require('node:fs');
const {DatabaseSync} = require('node:sqlite');
const profiles = require('./profiles.js');
const db = new DatabaseSync(':memory:');
const run = sql => db.exec(sql);
run(fs.readFileSync('core/schema.sql','utf8'));
run(`
INSERT INTO business VALUES ('a','Studio'), ('b','Supplier');
INSERT INTO party VALUES ('a','client','Festival'), ('b','other','Local buyer');
INSERT INTO demand VALUES ('a','launch','client','Launch','confirmed');
INSERT INTO line VALUES ('a','panels','launch','Set panels',12,'panel',500),
 ('a','spares','launch','Backup panels',2,'panel',500),
 ('a','film','launch','Promo',1,'cut',600);
INSERT INTO resource VALUES ('a','room','Hall'), ('b','room','Hall');
`);
for(const p of profiles){
  assert.match(p.id,/^[a-z]+$/);
  for(const key of ['name','job','unit','resource','steps','fields','proof','output']) assert.ok(p[key].length);
  db.prepare("INSERT INTO work VALUES ('a',?,?,?,NULL,'active')").run(p.id,p.id,p.job);
}
run(`
INSERT INTO work_line VALUES ('a','manufacture','panels'),('a','manufacture','spares'),
 ('a','source','panels'),('a','post','film'),('a','film','film');
INSERT INTO booking VALUES ('a','room','event',100,200),('a','room','film',200,300);
INSERT INTO receipt VALUES ('a','r1','manufacture','panels',8,300);
`);
const remaining = () => db.prepare("SELECT remaining FROM balance WHERE line_id='panels'").get().remaining;
assert.equal(remaining(),4);
assert.throws(()=>run("INSERT INTO receipt VALUES ('a','r2','source','panels',5,310)"),/invalid acceptance/);
assert.throws(()=>run("INSERT INTO receipt VALUES ('a','r2','post','panels',1,310)"),/FOREIGN KEY/);
assert.throws(()=>run("INSERT INTO booking VALUES ('a','room','post',150,210)"),/resource busy/);
assert.throws(()=>run("INSERT INTO booking VALUES ('b','room','post',150,210)"),/FOREIGN KEY/);
assert.throws(()=>run("UPDATE line SET quantity=1 WHERE id='panels'"),/already partially/);
run("INSERT INTO receipt VALUES ('a','r2','source','panels',4,320)");
assert.equal(remaining(),0);
assert.equal(db.prepare("SELECT count(*) n FROM balance WHERE remaining>0").get().n,2);
assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);

// Exercise the offline planner with a minimal DOM.
const html=fs.readFileSync('index.html','utf8');
class Element {
  children=[];
  append(child){this.children.push(child)}
  replaceChildren(){this.children=[]}
}
const ids=Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],new Element()]));
const buttons=[...html.matchAll(/data-set="([^"]*)"/g)].map(m=>({dataset:{set:m[1]}}));
const document={getElementById:id=>ids[id],createElement:()=>new Element(),querySelectorAll:()=>buttons};
require('node:vm').runInNewContext(html.split('<script>')[1].split('</script>')[0],{document,profiles});
ids.all.onclick();
assert.equal(ids.cards.children.length,profiles.length);
for(const b of buttons){
  b.onclick();
  assert.equal(ids.cards.children.length,b.dataset.set.split(',').filter(Boolean).length);
}
const first=ids.choices.children[0].children[0];
first.checked=true;
first.onchange();
assert.equal(ids.cards.children.length,1);
console.log('Passed database and planner checks for',profiles.length,'profiles');
