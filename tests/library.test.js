import test from 'node:test'
import assert from 'node:assert/strict'
import {loadPlanilhaCultivos} from '../src/data/planilhaCultivos.js'
import {guideDuration,guideHarvestAnchor,harvestForecast,germinationForecast,reconcileCultivationTasks,taskKind,findGuide,cycleOf,addDuration} from '../src/cultivation.js'

const rows=await loadPlanilhaCultivos()
const today='2026-12-29'
const get=name=>rows.find(r=>r.name===name)
const data=(plant,tasks=[],care=[])=>({plants:[plant],tasks,care})
const planted=name=>({id:1,name,plantingMode:'direct',propagationMethod:'seed',phase:'seed',status:'Ativo',plantedAt:today,harvestDaysSource:'auto'})
test('all 150 unique crops retain their seven categories and explicit audit status',()=>{
 assert.equal(rows.length,150)
 assert.equal(new Set(rows.map(r=>r.name)).size,150)
 assert.equal(new Set(rows.map(r=>r.group)).size,7)
 for(const r of rows){
  assert.ok(r.name&&r.group&&r.plantingMethod&&r.harvest&&r.germination&&r.transplant)
  assert.ok(['revisada','referencia','geral','pendente'].includes(r.sourceStatus))
  assert.ok(r.reviewNote&&r.calendar)
  assert.doesNotMatch([r.notes,r.technicalNote,r.searchResult,r.confidence].join(' '),/nesta rodada|não localizei|valor original preservado/i)
  if(r.sourceStatus==='pendente')assert.equal(r.sources,'')
  for(const url of r.sources.split('\n').filter(Boolean))assert.match(url,/^https?:\/\//)
 }
})
test('every automatic harvest rule has a source, ordered explicit range, unit and usable anchor',()=>{
 for(const r of rows){
  const rule=r.calendar.harvest
  if(rule){
   assert.ok(r.sources)
   assert.ok(Number.isInteger(rule.min)&&rule.min>0&&Number.isInteger(rule.max)&&rule.max>=rule.min)
   assert.ok(['days','months','years'].includes(rule.unit))
   assert.ok(['sowing','transplant','planting'].includes(rule.anchor))
   assert.deepEqual(guideDuration(r),{amount:rule.min,unit:rule.unit})
   assert.equal(guideHarvestAnchor(r),rule.anchor)
  }else{
   assert.equal(guideDuration(r),null)
   assert.equal(guideHarvestAnchor(r),'')
   assert.equal(harvestForecast(planted(r.name),r),null)
  }
 }
})
test('no uncertain or starred germination data is scheduled; all confirmed checks require seed phase',()=>{
 for(const r of rows){
  if(!r.calendar.germination||r.germination.includes('*'))assert.equal(germinationForecast(planted(r.name),r),null)
  assert.equal(germinationForecast({...planted(r.name),plantingMode:'seedling',phase:'seedling'},r),null)
  assert.equal(germinationForecast({...planted(r.name),propagationMethod:'cutting'},r),null)
 }
})
test('coentro and tomato use verified sowing dates without confusing transplant and germination',()=>{
 const coentro=get('Coentro'),tomato=get('Tomate')
 assert.equal(harvestForecast(planted('Coentro'),coentro),'2027-01-28')
 assert.equal(germinationForecast(planted('Coentro'),coentro),'2027-01-01')
 const transplanted={...planted('Tomate'),plantingMode:'seedling',phase:'seedling',sowingDate:'2026-12-04'}
 assert.equal(harvestForecast(transplanted,tomato),'2027-03-04')
 assert.equal(germinationForecast(transplanted,tomato),null)
 assert.equal(harvestForecast({...transplanted,sowingDate:''},tomato),null)
})
test('months are not interpreted as days; known planting context supports vegetative planting',()=>{
 assert.equal(harvestForecast({...planted('Mamão'),plantingMode:'seedling',phase:'seedling'},get('Mamão')),'2027-08-29')
 assert.equal(harvestForecast({...planted('Abacaxi'),propagationMethod:'other',phase:'growth'},get('Abacaxi')),'2028-03-29')
 for(const name of ['Café','Coco','Banana','Caju','Mandioca','Milho','Gergelim-preto','Chicória'])assert.equal(harvestForecast(planted(name),get(name)),null)
 assert.equal(harvestForecast({...planted('Café'),harvestDaysSource:'manual',harvestDays:'2',harvestDurationUnit:'years',harvestAnchor:'planting'},get('Café')),'2028-12-29')
})
test('unconfirmed legacy estimate is not a new automatic deadline, completed and manual history survives',()=>{
 const g=get('Mandioca')
 const p={...planted('Mandioca'),harvestDaysSource:undefined,harvestDays:'90',propagationMethod:'maniva',phase:'growth'}
 const auto={id:2,plantId:1,title:'Verificar colheita',type:'Colheita',generatedHarvest:true,date:'2027-03-29',done:false}
 const completed={...auto,id:3,done:true,date:'2026-12-20'}
 const manual={id:4,plantId:1,title:'Minha previsão',type:'Colheita',date:'2027-03-29',done:false}
 assert.equal(harvestForecast(p,g),null)
 const tasks=reconcileCultivationTasks(data(p,[auto,completed,manual]),rows,today)
 assert.ok(!tasks.includes(auto))
 assert.ok(tasks.includes(completed)&&tasks.includes(manual))
 assert.equal(harvestForecast({...p,harvestDaysSource:'manual',harvestAnchor:'planting'},g),'2027-03-29')
})
test('all crop schedules reconcile without duplicate or invalid dates under seedling, direct and vegetative planting',()=>{
 for(const guide of rows) for(const scenario of [{plantingMode:'direct',propagationMethod:'seed',phase:'seed'},{plantingMode:'seedling',propagationMethod:'seed',phase:'seedling'},{plantingMode:'direct',propagationMethod:'cutting',phase:'growth'}]){
  const p={...planted(guide.name),...scenario}
  const s=data(p)
  const tasks=reconcileCultivationTasks(s,rows,today)
  assert.equal(reconcileCultivationTasks({...s,tasks},rows,today),tasks)
  assert.equal(tasks.filter(t=>taskKind(t)==='harvest').length,harvestForecast(p,guide)?1:0)
  assert.ok(tasks.every(t=>/^\d{4}-\d{2}-\d{2}$/.test(t.date)))
 }
})
test('find known crop aliases and reject impossible dates',()=>{
 assert.equal(findGuide(rows,{name:'Café Conilon'}),get('Café'))
 assert.equal(findGuide(rows,{name:'macaxeira'}),get('Mandioca'))
 assert.equal(findGuide(rows,{name:'couve de folha'}),get('Couve-de-folha'))
 assert.equal(cycleOf({name:'aipim'},get('Mandioca')),'cycle')
 assert.equal(addDuration('2026-02-30',10),null)
})
