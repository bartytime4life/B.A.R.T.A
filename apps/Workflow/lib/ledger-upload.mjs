import {hash,randomUUID} from 'node:crypto';
import {requireThat} from './problem.mjs';

const sum=bytes=>hash('sha256',bytes);
const chunk=32768,limit=12*1024*1024;
const check=(ok,message='Refresh the staged Ledger upload.')=>requireThat(ok,message,409);

// One resumable workspace per manager and site. Only the enclosing board
// transaction can consume it. No uploads enter the approved mirror here.
export function upload(db,site,login,cmd,version,consume=false) {
  const key='ledger-upload:v1:'+sum(JSON.stringify([site,login]));
  const read=k=>db.prepare('SELECT value FROM settings WHERE key=?').get(k)?.value;
  const save=(k,v)=>db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(k,v);
  const clear=()=>db.prepare('DELETE FROM settings WHERE key=? OR key GLOB ?').run(key,key+':*');
  const raw=read(key);
  let s=raw?JSON.parse(raw):null;
  const info=()=>s?{id:s.id,version:s.version,size:s.size,root:s.root,next:s.hashes.length,ready:s.ready}:null;
  if(!cmd) return info();
  check(cmd.login===login);
  if(cmd.action==='begin') {
    check(Number.isSafeInteger(cmd.size)&&cmd.size>0&&cmd.size<=limit&&typeof cmd.root==='string'&&/^[a-f0-9]{64}$/.test(cmd.root),
      'Use a nonempty Ledger export up to 12 MiB.');
    check(version===cmd.version);
    if(s) {
      check(s.root===cmd.root&&s.size===cmd.size&&s.version===version,'Discard the previous upload before switching evidence.');
      return info();
    }
    s={id:randomUUID(),version,root:cmd.root,size:cmd.size,hashes:[],ready:false};
  } else {
    check(s&&s.id===cmd.id);
    if(cmd.action==='discard') {clear();return null;}
    check(s.version===version,'Checkpoint changed. Discard and restart the upload.');
    if(cmd.action==='part') {
      const i=cmd.index;
      check(Number.isSafeInteger(i)&&i>=0&&i<=s.hashes.length&&i*chunk<s.size&&typeof cmd.data==='string');
      const bytes=Buffer.from(cmd.data,'base64');
      check(bytes.length===Math.min(chunk,s.size-i*chunk)&&bytes.toString('base64')===cmd.data&&sum(bytes)===cmd.hash,
        'Chunk size or digest mismatch.');
      if(i<s.hashes.length) {
        check(s.hashes[i]===cmd.hash&&read(key+':'+i)===cmd.data,'Conflicting replay. Discard or resume the original.');
        return info();
      }
      check(!s.ready);
      save(key+':'+i,cmd.data);
      s.hashes.push(cmd.hash);
    } else {
      check(cmd.action==='seal'||(consume&&cmd.action==='load'&&s.ready));
      check(s.hashes.length===Math.ceil(s.size/chunk)&&sum(s.hashes.join(''))===s.root,'Incomplete or mismatched Ledger upload.');
      const bytes=Buffer.alloc(s.size);
      for(const [i,digest] of s.hashes.entries()) {
        const data=Buffer.from(read(key+':'+i)??'','base64');
        check(sum(data)===digest,'Restore missing Ledger chunks.');
        data.copy(bytes,i*chunk);
      }
      let file;
      try {file=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
      catch {check(false,'Check the Ledger JSON export.');}
      const ar=file?.ar??file;
      const parts=ar?.version===3?ar.parts:[ar];
      check(Array.isArray(parts)&&parts.length>0&&parts.length<=100&&parts.every(p=>p?.version===2&&p.site===site&&
        p.currency==='USD'&&Array.isArray(p.rows)&&p.rows.length>0&&p.rows.length<=500)&&
        parts.reduce((n,p)=>n+p.rows.length,0)<=10000,'Check Ledger site, currency and row limits.');
      if(consume) return file;
      s.ready=true;
    }
  }
  save(key,JSON.stringify(s));
  return info();
}
