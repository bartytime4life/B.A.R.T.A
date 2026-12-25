// Reads what Sales, Shipping, Ledger and Purchasing publish in the suite's shared folder. It never writes there.
// A damaged file turns that whole app off until it is fixed. Older records are never shown as current ones.
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs'
import {isAbsolute,join,resolve} from 'node:path'
import {synced} from './home.mjs'

export const sources={desk:'Production Demand Desk',shipping:'Shipping & Receiving',ledger:'Ledger',purchasing:'Purchasing Manager'}
const limit=64*1024**2
class Invalid extends Error {}
const check=(ok,message='One of its records is not valid.')=>{ if(!ok) throw new Invalid(message) }
const text=v=>typeof v==='string' && v.trim()!==''
const words=v=>{ check(v==null || typeof v==='string'); return v?.trim() || '' }
const day=v=>text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v))
const spec=v=>typeof v==='string' && /^0\.2\.\d+$/.test(v)
const id=(v,prefix)=>typeof v==='string' && new RegExp('^'+prefix+'-\\d{4,9}$').test(v)
const units=v=>Number.isSafeInteger(v) && v>0

// Only the fields this app shows. Prices, costs and the people behind a record are left alone.
const pick={
  desk:{demand_signal(r) {
    if(r.kind!=='sale') return
    check(id(r.id,'DS') && text(r.item) && units(r.qty) && day(r.due_date) && (r.customer==null || id(r.customer,'CUS')))
    return {id:r.id,status:r.status,item:r.item,qty:r.qty,due:r.due_date,customer:r.customer ?? null,reference:words(r.order_reference),name:words(r.description)}
  }},
  shipping:{
    shipment(r) {
      if(r.kind!=='sale') return
      check(id(r.id,'SH') && (r.customer==null || id(r.customer,'CUS')) && Array.isArray(r.lines) && (r.shipped_date===null || day(r.shipped_date)))
      return {id:r.id,status:r.status,customer:r.customer ?? null,shipped:r.shipped_date,carrier:words(r.carrier),tracking:words(r.tracking),
        lines:r.lines.map(l=>{ check(text(l.item) && units(l.qty)); return {order:l.demand_signal ?? null,item:l.item,qty:l.qty,name:words(l.description)} })}
    },
    arrival(r,at) {
      if(r.kind!=='customer_return') return
      check(id(r.id,'AV') && id(r.shipment,'SH') && day(r.arrived_date) && Array.isArray(r.lines))
      return {id:r.id,status:r.status,shipment:r.shipment,arrived:r.arrived_date,at,
        lines:r.lines.map(l=>{ check(text(l.item) && units(l.qty)); return {item:l.item,qty:l.qty,damaged:l.damaged_qty ?? 0,name:words(l.description)} })}
    }
  },
  ledger:{customer(r) { check(id(r.id,'CUS') && text(r.name)); return {id:r.id,status:r.status,name:r.name.trim()} }},
  purchasing:{item(r) { check(text(r.id) && text(r.name)); return {id:r.id,status:r.status,name:r.name.trim()} }}
}

function file(path,max=limit) {
  const info=lstatSync(path,{throwIfNoEntry:false})
  check(info?.isFile(),'A file is missing.')
  check(info.size<=max,'A file is too large.')
  return readFileSync(path)
}
const folder=path=>lstatSync(path,{throwIfNoEntry:false})?.isDirectory() ?? false

export function openSite(root) {
  const stop=why=>{ throw Error('SUPPORT_DATA_ROOT: '+why) }
  if(!isAbsolute(root) || !folder(resolve(root))) stop('use the full path of the suite’s shared folder.')
  const path=realpathSync(resolve(root))
  if(synced(root) || synced(path)) stop('the shared folder is inside a synced folder. Move it to this computer’s own disk.')
  let site
  try { site=JSON.parse(file(join(path,'site.json'),65536)) } catch { stop('there is no readable site.json in that folder.') }
  if(!spec(site?.spec) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(site.site) || !text(site.name)) stop('site.json is not valid.')
  return {path,site:site.site,name:site.name}
}

function load(site,app,manifest) {
  const dir=join(site.path,'outbox',app), info=JSON.parse(manifest)
  const ours=r=>r?.site===site.site && r.module===app && spec(r.spec)
  check(ours(info),'Its files belong to another site.')
  check(Array.isArray(info.files) && info.files.length===readdirSync(dir).filter(n=>n.endsWith('.jsonl')).length,'Its list of files doesn’t match the folder.')
  const counters={}, found={}
  let total=0
  for(const f of info.files.toSorted((a,b)=>a.name<b.name?-1:1)) {
    const [,owner,type,seq]=/^([a-z]+)\.([a-z_]+)\.(\d{6})\.jsonl$/.exec(f.name) ?? []
    check(owner===app && Number(seq)===(counters[type]=(counters[type] ?? 0)+1),'A file is missing or has an unexpected name.')
    const read=pick[app][type]
    if(!read) continue
    const data=file(join(dir,f.name))
    total+=data.length
    check(total<=limit,'Its files are too large.')
    check(data.length===f.bytes && createHash('sha256').update(data).digest('hex')===f.sha256,'A file was changed or damaged.')
    const lines=data.toString().replace(/\n$/,'').split('\n'), records=found[type] ??= new Map()
    check(lines.length===f.records,'A file has a different number of records than it should.')
    for(const line of lines) {
      const event=JSON.parse(line)
      check(ours(event) && event.type===type && event.record?.id===event.id && text(event.record.status) && Number.isFinite(Date.parse(event.at)) && event.rev===(records.get(event.id)?.rev ?? 0)+1)
      records.set(event.id,{rev:event.rev,row:read(event.record,new Date(event.at).toISOString())})
    }
  }
  return Object.fromEntries(Object.entries(found).map(([type,records])=>[type,[...records.values()].map(r=>r.row).filter(Boolean)]))
}

export function suiteReader(root) {
  const site=openSite(root), kept={}
  let last
  // Files only change together with their list, so an unchanged list means there is nothing new to read.
  return ()=>{
    let changed=!last
    for(const app of Object.keys(sources)) {
      let manifest='', state='missing', issue='', rows={}
      try {
        const path=join(site.path,'outbox',app,'manifest.json')
        if(lstatSync(path,{throwIfNoEntry:false})) manifest=file(path,4*1024**2).toString()
        if(kept[app]?.manifest===manifest && kept[app].state!=='invalid') continue
        if(manifest) { rows=load(site,app,manifest); state='connected' }
      } catch(e) { rows={}; state='invalid'; issue=e instanceof Invalid?e.message:'Its files could not be read.' }
      if(state==='invalid' && kept[app]?.state==='invalid' && kept[app].issue===issue) continue
      kept[app]={manifest,state,issue,rows}
      changed=true
    }
    return last=changed?assemble(site.name,Object.fromEntries(Object.entries(kept).map(([k,v])=>[k,{state:v.state,issue:v.issue}])),
      {orders:kept.desk.rows.demand_signal,shipments:kept.shipping.rows.shipment,returns:kept.shipping.rows.arrival,customers:kept.ledger.rows.customer,items:kept.purchasing.rows.item}):last
  }
}

export function assemble(name,feeds,{orders=[],shipments=[],returns=[],customers=[],items=[]}) {
  const names=new Map(items.map(i=>[i.id,i.name])), people=new Map(customers.map(c=>[c.id,c.name]))
  const sold=new Map()
  for(const l of [...orders.filter(o=>o.status!=='cancelled'),...shipments.filter(s=>s.status!=='cancelled').flatMap(s=>s.lines)]) if(!sold.get(l.item)) sold.set(l.item,names.get(l.item) || l.name)
  return {name,feeds,orders,shipments,returns:returns.filter(r=>r.status==='recorded'),
    customers:customers.filter(c=>c.status==='active'),
    products:[...sold].map(([sku,title])=>({sku,name:title || sku})),
    customerName:id=>people.get(id) ?? '',itemName:sku=>sold.get(sku) || names.get(sku)}
}
const orderNumber=o=>o.reference || o.id

// The orders, shipments and returns behind a case. A case without a number of its own uses the one its serial number was registered with.
export function trace(suite,{reference,unitReference}) {
  const ref=(reference || unitReference || '').trim().toLowerCase(), marks=new Set(ref.split(/[\s,;#]+/).filter(w=>/^(so|ds|sh|av)-\d/.test(w)))
  if(ref) marks.add(ref)
  // Sales adds letters after its number, as in SO-1002-5e1f0a02. People leave them out.
  const named=value=>value && [...marks].some(m=>value.toLowerCase()===m || /^so-\d+$/.test(m) && value.toLowerCase().startsWith(m+'-'))
  const orders=new Set(suite.orders.filter(o=>named(o.reference) || named(o.id)).map(o=>o.id)), shipments=new Set()
  for(const r of suite.returns) if(named(r.id)) shipments.add(r.shipment)
  for(const s of suite.shipments) if(named(s.id) || named(s.tracking) || s.lines.some(l=>orders.has(l.order))) shipments.add(s.id)
  const sent=suite.shipments.filter(s=>shipments.has(s.id) && s.status!=='cancelled')
  for(const s of sent) for(const l of s.lines) if(l.order) orders.add(l.order)
  return {orders:suite.orders.filter(o=>orders.has(o.id)),shipments:sent,returns:suite.returns.filter(r=>shipments.has(r.shipment))}
}
// What the case page shows. Nothing found by number means a few recent orders of the same customer to choose from.
export function behind(suite,c) {
  const found=trace(suite,c), item=l=>({name:suite.itemName(l.item) || l.name || l.item,sku:l.item,qty:l.qty,damaged:l.damaged ?? 0})
  const orders=found.orders.map(o=>({number:orderNumber(o),status:o.status,due:o.due,customer:suite.customerName(o.customer),...item(o)}))
  const known=suite.customers.find(k=>k.name.toLowerCase()===c.customerName.toLowerCase())
  const nothing=!orders.length && !found.shipments.length
  return {
    orders,
    shipments:found.shipments.map(s=>({id:s.id,status:s.status,shipped:s.shipped,carrier:s.carrier,tracking:s.tracking,customer:suite.customerName(s.customer),lines:s.lines.map(item)})),
    returns:found.returns.map(r=>({id:r.id,arrived:r.arrived,shipment:r.shipment,lines:r.lines.map(item)})),
    recent:nothing && known?suite.orders.filter(o=>o.customer===known.id && o.status!=='cancelled').sort((a,b)=>b.due.localeCompare(a.due)).slice(0,5).map(o=>({number:orderNumber(o),status:o.status,due:o.due,...item(o)})):[]
  }
}
