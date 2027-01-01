// Sign-in for the plant desk. Passwords are kept only as salted scrypt hashes, in a row of their own
// beside the records, so backups and a web host's database cover them too.
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {check} from './model.mjs';

const derive=promisify(scrypt);
const options={N:32768,r:8,p:1,maxmem:64*1024**2};
async function digest(password) {
  check(typeof password==='string' && password.length>=14 && password.length<=256,'Use a password of 14 to 256 characters.');
  const salt=randomBytes(32).toString('hex');
  return {salt,hash:(await derive(password,salt,64,options)).toString('hex')};
}
async function matches(password,kept) {
  const given=await derive(String(password).slice(0,257),kept?.salt||'nobody',64,options);
  return !!kept && timingSafeEqual(given,Buffer.from(kept.hash,'hex'));
}
function username(value) {
  check(typeof value==='string' && /^[\w.-]{2,36}$/.test(value),'Use 2 to 36 letters, digits, dots, hyphens or underscores for the user name.');
  return value;
}
// CMMS_USERS, which older versions read at every start.
export function setting(text) {
  let users;
  try {users=JSON.parse(text||'{}');} catch {users=null;}
  check(users && typeof users==='object' && !Array.isArray(users) && Object.entries(users).every(([k,v])=>
    /^[\w.-]{2,36}$/.test(k) && typeof v==='string' && v.length>=14 && v.length<=256),
    'Set CMMS_USERS with passwords of 14+ characters, or remove it.');
  return Object.entries(users);
}

// `desk` loads and saves one document, {people:[…]}, and refuses a save when someone else saved first.
export function openAccounts(desk) {
  const find=(s,login)=>s.people.find(p=>p.login===login);
  const active=(s,login)=>{const p=find(s,login);return p?.active?p:null;};
  // Turning an account off ends its sessions for good, so turning it on again needs a fresh sign-in.
  const seen=p=>p && {login:p.login,owner:p.owner,version:p.ended?p.salt+':'+p.ended:p.salt};
  const off=p=>{p.active=false;p.ended=(p.ended??0)+1;};
  async function update(change) {
    for(let left=5;;left--) {
      const {rev,s}=await desk.load();
      const result=await change(s);
      if(result===false || await desk.save(s,rev)) return result;
      check(left>1,'Accounts changed. Try again.');
    }
  }
  return {
    empty:async()=>!(await desk.load()).s.people.length,
    // Takes over the names in CMMS_USERS. After that the setting can be removed. While it stays, a password
    // changed there counts, and a name taken out of it loses access, as before.
    adopt:users=>users.length?update(async s=>{
      let changed=false;
      for(const [login,password] of users) {
        const known=find(s,login);
        if(known?.setting && await matches(password,known.setting)) continue;
        const kept=await digest(password);
        if(known) Object.assign(known,kept,{active:true,setting:kept});
        else s.people.push({login,owner:false,active:true,...kept,setting:kept});
        changed=true;
      }
      for(const p of s.people) if(p.setting && p.active && !users.some(([login])=>login===p.login)) {off(p);changed=true;}
      if(!s.people.some(p=>p.active && p.owner)) {
        const first=users.map(([login])=>active(s,login)).find(Boolean);
        if(first) {first.owner=true;changed=true;}
      }
      return changed;
    }):undefined,
    async setup(login,password) {
      username(login);
      const kept=await digest(password);
      return update(s=>{
        check(!s.people.length,'Setup is already finished. Reload the page and sign in.');
        s.people.push({login,owner:true,active:true,...kept});
        return seen(s.people[0]);
      });
    },
    async login(login,password) {
      const person=typeof login==='string'?active((await desk.load()).s,login):null;
      return await matches(password??'',person) && person?seen(person):null;
    },
    // Whoever holds a session, unless the account changed since it began.
    async current(session) {
      const person=seen(active((await desk.load()).s,session.actor));
      return person?.version===session.version?person:null;
    },
    team:async()=>(await desk.load()).s.people.map(({login,owner,active})=>({login,owner,active})),
    async password(login,current,password) {
      const before=active((await desk.load()).s,login);
      check(await matches(current??'',before),'Your current password is not right.');
      const kept=await digest(password);
      return update(s=>{
        const person=active(s,login);
        check(person?.salt===before.salt,'Your account changed. Sign in again.');
        return seen(Object.assign(person,kept));
      });
    },
    async manage(by,{action,login,password}) {
      username(login);
      const kept=['add','reset'].includes(action)?await digest(password):null;
      await update(s=>{
        check(active(s,by)?.owner,'Only an owner can change accounts.');
        if(action==='add') {
          check(!s.people.some(p=>p.login.toLowerCase()===login.toLowerCase()),'That user name is taken.');
          s.people.push({login,owner:false,active:true,...kept});
          return;
        }
        const person=find(s,login);
        check(person,'Choose an account.');
        // So there is always an owner left.
        check(login!==by,'Ask another owner to change your account.');
        if(action==='reset') Object.assign(person,kept);
        else if(action==='off') {if(person.active) off(person);}
        else if(action==='on') person.active=true;
        else if(action==='owner') person.owner=true;
        else if(action==='member') person.owner=false;
        else check(false);
      });
    }
  };
}
