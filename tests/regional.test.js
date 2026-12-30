import test from 'node:test'
import assert from 'node:assert/strict'
import {regions,growingLocation,normalizeGrowingLocation,regionalGuidance} from '../src/data/regionalGuidance.js'
import {loadPlanilhaCultivos} from '../src/data/planilhaCultivos.js'
test('all 27 UFs and five regions are distinct and correctly identified',()=>{
 const codes=regions.flatMap(r=>r.states.map(([uf])=>uf))
 assert.equal(codes.length,27);assert.equal(new Set(codes).size,27)
 assert.equal(new Set([...codes,...regions.map(r=>r.code)]).size,32)
 for(const r of regions){
  assert.equal(growingLocation(r.code).region,r.code)
  for(const [uf] of r.states)assert.equal(growingLocation(uf).region,r.code)
 }
 assert.equal(growingLocation('SE').state,'SE')
 assert.equal(growingLocation('SE-REG').state,null)
 for(const v of [null,undefined,'INVALID','__proto__',{},42])assert.equal(normalizeGrowingLocation(v),'')
})
test('Maranhão cassava is explicit, not applied to all Northeast states',()=>{
 assert.match(regionalGuidance('Mandioca','MA').recommendations[0].text,/dezembro e fevereiro/)
 assert.equal(regionalGuidance('Mandioca','NE').recommendations.length,0)
 assert.match(regionalGuidance('Macaxeira','PI').recommendations[0].text,/novembro a janeiro/)
 assert.match(regionalGuidance('Mandioca','BA').recommendations[0].text,/apenas para essas áreas/)
})
test('subregional lettuce guidance is only presented for relevant states with scope',()=>{
 for(const uf of ['BA','PE'])assert.match(regionalGuidance('Alface',uf).recommendations[0].scope,/Submédio/)
 for(const uf of ['MA','SP','NE'])assert.equal(regionalGuidance('Alface',uf).recommendations.length,0)
})
test('maize examples vary by region and do not assign a universal season',()=>{
 assert.match(regionalGuidance('Milho','PR').recommendations[0].text,/Agosto a setembro/)
 assert.match(regionalGuidance('Milho','GO').recommendations[0].text,/Outubro a novembro/)
 assert.match(regionalGuidance('Milho','MA').recommendations[0].text,/janela municipal/)
})
test('every library crop accepts a region without inventing local guidance',async()=>{
 const crops=await loadPlanilhaCultivos()
 for(const crop of crops)for(const r of regions){
  const result=regionalGuidance(crop.name,r.code)
  assert.equal(result.location.code,r.code)
  for(const ref of result.recommendations){assert.ok(ref.scope&&ref.text);assert.match(ref.url,/^https:\/\//)}
 }
 assert.equal(regionalGuidance('Tomate','MA').recommendations.length,0)
 assert.equal(regionalGuidance('Mandioca','').location,null)
 assert.equal(regionalGuidance('Mandioca','').recommendations.length,0)
})
