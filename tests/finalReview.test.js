import test from 'node:test'
import assert from 'node:assert/strict'
import {detachMissingFinancialLinks,financialPlantLabel,financialRecordPatch} from '../src/finance.js'
import {readBackupData} from '../src/backup.js'
import {reconcileCultivationTasks,applyCareRecord,findGuide} from '../src/cultivation.js'
import {reconcileProductionTasks,linkProductionPlant} from '../src/production.js'
import {loadPlanilhaCultivos} from '../src/data/planilhaCultivos.js'
const base={plants:[{id:8,name:'Tomate'}],expenses:[{id:1,plantId:8,amount:25},{id:2,plantId:null,amount:7}],revenues:[{id:3,plantId:'8',amount:50}],care:[],tasks:[],diary:[],productionPlans:[]}
test('financial history and totals survive planting removal',()=>{
 const data=detachMissingFinancialLinks({...base,plants:[]},base.plants)
 assert.equal(data.expenses[0].plantId,null)
 assert.equal(data.revenues[0].plantId,null)
 assert.equal(data.expenses.reduce((s,x)=>s+x.amount,0),32)
 assert.equal(data.revenues[0].amount,50)
 assert.equal(financialPlantLabel(data.revenues[0],[]),'Tomate (plantio excluído)')
 assert.strictEqual(detachMissingFinancialLinks(data),data)
 assert.strictEqual(detachMissingFinancialLinks(base),base)
 assert.equal(financialPlantLabel(detachMissingFinancialLinks({...base,plants:[]}).expenses[0],[]),'Plantio excluído')
})
test('financial edits reject invalid amounts and clear old label on reassignment',()=>{
 for(const amount of ['0','-5','Infinity','NaN','abc',''])assert.equal(financialRecordPatch({amount},1),null)
 assert.deepEqual(financialRecordPatch({amount:'12,50',plantId:'8',formerPlantName:'Tomate'},1),{amount:12.5,plantId:8,id:1})
 assert.equal(financialRecordPatch({amount:'12',plantId:'',formerPlantName:'Tomate'},1).formerPlantName,'Tomate')
})
test('backups preserve legacy and current data and reject corrupted arrays before replacement',()=>{
 assert.deepEqual(readBackupData({app:'Meu Plantio',data:base}),base)
 assert.deepEqual(readBackupData({app:'Meu Plantio',data:{plants:[]}}).productionPlans,[])
 for(const plants of [[null],[{}],[1],[{id:1},{id:'1'}]])assert.throws(()=>readBackupData({app:'Meu Plantio',data:{plants}}))
 assert.throws(()=>readBackupData({app:'Meu Plantio',data:{plants:[],care:{}}}))
})
test('complete production path: link real crop, harvest and loss, backup roundtrip',async()=>{
 const today='2026-12-29',guides=await loadPlanilhaCultivos()
 const plan={id:1,cropName:'Coentro',startDate:today,intervalDays:15,harvestDays:35,harvestAnchor:'planting',active:true,lotsAhead:8,registeredLots:[]}
 const plant={id:2,name:'Coentro',plantedAt:today,plantingMode:'seedling',phase:'seedling',status:'Ativo',wateringDays:2}
 let data={...base,plants:[plant],expenses:[],revenues:[],productionPlans:[plan]}
 data={...data,tasks:reconcileProductionTasks(data)}
 assert.equal(data.tasks.length,8)
 data=linkProductionPlant(data,1,0,2,today)
 data={...data,tasks:reconcileProductionTasks({...data,tasks:reconcileCultivationTasks(data,guides,today)})}
 assert.equal(data.tasks.filter(t=>t.productionPlanTask&&t.done).length,1)
 assert.equal(data.tasks.some(t=>t.title.toLowerCase().includes('germinação')&&!t.done),false)
 data=applyCareRecord(data,{id:99,plantId:2,type:'Colheita',date:today,quantity:2,unit:'kg'})
 data=applyCareRecord(data,{id:100,plantId:2,type:'Perda',date:today,quantity:1,unit:'unidades',reason:'Pragas'})
 const restored=readBackupData(JSON.parse(JSON.stringify({app:'Meu Plantio',data})))
 assert.deepEqual(restored,data)
 assert.equal(restored.care.length,2)
 assert.equal(restored.plants[0].lastHarvest,today)
 assert.ok(findGuide(guides,plant))
})
