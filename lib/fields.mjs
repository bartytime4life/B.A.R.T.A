// Turns what a person typed into checked values, or says what to fix.
import {need} from './problem.mjs'
import {shift} from '../public/domain.js'

export function text(value,label,max=100,optional=false) {
  const s=typeof value==='string'?value.trim():''
  need((optional || s) && s.length<=max,'Check '+label+' (up to '+max+' characters).')
  return s
}
export function date(value,label='the date') {
  need(typeof value==='string' && /^20\d\d-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && shift(value,0)===value,'Check '+label+'.')
  return value
}
export function choice(value,options,label) {
  need(typeof value==='string' && Object.hasOwn(options,value),'Choose '+label+'.')
  return value
}
export function whole(value,label,max=1e9) {
  const n=Number(value)
  need(['string','number'].includes(typeof value) && /^\d+$/.test(String(value)) && n<=max,'Check '+label+'.')
  return n
}
// Reads "1,234.5" as 123450 when places is 2. Never goes through a fraction.
export function decimal(value,label,{places=2,max=1e10,negative=false}={}) {
  let s=String(value??'').trim().replace(/^\$/,'').replace(/^-\$/,'-')
  if(s==='') return 0
  const bracketed=/^\(.*\)$/.test(s)
  if(bracketed) s='-'+s.slice(1,-1).replace(/^\$/,'')
  const parts=s.replace(/,(?=\d{3}(\D|$))/g,'').match(/^(-?)(\d{0,12})(?:\.(\d*))?$/)
  need(parts && (parts[2] || parts[3]) && (parts[3]??'').length<=places,'Check '+label+'. Use a number with up to '+places+' decimals.')
  const n=Number(parts[2]+(parts[3]??'').padEnd(places,'0'))
  need(n<=max && (negative || !parts[1]),'Check '+label+'.')
  return parts[1]?-n:n
}
