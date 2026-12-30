import test from 'node:test'
import assert from 'node:assert/strict'
import { cycleOf, findGuide, addDuration, guideDuration, harvestForecast, fullProductionForecast, nextHarvestForecast, latestHarvestDate, hasProduced, reconcileCultivationTasks, taskKind, applyCareRecord } from '../src/cultivation.js'
import { copyPlantForm } from '../src/plantHelpers.js'

const today='2026-12-28'
const coffeeGuide={name:'Café',group:'Outras culturas',harvest:'2–3 anos*',harvestAnchor:'Não confirmado / depende da espécie e cultivar'}
const p={id:10,name:'Café Conilon',plantingMode:'seedling',plantedAt:'2024-02-29',phase:'growth',status:'Ativo',cycleType:'auto',harvestDays:'2',harvestDurationUnit:'years',harvestDaysSource:'manual',recurringHarvestAmount:'12',recurringHarvestUnit:'months'}
const data=(plant,tasks=[],care=[])=>({plants:[plant],tasks,care,diary:[],expenses:[],revenues:[],productionPlans:[]})
const harvests=tasks=>tasks.filter(t=>taskKind(t)==='harvest')

test('cycle suggestions are editable; unknown and mixed crops do not get a guessed classification',()=>{
  assert.equal(cycleOf(p,coffeeGuide),'perennial')
  assert.equal(findGuide([coffeeGuide],p),coffeeGuide)
  assert.equal(cycleOf({name:'Coentro'}),'cycle')
  assert.equal(cycleOf({name:'Outro cultivo'}),'unknown')
  assert.equal(cycleOf({...p,cycleType:'cycle'},coffeeGuide),'cycle')
  assert.equal(cycleOf({...p,cycleType:'unknown'},coffeeGuide),'unknown')
})

test('calendar durations clamp month-end and leap dates; reject ambiguous or invalid durations',()=>{
  assert.equal(addDuration('2024-02-29',2,'years'),'2026-02-28')
  assert.equal(addDuration('2026-01-31',1,'months'),'2026-02-28')
  assert.equal(addDuration('2026-12-28',1,'days'),'2026-12-29')
  assert.equal(addDuration(today,0,'years'),null)
  assert.equal(addDuration(today,1.5,'months'),null)
  assert.deepEqual(guideDuration({harvest:'2–3 anos*'}),{amount:2,unit:'years'})
  assert.equal(guideDuration({harvest:'1,5–2 anos*'}),null)
})

test('coffee does not acquire invented 90-day forecast or unitless first harvest; manual years honored',()=>{
  const legacy={...p,harvestDays:'90',harvestDurationUnit:undefined,harvestDaysSource:undefined}
  assert.equal(harvestForecast(legacy,coffeeGuide),null)
  assert.equal(harvestForecast(p,coffeeGuide),'2026-02-28')
  const old={id:100,plantId:10,type:'Colheita',generatedHarvest:true,date:'2024-05-29',done:false}
  assert.equal(harvests(reconcileCultivationTasks(data(legacy,[old]),[coffeeGuide],today)).length,0)
  const guide={name:'Abacaxi',harvest:'15–24 meses após plantio',harvestAnchor:'Plantio da muda'}
  assert.equal(harvestForecast({...p,name:'Abacaxi',harvestDays:'',harvestDaysSource:'auto'},guide),'2025-05-29')
  assert.equal(harvestForecast({...p,name:'Coco',harvestDays:'',harvestDaysSource:'auto'},{harvest:'6–8 meses',harvestAnchor:'Emissão da inflorescência'}),null)
})

test('perennial first and following harvest tasks switch after real harvest with no duplicates',()=>{
  let state=data(p)
  state.tasks=reconcileCultivationTasks(state,[coffeeGuide],today)
  assert.equal(harvests(state.tasks).length,1)
  assert.equal(harvests(state.tasks)[0].harvestStage,'first')
  state=applyCareRecord(state,{id:301,plantId:10,type:'Colheita',date:'2026-10-20',quantity:5,unit:'kg'})
  state.tasks=reconcileCultivationTasks(state,[coffeeGuide],today)
  assert.equal(state.plants[0].status,'Ativo')
  assert.equal(harvests(state.tasks).length,0)
  assert.equal(nextHarvestForecast(state.plants[0],coffeeGuide),'2027-10-20')
  state.tasks=reconcileCultivationTasks(state,[coffeeGuide],'2027-05-01')
  assert.equal(harvests(state.tasks)[0].date,'2027-10-20')
  assert.equal(harvests(state.tasks)[0].harvestStage,'next')
  assert.equal(reconcileCultivationTasks(state,[coffeeGuide],'2027-05-01'),state.tasks)
  state=applyCareRecord(state,{id:302,plantId:10,type:'Colheita',date:'2026-11-10',quantity:4,unit:'kg'})
  state.tasks=reconcileCultivationTasks(state,[coffeeGuide],today)
  assert.equal(harvests(state.tasks).length,0)
  assert.equal(nextHarvestForecast(state.plants[0],coffeeGuide),'2027-11-10')
  assert.equal(state.care.length,2)
})

test('existing productive perennial uses optional previous date without creating a fictional history',()=>{
  const mature={...p,alreadyProducing:true,previousHarvestDate:'2026-06-10',phase:'betweenHarvests'}
  assert.equal(hasProduced(mature,coffeeGuide),true)
  assert.equal(latestHarvestDate(mature,coffeeGuide),'2026-06-10')
  assert.equal(nextHarvestForecast(mature,coffeeGuide),'2027-06-10')
  const state=data(mature)
  const tasks=reconcileCultivationTasks(state,[coffeeGuide],today)
  assert.deepEqual(harvests(tasks).map(t=>t.harvestStage),['next'])
  assert.equal(state.care.length,0)
  assert.equal(harvests(reconcileCultivationTasks(data({...mature,previousHarvestDate:''}),[coffeeGuide],today)).length,0)
  assert.equal(harvests(reconcileCultivationTasks(data({...mature,recurringHarvestAmount:''}),[coffeeGuide],today)).length,0)
})

test('completed next task is retained, next cycle generates a separate task, finished plant stops automatic reminders',()=>{
  const productive={...p,lastHarvest:'2026-05-01'}
  const old={id:35,plantId:10,type:'Colheita',generatedHarvest:true,harvestStage:'next',harvestAnchorDate:'2026-05-01',date:'2027-05-01',done:true}
  const manual={id:36,plantId:10,type:'Colheita',date:'2027-05-02',title:'Colheita manual',done:false}
  const tasks=reconcileCultivationTasks(data(productive,[old,manual]),[coffeeGuide],today)
  assert.equal(harvests(tasks).length,1)
  const revised=reconcileCultivationTasks(data({...productive,lastHarvest:'2026-06-01'},tasks),[coffeeGuide],today)
  assert.equal(harvests(revised).length,2)
  assert.equal(harvests(revised).find(t=>!t.done).date,'2027-06-01')
  const ended=reconcileCultivationTasks(data({...productive,status:'Finalizado'},revised),[coffeeGuide],today)
  assert.deepEqual(ended.map(t=>t.id),[35,36])
})

test('duplicate copies cycle and interval settings but not production history',()=>{
  const original={...p,alreadyProducing:true,previousHarvestDate:'2025-01-01',lastHarvest:'2026-01-01'}
  const copy=copyPlantForm(original,{alreadyProducing:false,previousHarvestDate:''})
  assert.equal(copy.recurringHarvestAmount,'12')
  assert.equal(copy.harvestDurationUnit,'years')
  assert.equal(copy.alreadyProducing,false)
  assert.equal(copy.previousHarvestDate,'')
  assert.equal(copy.lastHarvest,undefined)
})

test('full production estimate is separate from first and subsequent harvest dates',()=>{
  const mature={...p,fullProductionAmount:'4',fullProductionUnit:'years'}
  assert.equal(harvestForecast(mature,coffeeGuide),'2026-02-28')
  assert.equal(fullProductionForecast(mature,coffeeGuide),'2028-02-29')
  const productive={...mature,lastHarvest:'2026-10-20'}
  assert.equal(fullProductionForecast(productive,coffeeGuide),'2028-02-29')
  assert.equal(nextHarvestForecast(productive,coffeeGuide),'2027-10-20')
  assert.equal(harvests(reconcileCultivationTasks(data(mature),[coffeeGuide],today)).length,1)
})
test('full production is optional, not inferred from the library or invalid duration',()=>{
  assert.equal(fullProductionForecast(p,coffeeGuide),null)
  assert.equal(fullProductionForecast({...p,fullProductionAmount:'1',fullProductionUnit:'years'},coffeeGuide),null)
  assert.equal(fullProductionForecast({...p,fullProductionAmount:'0',fullProductionUnit:'years'},coffeeGuide),null)
  assert.equal(fullProductionForecast({...p,fullProductionAmount:'4',fullProductionUnit:'years',plantedAt:''},coffeeGuide),null)
  assert.equal(fullProductionForecast({...p,fullProductionAmount:'4',cycleType:'cycle'},coffeeGuide),null)
  assert.equal(fullProductionForecast({...p,fullProductionAmount:'4',status:'Finalizado'},coffeeGuide),null)
  assert.equal(fullProductionForecast({...p,fullProductionAmount:'24',fullProductionUnit:'months'},coffeeGuide),'2026-02-28')
})
test('a known full production estimate does not require inventing a first harvest date',()=>{
  const plant={...p,harvestDays:'',harvestDaysSource:'auto',fullProductionAmount:'4',fullProductionUnit:'years'}
  assert.equal(harvestForecast(plant,coffeeGuide),null)
  assert.equal(fullProductionForecast(plant,coffeeGuide),'2028-02-29')
})
test('duplicating a perennial keeps full production settings and recalculates from the new date',()=>{
  const form=copyPlantForm({...p,fullProductionAmount:'4',fullProductionUnit:'years',lastHarvest:'2026-10-20'},{plantedAt:'2026-12-29',alreadyProducing:false})
  assert.equal(form.fullProductionAmount,'4')
  assert.equal(fullProductionForecast(form,coffeeGuide),'2030-12-29')
  assert.equal(form.lastHarvest,undefined)
})

test('first and full production can count from different known dates but wait for missing dates',()=>{
  const plant={...p,sowingDate:'2023-10-10',harvestAnchor:'transplant',fullProductionAmount:'4',fullProductionUnit:'years',fullProductionAnchor:'sowing'}
  assert.equal(harvestForecast(plant,coffeeGuide),'2026-02-28')
  assert.equal(fullProductionForecast(plant,coffeeGuide),'2027-10-10')
  assert.equal(fullProductionForecast({...plant,sowingDate:''},coffeeGuide),null)
  assert.equal(fullProductionForecast({...plant,fullProductionAnchor:''},coffeeGuide),null)
  assert.equal(fullProductionForecast({...plant,fullProductionAmount:'2'},coffeeGuide),null)
  const duplicated=copyPlantForm(plant,{plantedAt:'2026-12-29',sowingDate:''})
  assert.equal(duplicated.harvestAnchor,'transplant')
  assert.equal(duplicated.fullProductionAnchor,'sowing')
  assert.equal(fullProductionForecast(duplicated,coffeeGuide),null)
})

test('long cycle review is scheduled while distant harvest stays in details',()=>{
 const plant={...p,plantedAt:today,reviewMonths:6}
 const state=data(plant)
 state.tasks=reconcileCultivationTasks(state,[coffeeGuide],today)
 assert.equal(harvests(state.tasks).length,0)
 assert.equal(harvestForecast(plant,coffeeGuide),'2028-12-28')
 assert.equal(state.tasks.find(t=>taskKind(t)==='review').date,'2027-06-28')
 assert.equal(reconcileCultivationTasks(state,[coffeeGuide],today),state.tasks)
})
