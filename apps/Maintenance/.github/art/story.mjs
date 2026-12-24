// The sample repairs behind the pictures. The app's own model does the arithmetic.
import {apply,sample,cost} from '../../model.mjs';

export const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date());
export const repairs=[
  {job:'WO-0001',part:'BR-6205',tech:'Morgan',priority:'Urgent',ref:'DS-2002',minutes:45,labor:9000,note:'Replaced the worn guide bearing. Press cycles smoothly.'},
  {job:'WO-0004',part:'FT-12',tech:'Jordan',priority:'High',ref:'',minutes:95,labor:12000,note:'Coolant return line resealed and filter replaced.'}
];
export function play() {
  const s=sample(day);
  for(const {job,part,...r} of repairs) {
    apply(s,{action:'issue',job,part,qty:1},'Demo',day);
    apply(s,{action:'update',job,...r,status:'Complete'},'Demo',day);
  }
  return {s,done:repairs.map(r=>{const j=s.jobs.find(x=>x.id===r.job);return {...j,total:cost(j),parts:cost(j)-j.labor,name:s.assets.find(a=>a.id===j.asset).name};})};
}
