import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {build} from './server.mjs';

const old='the password from before',fresh='a new password for Pat',other='somebody else entirely';
const latest=new Map();
async function desk(t,settings={}) {
  const home=settings.home||mkdtempSync(join(tmpdir(),'maint-people-'));
  const env={CMMS_HOME:home,...(settings.users && {CMMS_USERS:JSON.stringify(settings.users)}),...(settings.origin && {CMMS_ORIGIN:settings.origin})};
  const server=build(env);
  await server.ready;
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  let open=true;
  const stop=async()=>{if(open){open=false;server.closeAllConnections();server.close();await once(server,'close');}};
  // The last desk opened in a folder removes it. Windows refuses to while a desk still has the records open.
  const mine=Symbol();
  latest.set(home,mine);
  t.after(async()=>{await stop();if(latest.get(home)===mine) rmSync(home,{recursive:true,force:true});});
  const browser=()=>{
    let cookie='';
    return async(path,p)=>{
      const r=await fetch(base+'/'+path,{method:p?'POST':'GET',headers:{cookie,origin:base,'content-type':'application/json'},body:JSON.stringify(p)});
      if(r.headers.get('set-cookie')) cookie=r.headers.get('set-cookie').split(';')[0];
      return {status:r.status,body:await r.json()};
    };
  };
  return {home,browser,stop};
}
const works=async(one,user,password)=>(await one.browser()('login',{user,password})).status===200;

test('the first person becomes the owner, and only once',async t=>{
  const one=await desk(t),pat=one.browser(),late=one.browser();
  assert.deepEqual((await pat('state')).body,{error:'Sign in again.',setup:true});
  assert.equal((await pat('setup',{user:'pat',password:'too short'})).status,400);
  assert.equal((await pat('setup',{user:'pat',password:old})).status,200);
  assert.equal((await pat('state')).body.owner,true);
  assert.equal((await late('state')).body.setup,false);
  assert.match((await late('setup',{user:'eve',password:other})).body.error,/already finished/);
  assert.equal((await late('state')).status,401);
});
test('people named in CMMS_USERS keep their passwords after the setting is removed',async t=>{
  const first=await desk(t,{users:{pat:old,Sam:other}});
  assert.ok(await works(first,'pat',old) && await works(first,'Sam',other));
  assert.ok(!await works(first,'pat',other) && !await works(first,'sam',other));
  const pat=first.browser(),sam=first.browser();
  await pat('login',{user:'pat',password:old});await sam('login',{user:'Sam',password:other});
  assert.equal((await pat('state')).body.owner,true);
  assert.equal((await sam('state')).body.owner,false);
  assert.deepEqual((await sam('state')).body.people,[]);
  await first.stop();
  const later=await desk(t,{home:first.home});
  assert.ok(await works(later,'pat',old) && await works(later,'Sam',other));
  assert.equal((await later.browser()('state')).body.setup,false);
});
test('passwords are never written to the records',async t=>{
  const one=await desk(t,{users:{pat:old}}),pat=one.browser();
  await pat('login',{user:'pat',password:old});
  await pat('people',{action:'add',login:'lee',password:other});
  await pat('password',{current:old,password:fresh});
  await one.stop();
  const file=readFileSync(join(one.home,'desk.sqlite'));
  for(const text of [old,fresh,other]) assert.equal(file.includes(text),false);
  const db=new DatabaseSync(join(one.home,'desk.sqlite'),{readOnly:true});
  assert.doesNotMatch(db.prepare('SELECT data FROM desk WHERE id=1').get().data,/salt|hash/);
  db.close();
});
test('a password changed in the app wins until the setting changes',async t=>{
  const one=await desk(t,{users:{pat:old}}),pat=one.browser(),second=one.browser();
  await pat('login',{user:'pat',password:old});await second('login',{user:'pat',password:old});
  assert.equal((await pat('password',{current:'a wrong password',password:fresh})).status,400);
  assert.equal((await pat('password',{current:old,password:fresh})).status,200);
  assert.equal((await pat('state')).status,200);
  assert.equal((await second('state')).status,401);
  await one.stop();
  const same=await desk(t,{home:one.home,users:{pat:old}});
  assert.ok(await works(same,'pat',fresh) && !await works(same,'pat',old));
  await same.stop();
  // The way back in for a forgotten password.
  const reset=await desk(t,{home:one.home,users:{pat:other}});
  assert.ok(await works(reset,'pat',other) && !await works(reset,'pat',fresh));
});
test('a name taken out of the setting loses access, and people added in the app keep it',async t=>{
  const one=await desk(t,{users:{pat:old,sam:other}}),pat=one.browser();
  await pat('login',{user:'pat',password:old});
  await pat('people',{action:'add',login:'lee',password:fresh});
  await one.stop();
  const next=await desk(t,{home:one.home,users:{sam:other}});
  assert.ok(!await works(next,'pat',old));
  assert.ok(await works(next,'sam',other) && await works(next,'lee',fresh));
  const sam=next.browser();
  await sam('login',{user:'sam',password:other});
  assert.equal((await sam('state')).body.owner,true); // Somebody always is.
});
test('only owners manage people, and an owner is always left',async t=>{
  const one=await desk(t,{users:{pat:old}}),pat=one.browser(),lee=one.browser();
  await pat('login',{user:'pat',password:old});
  assert.equal((await pat('people',{action:'add',login:'lee',password:'too short'})).status,400);
  assert.equal((await pat('people',{action:'add',login:'lee',password:other})).status,200);
  assert.match((await pat('people',{action:'add',login:'LEE',password:other})).body.error,/taken/);
  await lee('login',{user:'lee',password:other});
  assert.match((await lee('people',{action:'off',login:'pat'})).body.error,/Only an owner/);
  assert.match((await pat('people',{action:'off',login:'pat'})).body.error,/another owner/);
  assert.equal((await pat('people',{action:'off',login:'lee'})).status,200);
  assert.equal((await lee('state')).status,401);
  assert.ok(!await works(one,'lee',other));
  await pat('people',{action:'on',login:'lee'});
  // The sign-in from before stays ended. The password still works for a new one.
  assert.equal((await lee('state')).status,401);
  assert.ok(await works(one,'lee',other));
  await pat('people',{action:'reset',login:'lee',password:fresh});
  assert.ok(await works(one,'lee',fresh));
  const {events}=(await pat('state')).body;
  assert.deepEqual(events.map(e=>e.change.action),['account add','account off','account on','account reset']);
  assert.ok(!JSON.stringify(events).includes(fresh));
});
test('a desk that others can reach never offers the first account to a visitor',async t=>{
  const home=mkdtempSync(join(tmpdir(),'maint-people-'));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  const server=build({CMMS_HOME:home,CMMS_ORIGIN:'https://plant.example.internal'});
  await assert.rejects(server.ready,/first owner/);
  server.emit('close');
});
