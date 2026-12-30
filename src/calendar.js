import { nextRecordId, taskBaseDate } from './plantHelpers.js'

export const localDate = (d = new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
export const validDate = date => typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && localDate(new Date(date+'T12:00:00'))===date
export function shiftDate(date,days) {
  const d=new Date(date+'T12:00:00')
  d.setDate(d.getDate()+days)
  return localDate(d)
}
export const wateringInterval = p => Number.isInteger(Number(p.wateringDays)) && Number(p.wateringDays)>=1 && Number(p.wateringDays)<=60 ? Number(p.wateringDays) : 2
export const activePlant = p => p && p.status!=='Finalizado' && p.phase!=='finished'
const samePlant = (item,p) => String(item.plantId)===String(p.id)
export function nextWateringDate(p,tasks,care,today) {
  if (!activePlant(p)) return null
  const start=validDate(p.plantedAt)?p.plantedAt:today
  const checked=[p.lastWatered,...care.filter(c=>samePlant(c,p)&&c.type==='Rega').map(c=>c.date),
    ...tasks.filter(t=>samePlant(t,p)&&t.dailyWatering&&t.done&&!t.dismissed).map(t=>t.completedOn||t.date)]
    .filter(d=>validDate(d)&&d>=start&&d<=today).sort().at(-1)
  const skipped=tasks.filter(t=>samePlant(t,p)&&t.dailyWatering&&t.dismissed&&validDate(t.date)&&t.date>=start).map(t=>t.date).sort().at(-1)
  const anchor=[checked,skipped].filter(Boolean).sort().at(-1)
  if (anchor) return shiftDate(anchor,wateringInterval(p))
  const pending=tasks.filter(t=>samePlant(t,p)&&t.dailyWatering&&t.wateringSchedule&&!t.done&&validDate(taskBaseDate(t))&&taskBaseDate(t)>=start).map(taskBaseDate).sort()[0]
  return pending || [start,today].sort().at(-1)
}

export function completeCalendarTask(data,id,today) {
  const task=data.tasks.find(t=>t.id===id)
  if (!task||task.dismissed||task.productionPlanTask||task.dailyWatering&&(task.done||task.date>today)) return data
  const next={...data,tasks:data.tasks.map(t=>t.id===id?{...t,done:!t.done,completedOn:t.done?undefined:today}:t)}
  if (!task.dailyWatering || data.care.some(c=>c.taskId===id)) return next
  const p=data.plants.find(p=>samePlant(task,p))
  if (!activePlant(p)) return data
  const recorded=data.care.some(c=>samePlant(c,p)&&c.type==='Rega'&&c.date===today)
  return {...next,care:recorded?data.care:[{id:nextRecordId(data.care),taskId:id,plantId:p.id,type:'Rega',date:today,notes:'Registro automático após confirmação da rega no calendário.',createdAt:Date.now()},...data.care],
    plants:data.plants.map(item=>item===p?{...p,lastWatered:[p.lastWatered,today].filter(Boolean).sort().at(-1)}:item)}
}


// A reminder is not a record of a care activity. Only pending tasks with an
// existing active plant (or general tasks) can be rescheduled.
export function canRescheduleTask(data,task) {
  return Boolean(task && !task.done && !task.dismissed && !task.planPaused && validDate(task.date)
    && !data.care.some(c=>c.taskId===task.id)
    && (task.plantId==null || activePlant(data.plants.find(p=>samePlant(task,p)))))
}
export function earliestRescheduleDate(data,task,today) {
  const plant=data.plants.find(p=>samePlant(task,p))
  return validDate(plant?.plantedAt)&&plant.plantedAt>today?plant.plantedAt:today
}
export function suggestRescheduling(data,ids,today) {
  const selected=new Set(ids)
  return data.tasks.filter(t=>selected.has(t.id)&&canRescheduleTask(data,t))
    .sort((a,b)=>Number(Boolean(b.dailyWatering))-Number(Boolean(a.dailyWatering))||a.date.localeCompare(b.date))
    .map(task=>{
      const min=earliestRescheduleDate(data,task,today)
      const date=[min,task.date<today?today:shiftDate(task.date,1)].sort().at(-1)
      return {id:task.id,from:task.date,date,min,selected:true,title:task.title||task.type,watering:Boolean(task.dailyWatering)}
    })
}
// Atomic: a stale or invalid selection changes nothing; completed/history
// records, crop forecasts and other tasks are untouched.
export function applyRescheduling(data,draft,today) {
  const selected=draft.filter(row=>row.selected)
  if (!selected.length || new Set(selected.map(row=>row.id)).size!==selected.length) return data
  const tasks=new Map(data.tasks.map(t=>[t.id,t]))
  const changes=new Map()
  for (const row of selected) {
    const task=tasks.get(row.id)
    if (!canRescheduleTask(data,task)||task.date!==row.from||!validDate(row.date)||row.date<earliestRescheduleDate(data,task,today)) return data
    if (row.date===task.date) continue
    const history=Array.isArray(task.rescheduleHistory)?task.rescheduleHistory:[]
    changes.set(task.id,{...task,date:row.date,scheduleBaseDate:taskBaseDate(task),rescheduleHistory:[...history,{from:task.date,to:row.date,confirmedOn:today}]})
  }
  return changes.size?{...data,tasks:data.tasks.map(t=>changes.get(t.id)||t)}:data
}

export const NOTICE_DAYS=60
export function buildCalendarNotifications(data,time,now=new Date()) {
  const today=localDate(now)
  const atTime=/^([01]\d|2[0-3]):[0-5]\d$/.test(time)?time:'08:00'
  const at = date => new Date(date+'T'+atTime+':00')
  const first=at(today)>now?today:shiftDate(today,1)
  const last=shiftDate(first,NOTICE_DAYS-1)
  const groups=new Map()
  const active=new Map(data.plants.filter(activePlant).map(p=>[String(p.id),p]))
  function group(date) {
    if (!groups.has(date)) groups.set(date,{watering:new Set(),tasks:[],overdue:0})
    return groups.get(date)
  }
  for (const p of active.values()) {
    const base=nextWateringDate(p,data.tasks,data.care,today)
    const scheduled=data.tasks.find(t=>samePlant(t,p)&&t.dailyWatering&&t.wateringSchedule&&!t.done&&!t.dismissed&&taskBaseDate(t)===base&&validDate(t.date))
    const due=scheduled?.date||base
    const start=[due,first].sort().at(-1)
    for(let date=start;date<=last;date=shiftDate(date,wateringInterval(p))) {
      group(date).watering.add(String(p.id))
      if(date===start&&due<first) group(date).overdue++
    }
    // Even a first check scheduled beyond the rolling window is a known date.
    if(start>last) group(start).watering.add(String(p.id))
  }
  for (const t of data.tasks) {
    if(t.done||t.dismissed||t.planPaused||t.dailyWatering||!validDate(t.date)||t.plantId!=null&&!active.has(String(t.plantId))) continue
    const date=[t.date,first].sort().at(-1)
    group(date).tasks.push(t.title||t.type||'Tarefa')
    if(t.date<first) group(date).overdue++
  }
  return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,g])=>{
    const total=g.watering.size+g.tasks.length
    const parts=[]
    if(g.watering.size) parts.push(g.watering.size===1?'Verificar a rega de 1 plantio':'Verificar a rega de '+g.watering.size+' plantios')
    if(g.tasks.length) parts.push(g.tasks.slice(0,2).join('; ')+(g.tasks.length>2?' e outras tarefas':''))
    if(g.overdue) parts.push('Inclui tarefas pendentes')
    return {id:1000000000+Number(date.replaceAll('-','')),title:'Meu Plantio — '+total+(total===1?' tarefa':' tarefas'),body:parts.join('. ')+'.',schedule:{at:at(date),allowWhileIdle:true},extra:{kind:'calendar-day',date}}
  })
}

// All local notifications in this app are calendar reminders (including legacy
// daily watering). Android pending notifications may omit custom metadata.
export async function replaceCalendarNotifications(plugin,notifications,enabled,isCancelled=()=>false) {
  if(isCancelled()) return
  const pending=await plugin.getPending()
  if(isCancelled()) return
  const ids=pending.notifications.map(({id})=>({id}))
  if(ids.length) await plugin.cancel({notifications:ids})
  if(!enabled||isCancelled()||!notifications.length) return
  const permission=await plugin.checkPermissions()
  if(permission.display==='granted'&&!isCancelled()) await plugin.schedule({notifications})
}
