import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const paths={'/':['./public/index.html','text/html'],'/app.mjs':['./public/app.mjs','text/javascript'],'/planning.mjs':['./public/planning.mjs','text/javascript'],'/style.css':['./public/style.css','text/css'],'/demo.json':['./demo.json','application/json']};
export const createServer=()=>http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.writeHead(405,{Allow:'GET'});res.end('Method not allowed');return;}
  const name=req.url.split('?')[0];
  const file=Object.hasOwn(paths,name)?paths[name]:null;
  if(!file){res.writeHead(404);res.end('Not found');return;}
  try { const body=await readFile(new URL(file[0],import.meta.url));res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8'});res.end(body); }
  catch {res.writeHead(500);res.end('Unable to serve this page');}
});
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port=Number(process.env.PORT||3000);
  createServer().listen(port,'127.0.0.1',()=>console.log('Production Demand Desk: http://localhost:'+port));
}
