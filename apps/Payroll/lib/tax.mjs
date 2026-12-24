// Federal payroll tax rules for each supported year. A payday in any other year
// is refused rather than worked out with old numbers.
//
// Income tax is Worksheet 1A of IRS Publication 15-T with the annual Percentage
// Method Tables for Automated Payroll Systems. Each row is the wage where it
// starts, the tax up to there and the rate above it, as printed by the IRS.
//   2027 https://www.irs.gov/pub/irs-pdf/p15t.pdf
//   2026 https://www.irs.gov/pub/irs-prior/p15t--2026.pdf
// Social Security, Medicare and supplemental rates are in Publication 15.
import {need} from './problem.mjs'
import {shift,weekday} from '../public/domain.js'

const rates=[0,10,12,22,24,32,35,37]
const schedule=(starts,bases)=>starts.map((start,i)=>({start:start*100,base:Math.round(bases[i]*100),rate:rates[i]}))

export const years={
  2026:{
    ssBase:18450000,
    standard:{
      joint:schedule([0,19300,44100,120100,230700,422850,531750,788000],[0,0,2480,11600,35932,82048,116896,206583.5]),
      single:schedule([0,7500,19900,57900,113200,209275,263725,648100],[0,0,1240,5800,17966,41024,58448,192979.25]),
      head:schedule([0,15550,33250,83000,121250,217300,271750,656150],[0,0,1770,7740,16155,39207,56631,191171])
    },
    checkbox:{
      joint:schedule([0,16100,28500,66500,121800,217875,272325,400450],[0,0,1240,5800,17966,41024,58448,103291.75]),
      single:schedule([0,8050,14250,33250,60900,108938,136163,328350],[0,0,620,2900,8983,20512,29224,96489.63]),
      head:schedule([0,12075,20925,45800,64925,112950,140175,332375],[0,0,885,3870,8077.5,19603.5,28315.5,95585.5])
    }
  },
  2027:{
    ssBase:19230000,
    standard:{
      joint:schedule([0,20300,45900,124350,238550,436950,549400,813950],[0,0,2560,11974,37098,84714,120698,213290.5]),
      single:schedule([0,8000,20800,60025,117125,216325,272550,669375],[0,0,1280,5987,18549,42357,60349,199237.75]),
      head:schedule([0,16325,34575,85975,125425,224625,280875,677675],[0,0,1825,7993,16672,40480,58480,197360])
    },
    checkbox:{
      joint:schedule([0,16600,29400,68625,125725,224925,281150,413425],[0,0,1280,5987,18549,42357,60349,106645.25]),
      single:schedule([0,8300,14700,34313,62863,112463,140575,338988],[0,0,640,2993.5,9274.5,21178.5,30174.5,99618.88]),
      head:schedule([0,12463,21588,47288,67013,116613,144738,343138],[0,0,912.5,3996.5,8336,20240,29240,98680])
    }
  }
}
// Rates below are thousandths of a percent, so 100000 is all of it.
export const rate={ss:6200,medicare:1450,additional:900,supplemental:22000}
export const additionalOver=20000000
export const futaBase=700000
const lineOneG={joint:1290000,single:860000,head:860000}

export const supported=()=>Object.keys(years).map(Number)
export function rules(payday) {
  const year=years[payday.slice(0,4)]
  need(year,'This version has tax tables for '+supported().join(' and ')+' only. Update Payroll before paying in '+payday.slice(0,4)+'.')
  return year
}
// Half a cent rounds up, as in the suite's shared conventions.
export function divide(value,by) {
  return Math.sign(value)*Math.floor((2*Math.abs(value)+by)/(2*by))
}
export const share=(cents,thousandths)=>divide(cents*thousandths,100000)

// w4 amounts are yearly cents, except extra, which is per payday.
export function incomeTax(payday,wages,perYear,w4) {
  if(w4.exempt) return 0
  const annual=Math.max(0,wages*perYear+w4.other-w4.deductions-(w4.step2?0:lineOneG[w4.status]))
  const table=rules(payday)[w4.step2?'checkbox':'standard'][w4.status]
  const row=table.findLast(r=>annual>=r.start)
  const tentative=divide(row.base*100+(annual-row.start)*row.rate,100*perYear)
  return Math.max(0,tentative-divide(w4.credits,perYear))+w4.extra
}

// District of Columbia legal holidays, which are the ones that move an IRS due date.
function holidays(year) {
  const nth=(month,day,n)=>{
    const first=year+'-'+String(month).padStart(2,'0')+'-01'
    return shift(first,(day-weekday(first)+7)%7+7*(n-1))
  }
  const lastMonday=shift(year+'-05-31',-((weekday(year+'-05-31')+6)%7))
  const fixed=['01-01','04-16','06-19','07-04','11-11','12-25'].map(d=>year+'-'+d)
    .map(d=>weekday(d)===6?shift(d,-1):weekday(d)===0?shift(d,1):d)
  return new Set([...fixed,nth(1,1,3),nth(2,1,3),lastMonday,nth(9,1,1),nth(10,1,2),nth(11,4,4)])
}
export function businessDay(day) {
  const year=+day.slice(0,4)
  return ![0,6].includes(weekday(day)) && !holidays(year).has(day) && !holidays(year+1).has(day)
}
export function nextBusinessDay(day) {
  while(!businessDay(day)) day=shift(day,1)
  return day
}
export function addBusinessDays(day,count) {
  while(count>0) {
    day=shift(day,1)
    if(businessDay(day)) count--
  }
  return day
}
