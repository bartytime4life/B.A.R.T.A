import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { request } from 'node:https';
import { buildServer } from '../server.mjs';
import { configuration } from '../lib/config.mjs';

test('private HTTPS serves the same orders to independent authenticated clients', async t => {
  try { execFileSync('openssl', ['version'], { stdio:'ignore' }); }
  catch { return t.skip('OpenSSL CLI unavailable'); }
  const home = mkdtempSync(join(tmpdir(),'sales-tls-'));
  const cert = join(home,'local.crt'), key = join(home,'local.key');
  let server;
  const close = async () => {
    if (server?.listening) await new Promise(done => server.close(done));
  };
  t.after(async () => { await close(); rmSync(home,{recursive:true,force:true}); });
  execFileSync('openssl', ['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=sales.example.test','-addext','subjectAltName=DNS:sales.example.test',
    '-keyout',key,'-out',cert], {stdio:'ignore', env:{...process.env,MSYS_NO_PATHCONV:'1'}});
  const manager={login:'lead',password:'Sample password for test only'};
  server=buildServer(configuration({ SALES_HOME:home }));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const local='http://127.0.0.1:'+server.address().port;
  const setup=await fetch(local+'/api/setup',{method:'POST',headers:{Origin:local,'Content-Type':'application/json'},body:JSON.stringify(manager)});
  assert.equal(setup.status,200);
  await setup.text();
  await close();
  const origin='https://sales.example.test:4360';
  const options=configuration({SALES_HOME:home,SALES_ORIGIN:origin,SALES_CERT:cert,SALES_KEY:key});
  server=buildServer(options);
  server.listen(0,options.host);
  await once(server,'listening');
  function client() {
    let cookie='';
    return async function call(path, body, status=200) {
      const req=request({host:'127.0.0.1',port:server.address().port,servername:'sales.example.test',
        ca:readFileSync(cert),agent:false,method:body?'POST':'GET',path:'/api/'+path,
        headers:{Host:new URL(origin).host,Origin:origin,Cookie:cookie,'Content-Type':'application/json'}});
      req.end(JSON.stringify(body));
      const [res]=await once(req,'response');
      assert.equal(res.socket.authorized,true);
      assert.equal(res.statusCode,status);
      const issued=res.headers['set-cookie']?.[0];
      if (issued) {
        assert.match(issued,/^__Host-sales=.*; HttpOnly; SameSite=Strict; Path=\/; Secure/);
        cookie=issued.split(';')[0];
      }
      let raw='';
      for await (const chunk of res) raw+=chunk;
      return JSON.parse(raw);
    };
  }
  const first=client(),second=client();
  const viewer={login:'monitor',role:'viewer',password:'Private demo account'};
  await first('login',manager);
  await first('team',viewer);
  await second('state',null,401);
  await second('login',viewer);
  await first('orders',{request:'tls',action:'create',customer:'Example',dueDate:'2027-01-20',
    lines:[{item:'Kit',qty:2,price:12345}]});
  const [quote]=(await second('refresh')).orders;
  assert.equal(quote.total,24690);
  await second('orders',{...quote,action:'confirm'},403);
});
