import test from 'node:test'
import assert from 'node:assert/strict'
import { productionLots, syncRegisteredLots, availableProductionLot, linkablePlants, linkProductionPlant, createProductionPlant, unlinkProductionPlant, updateProductionPlans, reconcileProductionTasks } from '../src/production.js'
import { buildCalendarNotifications, completeCalendarTask, suggestRescheduling, applyRescheduling } from '../src/calendar.js'
import { reconcileCultivationTasks, taskKind } from '../src/cultivation.js'
const today='2026-12-29'
const plan={id:100,cropName:'Coentro',intervalDays:15,harvestDays:40,harvestAnchor:'sowing',startDate:'2026-12-20',registeredLots:[],lotsAhead:8,active:true}
const plant={id:200,name:'Coentro',plantedAt:today,plantingMode:'direct',propagationMethod:'seed',phase:'seed',status:'Ativo',harvestDays:'40',harvestDaysSource:'manual',harvestAnchor:'sowing'}
const state=(plants=[],tasks=[],productionPlans=[plan],care=[])=>({plants,tasks,productionPlans,care})
const reconcile=s=>({...s,tasks:reconcileProductionTasks({...s,tasks:reconcileCultivationTasks(s,[],today)})})
const reminders=s=>s.tasks.filter(t=>t.productionPlanTask&&!t.done)
test('planned lots generate calendar notices without creating fictitious plants or harvests',()=>{
 const s=reconcile(state())
 assert.equal(s.plants.length,0)
 assert.equal(reminders(s).length,8)
 assert.equal(reminders(s).find(t=>t.productionLotIndex===1).date,'2027-01-04')
 assert.equal(reconcile(s).tasks,s.tasks)
 assert.equal(completeCalendarTask(s,reminders(s)[0].id,today),s)
 assert.match(buildCalendarNotifications(s,'08:00',new Date(today+'T07:00:00'))[0].body,/Registrar plantio/)
})
test('creating a real lot preserves actual date and stage, completes planting reminder, recalculates harvest',()=>{
 const s=reconcile(state())
 const created=createProductionPlant(s,plan.id,0,plant,today)
 assert.equal(created.plants[0].plantedAt,today)
 assert.equal(created.plants[0].productionPlanId,100)
 assert.deepEqual(created.productionPlans[0].registeredLots,[0])
 assert.equal(createProductionPlant(created,plan.id,0,{...plant,id:201},today),created)
 const updated=reconcile(created)
 assert.equal(reminders(updated).length,7)
 const history=updated.tasks.find(t=>t.productionPlanTask&&t.productionLotIndex===0)
 assert.equal(history.done,true)
 assert.equal(history.plantId,200)
 assert.equal(updated.tasks.find(t=>taskKind(t)==='harvest').date,'2027-02-07')
 assert.equal(productionLots(plan,updated.plants)[0].harvestDate,'2027-01-29')
})
test('future actual date, mismatched culture, paused plans and out-of-range indexes are rejected',()=>{
 const s=state()
 assert.equal(createProductionPlant(s,100,0,{...plant,plantedAt:'2027-01-01'},today),s)
 assert.equal(createProductionPlant(s,100,0,{...plant,name:'Alface'},today),s)
 assert.equal(createProductionPlant(s,100,8,plant,today),s)
 const paused=state([],[],[{...plan,active:false}])
 assert.equal(createProductionPlant(paused,100,0,plant,today),paused)
})
test('linking existing plant does not replace its care, dates, phase or forecast settings',()=>{
 const existing={...plant,name:'  COENTRO ',phase:'growth',harvestDays:'55'}
 const other={...plant,id:201,name:'Alface'}
 const s=state([existing,other],[],[plan],[{id:300,plantId:200,type:'Colheita',date:today,quantity:4,unit:'maços'}])
 assert.deepEqual(linkablePlants(s,plan,today),[existing])
 const out=linkProductionPlant(s,100,1,200,today)
 assert.equal(out.plants[0].phase,'growth')
 assert.equal(out.plants[0].harvestDays,'55')
 assert.equal(out.care,s.care)
 assert.equal(linkProductionPlant(out,100,2,200,today),out)
 assert.equal(linkProductionPlant(out,100,1,201,today),out)
})
test('legacy registered indexes without plants are reopened; existing links are recovered',()=>{
 const legacy={...plan,registeredLots:[0,5]}
 const s=state([{...plant,productionPlanId:100,productionLotIndex:2}],[],[legacy])
 const fixed=syncRegisteredLots(s)
 assert.deepEqual(fixed.productionPlans[0].registeredLots,[2])
 assert.ok(availableProductionLot(fixed,100,0))
 assert.equal(availableProductionLot(fixed,100,2),null)
})
test('unlinking or deleting a plant reopens the lot without corrupting the other plants',()=>{
 let s=reconcile(createProductionPlant(reconcile(state()),100,0,plant,today))
 s={...s,care:[{id:10,plantId:200,type:'Rega',date:today}]}
 const detached=unlinkProductionPlant(s,200)
 assert.equal(detached.plants[0].productionPlanId,undefined)
 assert.equal(detached.care,s.care)
 assert.deepEqual(detached.productionPlans[0].registeredLots,[])
 assert.equal(reminders(reconcile(detached)).length,8)
 const deleted=syncRegisteredLots({...s,plants:[],tasks:s.tasks.filter(t=>t.plantId!==200),care:[]})
 assert.deepEqual(deleted.productionPlans[0].registeredLots,[])
 assert.equal(reminders(reconcile(deleted)).length,8)
})
test('paused plan stops notifications, preserves rescheduled dates and restores pending reminders on resume',()=>{
 const s=reconcile(state())
 const first=reminders(s).find(t=>t.productionLotIndex===0)
 const changed=applyRescheduling(s,suggestRescheduling(s,[first.id],today).map(t=>({...t,date:'2027-01-02'})),today)
 const paused=reconcile(updateProductionPlans(changed,[{...plan,active:false}]))
 assert.ok(reminders(paused).every(t=>t.planPaused))
 assert.equal(buildCalendarNotifications(paused,'08:00',new Date(today+'T07:00:00')).length,0)
 assert.deepEqual(suggestRescheduling(paused,[first.id],today),[])
 const resumed=reconcile(updateProductionPlans(paused,[plan]))
 assert.equal(reminders(resumed).find(t=>t.id===first.id).date,'2027-01-02')
 assert.equal(buildCalendarNotifications(resumed,'08:00',new Date(today+'T07:00:00'))[0].extra.date,'2027-01-02')
})
test('deleting the plan removes future reminders but keeps real plants and care',()=>{
 let s=reconcile(createProductionPlant(reconcile(state()),100,0,plant,today))
 s={...s,care:[{id:10,plantId:200,type:'Rega',date:today}]}
 const deleted=reconcile(updateProductionPlans(s,[]))
 assert.equal(deleted.productionPlans.length,0)
 assert.equal(deleted.plants[0].productionPlanId,undefined)
 assert.equal(deleted.care,s.care)
 assert.equal(reminders(deleted).length,0)
 assert.ok(deleted.tasks.some(t=>taskKind(t)==='harvest'))
})
test('continuous plan expands when all eight lots are registered',()=>{
 const plants=Array.from({length:8},(_,i)=>({...plant,id:200+i,productionPlanId:100,productionLotIndex:i}))
 const s=reconcile(state(plants))
 assert.equal(productionLots(plan,plants).length,16)
 assert.equal(reminders(s).length,8)
 assert.equal(Math.min(...reminders(s).map(t=>t.productionLotIndex)),8)
})
test('dispensing a planting reminder does not register or duplicate the lot',()=>{
 const s=reconcile(state())
 const first=reminders(s).find(t=>t.productionLotIndex===0)
 const skipped=reconcile({...s,tasks:s.tasks.map(t=>t.id===first.id?{...t,done:true,dismissed:true}:t)})
 assert.equal(reminders(skipped).length,7)
 assert.ok(availableProductionLot(skipped,100,0))
 assert.equal(skipped.plants.length,0)
 assert.equal(reconcile(skipped).tasks,skipped.tasks)
})
test('automatic expansion is persisted and does not disappear if a previous lot is unlinked',()=>{
 const plants=Array.from({length:8},(_,i)=>({...plant,id:200+i,productionPlanId:100,productionLotIndex:i}))
 const s=syncRegisteredLots(state(plants))
 assert.equal(s.productionPlans[0].lotsAhead,16)
 const detached=unlinkProductionPlant(s,200)
 assert.equal(productionLots(detached.productionPlans[0],detached.plants).length,16)
})
