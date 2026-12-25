import {localDay,shift} from './public/domain.js'
import {localTime} from './public/rules.js'

export async function seed(store) {
  const today=localDay()
  const add=p=>store.write({...p,version:store.read().version})
  for(const [kind,title,area,owner,priority,days,description,ref,repeat=0,items='',months=0] of [
    ['Near miss','Forklift crossing at bay 3','Loading dock','Sam Rivera','High',-2,'A pedestrian and a forklift entered the crossing at the same time. Review the crossing layout and record the follow-up.','DOCK-03'],
    ['Inspection','Press guard inspection','Press shop','Maya Chen','High',-1,'Document the findings from the scheduled equipment review.','PR-01',30,'Guard is fitted and bolts are tight\nInterlock stops the press when the guard opens\nEmergency stop works\nWarning labels can be read'],
    ['Obligation','Renew waste collection agreement','Facilities','Jordan Bell','Medium',0,'Confirm the new service dates and file the signed agreement.','PO-4002'],
    ['Incident','Coolant spill by mill 4','Machining','Alex Lee','Medium',2,'Review the maintenance work order and document the cause of the leak.','WO-1032'],
    ['Hazard','Faded aisle markings','Warehouse','Sam Rivera','Low',4,'Track the repainting request for the west aisle.','A-14'],
    ['Obligation','Review training roster','Office','Maya Chen','Medium',12,'Reconcile attendance with the Training desk.','TR-21',90],
    ['Inspection','Monthly storage review','Warehouse','Alex Lee','Low',19,'Record findings from the storage walkthrough.','WH-1',0,'Aisles are clear\nRacks show no damage\nLoads are below the marked limit',1],
    ['Hazard','Loose floor tile','Break room','Jordan Bell','Low',-3,'Check repair record.','WO-1027']
  ]) await add({action:'create',kind,title,area,owner,priority,due:shift(today,days),
    occurred:shift(today,-6),description,ref,repeat,items,months})
  await add({action:'start',id:'CS-0002',note:'Maintenance review scheduled.'})
  await add({action:'marks',id:'CS-0002',marks:[{result:'ok'},{result:'problem',note:'Stops late, about a second'},{result:'ok'},{}]})
  await add({action:'start',id:'CS-0004',note:'Work order assigned to maintenance.'})
  await add({action:'close',id:'CS-0008',note:'Repair confirmed on walkthrough. Photo filed with WO-1027.'})
  await seedDetails(add,today)
}

// People, training, chemicals and two injuries, so that every page has something to show.
async function seedDetails(add,today) {
  const people=[['Alex Lee','Machinist','Machining'],['Maya Chen','Press lead','Press shop'],['Sam Rivera','Forklift operator','Warehouse'],
    ['Jordan Bell','Facilities manager','Office'],['Priya Nair','Press operator','Press shop'],['Ben Foster','Forklift operator','Warehouse']]
  for(const [name,job,department] of people) await add({action:'person',name,job,department})
  for(const [name,months,departments] of [['Hazard communication',0,''],['Forklift operator',36,'Warehouse'],
    ['Lockout and tagout',12,'Machining, Press shop'],['Emergency exits',12,'']]) await add({action:'course',name,months,departments})
  const trained=(course,days,trainer,...who)=>add({action:'certificate',course:'TRN-000'+course,date:shift(today,-days),trainer,people:who.map(n=>'EMP-000'+n)})
  await trained(1,300,'Maya Chen',1,2,3,4,5)
  await trained(2,500,'Plains Lift Training',3,6)
  await trained(3,350,'Maya Chen',1,2)
  await trained(3,400,'Maya Chen',5)
  await trained(4,90,'County fire department',1,2,3,4,5,6)
  for(const [name,maker,place,signal,amount,hazards,sheet] of [
    ['Water-based coolant','Kaw Valley Lubes','Machining, mill 4','warning','200 L','Causes skin irritation.','Binder 1, tab 1'],
    ['Paint thinner','Bluestem Coatings','Flammables cabinet','danger','25 L','Highly flammable liquid and vapor.','Binder 1, tab 2'],
    ['Citrus degreaser','Kaw Valley Lubes','Loading dock','warning','20 L','Flammable liquid. Causes skin irritation.','']
  ]) await add({action:'chemical',name,maker,place,signal,amount,hazards,sheet})

  const incident=(title,area,owner,priority,days,due,description,ref)=>add({action:'create',kind:'Incident',title,area,owner,priority,
    occurred:shift(today,-days),due:shift(today,due),description,ref,repeat:0})
  await incident('Cut hand on a tube end','Press shop','Maya Chen','Medium',40,-30,'Tubes reached the press before their ends were deburred.','PR-01') // CS-0009
  await add({action:'case',id:'CS-0009',hurt:'yes',type:'injury',person:'EMP-0005',date:shift(today,-40),time:'10:20',work_related:'yes',new_case:'yes',
    outcome:'medical',log_text:'Cut, left palm, from steel tube end',cause:'No gloves at the station and no deburring step.'})
  await add({action:'create',kind:'Action',source:'CS-0009',title:'Keep cut-resistant gloves at the press',area:'Press shop',owner:'Maya Chen',priority:'High',
    occurred:shift(today,-39),due:shift(today,-32),description:'Fit a glove rack and add deburring to the work order.',repeat:0}) // CS-0010
  await add({action:'close',id:'CS-0010',note:'Glove rack fitted. Photo filed with PR-01.'})
  await add({action:'close',id:'CS-0009',note:'Deburring step added to the work order.'})
  await incident('Hand caught in the tube bender','Machining','Jordan Bell','High',1,3,'The bender is locked out until the guard is reviewed.','WO-1040') // CS-0011
  await add({action:'case',id:'CS-0011',hurt:'yes',type:'injury',person:'EMP-0001',date:shift(today,-1),time:'18:15',work_related:'yes',new_case:'yes',
    outcome:'away',days_away:1,log_text:'Crushed fingers, right hand, in tube bender'})
  const learned=localTime(new Date(Date.now()-3*3600000)), happened=shift(today,-1)+'T19:20'
  await add({action:'severe',id:'CS-0011',severe:'hospital',happened,learned:learned>happened?learned:happened})
  await add({action:'create',kind:'Action',source:'CS-0011',title:'Review the bender guard and jam procedure',area:'Machining',owner:'Jordan Bell',priority:'High',
    occurred:today,due:shift(today,2),description:'Keep the bender locked out until this is done.',repeat:0}) // CS-0012
  await add({action:'year',year:today.slice(0,4),employees:6,hours:11800})
}
