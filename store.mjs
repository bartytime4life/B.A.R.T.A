import {randomUUID} from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { localDay, shift } from './public/domain.js'

export class Invalid extends Error {}
function check(ok,message) {
  if (!ok) throw new Invalid(message)
}
function field(value,label,max=100,optional=false) {
  const s=typeof value==='string' ? value.trim() : ''
  check((optional || s) && s.length<=max, 'Check '+label+' (up to '+max+' characters).')
  return s
}
function number(value,max,integer=false) {
  const n=Number(value)
  check((typeof value==='number'||typeof value==='string') && /^\d+(\.\d{1,2})?$/.test(String(value)) &&
    n<=max && (!integer || Number.isInteger(n)), 'Enter a valid number from 0 to '+max+'.')
  return n
}
function date(s) {
  check(typeof s==='string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && shift(s,0)===s,'Check the calendar date.')
  return s
}

export function openStore(path=':memory:') {
  const db=new DatabaseSync(path)
  // Keep draft ownership stable across database restores and folder moves.
  db.exec('CREATE TABLE IF NOT EXISTS draft_workspace (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL)')
  db.prepare('INSERT OR IGNORE INTO draft_workspace VALUES(1,?)').run(randomUUID())
  const workspace=db.prepare('SELECT value FROM draft_workspace WHERE id=1').get().value
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS activity(version INTEGER PRIMARY KEY,actor TEXT,action TEXT,entity INTEGER,at TEXT);
    CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY, name TEXT, role TEXT, company TEXT, goal REAL);
    CREATE TABLE IF NOT EXISTS courses(id INTEGER PRIMARY KEY, name TEXT COLLATE NOCASE UNIQUE, days INTEGER, hours REAL);
    CREATE TABLE IF NOT EXISTS assignments(id INTEGER PRIMARY KEY, person INTEGER REFERENCES people,
      course INTEGER REFERENCES courses, due TEXT, passed TEXT, UNIQUE(person,course));
    CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY, assignment INTEGER REFERENCES assignments,
      day TEXT, outcome TEXT, hours REAL, instructor TEXT, evidence TEXT, renewal TEXT);
    CREATE TABLE IF NOT EXISTS revision(value INTEGER);
    INSERT INTO revision SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM revision);
  `)
  const all=sql=>db.prepare(sql).all()
  const version=()=>db.prepare('SELECT value FROM revision').get().value
  function read() {
    db.exec('BEGIN')
    try {
      return {version:version(),today:localDay(),people:all('SELECT * FROM people ORDER BY name'),
        courses:all('SELECT * FROM courses ORDER BY name'),assignments:all('SELECT * FROM assignments ORDER BY due IS NULL,due,id'),
        records:all('SELECT r.*,a.person,a.course FROM records r JOIN assignments a ON a.id=r.assignment ORDER BY day DESC,r.id DESC')}
    } finally { db.exec('COMMIT') }
  }
  function apply(x) {
    const run=(sql,...args)=>db.prepare(sql).run(...args)
    switch(x.action) {
      case 'person':
        return run('INSERT INTO people VALUES(NULL,?,?,?,?)',field(x.name,'name'),field(x.role,'role'),
          field(x.company,'contractor company',100,true),number(x.goal,8760))
      case 'course':
        return run('INSERT INTO courses VALUES(NULL,?,?,?)',field(x.name,'title'),number(x.days,3650,true),number(x.hours,8760))
      case 'assign':
        return run('INSERT INTO assignments VALUES(NULL,?,?,?,NULL)',number(x.person,1e9,true),number(x.course,1e9,true),date(x.due))
      case 'record': {
        const a=db.prepare('SELECT a.*,c.days FROM assignments a JOIN courses c ON c.id=a.course WHERE a.id=?')
          .get(number(x.assignment,1e9,true))
        check(a,'Choose an assignment.')
        const day=date(x.day)
        const last=db.prepare('SELECT max(day) AS day FROM records WHERE assignment=?').get(a.id).day
        check(day<=localDay() && (!last || day>=last),'Use today or an earlier date, in chronological order.')
        check(['Passed','Needs retry'].includes(x.outcome),'Choose an assessment result.')
        const pass=x.outcome==='Passed'
        check(!pass || day!==a.passed,'A pass already exists for this date.')
        const renewal=pass && a.days ? shift(day,a.days) : null
        run('INSERT INTO records VALUES(NULL,?,?,?,?,?,?,?)',a.id,day,x.outcome,pass?number(x.hours,8760):0,
          field(x.instructor,'instructor'),field(x.evidence,'evidence reference',300),renewal)
        if(pass) run('UPDATE assignments SET passed=?,due=? WHERE id=?',day,renewal,a.id)
        return
      }
      default: throw new Invalid('Unknown operation.')
    }
  }
  function write(x,actor='local') {
    db.exec('BEGIN IMMEDIATE')
    try {
      check(x.version===version(),'Records changed. Refresh before saving.')
      const result=apply(x)
      db.prepare("INSERT INTO activity VALUES(?,?,?,?,?)").run(x.version+1,actor,x.action,
        result?.lastInsertRowid ?? x.assignment,new Date().toISOString())
      db.exec('UPDATE revision SET value=value+1; COMMIT')
    } catch(e) {
      db.exec('ROLLBACK')
      if(e.errcode===2067) throw new Invalid('That course or assignment already exists.')
      if(e.errcode===787) throw new Invalid('Select an existing person and course.')
      throw e
    }
  }
  return {workspace,db,read,write,close:()=>db.close()}
}
