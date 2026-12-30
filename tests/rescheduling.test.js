import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestRescheduling, applyRescheduling, buildCalendarNotifications, completeCalendarTask } from '../src/calendar.js'
import { reconcileCultivationTasks, taskKind, applyCareRecord } from '../src/cultivation.js'

const today='2026-12-29'
const p={id:1,name:'Tomate',status:'Ativo',phase:'growth',plantedAt:'2026-12-20',wateringDays:'3',lastWatered:'2026-12-23'}
const state=(plants=[p],tasks=[],care=[])=>({plants,tasks,care})
const reconcile=(data,guides=[])=>({...data,tasks:reconcileCultivationTasks(data,guides,today)})
const move=(data,task,date)=>applyRescheduling(data,suggestRescheduling(data,[task.id],today).map(row=>({...row,date})),today)
const task=(data,kind)=>data.tasks.find(t=>taskKind(t)===kind&&!t.done)

test('suggestions prioritize overdue watering, skip completed or linked tasks, and leave input unchanged',()=>{
 const manual={id:10,title:'Poda',date:'2026-12-26',plantId:1}
 const finished={...manual,id:11,done:true}
 const linked={...manual,id:12}
 const inactive={...manual,id:13,plantId:2}
 const data=reconcile(state([p,{...p,id:2,status:'Finalizado'}],[manual,finished,linked,inactive],[{id:1,taskId:12}]))
 const watering=task(data,'watering')
 const draft=suggestRescheduling(data,[10,11,12,13,watering.id],today)
 assert.deepEqual(draft.map(x=>x.id),[watering.id,10])
 assert.ok(draft.every(x=>x.date===today))
 assert.equal(manual.date,'2026-12-26')
 assert.equal(watering.date,'2026-12-26')
})
test('confirmed watering reminder keeps its new date, generates no duplicate and updates native reminders',()=>{
 let data=reconcile(state())
 const original=task(data,'watering')
 data=move(data,original,'2027-01-02')
 const moved=task(data,'watering')
 assert.equal(moved.id,original.id)
 assert.equal(moved.scheduleBaseDate,'2026-12-26')
 assert.equal(moved.date,'2027-01-02')
 assert.equal(data.care.length,0)
 assert.equal(reconcile(data).tasks,data.tasks)
 const notifications=buildCalendarNotifications(data,'08:00',new Date(today+'T07:00:00'))
 assert.equal(notifications[0].extra.date,'2027-01-02')
 assert.equal(notifications[1].extra.date,'2027-01-05')
})
test('first check without watering history keeps the original base date across reconciliation',()=>{
 const data=reconcile(state([{...p,lastWatered:''}]))
 const watering=task(data,'watering')
 const changed=move(data,watering,'2026-12-31')
 assert.equal(reconcile(changed).tasks,changed.tasks)
 assert.equal(buildCalendarNotifications(changed,'08:00',new Date(today+'T07:00:00'))[0].extra.date,'2026-12-31')
})
test('real watering and a phase change still cancel obsolete reminders',()=>{
 const data=reconcile(state())
 const moved=move(data,task(data,'watering'),'2027-01-04')
 const actual=applyCareRecord(moved,{id:20,plantId:1,type:'Rega',date:today})
 assert.equal(task(reconcile(actual),'watering').date,'2027-01-01')
 assert.equal(task(reconcile({...moved,plants:[{...p,status:'Finalizado'}]}),'watering'),undefined)
})
test('harvest forecast keeps original anchor, and a new valid forecast replaces obsolete moved reminder',()=>{
 const plant={...p,plantingMode:'direct',propagationMethod:'seed',harvestDaysSource:'manual',harvestAnchor:'sowing',harvestDays:'30'}
 let data=reconcile(state([plant]))
 const first=task(data,'harvest')
 data=move(data,first,'2027-02-05')
 assert.equal(reconcile(data).tasks,data.tasks)
 assert.equal(task(data,'harvest').scheduleBaseDate,'2027-01-19')
 const revised=reconcile({...data,plants:[{...plant,harvestDays:'40'}]})
 assert.equal(task(revised,'harvest').date,'2027-01-29')
 assert.equal(revised.tasks.filter(t=>taskKind(t)==='harvest'&&!t.done).length,1)
})
test('repeated moves preserve the original date and all confirmations; completion preserves history',()=>{
 let data=reconcile(state())
 const original=task(data,'watering')
 data=move(data,original,'2026-12-30')
 data=move(data,task(data,'watering'),today)
 const moved=task(data,'watering')
 assert.deepEqual(moved.rescheduleHistory.map(x=>[x.from,x.to]),[['2026-12-26','2026-12-30'],['2026-12-30',today]])
 const done=completeCalendarTask(data,moved.id,today)
 assert.equal(done.care[0].date,today)
 assert.deepEqual(done.tasks.find(t=>t.id===moved.id).rescheduleHistory,moved.rescheduleHistory)
})
test('batch applies only checked tasks; invalid or stale selection is rejected atomically',()=>{
 const a={id:31,plantId:null,date:'2026-12-27',title:'Poda'}
 const b={...a,id:32,title:'Adubo'}
 const data=state([p],[a,b],[])
 const draft=suggestRescheduling(data,[31,32],today)
 const changed=applyRescheduling(data,draft.map(x=>({...x,selected:x.id===31})),today)
 assert.equal(changed.tasks[0].date,today)
 assert.equal(changed.tasks[1],b)
 assert.equal(changed.care,data.care)
 assert.equal(applyRescheduling(data,draft.map(x=>x.id===32?{...x,date:'2026-02-30'}:x),today),data)
 assert.equal(applyRescheduling(changed,draft,today),changed)
 assert.equal(applyRescheduling(data,draft.map(x=>({...x,selected:false})),today),data)
})
test('cannot move reminders before future planting or mutate completed task',()=>{
 const future={...p,plantedAt:'2027-01-10',lastWatered:''}
 const data=reconcile(state([future]))
 const water=task(data,'watering')
 assert.equal(move(data,water,'2027-01-02'),data)
 assert.equal(suggestRescheduling(data,[water.id],today)[0].min,'2027-01-10')
 assert.equal(suggestRescheduling({...data,tasks:data.tasks.map(t=>({...t,done:true}))},[water.id],today).length,0)
})
