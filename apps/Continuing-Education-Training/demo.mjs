import {shift,localDay} from './public/domain.js'

export function seed(store) {
  let version=0
  const add=(action,data)=>store.write({action,version:version++,...data})
  const day=n=>shift(localDay(),n)
  for (const [name,role,goal,company] of [
    ['Maya Chen','Receiving lead',16],['Eli Brooks','Technician',20],['Amara Lewis','Buyer',12],
    ['Jon Bell','Installer',8,'Prairie Mechanical'],['Sofia Reyes','Shift lead',16],
    ['Theo Grant','Assembler',12],['Nora Patel','Controller',20],['Cal Reed','Driver',8,'Flint Freight']
  ]) add('person',{name,role,goal,company})
  const courses=[['Dock orientation',365,2],['Equipment isolation',365,4],['Supplier quality',730,3],
    ['Contractor induction',180,2],['Shift handover',0,1.5],['Lift truck evaluation',365,3],
    ['Inventory controls',365,4],['Incident reporting',365,2]]
  for(const [name,days,hours] of courses) add('course',{name,days,hours})
  let assignment=0
  for(const [person,course,offset,completed] of [
    [1,6,-6,true],[4,4,-2],[2,2,0],[5,8,3,true],[8,1,7],[3,3,12],[6,2,24],
    [7,7,40],[1,5,48],[5,6,61],[1,1,-1,true],[2,5,-2,true],[3,7,-3,true],
    [6,8,-5,true],[7,5,-7,true],[8,4,-8,true],[5,5,-10,true],[4,8,-12,true]
  ]) {
    add('assign',{person,course,due:day(offset)})
    assignment++
    if(completed) add('record',{assignment,day:day(assignment<=4?offset-courses[course-1][1]:offset),
      hours:courses[course-1][2],outcome:'Passed',instructor:'Jordan Park',evidence:'DEMO-'+assignment})
  }
  for(const [role,course] of [['Receiving lead',6],['Technician',2],['Buyer',3]]) add('require',{role,course,days:14})
}
