import { shiftDate, validDate } from './calendar.js'
import { nextRecordId, taskBaseDate } from './plantHelpers.js'

const sameId=(a,b)=>a!=null&&b!=null&&String(a)===String(b)
const normalizeName=value=>String(value||'').trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ')
export const sameCrop=(plan,plant)=>Boolean(normalizeName(plan?.cropName)&&normalizeName(plan.cropName)===normalizeName(plant?.name))
export const MAX_LOTS=1000
const validIndex=index=>index!=null&&index!==''&&Number.isInteger(Number(index))&&Number(index)>=0&&Number(index)<MAX_LOTS
const indexOf=plant=>validIndex(plant.productionLotIndex)?Number(plant.productionLotIndex):null
export const findProductionPlan=(data,id)=>(data.productionPlans||[]).find(plan=>sameId(plan.id,id))
export const plantsForLot=(plan,index,plants)=>plants.filter(p=>sameId(p.productionPlanId,plan.id)&&indexOf(p)===Number(index))

export function productionLots(plan,plants=[]) {
  const interval=Number(plan.intervalDays), duration=Number(plan.harvestDays)
  if (!validDate(plan.startDate)||!Number.isInteger(interval)||interval<1||interval>365||!Number.isInteger(duration)||duration<1||duration>36500) return []
  const linked=plants.filter(p=>sameId(p.productionPlanId,plan.id)&&indexOf(p)!=null)
  const occupied=new Set(linked.map(indexOf))
  let count=Math.min(MAX_LOTS,Math.max(8,Math.floor(Number(plan.lotsAhead)||8),...linked.map(p=>indexOf(p)+1)))
  if (Array.from({length:count},(_,i)=>i).every(i=>occupied.has(i))) count=Math.min(MAX_LOTS,count+8)
  return Array.from({length:count},(_,index)=>({
    index,plantingDate:shiftDate(plan.startDate,index*interval),
    harvestDate:shiftDate(plan.startDate,index*interval+duration),
    plants:linked.filter(p=>indexOf(p)===index)
  })).filter(l=>validDate(l.plantingDate)&&validDate(l.harvestDate))
}
export function syncRegisteredLots(data) {
  let changed=false
  const productionPlans=(data.productionPlans||[]).map(plan=>{
    const registeredLots=[...new Set(data.plants.filter(p=>sameId(p.productionPlanId,plan.id)&&indexOf(p)!=null).map(indexOf))].sort((a,b)=>a-b)
    const lotsAhead=Math.max(Math.min(MAX_LOTS,Math.max(8,Math.floor(Number(plan.lotsAhead)||8))),productionLots(plan,data.plants).length)
    if (plan.lotsAhead===lotsAhead&&Array.isArray(plan.registeredLots)&&plan.registeredLots.length===registeredLots.length&&plan.registeredLots.every((id,i)=>id===registeredLots[i])) return plan
    changed=true
    return {...plan,registeredLots,lotsAhead}
  })
  return changed?{...data,productionPlans}:data
}
export function availableProductionLot(data,planId,index) {
  const plan=findProductionPlan(data,planId)
  if (!plan||!plan.active||!validIndex(index)) return null
  const lot=productionLots(plan,data.plants).find(l=>l.index===Number(index))
  return lot&&!lot.plants.length?{plan,lot}:null
}
export function linkablePlants(data,plan,today) {
  return data.plants.filter(p=>sameCrop(plan,p)&&validDate(p.plantedAt)&&p.plantedAt<=today&&!findProductionPlan(data,p.productionPlanId))
}
export function linkProductionPlant(data,planId,index,plantId,today) {
  const target=availableProductionLot(data,planId,index)
  if (!target) return data
  const plant=linkablePlants(data,target.plan,today).find(p=>sameId(p.id,plantId))
  if (!plant) return data
  return syncRegisteredLots({...data,plants:data.plants.map(p=>p===plant?{...p,productionPlanId:target.plan.id,productionLotIndex:target.lot.index}:p)})
}
export function createProductionPlant(data,planId,index,plant,today) {
  const target=availableProductionLot(data,planId,index)
  if (!target||!sameCrop(target.plan,plant)||!validDate(plant.plantedAt)||plant.plantedAt>today||data.plants.some(p=>sameId(p.id,plant.id))) return data
  return syncRegisteredLots({...data,plants:[{...plant,productionPlanId:target.plan.id,productionLotIndex:target.lot.index},...data.plants]})
}
const withoutLink=plant=>{
  const {productionPlanId,productionLotIndex,...rest}=plant
  return rest
}
export function unlinkProductionPlant(data,plantId) {
  return syncRegisteredLots({...data,plants:data.plants.map(p=>sameId(p.id,plantId)?withoutLink(p):p)})
}
export function updateProductionPlans(data,plans) {
  const removed=(data.productionPlans||[]).filter(p=>!plans.some(next=>sameId(next.id,p.id)))
  return syncRegisteredLots({...data,productionPlans:plans,plants:removed.length?data.plants.map(p=>removed.some(plan=>sameId(plan.id,p.productionPlanId))?withoutLink(p):p):data.plants})
}

const lotKey=(planId,index)=>String(planId)+':'+Number(index)
export const productionLotTask=(tasks,plan,index)=>tasks.find(t=>t.productionPlanTask&&!t.done&&sameId(t.productionPlanId,plan.id)&&Number(t.productionLotIndex)===index)
// A planned lot is a reminder, not a plant. Only real registration or an
// explicit link completes it. Pausing retains rescheduling and cancels alerts.
export function reconcileProductionTasks(data) {
  const expected=new Map()
  for(const plan of data.productionPlans||[]) {
    for(const lot of productionLots(plan,data.plants)) expected.set(lotKey(plan.id,lot.index),{plan,lot})
  }
  const tasks=[],seen=new Set(),added=[]
  let changed=false
  for(const task of data.tasks) {
    if (!task.productionPlanTask||task.done&&!task.dismissed) {tasks.push(task);continue}
    const key=lotKey(task.productionPlanId,task.productionLotIndex)
    const target=expected.get(key)
    if (!target) {
      if(task.done) tasks.push(task);else changed=true
      continue
    }
    if (target.lot.plants.length) {
      if(task.done){tasks.push(task);continue}
      const plant=target.lot.plants[0]
      tasks.push({...task,done:true,planPaused:false,plantId:plant.id,completedOn:plant.plantedAt});changed=true
      continue
    }
    if (taskBaseDate(task)!==target.lot.plantingDate||seen.has(key)) {
      if(task.done) tasks.push(task);else changed=true
      continue
    }
    seen.add(key)
    const paused=!target.plan.active
    if(Boolean(task.planPaused)!==paused){tasks.push({...task,planPaused:paused});changed=true}
    else tasks.push(task)
  }
  for(const [key,{plan,lot}] of expected) {
    if(!plan.active||lot.plants.length||seen.has(key)) continue
    added.push({id:nextRecordId([...data.tasks,...added]),plantId:null,productionPlanTask:true,productionPlanId:plan.id,productionLotIndex:lot.index,
      title:'Registrar plantio do lote '+(lot.index+1)+' de '+plan.cropName,type:'Plantio',date:lot.plantingDate,notes:'Registre somente quando plantar. Você também pode vincular um plantio existente.',done:false})
  }
  return changed||added.length?[...added,...tasks]:data.tasks
}
