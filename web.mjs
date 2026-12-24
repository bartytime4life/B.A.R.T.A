// Keeps the desk in a web host's MySQL database, because files saved there can be lost on an update.
// Same shape as the SQLite desk: one row, and a save only counts if nobody saved first.
import {createPublicKey} from 'node:crypto';
import {empty} from './model.mjs';

export async function openWeb(connection) {
  // Only a hosted copy needs this package.
  const {createPool}=await import('mysql2/promise');
  const pool=createPool({...connection,charset:'utf8mb4',connectionLimit:4,connectTimeout:10000,enableKeepAlive:true});
  async function load(again=true) {
    try {
      const [[row]]=await pool.query('SELECT rev,data FROM maintenance_desk WHERE id=1');
      return {rev:Number(row.rev),s:JSON.parse(row.data)};
    } catch(e) {
      // The host may have closed connections that sat idle.
      if(!again || !e.fatal) throw e;
      return load(false);
    }
  }
  const desk={
    load:()=>load(),
    async save(s,rev) {
      const [result]=await pool.execute('UPDATE maintenance_desk SET data=?,rev=rev+1 WHERE id=1 AND rev=?',[JSON.stringify(s),rev]);
      return result.affectedRows===1;
    },
    close:()=>pool.end()
  };
  try {
    await pool.query('CREATE TABLE IF NOT EXISTS maintenance_desk (id TINYINT PRIMARY KEY, rev BIGINT NOT NULL, data LONGTEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    await pool.execute('INSERT IGNORE INTO maintenance_desk VALUES(1,0,?)',[JSON.stringify(empty())]);
  } catch(e) {
    await pool.end();
    if(e.code==='PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED')
      throw Error('The database wants its public key before it takes a password. Add it as a secret named DB_PUBLIC_KEY. See docs/godaddy.md.');
    throw e;
  }
  return desk;
}
// Hosting pages can change the line breaks in a key, so it is read without them.
export function publicKey(text) {
  if(!text) return undefined;
  const key=Buffer.from(text.replace(/-----[^-]+-----|\\n|\s/g,''),'base64');
  try {return createPublicKey({key,format:'der',type:'spki'}).export({format:'pem',type:'spki'});}
  catch {throw Error('DB_PUBLIC_KEY is not a public key. Copy all of it, from BEGIN to END.');}
}
// Set by the host once its database is turned on.
export const connection=()=>({
  host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),database:process.env.DB_NAME,
  user:process.env.DB_USER,password:process.env.DB_PASSWORD,
  serverPublicKey:publicKey(process.env.DB_PUBLIC_KEY)
});
