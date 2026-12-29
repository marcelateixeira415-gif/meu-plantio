import test from 'node:test'
import assert from 'node:assert/strict'
import { reconcileCultivationTasks, phaseOf, propagationOf, defaultPhase, germinationForecast, taskKind, harvestForecast, resolveHarvestAnchorDate, harvestForecastAnchor, totalsByUnit, applyCareRecord, deleteCareRecord, recordDescription } from '../src/cultivation.js'

const today='2026-12-28'
const guide={name:'Tomate',germination:'6–8',harvest:'75–120 dias',harvestAnchor:'Não confirmado'}
const plant={id:10,name:'Tomate',plantingMode:'seedling',plantedAt:today,sowingDate:'2026-11-25',status:'Ativo',harvestDays:'80',harvestDaysSource:'manual'}
const data=(p,tasks=[],care=[])=>({plants:[p],tasks,care,diary:[],expenses:[],revenues:[],productionPlans:[]})
const oldGerm={id:1,plantId:10,type:'Observação',title:'Verificar germinação de Tomate',notes:'Referência da biblioteca: 6–8.',date:'2026-12-01',done:false}
const oldTransplant={id:2,plantId:10,type:'Observação',title:'Verificar se a muda está pronta para transplantio: Tomate',notes:'Referência da biblioteca: 30 dias.',date:today,done:false}

test('legacy transplanted seedling has no obsolete pending germination or transplant tasks; preserve manual and completed',()=>{
  const manual={...oldGerm,id:3,notes:'Minha tarefa pessoal'}
  const completed={...oldGerm,id:4,done:true}
  const tasks=reconcileCultivationTasks(data(plant,[oldGerm,oldTransplant,manual,completed]),[guide],today)
  assert.equal(tasks.some(t=>t.id===1||t.id===2),false)
  assert.equal(tasks.some(t=>t.id===3),true)
  assert.equal(tasks.some(t=>t.id===4),true)
  assert.equal(tasks.filter(t=>taskKind(t)==='harvest').length,1)
})

test('direct seed creates germination once, and progressing to seedling removes it',()=>{
  const p={...plant,plantingMode:'direct',phase:'seed',sowingDate:''}
  const before=data(p)
  const tasks=reconcileCultivationTasks(before,[guide],today)
  assert.equal(tasks.find(t=>taskKind(t)==='germination').date,'2027-01-03')
  assert.equal(reconcileCultivationTasks(data(p,tasks),[guide],today),tasks)
  const later=reconcileCultivationTasks(data({...p,phase:'seedling'},tasks),[guide],today)
  assert.equal(later.some(t=>taskKind(t)==='germination'),false)
  assert.equal(later.some(t=>taskKind(t)==='transplant'),false)
})

test('nursery seedlings receive a single readiness check, unlike transplanted seedlings',()=>{
  const p={...plant,plantingMode:'nursery',phase:'seedling',phaseSince:today}
  const tasks=reconcileCultivationTasks(data(p,[oldGerm]),[guide],today)
  assert.equal(tasks.filter(t=>taskKind(t)==='transplant').length,1)
  assert.equal(tasks.some(t=>taskKind(t)==='germination'),false)
  const transplanted=reconcileCultivationTasks(data({...p,plantingMode:'seedling'},tasks),[guide],today)
  assert.equal(transplanted.some(t=>taskKind(t)==='transplant'),false)
})

test('finished plants retain manual and completed tasks but drop pending automatic ones',()=>{
  const completed={...oldGerm,id:8,done:true}
  const manual={...oldGerm,id:9,notes:'Minha tarefa'}
  const tasks=reconcileCultivationTasks(data({...plant,status:'Finalizado'},[oldGerm,completed,manual]),[guide],today)
  assert.deepEqual(tasks.map(t=>t.id),[8,9])
})

test('harvest forecast uses only a confirmed day anchor or explicit estimate, not years as days',()=>{
  const coffee={...plant,name:'Café',harvestDays:'90',harvestDaysSource:undefined}
  const coffeeGuide={name:'Café',harvest:'2–3 anos*',harvestAnchor:'Não confirmado'}
  assert.equal(harvestForecast(coffee,coffeeGuide),null)
  assert.equal(harvestForecast({...coffee,harvestDays:'800',harvestDaysSource:'manual'},coffeeGuide),'2029-03-07')
  const lettuce={...plant,name:'Alface',harvestDays:'',harvestDaysSource:'auto'}
  assert.equal(harvestForecast(lettuce,{harvest:'50–70 dias da semeadura',harvestAnchor:'Semeadura'}),'2027-01-14')
  assert.equal(harvestForecast({...plant,harvestDays:'',harvestDaysSource:'auto'},guide),null)
})

test('editing the estimate removes stale pending tasks but never manual or completed tasks',()=>{
  const p={...plant,harvestDays:'20'}
  const original=reconcileCultivationTasks(data(p),[guide],today)
  const manual={id:300,plantId:10,type:'Colheita',title:'Colher para venda',date:today,done:false}
  const revised=reconcileCultivationTasks(data({...p,harvestDays:'30'},[...original,manual]),[guide],today)
  assert.equal(revised.find(t=>taskKind(t)==='harvest').date,'2027-01-27')
  assert.ok(revised.includes(manual))
  const cleared=reconcileCultivationTasks(data({...p,harvestDays:'',harvestDaysSource:'auto'},revised),[guide],today)
  assert.equal(cleared.some(t=>taskKind(t)==='harvest'),false)
})

test('harvest and loss records preserve quantities, distinct units, and original data; edit and delete update totals',()=>{
  const initial=data(plant)
  const h={id:101,plantId:10,type:'Colheita',quantity:2.5,unit:'kg',date:today,notes:'Primeira colheita'}
  const l={id:102,plantId:10,type:'Perda',quantity:3,unit:'pés',date:today,reason:'Pragas',notes:'Folhas danificadas'}
  let state=applyCareRecord(initial,h)
  assert.equal(phaseOf(state.plants[0]),'harvesting')
  assert.equal(state.plants[0].lastHarvest,today)
  state=applyCareRecord(state,l)
  assert.equal(state.care.length,2)
  assert.equal(state.plants[0].status,'Ativo')
  assert.match(recordDescription(l),/3 pés · Pragas/)
  state=applyCareRecord(state,{...h,quantity:4},101)
  assert.deepEqual(totalsByUnit(state.care.filter(c=>c.type==='Colheita')),[{unit:'kg',quantity:4}])
  assert.deepEqual(totalsByUnit(state.care.filter(c=>c.type==='Perda')),[{unit:'pés',quantity:3}])
  assert.deepEqual(totalsByUnit([h,{...h,quantity:2,unit:'maços'}]),[{unit:'kg',quantity:2.5},{unit:'maços',quantity:2}])
  state=deleteCareRecord(state,101)
  assert.equal(state.plants[0].lastHarvest,'')
  assert.deepEqual(state.care,[l])
  assert.deepEqual(initial.care,[])
})

test('actual harvest suppresses obsolete estimated harvest but leaves manually scheduled harvest',()=>{
  const before=data(plant)
  before.tasks=reconcileCultivationTasks(before,[guide],today)
  before.tasks.push({id:55,plantId:10,type:'Colheita',title:'Colher novamente',date:'2027-01-10',done:false})
  const after=applyCareRecord(before,{id:200,plantId:10,type:'Colheita',quantity:1,unit:'kg',date:today})
  const tasks=reconcileCultivationTasks(after,[guide],today)
  assert.equal(tasks.some(t=>taskKind(t)==='harvest'),false)
  assert.ok(tasks.some(t=>t.id===55))
})

test('manual forecast follows the selected event instead of the registered date',()=>{
  assert.equal(harvestForecast({...plant,harvestAnchor:'sowing'},guide),'2027-02-13')
  assert.equal(harvestForecast({...plant,harvestAnchor:'transplant'},guide),'2027-03-18')
  assert.equal(harvestForecast({...plant,harvestAnchor:'planting'},guide),'2027-03-18')
  assert.equal(harvestForecast({...plant,harvestAnchor:''},guide),null)
  assert.equal(harvestForecast({...plant,harvestAnchor:'sowing',sowingDate:''},guide),null)
  assert.equal(harvestForecast(plant,guide),'2027-03-18') // legacy
})
test('nursery and unknown dates never substitute the start of a seedling for transplant or sowing',()=>{
  const nursery={...plant,plantingMode:'nursery',sowingDate:''}
  assert.equal(resolveHarvestAnchorDate(nursery,'sowing'),null)
  assert.equal(resolveHarvestAnchorDate(nursery,'planting'),null)
  assert.equal(resolveHarvestAnchorDate(nursery,'transplant'),null)
  assert.equal(resolveHarvestAnchorDate({...nursery,sowingDate:'2026-11-01'},'sowing'),'2026-11-01')
  assert.equal(resolveHarvestAnchorDate({...nursery,plantingMode:'direct'},'sowing'),today)
  const reference={...guide,harvestAnchor:'Transplantio'}
  assert.equal(harvestForecast({...nursery,harvestDaysSource:'auto'},reference),null)
  assert.equal(harvestForecastAnchor({...nursery,harvestDaysSource:'auto'},reference),'transplant')
})
test('changing anchor replaces pending automatic harvest but preserves completed and manual history',()=>{
  const p={...plant,harvestAnchor:'transplant'}
  const tasks=reconcileCultivationTasks(data(p),[guide],today)
  const completed={id:9991,plantId:10,type:'Colheita',generatedHarvest:true,harvestStage:'first',date:'2026-10-01',done:true}
  const manual={id:9992,plantId:10,type:'Colheita',date:'2027-01-01',title:'Minha tarefa',done:false}
  const changed=reconcileCultivationTasks(data({...p,harvestAnchor:'sowing'},[...tasks,manual]),[guide],today)
  assert.equal(changed.find(t=>taskKind(t)==='harvest').date,'2027-02-13')
  assert.ok(changed.includes(manual))
  const missing=reconcileCultivationTasks(data({...p,harvestAnchor:'sowing',sowingDate:''},[...changed,completed]),[guide],today)
  assert.equal(missing.some(t=>taskKind(t)==='harvest'&&!t.done),false)
  assert.ok(missing.includes(completed))
  assert.ok(missing.includes(manual))
})
test('registered production lots can use sowing anchor and clearing input restores automatic reference',()=>{
  const lot={...plant,plantingMode:'direct',productionPlanId:23,harvestAnchor:'sowing'}
  assert.equal(harvestForecast(lot,guide),'2027-03-18')
  assert.equal(harvestForecast({...lot,harvestDays:'',harvestDaysSource:'auto'},{...guide,harvestAnchor:'Semeadura'}),'2027-03-13')
})

test('propagation is independent of planting mode and only confirmed seed origin permits germination',()=>{
  const direct={...plant,plantingMode:'direct',phase:'seed',propagationMethod:'seed'}
  assert.equal(germinationForecast(direct,guide),'2027-01-03')
  for(const method of ['unknown','seedling','cutting','graft','maniva','division','bulb','tuber','rhizome','layering','other']){
    const vegetative={...direct,propagationMethod:method}
    assert.equal(germinationForecast(vegetative,guide),null,method)
    assert.equal(resolveHarvestAnchorDate(vegetative,'sowing'),null,method)
    assert.notEqual(phaseOf(vegetative),'seed',method)
    assert.equal(resolveHarvestAnchorDate(vegetative,'planting'),today,method)
  }
  assert.equal(germinationForecast({...direct,plantingMode:'seedling'},guide),null)
  assert.equal(defaultPhase('nursery','seed'),'seed')
  assert.equal(defaultPhase('nursery','cutting'),'unknown')
  assert.equal(defaultPhase('seedling','graft'),'seedling')
})
test('legacy direct sowing is recognized; ambiguous nursery records are not assumed to be seeds',()=>{
  assert.equal(propagationOf({plantingMode:'direct'}),'seed')
  assert.equal(propagationOf({plantingMode:'nursery'}),'unknown')
  assert.equal(propagationOf({plantingMode:'nursery',sowingDate:'2026-11-25'}),'seed')
  assert.equal(propagationOf({plantingMode:'direct',propagationMethod:'unknown'}),'unknown')
  const nursery={...plant,plantingMode:'nursery',phase:'seed',propagationMethod:'seed'}
  assert.equal(germinationForecast({...nursery,sowingDate:''},guide),null)
  assert.equal(germinationForecast(nursery,guide),'2026-12-01')
})
test('changing propagation cancels incorrect pending germination and preserves historical and manual tasks',()=>{
  const p={...plant,plantingMode:'direct',phase:'seed',propagationMethod:'seed'}
  const tasks=reconcileCultivationTasks(data(p),[guide],today)
  assert.equal(tasks.filter(t=>taskKind(t)==='germination').length,1)
  const completed={...oldGerm,id:8881,done:true}
  const manual={...oldGerm,id:8882,notes:'Minha observação pessoal'}
  const linked={...oldGerm,id:8883}
  const changed=reconcileCultivationTasks(data({...p,propagationMethod:'graft'},[...tasks,completed,manual,linked],[{taskId:8883}]),[guide],today)
  assert.ok(changed.includes(completed))
  assert.ok(changed.includes(manual))
  assert.ok(changed.includes(linked))
  assert.equal(changed.some(t=>taskKind(t)==='germination'&&!t.done&&t.id!==8883),false)
})
test('updating a confirmed sowing date recalculates pending germination',()=>{
  const p={...plant,plantingMode:'nursery',phase:'seed',propagationMethod:'seed',sowingDate:'2026-12-20'}
  const tasks=reconcileCultivationTasks(data(p),[guide],today)
  assert.equal(tasks.find(t=>taskKind(t)==='germination').date,'2026-12-26')
  const changed=reconcileCultivationTasks(data({...p,sowingDate:'2026-12-24'},tasks),[guide],today)
  assert.deepEqual(changed.filter(t=>taskKind(t)==='germination').map(t=>t.date),['2026-12-30'])
  assert.equal(reconcileCultivationTasks(data({...p,sowingDate:'2026-12-24'},changed),[guide],today),changed)
})
