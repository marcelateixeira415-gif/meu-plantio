import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanAutomaticTasks, isAutomaticHarvest, nextRecordId, copyPlantForm, wateringIntervalText, daysText } from '../src/plantHelpers.js'

test('old automatic harvest duplicate is removed, preserving completed and manual tasks', () => {
  const old = {id:1, plantId:8, date:'2027-03-01', type:'Colheita', title:'Verificar previsão de colheita de Tomate', notes:'Previsão calculada com o prazo informado no cadastro do plantio. É uma estimativa;', done:true}
  const duplicate = {...old,id:2,generatedHarvest:true,done:false}
  const manual = {...old,id:3,notes:'Colher para venda',done:false}
  const future = {...duplicate,id:4,date:'2027-04-01'}
  const other = {...duplicate,id:5,plantId:9}
  const output = cleanAutomaticTasks([duplicate,old,manual,future,other])
  assert.deepEqual(output.map(x=>x.id),[1,3,4,5])
  assert.equal(output[0].generatedHarvest,true)
  assert.equal(isAutomaticHarvest(manual),false)
  assert.equal(cleanAutomaticTasks(output),output)
})
test('daily tasks deduplicate per date and respect care references', () => {
  const a={id:1,plantId:1,date:'2026-12-28',dailyWatering:true}
  const b={...a,id:2,done:true}
  const c={...a,id:3,date:'2026-12-29'}
  assert.deepEqual(cleanAutomaticTasks([b,a,c],[{taskId:1}]).map(x=>x.id),[1,3])
  assert.deepEqual(cleanAutomaticTasks([b,a,c],[{taskId:1},{taskId:2}]).map(x=>x.id),[2,1,3])
})
test('duplicate form copies settings but resets identity, dates, photo, and history', () => {
  const original={id:10,name:'Tomate',variety:'Cereja',location:'Canteiro',harvestDays:'90',wateringDays:'1',plantingMode:'direct',plantedAt:'2026-11-01',sowingDate:'2026-11-01',photo:'data:image',lastWatered:'2026-11-02',productionPlanId:123,productionLotIndex:2,status:'Finalizado'}
  const form=copyPlantForm(original,{name:'',plantedAt:'2026-12-28',sowingDate:'',photo:''})
  assert.equal(form.name,'Tomate')
  assert.equal(form.wateringDays,'1')
  assert.equal(form.plantedAt,'2026-12-28')
  assert.equal(form.sowingDate,'')
  assert.equal(form.photo,'')
  for (const key of ['id','lastWatered','status','productionPlanId','productionLotIndex']) assert.equal(key in form,false)
})
test('unique numeric IDs and singular Portuguese labels', () => {
  assert.equal(nextRecordId([{id:100},{id:'101'}],100),102)
  assert.equal(wateringIntervalText('1'),'Diariamente')
  assert.equal(wateringIntervalText('2'),'A cada 2 dias')
  assert.equal(daysText(1),'1 dia')
  assert.equal(daysText(15),'15 dias')
})

test('duplicate perennial keeps schedule settings but starts without production history', () => {
  const original = {name:'Café',plantingMode:'seedling',cycleType:'perennial',harvestDays:'2',harvestDaysSource:'manual',harvestDurationUnit:'years',recurringHarvestAmount:'12',recurringHarvestUnit:'months',alreadyProducing:true,previousHarvestDate:'2026-10-01',lastHarvest:'2026-11-01',phase:'betweenHarvests',phaseSince:'2026-11-01'}
  const empty = {alreadyProducing:false,previousHarvestDate:'',phase:'unknown',plantedAt:'2026-12-28',harvestDaysSource:'auto'}
  const form = copyPlantForm(original,empty,{perennial:true})
  assert.equal(form.harvestDays,'2')
  assert.equal(form.harvestDaysSource,'manual')
  assert.equal(form.harvestDurationUnit,'years')
  assert.equal(form.recurringHarvestAmount,'12')
  assert.equal(form.recurringHarvestUnit,'months')
  assert.equal(form.alreadyProducing,false)
  assert.equal(form.previousHarvestDate,'')
  assert.equal(form.phase,'unknown')
  assert.equal('lastHarvest' in form,false)
  assert.equal('phaseSince' in form,false)
  assert.equal(original.alreadyProducing,true)
})
test('duplicate does not carry uncertain legacy perennial estimates', () => {
  const form=copyPlantForm({name:'Manga',harvestDays:'90'},{harvestDays:'',harvestDaysSource:'auto'},{perennial:true})
  assert.equal(form.harvestDays,'')
  assert.equal(form.harvestDaysSource,'auto')
})
test('duplicate of a planned lot preserves the confirmed duration but removes generated lot labels', () => {
  const original={name:'Coentro',variety:'Lote 3',notes:'Lote 3 do planejamento de produção contínua.',harvestDays:'35',productionPlanId:1,productionLotIndex:2}
  const form=copyPlantForm(original,{variety:'',notes:''})
  assert.equal(form.harvestDays,'35')
  assert.equal(form.harvestDaysSource,'manual')
  assert.equal(form.variety,'')
  assert.equal(form.notes,'')
  assert.equal('productionPlanId' in form,false)
  assert.equal('productionLotIndex' in form,false)
  const edited=copyPlantForm({...original,variety:'Verdão',notes:'Canteiro 2'}, {})
  assert.equal(edited.variety,'Verdão')
  assert.equal(edited.notes,'Canteiro 2')
})

test('duplicate copies propagation settings without copying the original sowing date',()=>{
  const original={name:'Mandioca',propagationMethod:'maniva',plantingMode:'direct',plantedAt:'2026-02-01',sowingDate:'2026-02-01',phase:'growth'}
  const form=copyPlantForm(original,{propagationMethod:'unknown',plantedAt:'2026-12-29',sowingDate:'',phase:'unknown'})
  assert.equal(form.propagationMethod,'maniva')
  assert.equal(form.plantedAt,'2026-12-29')
  assert.equal(form.sowingDate,'')
  assert.equal(form.phase,'unknown')
})
