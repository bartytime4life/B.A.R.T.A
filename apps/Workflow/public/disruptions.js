// Standalone fictional exercises. No customer records or saved settings.
export const exercises = [
  ['Equipment failure','A conveyor stops for 50 minutes. Maintenance can recover 30 minutes.',50,18,200],
  ['Supplier delay','An inbound delay leaves six bikes ready. Only a confirmed delivery before packing can increase that cap.',0,6,200],
  ['Rush order','Twelve extra bikes are due today. Compare the impact on existing commitments.',0,30,200],
  ['Staff absence','The qualified operator is unavailable for 35 minutes. Only qualified cover can extend the window.',35,18,200],
  ['Quality hold','Six kits failed inspection. Reject substitution while the lot is on hold.',0,12,200],
  ['Combined disruption','A conveyor stop and missing kits threaten two commitments. Compare the cost of each response.',40,12,200],
  ['Cash squeeze','A late payment limits recovery spending to $25. This models the spending limit only.',20,12,25],
  ['IT outage','Dispatch is unavailable. Treat quantities as provisional until the feed returns.',30,18,200]
];
export function exercise(index = 5) {
  const [title, story, down, available, budget] = exercises[index];
  return {version:1, currency:'USD', demo:true, title, story, day:'2026-12-30', minutes:120, down, budget,
    goal:'cost', checked:true, reorder:true, first:'', target:'DS-2002',
    gaps:index === 7 ? ['Dispatch unavailable · verify shipping records'] : [],
    lines:[
      {id:'DS-2003',label:'River 27',due:'2026-12-29',left:8,rate:10,available:8,cost:30},
      {id:'DS-2002',label:'Trail 29',due:'2026-12-30',left:index === 2 ? 30 : 18,rate:5,available,cost:10,rushBlocked:index === 4}
    ],
    restore:{amount:Math.min(down,30),price:20,confirmed:index === 0 || index === 5},
    extra:{amount:40,price:55,confirmed:true},
    rush:{amount:index === 1 ? 12 : index === 2 || index === 0 || index === 3 || index === 7 ? 0 : 6,price:15,confirmed:true}};
}
