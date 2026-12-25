import {DatabaseSync} from 'node:sqlite'
import {need} from './problem.mjs'
import {text,date,choice,whole,cents,link} from './fields.mjs'
import {trace} from './feeds.mjs'
import {localDay,shift,addMonths,dueAt,parseCsv,csv,caseNumber,stages,issueStates,severities,kinds,channels,priorities,statuses,resolutions,silent,entryKinds} from '../public/domain.js'

const defaults={name:'',signature:'',opens:'08:00',closes:'17:00',days:[1,2,3,4,5],closed:[],targets:{urgent:2,high:4,normal:9,low:18}}

export function openStore(file=':memory:') {
  const db=new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, rev INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, line INTEGER NOT NULL REFERENCES lines, sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL, stage TEXT NOT NULL, launched TEXT, lastsale TEXT, ends TEXT, warranty INTEGER NOT NULL DEFAULT 0,
      successor INTEGER REFERENCES products, guide TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', rev INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS issues(id INTEGER PRIMARY KEY, product INTEGER NOT NULL REFERENCES products, title TEXT NOT NULL,
      symptom TEXT NOT NULL, affected TEXT NOT NULL, workaround TEXT NOT NULL, fix TEXT NOT NULL, severity TEXT NOT NULL, status TEXT NOT NULL,
      created TEXT NOT NULL, fixed TEXT, rev INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS answers(id INTEGER PRIMARY KEY, product INTEGER REFERENCES products, title TEXT NOT NULL, body TEXT NOT NULL,
      status TEXT NOT NULL, author TEXT NOT NULL, checked TEXT, checker TEXT, uses INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, contact TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', erased INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 1);
    -- The last covered day is kept on the unit, so changing a product's warranty never changes a promise already made.
    CREATE TABLE IF NOT EXISTS units(id INTEGER PRIMARY KEY, product INTEGER NOT NULL REFERENCES products, customer INTEGER REFERENCES customers,
      serial TEXT NOT NULL COLLATE NOCASE, sold TEXT, covered TEXT, reference TEXT NOT NULL DEFAULT '', rev INTEGER NOT NULL DEFAULT 1, UNIQUE(product,serial));
    CREATE INDEX IF NOT EXISTS unit_serial ON units(serial);
    CREATE TABLE IF NOT EXISTS cases(id INTEGER PRIMARY KEY, customer INTEGER NOT NULL REFERENCES customers, product INTEGER REFERENCES products,
      unit INTEGER REFERENCES units, serial TEXT NOT NULL DEFAULT '', issue INTEGER REFERENCES issues, subject TEXT NOT NULL, kind TEXT NOT NULL, channel TEXT NOT NULL,
      priority TEXT NOT NULL, status TEXT NOT NULL, owner TEXT, reference TEXT NOT NULL DEFAULT '', opened TEXT NOT NULL, due TEXT, first_due TEXT NOT NULL,
      first_reply TEXT, followup TEXT, solved TEXT, resolution TEXT, cost INTEGER NOT NULL DEFAULT 0, told TEXT,
      safety INTEGER NOT NULL DEFAULT 0, decision TEXT, decider TEXT, decided TEXT, rev INTEGER NOT NULL DEFAULT 1);
    CREATE INDEX IF NOT EXISTS case_status ON cases(status);
    CREATE INDEX IF NOT EXISTS case_customer ON cases(customer);
    CREATE INDEX IF NOT EXISTS case_product ON cases(product);
    CREATE INDEX IF NOT EXISTS case_issue ON cases(issue);
    CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY, "case" INTEGER NOT NULL REFERENCES cases, at TEXT NOT NULL, actor TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS entry_case ON entries("case");
    -- Reminders sent to Workflow. The request stays the same, so sending one again never makes a second task.
    CREATE TABLE IF NOT EXISTS handoffs(key TEXT PRIMARY KEY, request TEXT NOT NULL, task INTEGER);
    CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS activity_stays BEFORE UPDATE ON activity BEGIN SELECT RAISE(ABORT,'history cannot change'); END;
    CREATE TRIGGER IF NOT EXISTS activity_keeps BEFORE DELETE ON activity BEGIN SELECT RAISE(ABORT,'history cannot be deleted'); END;
    INSERT OR IGNORE INTO settings(id,data) VALUES(1,'{}');
  `)
  // The customer's number in Ledger. It stays after erasing, so that an erased customer isn't brought in again.
  if(!db.prepare("SELECT 1 FROM pragma_table_info('customers') WHERE name='ledger'").get()) db.exec('ALTER TABLE customers ADD COLUMN ledger TEXT')
  const all=(sql,...args)=>db.prepare(sql).all(...args)
  const one=(sql,...args)=>db.prepare(sql).get(...args)
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  const store={db,clock:()=>new Date(),suite:()=>null}
  const now=()=>store.clock().toISOString()
  const today=()=>localDay(store.clock())

  function settings() {
    const {data,rev}=one('SELECT data,rev FROM settings')
    const saved=JSON.parse(data)
    return {...defaults,...saved,targets:{...defaults.targets,...saved.targets},rev}
  }
  const labels={lines:'the product line',products:'the product',issues:'the known issue',answers:'the answer',customers:'the customer',units:'the serial number',cases:'the case'}
  function find(table,id) {
    const row=one('SELECT * FROM '+table+' WHERE id=?',whole(id,labels[table]))
    need(row,'That record is gone. Refresh the page.',404)
    return row
  }
  const maybe=(table,id)=>id===undefined || id===null || id===''?null:find(table,id)
  // Each form carries the revision it was opened with, so nobody overwrites a change they haven't seen.
  function fresh(row,rev) {
    need(Number(rev)===row.rev,'Someone else changed this while you had it open. Copy what you typed, close this and open it again.',409)
  }
  function save(table,id,values,rev) {
    const keys=Object.keys(values)
    if(!id) return Number(run(`INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map(()=>'?').join(',')})`,...Object.values(values)).lastInsertRowid)
    const row=find(table,id)
    fresh(row,rev)
    run(`UPDATE ${table} SET ${keys.map(k=>k+'=?').join(',')},rev=rev+1 WHERE id=?`,...Object.values(values),row.id)
    return row.id
  }
  const taken=(sql,args,message)=>need(!one(sql,...args),message,409)
  const add=(id,actor,kind,body)=>run('INSERT INTO entries("case",at,actor,kind,body) VALUES(?,?,?,?,?)',id,now(),actor,kind,body)
  const bump=(id,values)=>run(`UPDATE cases SET ${Object.keys(values).map(k=>k+'=?').join(',')},rev=rev+1 WHERE id=?`,...Object.values(values),id)
  const due=(priority,from=now())=>{ const s=settings(); return dueAt(from,s.targets[priority],s).toISOString() }
  const findUnit=(serial,product)=>{
    if(!serial) return null
    const found=all('SELECT * FROM units WHERE serial=?'+(product?' AND product=?':''),serial,...(product?[product]:[]))
    return found.length===1?found[0]:null
  }
  // Works out the product, serial number and unit of a case from whatever was filled in.
  function item(x) {
    const serial=text(x.serial,'the serial number',80,true), picked=maybe('products',x.product)
    const unit=findUnit(serial,picked?.id)
    return {product:picked?.id ?? unit?.product ?? null,unit:unit?.id ?? null,serial:unit?.serial ?? serial}
  }
  const issueFor=(id,product)=>{
    const issue=maybe('issues',id)
    need(!issue || issue.product===product,'That known issue belongs to another product.')
    return issue?.id ?? null
  }
  function email(value) {
    const s=text(value,'the email address',200,true)
    need(!s || /^[^\s@<>,;?&]+@[^\s@<>,;?&]+$/.test(s),'Check the email address.')
    return s
  }
  const customerFields=x=>({name:text(x.name,'the customer’s name'),contact:text(x.contact,'the contact',120,true),email:email(x.email),phone:text(x.phone,'the phone number',60,true),notes:text(x.notes,'the notes',2000,true)})
  function owner(login,team) {
    if(!login) return null
    need(team.includes(login),'Choose someone from the team.')
    return login
  }

  const handlers={
    settings(x) {
      const time=(v,label)=>{ need(/^([01]\d|2[0-3]):[0-5]\d$/.test(v),'Check '+label+'.'); return v }
      const days=[0,1,2,3,4,5,6].filter(d=>x['day'+d]==='on')
      const targets=Object.fromEntries(Object.keys(priorities).map(k=>{ const n=whole(x[k],'the reply times',400); need(n>0,'Reply times start at 1 hour.'); return [k,n] }))
      const data={name:text(x.name,'your business name'),signature:text(x.signature,'the signature',500,true),opens:time(x.opens,'the opening time'),closes:time(x.closes,'the closing time'),
        days,closed:text(x.closed,'the closed days',2000,true).split(/[\s,]+/).filter(Boolean).map(d=>date(d,'the closed days')),targets}
      need(data.opens<data.closes,'Closing time has to be after opening time.')
      need(days.length,'Choose at least one working day.')
      fresh(settings(),x.rev)
      run('UPDATE settings SET data=?,rev=rev+1',JSON.stringify(data))
      return {note:'Settings'}
    },
    line(x) {
      const name=text(x.name,'the product line’s name',80)
      taken('SELECT 1 FROM lines WHERE name=? AND id<>?',[name,Number(x.id)||0],'You already have a product line with that name.')
      const id=save('lines',x.id,{name},x.rev)
      return {id,note:'Product line '+name}
    },
    product(x) {
      const values={line:find('lines',x.line).id,sku:text(x.sku,'the product number',60),name:text(x.name,'the product’s name'),stage:choice(x.stage,stages,'a stage'),
        launched:date(x.launched,'the launch date'),lastsale:date(x.lastsale,'the last sale date'),ends:date(x.ends,'the end of support'),
        warranty:whole(x.warranty||0,'the warranty',600),successor:maybe('products',x.successor)?.id ?? null,guide:link(x.guide,'the guide’s address'),notes:text(x.notes,'the notes',4000,true)}
      need(!values.lastsale || !values.ends || values.lastsale<=values.ends,'Support can’t end before the last sale.')
      need(!values.launched || !values.lastsale || values.launched<=values.lastsale,'The last sale can’t be before the launch.')
      need(!x.id || values.successor!==Number(x.id),'A product can’t replace itself.')
      taken('SELECT 1 FROM products WHERE sku=? AND id<>?',[values.sku,Number(x.id)||0],'Another product already has that number.')
      const id=save('products',x.id,values,x.rev)
      return {id,note:'Product '+values.sku}
    },
    issue(x) {
      const old=maybe('issues',x.id), product=old?.product ?? find('products',x.product).id
      const values={product,title:text(x.title,'a short title'),symptom:text(x.symptom,'what the customer sees',2000),affected:text(x.affected,'what is affected',500,true),
        workaround:text(x.workaround,'the workaround',4000,true),fix:text(x.fix,'the fix',4000,true),severity:choice(x.severity,severities,'how serious it is'),status:choice(x.status,issueStates,'where it stands')}
      need(values.status!=='workaround' || values.workaround,'Describe the workaround first.')
      need(values.status!=='fixed' || values.fix,'Describe the fix first. Customers will ask.')
      values.fixed=values.status==='fixed'?(old?.fixed ?? now()):null
      if(!old) values.created=now()
      const id=save('issues',x.id,values,x.rev)
      // An issue that comes back has to be explained to everyone again once it is fixed.
      if(old?.status==='fixed' && values.status!=='fixed') run('UPDATE cases SET told=NULL,rev=rev+1 WHERE issue=?',id)
      return {id,note:'Known issue #'+id+' · '+issueStates[values.status]}
    },
    answer(x,actor) {
      const old=maybe('answers',x.id)
      const id=save('answers',x.id,{product:maybe('products',x.product)?.id ?? null,title:text(x.title,'the question'),body:text(x.body,'the answer',8000),status:'draft',...(old?{}:{author:actor}),checked:null,checker:null},x.rev)
      return {id,note:'Answer #'+id+' saved as a draft'}
    },
    approve(x,actor) {
      const a=find('answers',x.id)
      save('answers',a.id,{status:'approved',checked:today(),checker:actor},x.rev)
      return {id:a.id,note:'Answer #'+a.id+' approved'}
    },
    customer(x) {
      const values=customerFields(x)
      need(!x.id || !find('customers',x.id).erased,'This customer was erased.')
      taken('SELECT 1 FROM customers WHERE name=? AND id<>?',[values.name,Number(x.id)||0],'You already have a customer with that name. Add a town or company to tell them apart.')
      const id=save('customers',x.id,values,x.rev)
      return {id,note:'Customer #'+id}
    },
    unit(x) {
      const product=find('products',x.product), serial=text(x.serial,'the serial number',80), sold=date(x.sold,'the sale date')
      const name=text(x.customer,'the customer',120,true)
      const customer=name?one('SELECT id,erased FROM customers WHERE name=?',name):null
      need(!name || customer && !customer.erased,'There is no customer called “'+name+'”. Add them first.')
      const covered=date(x.covered,'the last covered day') ?? (sold && product.warranty?addMonths(sold,product.warranty):null)
      taken('SELECT 1 FROM units WHERE product=? AND serial=? AND id<>?',[product.id,serial,Number(x.id)||0],'That serial number is already registered for this product.')
      const id=save('units',x.id,{product:product.id,customer:customer?.id ?? null,serial,sold,covered,reference:text(x.reference,'the order number',80,true)},x.rev)
      // Cases keep the serial number they were given, and follow the registration when there is one.
      run('UPDATE cases SET unit=NULL,rev=rev+1 WHERE unit=? AND (product IS NOT ? OR serial<>? COLLATE NOCASE)',id,product.id,serial)
      run('UPDATE cases SET unit=?,rev=rev+1 WHERE unit IS NULL AND product=? AND serial=? COLLATE NOCASE',id,product.id,serial)
      return {id,note:'Serial number #'+id+' for '+product.sku}
    },
    case(x,actor,team) {
      const body=text(x.body,'what the customer said',10000), name=text(x.customer,'the customer’s name')
      let customer=one('SELECT * FROM customers WHERE name=?',name)
      need(!customer?.erased,'Choose another name.')
      const address=email(x.email), phone=text(x.phone,'the phone number',60,true)
      if(!customer) customer={id:save('customers',null,{name,email:address,phone})}
      else if(address && !customer.email || phone && !customer.phone) run('UPDATE customers SET email=?,phone=?,rev=rev+1 WHERE id=?',customer.email||address,customer.phone||phone,customer.id)
      const where=item(x), safety=x.safety==='on'
      const issue=issueFor(x.issue,where.product), priority=safety?'urgent':choice(x.priority,priorities,'a priority')
      const first=due(priority), next=(one('SELECT max(id) id FROM cases').id ?? 1000)+1
      save('cases',null,{id:next,customer:customer.id,...where,issue,subject:text(x.subject,'a subject',160),kind:choice(x.kind,kinds,'what it is about'),channel:choice(x.channel,channels,'how they reached you'),
        priority,status:'open',owner:owner(x.owner,team),reference:text(x.reference,'the order or return number',80,true),opened:now(),due:first,first_due:first,safety:Number(safety)})
      add(next,actor,'customer',body)
      return {id:next,note:caseNumber(next)+' opened'+(safety?' as a safety report':'')}
    },
    edit(x,actor,team) {
      const c=find('cases',x.id)
      fresh(c,x.rev)
      const where=item(x), values={...where,issue:issueFor(x.issue,where.product),subject:text(x.subject,'a subject',160),kind:choice(x.kind,kinds,'what it is about'),
        priority:choice(x.priority,priorities,'a priority'),
        // Someone who has left can stay on a case until it is handed over.
        owner:x.owner && x.owner===c.owner?c.owner:owner(x.owner,team),reference:text(x.reference,'the order or return number',80,true),followup:c.status==='solved'?null:date(x.followup,'the follow-up date')}
      const safety=c.safety || x.safety==='on'
      if(safety && !c.safety) Object.assign(values,{safety:1,priority:'urgent'})
      if(values.issue!==c.issue) values.told=null
      if(values.priority!==c.priority && c.due) {
        values.due=due(values.priority,c.first_reply?now():c.opened)
        if(!c.first_reply) values.first_due=values.due
      }
      const label={subject:'subject',kind:'type',priority:'priority',owner:'owner',product:'product',serial:'serial number',issue:'known issue',reference:'order or return number',followup:'follow-up date'}
      const changed=Object.keys(label).filter(k=>(values[k]??'')!==(c[k]??''))
      const what=changed.map(k=>k==='priority'?'priority to '+priorities[values.priority].toLowerCase():k==='owner'?(values.owner?'owner to '+values.owner:'owner to nobody'):label[k])
      if(safety && !c.safety) what.unshift('marked as a safety report')
      if(!what.length) return {id:c.id}
      bump(c.id,values)
      add(c.id,actor,'system','Changed: '+what.join(', '))
      return {id:c.id,note:caseNumber(c.id)+' · '+what.join(', ')}
    },
    entry(x,actor) {
      const c=find('cases',x.id), kind=choice(x.kind,{customer:1,reply:1,note:1},'what you are adding'), body=text(x.body,'the text',10000)
      if(kind!=='note') {
        fresh(c,x.rev)
        const at=now(), values={}
        if(kind==='reply') {
          need(c.status!=='solved','Reopen the case first.')
          Object.assign(values,{status:choice(x.status,{open:1,customer:1,parts:1},'who the case waits for'),due:null,followup:date(x.followup,'the follow-up date'),first_reply:c.first_reply ?? at,owner:c.owner ?? actor})
          if(c.issue && find('issues',c.issue).status==='fixed') values.told=at
          const used=maybe('answers',x.answer)
          if(used) run('UPDATE answers SET uses=uses+1 WHERE id=?',used.id)
        } else Object.assign(values,{status:'open',due:c.due ?? due(c.priority),followup:null,solved:null,resolution:null})
        bump(c.id,values)
        if(kind==='customer' && c.status==='solved') add(c.id,actor,'system','Reopened by a new message')
      }
      add(c.id,actor,kind,body)
      return {id:c.id,note:caseNumber(c.id)+' · '+entryKinds[kind].toLowerCase()}
    },
    solve(x,actor) {
      const c=find('cases',x.id)
      fresh(c,x.rev)
      need(c.status!=='solved','This case is already solved.')
      need(!c.safety || c.decision,'A manager has to record the safety review first.')
      const resolution=choice(x.resolution,resolutions,'how it ended'), quiet=silent.includes(resolution), at=now()
      const body=text(x.body,quiet?'a short note':'what you told the customer',10000)
      const told=!quiet && c.issue && find('issues',c.issue).status==='fixed'?at:c.told
      bump(c.id,{status:'solved',solved:at,resolution,cost:cents(x.cost,'the cost'),due:null,followup:null,told,owner:c.owner ?? actor,first_reply:c.first_reply ?? (quiet?null:at)})
      add(c.id,actor,quiet?'note':'reply',body)
      add(c.id,actor,'system','Solved: '+resolutions[resolution])
      return {id:c.id,note:caseNumber(c.id)+' solved · '+resolutions[resolution]}
    },
    reopen(x,actor) {
      const c=find('cases',x.id)
      fresh(c,x.rev)
      need(c.status==='solved','This case is already open.')
      bump(c.id,{status:'open',solved:null,resolution:null,due:due(c.priority)})
      add(c.id,actor,'system','Reopened: '+text(x.reason,'the reason',500))
      return {id:c.id,note:caseNumber(c.id)+' reopened'}
    },
    safety(x,actor) {
      const c=find('cases',x.id)
      fresh(c,x.rev)
      need(c.safety,'This case is not a safety report.')
      const decision=text(x.decision,'what you decided and why',4000)
      bump(c.id,{decision,decider:actor,decided:now()})
      add(c.id,actor,'system','Safety review: '+decision)
      return {id:c.id,note:caseNumber(c.id)+' · safety review recorded'}
    },
    told(x,actor) {
      const c=find('cases',x.id)
      need(c.issue && find('issues',c.issue).status==='fixed','There is no fix to tell them about.')
      bump(c.id,{told:now()})
      add(c.id,actor,'system','Customer told about the fix')
      return {id:c.id,note:caseNumber(c.id)+' · told about the fix'}
    },
    // Removes what identifies a person and what was written about them. Counts, products and dates stay for the reports.
    erase(x) {
      const c=find('customers',x.id)
      need(!c.erased,'This customer was already erased.')
      need(x.confirm===c.name,'Type the customer’s name exactly to confirm.')
      need(!one("SELECT 1 FROM cases WHERE customer=? AND status<>'solved'",c.id),'Solve this customer’s open cases first.')
      const ledger=c.ledger ?? store.suite()?.customers.find(k=>k.name.toLowerCase()===c.name.toLowerCase())?.id ?? null
      run("UPDATE customers SET name=?,contact='',email='',phone='',notes='',ledger=?,erased=1,rev=rev+1 WHERE id=?",'Erased customer '+c.id,ledger,c.id)
      run("UPDATE entries SET body='[erased]' WHERE \"case\" IN (SELECT id FROM cases WHERE customer=?)",c.id)
      run("UPDATE cases SET subject='[erased]',serial='',unit=NULL,reference='',decision=CASE WHEN decision IS NULL THEN NULL ELSE '[erased]' END,rev=rev+1 WHERE customer=?",c.id)
      run("UPDATE units SET customer=NULL,reference='',rev=rev+1 WHERE customer=?",c.id)
      return {id:c.id,note:'Customer #'+c.id+' erased'}
    },
    // Adds what a person ticked from the other apps. It never changes a record that is already here.
    bring(x) {
      const type=choice(x.type,offers,'what to add'), suite=store.suite()
      need(suite,'The other apps are not connected.')
      const chosen=offer(suite)[x.type].filter(r=>x['pick '+r.key]==='on')
      need(chosen.length,'Choose at least one.')
      if(x.type==='products') {
        const line=x.line?find('lines',x.line).id:handlers.line({name:x.newline}).id
        for(const r of chosen) handlers.product({line,sku:r.sku,name:r.name.slice(0,120),stage:'active',warranty:x.warranty})
      }
      else for(const r of chosen) run('UPDATE customers SET ledger=? WHERE id=?',r.key,handlers.customer({name:r.name.slice(0,120)}).id)
      return {count:chosen.length,note:'Added '+chosen.length+' '+type+' from the other apps'}
    },
    import(x,actor) {
      const type=choice(x.type,imports,'what to import')
      let rows
      try { rows=parseCsv(x.csv) } catch(e) { need(false,e.message) }
      const [head,...lines]=rows, {columns,required,row}=imports[type]
      need(lines.length,'The file needs a heading row and at least one line.')
      need(lines.length<=5000,'Import up to 5,000 lines at a time.')
      const keys=head.map(h=>h.toLowerCase().replace(/[^a-z]/g,''))
      for(const c of required) need(keys.includes(c),'The heading row needs a column called “'+c+'”.')
      lines.forEach((cells,i)=>{
        const given=Object.fromEntries(columns.map(c=>[c,cells[keys.indexOf(c)] ?? '']))
        try { row(given,actor) } catch(e) { if(e.status) e.message='Line '+(i+2)+': '+e.message+' Nothing was imported.'; throw e }
      })
      return {count:lines.length,note:'Imported '+lines.length+' '+type}
    }
  }
  const offers={products:'products',customers:'customers'}
  function offer(suite) {
    const products=new Set(all('SELECT sku FROM products').map(p=>p.sku.toLowerCase()))
    const people=all('SELECT name,ledger FROM customers'), names=new Set(people.map(c=>c.name.toLowerCase())), linked=new Set(people.map(c=>c.ledger))
    return {
      products:suite.products.filter(p=>!products.has(p.sku.toLowerCase())).map(p=>({key:p.sku,...p})),
      // Ledger may list a name twice. The first one stands for both.
      customers:suite.customers.filter(c=>!linked.has(c.id) && !names.has(c.name.toLowerCase()) && names.add(c.name.toLowerCase())).map(c=>({key:c.id,name:c.name}))
    }
  }
  const byLabel=(options,value,label)=>{
    const key=Object.keys(options).find(k=>k===value.toLowerCase() || options[k].toLowerCase()===value.toLowerCase())
    need(key,'Choose '+label+' from: '+Object.values(options).join(', ')+'.')
    return key
  }
  // Imports only add. A repeated number or name stops the file instead of overwriting a record.
  const imports={
    products:{columns:['line','sku','name','stage','launched','lastsale','ends','warranty','guide','notes'],required:['line','sku','name'],row(x) {
      const line=one('SELECT id FROM lines WHERE name=?',x.line)?.id ?? handlers.line({name:x.line}).id
      handlers.product({...x,line,stage:x.stage?byLabel(stages,x.stage,'a stage'):'active'})
    }},
    customers:{columns:['name','contact','email','phone','notes'],required:['name'],row:x=>handlers.customer(x)},
    'serial numbers':{columns:['sku','serial','customer','sold','covered','reference'],required:['sku','serial'],row(x) {
      const product=one('SELECT id FROM products WHERE sku=?',x.sku)
      need(product,'There is no product with the number “'+x.sku+'”.')
      handlers.unit({...x,product:product.id})
    }}
  }

  const caseSql=`SELECT c.id,c.customer,k.name customerName,c.product,p.name productName,p.sku,c.unit,c.serial,u.covered,u.customer unitCustomer,u.reference unitReference,c.issue,i.title issueTitle,
    c.subject,c.kind,c.channel,c.priority,c.status,c.owner,c.reference,c.opened,c.due,c.first_due,c.first_reply,c.followup,c.solved,c.resolution,c.cost,c.told,c.safety,c.decision,c.decider,c.decided,c.rev,
    CASE WHEN i.status='fixed' AND c.told IS NULL AND k.erased=0 THEN 1 ELSE 0 END tell,(SELECT max(at) FROM entries WHERE "case"=c.id) latest
    FROM cases c JOIN customers k ON k.id=c.customer LEFT JOIN products p ON p.id=c.product LEFT JOIN units u ON u.id=c.unit LEFT JOIN issues i ON i.id=c.issue `
  const unitSql='SELECT u.*,p.name productName,p.sku,k.name customerName FROM units u JOIN products p ON p.id=u.product LEFT JOIN customers k ON k.id=u.customer '
  const like=q=>'%'+q.replace(/[\\%_]/g,'\\$&')+'%'

  Object.assign(store,{
    settings,today,
    write(x,actor,team=[actor]) {
      need(Object.hasOwn(handlers,x.action),'Unknown action.')
      db.exec('BEGIN IMMEDIATE')
      try {
        const {note,...reply}=handlers[x.action](x,actor,team)
        if(note) store.note(actor,x.action,note)
        db.exec('COMMIT')
        return reply
      } catch(e) { db.exec('ROLLBACK'); throw e }
    },
    note(actor,action,detail) { run('INSERT INTO activity(at,actor,action,detail) VALUES(?,?,?,?)',now(),actor,action,detail) },
    handed(id,key,task,actor) {
      run('UPDATE handoffs SET task=? WHERE key=?',task,key)
      add(id,actor,'system','Put in Workflow as task #'+task)
      store.note(actor,'remind',caseNumber(id)+' put in Workflow as task #'+task)
    },
    // What the other apps have that isn't here yet, 200 of each at a time.
    offer() {
      const suite=store.suite()
      return suite && Object.fromEntries(Object.entries(offer(suite)).map(([k,list])=>[k,{total:list.length,list:list.slice(0,200)}]))
    },
    // Goods that came back for an open case after the last thing written on it.
    arrived(cases) {
      const suite=store.suite(), since=shift(today(),-90), returns=suite?.returns.filter(r=>r.arrived>=since) ?? []
      if(!returns.length) return {}
      const ids=new Set(returns.map(r=>r.shipment)), shipments=suite.shipments.filter(s=>ids.has(s.id)), lines=new Set(shipments.flatMap(s=>s.lines.map(l=>l.order)))
      const small={returns,shipments,orders:suite.orders.filter(o=>lines.has(o.id))}
      return Object.fromEntries(cases.filter(c=>c.status!=='solved' && (c.reference || c.unitReference)).flatMap(c=>{
        const found=trace(small,c).returns.filter(r=>r.at>c.latest)
        return found.length?[[c.id,{id:found.at(-1).id,arrived:found.at(-1).arrived}]]:[]
      }))
    },
    // What every page needs. Solved cases are looked up when somebody asks for them.
    read() {
      const since=new Date(store.clock()-90*86400000).toISOString()
      return {
        today:today(),now:now(),settings:settings(),
        lines:all('SELECT * FROM lines ORDER BY name'),
        products:all(`SELECT p.*,(SELECT count(*) FROM units WHERE product=p.id) units,(SELECT count(*) FROM cases WHERE product=p.id AND status<>'solved') open,
          (SELECT count(*) FROM cases WHERE product=p.id AND opened>=?) recent FROM products p ORDER BY p.name`,since),
        issues:all(`SELECT i.*,(SELECT count(*) FROM cases WHERE issue=i.id) cases,(SELECT count(*) FROM cases WHERE issue=i.id AND opened>=?) recent FROM issues i ORDER BY i.id DESC`,since),
        answers:all('SELECT * FROM answers ORDER BY title'),
        customers:all('SELECT id,name,contact,email,phone,notes,rev FROM customers WHERE erased=0 ORDER BY name'),
        cases:all(caseSql+"WHERE c.status<>'solved' OR (i.status='fixed' AND c.told IS NULL AND k.erased=0) ORDER BY c.id DESC")
      }
    },
    oneCase(id) {
      const c=one(caseSql+'WHERE c.id=?',whole(id,'the case number'))
      need(c,'There is no case '+caseNumber(Number(id))+'.',404)
      return {...c,entries:all('SELECT id,at,actor,kind,body FROM entries WHERE "case"=? ORDER BY id',c.id)}
    },
    cases({customer,product,issue,q,solved}={}) {
      const where=[], args=[]
      for(const [k,v] of Object.entries({customer,product,issue})) if(v) { where.push('c.'+k+'=?'); args.push(whole(v,'the record')) }
      if(solved) where.push("c.status='solved'")
      if(q) {
        const s=text(q,'the search',100), id=s.match(/^(?:cs-?)?(\d{1,9})$/i)?.[1]
        where.push(`(c.id=? OR c.subject LIKE ? ESCAPE '\\' OR k.name LIKE ? ESCAPE '\\' OR c.serial LIKE ? ESCAPE '\\' OR c.reference LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM entries e WHERE e."case"=c.id AND e.body LIKE ? ESCAPE '\\'))`)
        args.push(Number(id??0),...Array(5).fill(like(s)))
      }
      return all(caseSql+(where.length?'WHERE '+where.join(' AND '):'')+' ORDER BY c.id DESC LIMIT 200',...args)
    },
    units({customer,product,q}={}) {
      const where=[], args=[]
      for(const [k,v] of Object.entries({customer,product})) if(v) { where.push('u.'+k+'=?'); args.push(whole(v,'the record')) }
      if(q) { where.push("(u.serial LIKE ? ESCAPE '\\' OR u.reference LIKE ? ESCAPE '\\')"); args.push(...Array(2).fill(like(text(q,'the search',100)))) }
      return all(unitSql+(where.length?'WHERE '+where.join(' AND '):'')+' ORDER BY u.id DESC LIMIT 200',...args)
    },
    activity:()=>all('SELECT at,actor,detail FROM activity ORDER BY id DESC LIMIT 200'),
    report(days=90) {
      const n=whole(days,'the period',3660), start=shift(today(),1-n), from=new Date(start+'T00:00').toISOString(), at=now()
      const opened=all('SELECT c.*,p.name productName,p.sku,i.title issueTitle FROM cases c LEFT JOIN products p ON p.id=c.product LEFT JOIN issues i ON i.id=c.issue WHERE c.opened>=?',from)
      const solved=all('SELECT opened,solved FROM cases WHERE solved>=?',from)
      // A case that nobody has answered counts once its time is up. One closed without a reply doesn't count.
      const judged=opened.filter(c=>c.first_reply || c.status!=='solved' && c.first_due<at)
      const middle=list=>{ const s=list.toSorted((a,b)=>a-b), h=s.length>>1; return !s.length?null:s.length%2?s[h]:(s[h-1]+s[h])/2 }
      const group=(key,name)=>{
        const found=new Map()
        for(const c of opened) if(c[key]) { const g=found.get(c[key]) ?? {id:c[key],name:c[name],cases:0,claims:0,cost:0}; g.cases++; g.claims+=c.kind==='warranty'; g.cost+=c.cost; found.set(c[key],g) }
        return [...found.values()].sort((a,b)=>b.cases-a.cases)
      }
      return {
        days:n,start,opened:opened.length,solved:solved.length,cost:opened.reduce((s,c)=>s+c.cost,0),
        judged:judged.length,onTime:judged.filter(c=>c.first_reply && c.first_reply<=c.first_due).length,
        solveDays:middle(solved.map(c=>(Date.parse(c.solved)-Date.parse(c.opened))/86400000)),
        products:group('product','productName').map(g=>({...g,units:one('SELECT count(*) n FROM units WHERE product=?',g.id).n})),
        issues:group('issue','issueTitle'),kinds:group('kind','kind'),resolutions:group('resolution','resolution')
      }
    },
    export(type,product) {
      const day=v=>v?localDay(new Date(v)):''
      const sheets={
        cases:()=>[['Case','Opened','Customer','Product','Serial','Subject','Type','Priority','Status','Owner','Order or return','First reply due','First reply','Solved','Result','Cost','Known issue'],
          ...all(caseSql+(product?'WHERE c.product=? ':'')+'ORDER BY c.id',...(product?[product]:[])).map(c=>[caseNumber(c.id),day(c.opened),c.customerName,c.sku,c.serial,c.subject,kinds[c.kind],priorities[c.priority],statuses[c.status],c.owner,c.reference,c.first_due,c.first_reply,day(c.solved),resolutions[c.resolution],(c.cost/100).toFixed(2),c.issueTitle])],
        products:()=>[['line','sku','name','stage','launched','lastsale','ends','warranty','guide','notes'],...all('SELECT l.name line,p.* FROM products p JOIN lines l ON l.id=p.line ORDER BY l.name,p.name').map(p=>[p.line,p.sku,p.name,stages[p.stage],p.launched,p.lastsale,p.ends,p.warranty,p.guide,p.notes])],
        customers:()=>[['name','contact','email','phone','notes'],...all('SELECT * FROM customers WHERE erased=0 ORDER BY name').map(c=>[c.name,c.contact,c.email,c.phone,c.notes])],
        // Everyone who has a product, with how to reach them. This is the list you want in a recall.
        owners:()=>[['sku','serial','customer','sold','covered','reference','contact','email','phone'],...all('SELECT u.*,p.sku,k.name,k.contact,k.email,k.phone FROM units u JOIN products p ON p.id=u.product LEFT JOIN customers k ON k.id=u.customer '+(product?'WHERE u.product=? ':'')+'ORDER BY p.sku,u.serial',...(product?[product]:[]))
          .map(u=>[u.sku,u.serial,u.name,u.sold,u.covered,u.reference,u.contact,u.email,u.phone])]
      }
      need(typeof type==='string' && Object.hasOwn(sheets,type),'Choose a file.')
      if(product) product=find('products',product).id
      return {name:type+'-'+today()+'.csv',text:csv(sheets[type]())}
    },
    close:()=>db.close()
  })
  return store
}
