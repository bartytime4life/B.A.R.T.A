// Sign-in for this register. Same approach as the other Business Suite apps.
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {check,Invalid} from './library.mjs'
import {roles} from './public/domain.js'

const derive=promisify(scrypt)
const secret=()=>randomBytes(32).toString('hex')
const fingerprint=code=>createHash('sha256').update(String(code??'').toLowerCase().replace(/[^0-9a-f]/g,'')).digest('hex')
const options={N:32768,r:8,p:1,maxmem:64*1024**2}
const lasts=8*3600000

function username(value) {
  check(typeof value==='string' && /^[a-zA-Z0-9_.-]{2,48}$/.test(value),
    'Use 2 to 48 letters, digits, dots, underscores or hyphens for the username.')
  return value.toLowerCase()
}
async function digest(password) {
  check(typeof password==='string' && password.length>=12 && password.length<=256,'Choose a password with 12 to 256 characters.')
  const salt=secret()
  return {salt,hash:await derive(password,salt,64,options)}
}
const role=value=>{
  check(typeof value==='string' && Object.hasOwn(roles,value),'Choose what this person can see.')
  return value
}
const seen=row=>row && {login:row.login,role:row.role,injuries:row.role!=='member'}

export function openAccounts(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS users (login TEXT PRIMARY KEY, role TEXT NOT NULL,
    salt TEXT NOT NULL, password BLOB NOT NULL, active INTEGER NOT NULL DEFAULT 1)`)
  // One code for each owner who made one. Only its fingerprint is kept.
  db.exec('CREATE TABLE IF NOT EXISTS recovery (login TEXT PRIMARY KEY, code TEXT NOT NULL, made TEXT NOT NULL)')
  const sessions=new Map(), attempts=new Map()
  const find=login=>db.prepare('SELECT * FROM users WHERE login=? AND active=1').get(login)
  const empty=()=>!db.prepare('SELECT 1 FROM users LIMIT 1').get()
  function revoke(login) {
    for(const [key,s] of sessions) if(s.login===login) sessions.delete(key)
  }
  function current(key) {
    const s=sessions.get(key), user=s?.until>Date.now() && seen(find(s.login))
    if(user) return user
    sessions.delete(key)
    return null
  }
  function add(login,as,{salt,hash}) {
    check(db.prepare('INSERT OR IGNORE INTO users(login,role,salt,password) VALUES(?,?,?,?)')
      .run(login,as,salt,hash).changes,'That username is taken.')
  }
  const forget=login=>db.prepare('DELETE FROM recovery WHERE login=?').run(login)
  function slow(login) {
    const now=Date.now()
    for(const [key,entry] of attempts) if(entry.until<now) attempts.delete(key)
    for(const [key,most] of [[login,8],['*',50]]) {
      const entry=attempts.get(key)??{count:0,until:now+60000}
      if(entry.count>=most) throw new Invalid('Wait a minute before trying again.',429)
      entry.count++
      attempts.set(key,entry)
    }
  }
  async function verify(name,password) {
    const login=username(name)
    slow(login)
    // An unknown name takes as long as a known one.
    const row=find(login)
    const given=await derive(String(password??'').slice(0,257),row?.salt??secret(),64,options)
    if(!row || !timingSafeEqual(row.password,given) || find(login)?.salt!==row.salt)
      throw new Invalid('Check the username and password.')
    attempts.delete(login)
    return seen(row)
  }
  return {
    empty,current,
    // Drafts from before sign-in existed belong to whoever set the app up.
    first:login=>db.prepare('SELECT login FROM users ORDER BY rowid LIMIT 1').get()?.login===login,
    team:()=>db.prepare('SELECT login,role,active FROM users ORDER BY login').all(),
    signOut:key=>sessions.delete(key),
    signIn(user) {
      const key=secret(), now=Date.now()
      for(const [id,s] of sessions) if(s.until<now) sessions.delete(id)
      sessions.set(key,{login:user.login,until:now+lasts})
      return key
    },
    login:p=>verify(p.login,p.password),
    async setup(p) {
      check(empty(),'Setup is already finished. Reload the page and sign in.')
      const login=username(p.login), made=await digest(p.password)
      check(empty(),'Setup is already finished. Reload the page and sign in.')
      add(login,'owner',made)
      return seen(find(login))
    },
    async password(p,user) {
      const before=find(user.login)?.salt
      await verify(user.login,p.current)
      const {salt,hash}=await digest(p.password)
      check(db.prepare('UPDATE users SET salt=?,password=? WHERE login=? AND active=1 AND salt=?')
        .run(salt,hash,user.login,before).changes,'The password changed elsewhere. Sign in again.')
      revoke(user.login)
    },
    recovery:login=>db.prepare('SELECT made FROM recovery WHERE login=?').get(login)?.made??null,
    // The way back in for an owner who forgets the password. Making a code takes the
    // password, so a screen left open is not enough. A new code replaces the last one.
    async code(p,key) {
      const before=current(key), salt=before && find(before.login)?.salt
      if(before?.role!=='owner') throw new Invalid('Only an owner can make a recovery code.',403)
      await verify(before.login,p.current)
      const user=current(key)
      if(user?.role!=='owner' || find(user.login).salt!==salt) throw new Invalid('Your account changed. Sign in again.',403)
      const made=randomBytes(10).toString('hex')
      db.prepare('INSERT OR REPLACE INTO recovery VALUES(?,?,?)').run(user.login,fingerprint(made),new Date().toISOString())
      return made.match(/.{4}/g).join('-')
    },
    // A code works once, and every open session of the account ends.
    async recover(p) {
      const login=username(p.login)
      slow(login)
      const {salt,hash}=await digest(p.password)
      check(db.prepare(`UPDATE users SET salt=?,password=? WHERE login=? AND active=1 AND role='owner'
        AND login IN (SELECT login FROM recovery WHERE code=?)`).run(salt,hash,login,fingerprint(p.code)).changes,
        'Check the username and recovery code. A code works once.')
      forget(login)
      attempts.delete(login)
      revoke(login)
      return seen(find(login))
    },
    // Changes an owner makes to somebody's account. An owner can't change their own,
    // so there is always at least one left.
    async manage(p,key) {
      const allowed=()=>{
        const user=current(key)
        if(user?.role!=='owner') throw new Invalid('Only an owner can change accounts.',403)
        return user
      }
      const owner=allowed(), login=username(p.login)
      if(p.action==='invite') {
        const as=role(p.role), made=await digest(p.password)
        allowed()
        return add(login,as,made)
      }
      check(login!==owner.login,'Ask another owner to change your account.')
      check(db.prepare('SELECT 1 FROM users WHERE login=?').get(login),'Select an account.')
      if(p.action==='reset') {
        const {salt,hash}=await digest(p.password)
        allowed()
        db.prepare('UPDATE users SET salt=?,password=? WHERE login=?').run(salt,hash,login)
      } else if(p.action==='access') db.prepare('UPDATE users SET role=? WHERE login=?').run(role(p.role),login)
      else {
        check(typeof p.active==='boolean')
        db.prepare('UPDATE users SET active=? WHERE login=?').run(Number(p.active),login)
      }
      // An owner who is switched off, moved or given a new password makes a new code.
      forget(login)
      revoke(login)
    }
  }
}
