// A copy on a web host, against a real MySQL database that these tests empty.
// TEST_MYSQL=mysql://user:password@127.0.0.1:3306/name node --test
// Add TEST_MYSQL_KEY, the server's public key, when the user signs in with caching_sha2_password.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {build} from './server.mjs';
import {openWeb,publicKey} from './web.mjs';

const at=process.env.TEST_MYSQL && new URL(process.env.TEST_MYSQL);
const connection=at && {host:at.hostname,port:Number(at.port||3306),user:at.username,password:at.password,database:at.pathname.slice(1),
  serverPublicKey:publicKey(process.env.TEST_MYSQL_KEY)};
const options={skip:!at && 'Set TEST_MYSQL to run this.'};
const password=randomUUID(),env={CMMS_USERS:JSON.stringify({pat:password})};
async function mysql(query) {
  const {createConnection}=await import('mysql2/promise');
  const db=await createConnection(connection);
  try {return (await db.query(query))[0];} finally {await db.end();}
}
const wipe=()=>mysql('DROP TABLE IF EXISTS maintenance_desk');
async function copy(t,more={}) {
  const server=build({...env,...more},false,await openWeb(connection));
  server.listen(0,'127.0.0.1');await once(server,'listening');
  let open=true;
  const stop=async()=>{if(open){open=false;server.closeAllConnections();server.close();await once(server,'close');}};
  t.after(stop);
  let cookie='';
  const api=async(path,p,headers={})=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/'+path,{method:p?'POST':'GET',
      headers:{cookie,'content-type':'application/json','sec-fetch-site':'same-origin',...headers},body:JSON.stringify(p)});
    const set=r.headers.get('set-cookie');
    if(set) cookie=set.split(';')[0];
    return {status:r.status,set,body:await (r.headers.get('content-type').includes('json')?r.json():r.text())};
  };
  return {api,stop};
}
const signIn=async({api})=>{const r=await api('login',{user:'pat',password});assert.equal(r.status,200);return r;};
const asset=(id,rev)=>({action:'asset',rev,id,name:'Fräse № 1 🛠',zone:'West',x:10,y:15,limit:5,interval:20,next:'2020-01-01',plan:'Inspect'});

test('hosted records survive a new copy, and sign-in is guarded',options,async t=>{
  await wipe();
  const one=await copy(t);
  assert.equal((await one.api('state')).status,401);
  for(const site of ['cross-site','same-site','none',''])
    assert.equal((await one.api('login',{user:'pat',password},{'sec-fetch-site':site})).status,403);
  assert.match((await signIn(one)).set,/^__Host-cmms=.*; Secure/);
  const {body:first}=await one.api('state');
  assert.deepEqual(first.assets,[]);
  assert.equal((await one.api('change',asset('AX1',first.rev))).status,200);
  assert.equal((await one.api('change',asset('AX2',first.rev))).status,400);
  assert.match((await one.api('qr/AX1')).body,/<svg/);
  const {body:before}=await one.api('state');
  assert.equal(before.jobs.length,1);
  await one.stop();
  const two=await copy(t);await signIn(two);
  assert.deepEqual((await two.api('state')).body,before);
});
test('two hosted copies never overwrite each other',options,async t=>{
  await wipe();
  const [a,b]=[await copy(t),await copy(t)];
  await signIn(a);await signIn(b);
  const {rev}=(await a.api('state')).body;
  const results=await Promise.all([a.api('change',asset('AX1',rev)),b.api('change',asset('BX1',rev))]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
  // Both notice the overdue service at once, and it is still made only once.
  const states=await Promise.all([a.api('state'),b.api('state')]);
  assert.deepEqual(states.map(r=>[r.status,r.body.jobs.length]),[[200,1],[200,1]]);
});
test('a dropped database connection is replaced',options,async t=>{
  await wipe();
  const {api}=await copy(t);await signIn({api});await api('state');
  for(const {id} of await mysql('SELECT id FROM information_schema.processlist WHERE db=DATABASE() AND id<>connection_id()'))
    await mysql('KILL '+id);
  assert.equal((await api('state')).status,200);
});
test('start uses the settings a web host gives',options,async t=>{
  await wipe();
  const app=spawn(process.execPath,[fileURLToPath(new URL('server.mjs',import.meta.url))],{env:{PATH:process.env.PATH,...env,
    PORT:'43917',DB_HOST:connection.host,DB_PORT:String(connection.port),DB_NAME:connection.database,DB_USER:connection.user,DB_PASSWORD:connection.password,
    // As a hosting page might keep it, on one line.
    DB_PUBLIC_KEY:(process.env.TEST_MYSQL_KEY||'').replaceAll('\n','\\n')}});
  t.after(()=>app.kill());
  assert.match(String((await once(app.stdout,'data'))[0]),/records in MySQL/);
  assert.equal((await fetch('http://127.0.0.1:43917/',{method:'HEAD'})).status,200);
});
