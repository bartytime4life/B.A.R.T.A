// Turns what a person typed into checked values, or says what to fix.
import {need} from './problem.mjs'
import {shift} from '../public/domain.js'

export function text(value,label,max=120,optional=false) {
  const s=typeof value==='string'?value.trim():''
  need(optional || s,'Enter '+label+'.')
  need(s.length<=max,'Shorten '+label+' to '+max+' characters.')
  return s
}
export function date(value,label,optional=true) {
  if(optional && (value===undefined || value===null || value==='')) return null
  need(typeof value==='string' && /^(19|20)\d\d-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && shift(value,0)===value,'Check '+label+'. Use a date like 2026-12-31.')
  return value
}
export function choice(value,options,label) {
  need(typeof value==='string' && Object.hasOwn(options,value),'Choose '+label+'.')
  return value
}
export function whole(value,label,max=1e9) {
  need(['string','number'].includes(typeof value) && /^\d{1,10}$/.test(String(value)) && Number(value)<=max,'Check '+label+'.')
  return Number(value)
}
// Reads "1,234.50" as 123450 without going through a fraction.
export function cents(value,label) {
  const s=String(value??'').trim().replace(/^\$/,'').replace(/,(?=\d{3}(\D|$))/g,'')
  if(!s) return 0
  const parts=s.match(/^(\d{1,8})(?:\.(\d{1,2}))?$/)
  need(parts,'Check '+label+'. Use an amount like 12.50.')
  return Number(parts[1]+(parts[2]??'').padEnd(2,'0'))
}
export function link(value,label) {
  const s=text(value,label,500,true)
  need(!s || /^https?:\/\/\S+$/i.test(s) && URL.canParse(s),'Check '+label+'. Use a full web address that starts with https://.')
  return s
}
