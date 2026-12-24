import {localDay,shift} from './public/domain.js'

export async function seed(store) {
  const today=localDay()
  const add=p=>store.write({...p,version:store.read().version})
  for(const [kind,title,area,owner,priority,days,description,ref,repeat=0] of [
    ['Near miss','Forklift crossing at bay 3','Loading dock','Sam Rivera','High',-2,'A pedestrian and a forklift entered the crossing at the same time. Review the crossing layout and record the follow-up.','DOCK-03'],
    ['Inspection','Press guard inspection','Press shop','Maya Chen','High',-1,'Document the findings from the scheduled equipment review.','PR-01',30],
    ['Obligation','Renew waste collection agreement','Facilities','Jordan Bell','Medium',0,'Confirm the new service dates and file the signed agreement.','PO-4002'],
    ['Incident','Coolant spill by mill 4','Machining','Alex Lee','Medium',2,'Review the maintenance work order and document the cause of the leak.','WO-1032'],
    ['Hazard','Faded aisle markings','Warehouse','Sam Rivera','Low',4,'Track the repainting request for the west aisle.','A-14'],
    ['Obligation','Review training roster','Office','Maya Chen','Medium',12,'Reconcile attendance with the Training desk.','TR-21',90],
    ['Inspection','Monthly storage review','Warehouse','Alex Lee','Low',19,'Record findings from the storage walkthrough.','WH-1',30],
    ['Hazard','Loose floor tile','Break room','Jordan Bell','Low',-3,'Check repair record.','WO-1027']
  ]) await add({action:'create',kind,title,area,owner,priority,due:shift(today,days),
    occurred:shift(today,-6),description,ref,repeat})
  await add({action:'start',id:'CS-0002',note:'Maintenance review scheduled.'})
  await add({action:'start',id:'CS-0004',note:'Work order assigned to maintenance.'})
  await add({action:'close',id:'CS-0008',note:'Repair confirmed on walkthrough. Photo filed with WO-1027.'})
}
