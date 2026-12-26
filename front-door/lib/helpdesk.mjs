import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as tickets from '../public/it-model.js';

import * as campaigns from '../public/campaign-model.js';

export const helpdesk = (sample, folder=join(homedir(),'.barta','helpdesk')) =>
  records(sample, folder, 'tickets.sqlite', tickets);
export const marketing = (sample, folder=join(homedir(),'.barta','marketing')) =>
  records(sample, folder, 'campaigns.sqlite', campaigns);

function records(sample, folder, filename, {apply, examples, Invalid}) {
  let db;
  function connect() {
    if(db) return db;
    if(!sample) mkdirSync(folder,{recursive:true,mode:0o700});
    const conn=new DatabaseSync(sample?':memory:':join(folder,filename));
    conn.exec('CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
    if(sample) for(const row of examples()) conn.prepare('INSERT INTO tickets VALUES (?,?)').run(row.id,JSON.stringify(row));
    db=conn;
    return db;
  }
  return {
    close(){db?.close();},
    async handle(req,send){
      try {
        const conn=connect();
        if(req.method==='GET'){
          const rows=conn.prepare('SELECT * FROM tickets ORDER BY id DESC').all();
          return send(200,{sample,rows:rows.map(r=>({...JSON.parse(r.data),id:r.id}))});
        }
        if(req.headers['content-type']?.split(';')[0]!=='application/json') return send(415,{error:'Expected JSON.'});
        let size=0;
        const chunks=[];
        for await(const chunk of req){
          size+=chunk.length;
          if(size>16384) return send(413,{error:'Request too large.'});
          chunks.push(chunk);
        }
        let body;
        try { body=JSON.parse(Buffer.concat(chunks).toString()); } catch { throw new Invalid('Invalid JSON.'); }
        if(!body || typeof body!=='object'||Array.isArray(body)) throw new Invalid('Invalid record.');
        const {id,version}=body;
        if(id!==undefined && (!Number.isSafeInteger(id)||id<1)) throw new Invalid('Invalid record number.');
        const record=id && conn.prepare('SELECT data FROM tickets WHERE id=?').get(id);
        if(id&&!record) return send(404,{error:'Record missing.'});
        const old=record && JSON.parse(record.data);
        const conflict=()=>send(409,{error:'Record changed. Copy your edits and refresh before trying again.'});
        if(old && old.history.length!==version) return conflict();
        const next=apply(old,body);
        const data=JSON.stringify(next);
        if(old){
          if(!conn.prepare('UPDATE tickets SET data=? WHERE id=? AND data=?').run(data,id,record.data).changes) return conflict();
        }else next.id=conn.prepare('INSERT INTO tickets(data) VALUES (?)').run(data).lastInsertRowid;
        return send(old?200:201,{...next,id:id??next.id});
      }catch(e){
        if(e instanceof Invalid) return send(400,{error:e.message});
        return send(500,{error:'Local storage unavailable. Check the local data folder.'});
      }
    }
  };
}
