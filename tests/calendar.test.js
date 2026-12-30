import test from 'node:test'
import assert from 'node:assert/strict'
import { nextWateringDate, buildCalendarNotifications, completeCalendarTask, replaceCalendarNotifications } from '../src/calendar.js'
import { reconcileCultivationTasks } from '../src/cultivation.js'
const today='2026-12-29'
const plant={id:1,name:'Tomate',plantedAt:'2026-12-20',wateringDays:'3',status:'Ativo',phase:'growth'}
const state=(plants=[plant],tasks=[],care=[])=>({plants,tasks,care})
const water=s=>s.tasks.find(t=>t.dailyWatering&&!t.done)
const reconcile=(s,date=today)=>({...s,tasks:reconcileCultivationTasks(s,[],date)})
test('new schedule respects watering interval, preserves overdue task and is idempotent',()=>{
  const s=reconcile(state())
  assert.equal(water(s).date,today)
  assert.equal(reconcile(s,'2026-12-30').tasks,s.tasks)
  const updated=completeCalendarTask(s,water(s).id,'2026-12-30')
  assert.equal(updated.care[0].date,'2026-12-30')
  assert.equal(updated.plants[0].lastWatered,'2026-12-30')
  assert.equal(water(reconcile(updated,'2026-12-30')).date,'2027-01-02')
  assert.equal(completeCalendarTask(updated,water(s).id,'2026-12-30'),updated)
})
test('manual watering replaces stale automatic reminders but preserves completed records',()=>{
  const old={id:20,plantId:1,dailyWatering:true,date:'2026-12-27',done:false}
  const history={...old,id:21,done:true,date:'2026-12-25'}
  const s=reconcile(state([plant],[old,history],[{plantId:1,type:'Rega',date:today}]))
  assert.equal(water(s).date,'2027-01-01')
  assert.ok(s.tasks.includes(history))
  assert.ok(!s.tasks.includes(old))
})
test('skipping advances schedule without creating a care record; future completion does nothing',()=>{
  let s=reconcile(state())
  s={...s,tasks:s.tasks.map(t=>({...t,done:true,dismissed:true}))}
  s=reconcile(s)
  assert.equal(water(s).date,'2027-01-01')
  assert.equal(s.care.length,0)
  assert.equal(completeCalendarTask(s,water(s).id,today),s)
})
test('future and finished plants have appropriate dates',()=>{
  assert.equal(nextWateringDate({...plant,plantedAt:'2027-01-15'},[],[],today),'2027-01-15')
  assert.equal(nextWateringDate({...plant,phase:'finished'},[],[],today),null)
})
test('notifications consolidate dates, skip completed and orphaned tasks, project interval and include distant explicit tasks',()=>{
  const tasks=[{id:11,plantId:1,title:'Poda',date:today},{id:12,plantId:null,title:'Adubar',date:'2026-12-28'},{id:13,plantId:2,title:'Excluir finalizada',date:today},{id:14,plantId:1,title:'Excluir concluída',date:today,done:true},{id:15,plantId:99,title:'Excluir órfã',date:today},{id:16,plantId:1,title:'Próxima safra',date:'2027-06-01'}]
  const s=state([plant,{...plant,id:2,status:'Finalizado'}],tasks)
  const notices=buildCalendarNotifications(s,'08:00',new Date(today+'T07:00:00'))
  assert.equal(notices[0].extra.date,today)
  assert.match(notices[0].title,/3 tarefas/)
  assert.match(notices[0].body,/Poda/)
  assert.match(notices[0].body,/Adubar/)
  assert.doesNotMatch(notices.map(n=>n.body).join(' '),/Excluir/)
  assert.equal(notices[1].extra.date,'2027-01-01')
  assert.equal(notices.at(-1).extra.date,'2027-06-01')
  assert.equal(new Set(notices.map(n=>n.id)).size,notices.length)
})
test('past hour moves notification to next day without changing calendar date',()=>{
  const s=reconcile(state())
  const notices=buildCalendarNotifications(s,'08:00',new Date(today+'T09:00:00'))
  assert.equal(notices[0].extra.date,'2026-12-30')
  assert.match(notices[0].body,/pendentes/)
  assert.equal(water(s).date,today)
})
test('replacement removes legacy notifications even without extra metadata and respects disabled or denied permissions',async()=>{
  const events=[]
  const plugin={getPending:async()=>({notifications:[{id:4}]}),cancel:async o=>events.push(['cancel',o.notifications]),checkPermissions:async()=>({display:'denied'}),schedule:async o=>events.push(['schedule',o.notifications])}
  await replaceCalendarNotifications(plugin,[{id:10}],true)
  await replaceCalendarNotifications(plugin,[{id:10}],false)
  assert.deepEqual(events,[['cancel',[{id:4}]],['cancel',[{id:4}]]])
  plugin.checkPermissions=async()=>({display:'granted'})
  await replaceCalendarNotifications(plugin,[{id:10}],true)
  assert.deepEqual(events.at(-1),['schedule',[{id:10}]])
})
