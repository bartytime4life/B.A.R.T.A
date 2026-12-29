import { NetworkRuntime, NetworkError, assignedAddresses, defaultDirectory } from './lib/network.mjs';
import { catalog } from './lib/catalog.mjs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { attention } from './lib/attention.mjs';
import { groups } from './lib/catalog.mjs';
import { connection } from './lib/connection.mjs';
import { setting } from './lib/find.mjs';
import { Refused, Supervisor } from './lib/supervisor.mjs';

import { helpdesk, marketing } from './lib/helpdesk.mjs';
import { practice } from './lib/practice.mjs';

const files = new Map([
  ['/switch.html',['switch.html','text/html; charset=utf-8']], ['/switch.css',['switch.css','text/css']],
  ...['switch.js','switch-model.js','switch-files.js','switch-systems.js'].map(name => ['/'+name,[name,'text/javascript']]),
  ['/marketing.html',['marketing.html','text/html; charset=utf-8']],
  ['/marketing.css',['marketing.css','text/css']], ['/marketing.js',['marketing.js','text/javascript']],
  ['/campaign-model.js',['campaign-model.js','text/javascript']],
  ['/it.html', ['it.html','text/html; charset=utf-8']], ['/it.css',['it.css','text/css']],
  ['/it.js',['it.js','text/javascript']], ['/it-model.js',['it-model.js','text/javascript']],
  ['/network.html', ['network.html', 'text/html; charset=utf-8']],
  ['/network.js', ['network.js', 'text/javascript']],
  ['/', ['index.html', 'text/html; charset=utf-8']], ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']], ['/mark.svg', ['mark.svg', 'image/svg+xml']],
].map(([path, [name, type]]) => [path, { type, body: readFileSync(join(import.meta.dirname, 'public', name)) }]));

const headers = {
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
};

export function buildServer(supervisor, { env = process.env, copies = practice(supervisor) } = {}) {
  const look = attention();
  const stores = new Map([['/api/it', helpdesk(supervisor.demo)], ['/api/marketing', marketing(supervisor.demo)]]);
  const server = createServer(async (req, res) => {
    const send = (code, value, type = 'application/json') => {
      for (const [name, value] of Object.entries(headers)) if (!res.hasHeader(name)) res.setHeader(name, value);
      res.writeHead(code, { 'Content-Type': type });
      res.end(type === 'application/json' ? JSON.stringify(value) : value);
    };
    try {
      // Only pages opened from this computer, at this address, may ask or act.
      const { port } = req.socket.address();
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return send(421, { error: 'Open B.A.R.T.A at 127.0.0.1.' });
      const site = req.headers['sec-fetch-site'];
      if (req.method === 'GET' && stores.has(req.url)) {
        if(site && site !== 'same-origin') return send(403,{error:'Open this page from the launcher.'});
        return await stores.get(req.url).handle(req,send);
      }
      if (req.method === 'GET') {
        if(req.url==='/api/suite-identity')return send(200,{app:'barta',installation:supervisor.network?.config.id??null});
        if(req.url==='/api/installation')return send(200,{id:supervisor.network?.config.id??null,mode:supervisor.demo?'practice':'live'});
        if(req.url==='/api/network') {
          if(site && site!=='same-origin' && site!=='none')return send(403,{error:'Open Network setup from the launcher.'});
          return send(200,{enabled:!!supervisor.network,config:supervisor.network?.config??null,addresses:assignedAddresses()});
        }
        if (req.url === '/api/status') {
          if (site && site !== 'same-origin' && site !== 'none') return send(403, { error: 'Not allowed from another page.' });
          const apps = await supervisor.status();
          return send(200, {
            demo: supervisor.demo, groups, apps, attention: await look(apps, supervisor.demo),
            connection: supervisor.demo ? { state: 'sample' } : connection(env),
          });
        }
        if (req.url === '/api/practice') {
          if (site && site !== 'same-origin') return send(403, { error: 'Not allowed from another page.' });
          return send(200, await copies.status());
        }
        const file = files.get(req.url);
        // The guide hands lists to an app's own window. Keeping that link needs a looser rule, for this page alone.
        if (req.url === '/switch.html') res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        return file ? send(200, file.body, file.type) : send(404, { error: 'Not found.' });
      }
      if (req.method !== 'POST') return send(405, { error: 'Not allowed.' });
      if (req.headers.origin !== `http://${req.headers.host}` || (site && site !== 'same-origin'))
        return send(403, { error: 'Not allowed from another page.' });
      if(req.url==='/api/network') {
        if(req.headers['content-type']!=='application/json')return send(415,{error:'Use the Network setup page.'});
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)return send(413,{error:'Too many settings.'});}
        let input;try{input=JSON.parse(raw);}catch{return send(400,{error:'Invalid settings.'});}
        await supervisor.configureNetwork(input);return send(200,{ok:true});
      }
      if(stores.has(req.url)) return await stores.get(req.url).handle(req,send);
      if (req.url === '/api/practice/start' || req.url === '/api/practice/stop') {
        await (req.url.endsWith('start') ? copies.startAll() : copies.stopAll());
        return send(200, { ok: true });
      }
      const [, action, id] = /^\/api\/(start|stop)\/([a-z]+)$/.exec(req.url) ?? [];
      if (!action) return send(404, { error: 'Not found.' });
      if (id === 'all') await (action === 'start' ? supervisor.startAll() : supervisor.stopAll());
      else await supervisor[action](id);
      send(200, { ok: true });
    } catch (error) {
      if (error instanceof Refused || error instanceof NetworkError) return send(409, { error: error.message });
      console.error(error);
      if (!res.headersSent) send(500, { error: 'Something went wrong in B.A.R.T.A. Its window has the details.' });
    }
  });
  server.once('close',()=>stores.forEach(store=>store.close()));
  server.copies = copies;
  return server;
}

function show(url) {
  const [program, ...args] = { win32: ['rundll32.exe', 'url.dll,FileProtocolHandler'], darwin: ['open'] }[process.platform] ?? ['xdg-open'];
  spawn(program, [...args, url], { stdio: 'ignore' }).on('error', () => console.log('Open', url)).unref();
}

async function main() {
  const {values}=parseArgs({options:{demo:{type:'boolean'},open:{type:'boolean'},installation:{type:'string'},'setup-network':{type:'boolean'},'reconfigure-network':{type:'boolean'},ports:{type:'string'},app:{type:'string'}}});
  const demo=values.demo??false;
  const known=defaultDirectory(process.env);
  const enrolled=existsSync(join(known,demo?'practice':'live','network.json'));
  const directory=values.installation || setting('INSTALLATION') || (values['setup-network'] || values['reconfigure-network'] || enrolled ? known:null);
  if(values.ports && !values['reconfigure-network'])throw new NetworkError('Use --reconfigure-network with --ports while this installation is stopped.');
  if(values.app && (!directory || !catalog.some(a=>a.id===values.app)))throw new NetworkError('Choose a known app in an enrolled installation first.');
  let network;
  if(directory) {
    const defaults={barta:demo?4301:Number(setting('PORT')??4300),...Object.fromEntries(catalog.map(a=>[a.id,(demo?a.sample:typeof a.live==='function'?a.live(process.env):a.live).port]))};
    try {
      const ports=values.ports?JSON.parse(readFileSync(resolve(values.ports),'utf8')):null;
      network=await NetworkRuntime.open(resolve(directory),demo?'practice':'live',defaults,{reconfigure:!!values['reconfigure-network'],ports});
    } catch(error) {
      // Reuse only the exact configured installation, not an unrelated page with a matching title.
      try {
        const saved=JSON.parse(readFileSync(join(resolve(directory),demo?'practice':'live','network.json'),'utf8'));
        const reply=await fetch(`http://127.0.0.1:${saved.ports.barta}/api/installation`,{signal:AbortSignal.timeout(1000)});
        const peer=await reply.json();
        if(peer.id===saved.id && peer.mode===(demo?'practice':'live')) {
          if(values.app){const origin=`http://127.0.0.1:${saved.ports.barta}`;const response=await fetch(origin+'/api/start/'+values.app,{method:'POST',headers:{origin}});if(!response.ok)throw new NetworkError((await response.json()).error || 'This app could not start.');}
          const app=catalog.find(a=>a.id===values.app);
          const url=app?`http://127.0.0.1:${saved.ports[app.id]}${demo?app.sample.path??'/':'/'}`:`http://127.0.0.1:${saved.ports.barta}${values['setup-network']?'/network.html':'/'}`;
          console.log('This installation is already open at',url);if(values.open || values['setup-network'])show(url);return;
        }
      } catch(peerError) {if(peerError instanceof NetworkError)throw peerError; /* Never infer ownership from a title or an occupied port. */ }
      throw error;
    }
  }
  const port=network?.config.ports.barta??Number(setting('PORT')??(demo?4301:4300));
  const url=`http://127.0.0.1:${port}`;
  const supervisor=new Supervisor({demo,network});const server=buildServer(supervisor);
  try {
    await network?.release('barta');
    await new Promise((yes,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',yes);});
  } catch(error) {
    server.close();await Promise.all([supervisor.close(), server.copies.close()]);
    throw new NetworkError(`The launcher could not open port ${port}. No unrelated program was stopped. Use Network setup to choose another port.`);
  }
  if(values.app){try{await supervisor.start(values.app);}catch(error){server.close();server.closeAllConnections();await Promise.all([supervisor.close(), server.copies.close()]);throw new NetworkError(error.message);}}
  console.log(`B.A.R.T.A${demo?' with sample data':''} is open at ${url}`);
  console.log('Keep this window open. Closing it closes only apps started here.');
  if(values.open || values['setup-network'])show(values.app?`http://127.0.0.1:${network.config.ports[values.app]}${demo?catalog.find(a=>a.id===values.app).sample.path??'/':'/'}`:url+(values['setup-network']?'/network.html':''));
  let leaving=false;
  for(const signal of ['SIGINT','SIGTERM','SIGHUP','SIGBREAK'])process.on(signal,async()=>{
    if(leaving)return;leaving=true;server.close();server.closeAllConnections();await Promise.all([supervisor.close(), server.copies.close()]);process.exit();
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{
  const text=error instanceof NetworkError?error.message:'The launcher could not start. Check its settings and try again.';
  console.error(text);process.exitCode=1;
  if(process.argv.includes('--open') || process.argv.includes('--setup-network')) {
    if(process.platform==='win32')spawn('powershell.exe',['-NoProfile','-Command',`Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${text.replaceAll("'","''")}', 'Business Suite')`],{stdio:'ignore'}).on('error',()=>{});
    else if(process.platform==='linux')spawn('zenity',['--error','--title=Business Suite','--text='+text],{stdio:'ignore'}).on('error',()=>{});
  }
});
