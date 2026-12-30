import test from 'node:test'
import assert from 'node:assert/strict'
import {populationSummary,reconcilePopulation} from '../src/population.js'
const plant={id:1,initialQuantity:20,populationUnit:'mudas',status:'Ativo',phase:'growth'}
const death={plantId:1,type:'Morte de plantas',quantity:3}
const replacement={plantId:1,type:'Reposição de mudas',quantity:2}
test('population counts deaths and replacements separately from harvest losses',()=>{
 const p=populationSummary(plant,[death,replacement,{plantId:1,type:'Perda',quantity:50},{...death,plantId:2}])
 assert.equal(p.alive,19)
 assert.equal(p.deaths,3)
 assert.equal(p.replacements,2)
 assert.ok(Math.abs(p.rate-100*19/22)<0.00001)
})
test('unknown seed germination does not imply living population',()=>{
 assert.equal(populationSummary({...plant,populationUnit:'sementes'},[]).alive,null)
 assert.equal(populationSummary({...plant,populationUnit:'sementes',germinatedQuantity:12},[]).alive,12)
})
test('total loss preserves completed tasks and history; replacement reactivates',()=>{
 const care=[{...death,quantity:20}]
 const state={plants:[plant],care,tasks:[{plantId:1,done:true},{plantId:1,done:false},{plantId:2,done:false}],expenses:[{id:1}]}
 const lost=reconcilePopulation(state)
 assert.equal(lost.plants[0].status,'Finalizado')
 assert.equal(lost.plants[0].populationLost,true)
 assert.equal(lost.tasks.length,2)
 assert.equal(lost.care,care)
 assert.equal(lost.expenses,state.expenses)
 const restored=reconcilePopulation({...lost,care:[...care,replacement]})
 assert.equal(restored.plants[0].status,'Ativo')
 assert.equal(populationSummary(restored.plants[0],restored.care).alive,2)
})
