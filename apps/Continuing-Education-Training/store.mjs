import {randomUUID} from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { localDay, shift, status, everyone, peopleFrom } from './public/domain.js'
import { lessonFor } from './public/programs.js'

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
    -- Later features live in their own tables. An earlier release can still open
    -- the database after an update rollback.
    CREATE TABLE IF NOT EXISTS archive(kind TEXT, id INTEGER, PRIMARY KEY(kind,id));
    CREATE TABLE IF NOT EXISTS plan(assignment INTEGER PRIMARY KEY REFERENCES assignments,
      start TEXT, ended TEXT, round INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS voids(record INTEGER PRIMARY KEY REFERENCES records, reason TEXT);
    CREATE TABLE IF NOT EXISTS changes(id INTEGER PRIMARY KEY, assignment INTEGER REFERENCES assignments,
      at TEXT, actor TEXT, detail TEXT);
    CREATE TABLE IF NOT EXISTS requirements(id INTEGER PRIMARY KEY, role TEXT COLLATE NOCASE,
      course INTEGER REFERENCES courses, days INTEGER, UNIQUE(role,course));
    -- A learner's answers to a lesson. work holds each question, answer and model
    -- answer as they were then. They give no credit until someone records a result.
    CREATE TABLE IF NOT EXISTS answers(id INTEGER PRIMARY KEY, assignment INTEGER REFERENCES assignments,
      at TEXT, work TEXT, outcome TEXT, reviewer TEXT, reviewed TEXT, note TEXT);
    -- Remember the first deadline before a pass replaces it.
    INSERT OR IGNORE INTO plan(assignment,start) SELECT id,due FROM assignments WHERE passed IS NULL;
    -- cycle identifies one stretch of work. It changes on a pass, a moved
    -- deadline or a reopened assignment, so each gets its own Workflow task.
    CREATE TEMP VIEW standing AS SELECT a.*,
      CASE WHEN EXISTS(SELECT 1 FROM archive WHERE kind='person' AND id=a.person) THEN 'Learner archived'
        WHEN EXISTS(SELECT 1 FROM archive WHERE kind='course' AND id=a.course) THEN 'Course archived'
        ELSE p.ended END AS ended,
      coalesce(a.passed,'')||CASE WHEN p.round>0 THEN '~'||p.round ELSE '' END AS cycle
      FROM assignments a LEFT JOIN plan p ON p.assignment=a.id;
  `)
  const all=sql=>db.prepare(sql).all()
  const version=()=>db.prepare('SELECT value FROM revision').get().value
  const entries=(kind,table)=>all(`SELECT t.*,EXISTS(SELECT 1 FROM archive WHERE kind='${kind}' AND id=t.id) AS archived
    FROM ${table} t ORDER BY name`)
  function read() {
    db.exec('BEGIN')
    try {
      return {version:version(),today:localDay(),people:entries('person','people'),
        courses:entries('course','courses'),
        assignments:all('SELECT id,person,course,due,passed,ended FROM standing ORDER BY due IS NULL,due,id'),
        records:all(`SELECT r.*,a.person,a.course,v.reason AS voided FROM records r JOIN assignments a ON a.id=r.assignment
          LEFT JOIN voids v ON v.record=r.id ORDER BY day DESC,r.id DESC`),
        requirements:all('SELECT * FROM requirements ORDER BY role,id'),
        changes:all('SELECT * FROM changes ORDER BY id DESC'),
        answers:all('SELECT * FROM answers ORDER BY id DESC').map(a=>({...a,work:JSON.parse(a.work)}))}
    } finally { db.exec('COMMIT') }
  }
  // One learner's own part of the register.
  function readPerson(id) {
    const all=read(),mine=r=>r.person===id
    const assignments=all.assignments.filter(mine)
    const taken=new Set(assignments.map(a=>a.course)),held=new Set(assignments.map(a=>a.id))
    return {version:all.version,today:all.today,people:all.people.filter(p=>p.id===id),
      courses:all.courses.filter(c=>taken.has(c.id)),assignments,records:all.records.filter(mine),
      // The model answers come with a pass, so that a second try is still a try.
      answers:all.answers.filter(a=>held.has(a.assignment)).map(({reviewer,...a})=>
        ({...a,work:a.outcome==='Passed'?a.work:a.work.map(w=>w.slice(0,2))})),
      requirements:[],changes:all.changes.filter(c=>held.has(c.assignment)).map(({actor,...c})=>c)}
  }
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  const one=(sql,...args)=>db.prepare(sql).get(...args)
  const key=value=>number(value,1e9,true)
  const archived=(kind,id)=>!!one('SELECT 1 FROM archive WHERE kind=? AND id=?',kind,id)
  function find(id) {
    const a=one('SELECT s.*,c.days,p.name FROM standing s JOIN courses c ON c.id=s.course JOIN people p ON p.id=s.person WHERE s.id=?',key(id))
    check(a,'Choose an assignment.')
    return a
  }
  function note(assignment,actor,detail) {
    run('INSERT INTO changes VALUES(NULL,?,?,?,?)',assignment,new Date().toISOString(),actor,detail)
  }
  // Set or move a deadline. Reopens an assignment that was ended.
  function reschedule(a,due) {
    check(!archived('person',a.person) && !archived('course',a.course),'Restore the archived learner or course first.')
    run('UPDATE assignments SET due=? WHERE id=?',due,a.id)
    run('INSERT OR IGNORE INTO plan(assignment) VALUES(?)',a.id)
    run('UPDATE plan SET round=round+1,ended=NULL,start=CASE WHEN ? THEN start ELSE ? END WHERE assignment=?',a.passed?1:0,due,a.id)
  }
  function assign(person,course,due) {
    check(!archived('person',person) && !archived('course',course),'Restore the archived learner or course first.')
    const {lastInsertRowid:id}=run('INSERT INTO assignments VALUES(NULL,?,?,?,NULL)',person,course,due)
    run('INSERT INTO plan(assignment,start) VALUES(?,?)',id,due)
    return id
  }
  function assess(a,x) {
    check(!a.ended,'This assignment has ended. Set a new due date to reopen it.')
    const day=date(x.day)
    const last=one('SELECT max(day) AS day FROM records WHERE assignment=? AND id NOT IN (SELECT record FROM voids)',a.id).day
    check(day<=localDay() && (!last || day>=last),'Use today or an earlier date, in chronological order. Check '+a.name+'.')
    check(['Passed','Needs retry'].includes(x.outcome),'Choose an assessment result.')
    const pass=x.outcome==='Passed'
    check(!pass || day!==a.passed,'A pass already exists for this date. Check '+a.name+'.')
    const renewal=pass && a.days ? shift(day,a.days) : null
    run('INSERT INTO records VALUES(NULL,?,?,?,?,?,?,?)',a.id,day,x.outcome,pass?number(x.hours,8760):0,
      field(x.instructor,'instructor'),field(x.evidence,'evidence reference',300),renewal)
    if(pass) run('UPDATE assignments SET passed=?,due=? WHERE id=?',day,renewal,a.id)
  }
  function settle(where,id,actor,outcome,note) {
    run(`UPDATE answers SET outcome=?,reviewer=?,reviewed=?,note=? WHERE ${where}=? AND outcome IS NULL`,
      outcome,actor,new Date().toISOString(),note,id)
  }
  // From a learner's own sign-in. It changes no training record, so it needs no version
  // and doesn't interrupt anyone who is saving one.
  function answer(who,x) {
    const a=one('SELECT s.*,c.name AS title FROM standing s JOIN courses c ON c.id=s.course WHERE s.id=? AND s.person=?',key(x.assignment),who)
    check(a && !a.ended,'Choose one of your open courses.')
    check(status(a,localDay())!=='Current','This course is not due yet.')
    const lesson=lessonFor(a.title)
    check(lesson,'This course has no lesson here.')
    check(!one('SELECT 1 FROM answers WHERE assignment=? AND outcome IS NULL',a.id),'Your answers are already waiting for review.')
    check(Array.isArray(x.answers) && x.answers.length===lesson.quiz.length,'Answer every question.')
    const work=lesson.quiz.map(([question,model],i)=>[question,field(x.answers[i],'answer '+(i+1),1000),model])
    run('INSERT INTO answers(assignment,at,work) VALUES(?,?,?)',a.id,new Date().toISOString(),JSON.stringify(work))
  }
  function voidRecord(x,actor) {
    const r=one('SELECT * FROM records WHERE id=? AND id NOT IN (SELECT record FROM voids)',key(x.id))
    check(r,'Choose an assessment that has not been voided.')
    const reason=field(x.reason,'reason',300)
    const latest=()=>one(`SELECT * FROM records WHERE assignment=? AND outcome='Passed'
      AND id NOT IN (SELECT record FROM voids) ORDER BY day DESC,id DESC LIMIT 1`,r.assignment)
    const current=latest()?.id===r.id
    run('INSERT INTO voids VALUES(?,?)',r.id,reason)
    if(current) {
      // Fall back to the pass before it, or to the first deadline. Records from
      // earlier releases have no first deadline, so use the day of the assessment.
      const before=latest()
      run('INSERT OR IGNORE INTO plan(assignment) VALUES(?)',r.assignment)
      const {start}=one('SELECT start FROM plan WHERE assignment=?',r.assignment)
      run('UPDATE assignments SET passed=?,due=? WHERE id=?',before?.day??null,before?before.renewal:start??r.day,r.assignment)
      run('UPDATE plan SET round=round+1 WHERE assignment=?',r.assignment)
    }
    note(r.assignment,actor,'Voided assessment from '+r.day+'. '+reason)
  }
  function person(x) {
    const values=[field(x.name,'name'),field(x.role,'role'),field(x.company,'contractor company',100,true),number(x.goal,8760)]
    if(!x.id) return run('INSERT INTO people VALUES(NULL,?,?,?,?)',...values)
    check(run('UPDATE people SET name=?,role=?,company=?,goal=? WHERE id=?',...values,key(x.id)).changes,'Choose an existing person.')
  }
  // Everyone who holds a role gets its courses. An ended assignment still counts
  // as one, so an exemption is never assigned again.
  function fillRequirements() {
    db.prepare(`INSERT INTO assignments SELECT NULL,p.id,r.course,date(?,'+'||min(r.days)||' days'),NULL
      FROM people p JOIN requirements r ON r.role IN (p.role,?)
      WHERE NOT EXISTS(SELECT 1 FROM assignments WHERE person=p.id AND course=r.course)
      AND NOT EXISTS(SELECT 1 FROM archive WHERE kind='person' AND id=p.id OR kind='course' AND id=r.course)
      GROUP BY p.id,r.course`).run(localDay(),everyone)
    db.exec('INSERT OR IGNORE INTO plan(assignment,start) SELECT id,due FROM assignments WHERE passed IS NULL')
  }
  function apply(x,actor) {
    switch(x.action) {
      case 'person': return person(x)
      case 'import': {
        let rows
        try { rows=peopleFrom(x.text) } catch(e) { throw new Invalid(e.message) }
        check(rows.length && rows.length<=500,'Import 1 to 500 people at a time.')
        const same=db.prepare('SELECT 1 FROM people WHERE name=? COLLATE NOCASE AND role=? COLLATE NOCASE AND company=? COLLATE NOCASE')
        rows.forEach((row,i)=>{
          if(same.get(row.name,row.role,row.company)) return
          try { person(row) } catch(e) { throw e instanceof Invalid ? new Invalid('Person '+(i+1)+': '+e.message) : e }
        })
        return
      }
      case 'course': {
        const values=[field(x.name,'title'),number(x.days,3650,true),number(x.hours,8760)]
        if(!x.id) return run('INSERT INTO courses VALUES(NULL,?,?,?)',...values)
        check(run('UPDATE courses SET name=?,days=?,hours=? WHERE id=?',...values,key(x.id)).changes,'Choose an existing course.')
        return
      }
      case 'assign': {
        const who=key(x.person),course=key(x.course),due=date(x.due)
        const a=one('SELECT * FROM standing WHERE person=? AND course=?',who,course)
        if(!a?.ended) return {lastInsertRowid:assign(who,course,due)}
        reschedule(a,due)
        note(a.id,actor,'Assigned again, due '+due+'.')
        return {lastInsertRowid:a.id}
      }
      case 'record': {
        const a=find(x.assignment)
        assess(a,x)
        // A pass from elsewhere leaves nothing to review.
        if(x.outcome==='Passed') settle('assignment',a.id,actor,'Passed','')
        return
      }
      case 'review': {
        const s=one('SELECT * FROM answers WHERE id=? AND outcome IS NULL',key(x.id))
        check(s,'These answers were already reviewed. Refresh the page.')
        const text=field(x.note,'note to the learner',500,true)
        assess(find(s.assignment),x)
        settle('id',s.id,actor,x.outcome,text)
        return
      }
      case 'class': {
        const course=key(x.course)
        const people=[...new Set([x.people].flat().map(key))]
        check(people.length<=200,'Record up to 200 people at a time.')
        for(const who of people) {
          const a=one('SELECT id FROM assignments WHERE person=? AND course=?',who,course)
          const id=a?.id ?? assign(who,course,date(x.day))
          assess(find(id),{...x,outcome:'Passed'})
          settle('assignment',id,actor,'Passed','')
        }
        return
      }
      case 'void': return void voidRecord(x,actor)
      case 'change': {
        const a=find(x.assignment),due=date(x.due),reason=field(x.reason,'reason',300)
        check(a.ended || due!==a.due,'Choose a different due date.')
        reschedule(a,due)
        note(a.id,actor,(a.ended?'Reopened, due ':'Due date moved from '+(a.due??'none')+' to ')+due+'. '+reason)
        return
      }
      case 'end': {
        const a=find(x.assignment),reason=field(x.reason,'reason',300)
        check(!a.ended,'This assignment has already ended.')
        run('INSERT OR IGNORE INTO plan(assignment) VALUES(?)',a.id)
        run('UPDATE plan SET ended=? WHERE assignment=?',reason,a.id)
        note(a.id,actor,'Ended. '+reason)
        return
      }
      case 'archive': case 'restore': {
        const id=key(x.id),table={person:'people',course:'courses'}[x.kind]
        check(['person','course'].includes(x.kind) && one(`SELECT 1 FROM ${table} WHERE id=?`,id),'Choose an existing person or course.')
        if(x.action==='archive') run('INSERT OR IGNORE INTO archive VALUES(?,?)',x.kind,id)
        else if(run('DELETE FROM archive WHERE kind=? AND id=?',x.kind,id).changes)
          run(`UPDATE plan SET round=round+1 WHERE assignment IN (SELECT id FROM assignments WHERE ${x.kind}=?)`,id)
        return
      }
      case 'require': {
        const course=key(x.course)
        check(!archived('course',course),'Restore the archived course first.')
        return run('INSERT INTO requirements VALUES(NULL,?,?,?) ON CONFLICT(role,course) DO UPDATE SET days=excluded.days',
          field(x.role,'role'),course,number(x.days,3650,true))
      }
      case 'unrequire':
        check(run('DELETE FROM requirements WHERE id=?',key(x.id)).changes,'Choose a requirement.')
        return
      default: throw new Invalid('Unknown operation.')
    }
  }
  function write(x,actor='local') {
    db.exec('BEGIN IMMEDIATE')
    try {
      check(x.version===version(),'Records changed. Refresh before saving.')
      const result=apply(x,actor)
      fillRequirements()
      db.prepare("INSERT INTO activity VALUES(?,?,?,?,?)").run(x.version+1,actor,x.action,
        result?.lastInsertRowid ?? (Number(x.assignment ?? x.id ?? x.course) || null),new Date().toISOString())
      db.exec('UPDATE revision SET value=value+1; COMMIT')
    } catch(e) {
      db.exec('ROLLBACK')
      if(e.errcode===2067) throw new Invalid('That course or assignment already exists. Check archived courses too.')
      if(e.errcode===787) throw new Invalid('Select an existing person and course.')
      throw e
    }
  }
  return {workspace,db,read,readPerson,answer,write,close:()=>db.close()}
}
