import { cleanAutomaticTasks, isAutomaticHarvest, nextRecordId } from './plantHelpers.js'

export const phases = [
  ['unknown','Não informada'], ['seed','Semeadura / germinação'], ['seedling','Muda'],
  ['growth','Desenvolvimento'], ['flowering','Floração'], ['fruiting','Frutificação'],
  ['harvesting','Colheita'], ['finished','Finalizado']
]
export const phaseOf = plant => plant.status === 'Finalizado' ? 'finished' :
  plant.phase || (plant.lastHarvest ? 'harvesting' : plant.plantingMode === 'seedling' ? 'growth' : 'unknown')
export const phaseLabel = plant => phases.find(([key])=>key===phaseOf(plant))?.[1] || 'Não informada'
export const defaultPhase = mode => mode === 'direct' || mode === 'nursery' ? 'seed' : mode === 'seedling' ? 'seedling' : mode ? 'growth' : 'unknown'
export const findGuide = (guides, plant) => {
  const norm = s => String(s||'').trim().toLocaleLowerCase('pt-BR')
  return guides.find(guide=>norm(guide.name)===norm(plant.name))
}
const datePlus = (value, days) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '') || !Number.isFinite(days)) return null
  const d = new Date(value+'T12:00:00')
  if (!Number.isFinite(d.getTime())) return null
  d.setDate(d.getDate()+days)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
const positive = value => Number.isFinite(Number(value)) && Number(value)>0
const dayRange = (text, bare = false) => {
  const match = String(text||'').trim().match(bare ?
    /^(\d+)\s*(?:[–—-]\s*\d+|a\s+\d+)?\s*(?:dias?\b|\*?\s*$)/i :
    /^(\d+)\s*(?:[–—-]\s*\d+|a\s+\d+)?\s*dias?\b/i)
  return match && positive(match[1]) ? Number(match[1]) : null
}
export function harvestForecast(plant, guide) {
  // An explicit user estimate is measured from the date of planting.
  if (plant.harvestDaysSource === 'manual' || plant.productionPlanId != null)
    return positive(plant.harvestDays) ? datePlus(plant.plantedAt,Number(plant.harvestDays)) : null
  const anchor = String(guide?.harvestAnchor||'').trim().toLocaleLowerCase('pt-BR')
  const days = dayRange(guide?.harvest)
  const sowed = plant.plantingMode==='seedling' ? plant.sowingDate :
    ['direct','nursery'].includes(plant.plantingMode) ? (plant.sowingDate||plant.plantedAt) : ''
  const base = anchor==='semeadura' ? sowed : anchor==='transplantio' ?
    (plant.plantingMode==='seedling' ? plant.plantedAt : '') :
    anchor==='plantio' && plant.plantingMode!=='nursery' ? plant.plantedAt : ''
  if (days && base) return datePlus(base,days)
  // Older versions prefilled 90 days. Do not treat that default as a
  // confirmed interval for a crop whose reference is in months or years.
  if (plant.harvestDaysSource == null && Number(plant.harvestDays)===90 && /\b(?:meses|mês|anos?)\b/i.test(guide?.harvest||'')) return null
  return positive(plant.harvestDays) ? datePlus(plant.plantedAt,Number(plant.harvestDays)) : null
}
const oldGermination = t => t.type==='Observação' && String(t.title).startsWith('Verificar germinação de ') && String(t.notes).startsWith('Referência da biblioteca:')
const oldTransplant = t => t.type==='Observação' && String(t.title).startsWith('Verificar se a muda está pronta para transplantio: ') && String(t.notes).startsWith('Referência da biblioteca:')
export const taskKind = t => t.dailyWatering ? 'watering' : isAutomaticHarvest(t) ? 'harvest' :
  t.phaseTask || (oldGermination(t) ? 'germination' : oldTransplant(t) ? 'transplant' : null)

export function reconcileCultivationTasks(data, guides, today) {
  const original = data.tasks
  const cleaned = cleanAutomaticTasks(original,data.care)
  const linked = new Set(data.care.filter(c=>c.taskId!=null).map(c=>c.taskId))
  const guideFor = p=>findGuide(guides,p)
  const byPlant = new Map(data.plants.map(p=>[String(p.id),p]))
  // Only remove pending, automatically generated tasks that no longer fit the actual phase.
  const tasks = cleaned.filter(t=>{
    const p=byPlant.get(String(t.plantId)), kind=taskKind(t)
    if (!p || !kind || t.done || linked.has(t.id)) return true
    const phase=phaseOf(p)
    if (phase==='finished') return false
    if (kind==='germination') return (phase==='unknown' && p.plantingMode!=='seedling') || phase==='seed' && ['direct','nursery'].includes(p.plantingMode)
    if (kind==='transplant') return (phase==='unknown' && p.plantingMode!=='seedling') || phase==='seedling' && p.plantingMode==='nursery'
    if (kind==='harvest') {
      if (p.lastHarvest) return false
      const guide=guideFor(p)
      if (p.harvestDaysSource==null && Number(p.harvestDays)===90 && /\b(?:meses|mês|anos?)\b/i.test(guide?.harvest||'') && p.productionPlanId==null) return false
      const forecast=phase==='harvesting' ? p.phaseSince||today : harvestForecast(p,guide)
      // If explicitly changed, replace the outdated pending estimate.
      if (p.harvestDaysSource!=null || phase==='harvesting') return forecast===t.date
    }
    return true
  })
  const added=[]
  const has = (p,kind,match=()=>true) => [...tasks,...added].some(t=>String(t.plantId)===String(p.id)&&taskKind(t)===kind&&match(t))
  const add = (p,kind,date,title,type,notes) => {
    if (!date) return
    added.push({id:nextRecordId([...tasks,...added]),plantId:p.id,title,type,date,notes,done:false,
      ...(kind==='watering'?{dailyWatering:true}:kind==='harvest'?{generatedHarvest:true}:{phaseTask:kind})})
  }
  for (const p of data.plants) {
    const phase=phaseOf(p)
    if (phase==='finished') continue
    const guide=guideFor(p)
    if ((!p.plantedAt || p.plantedAt<=today) && !has(p,'watering',t=>t.date===today))
      add(p,'watering',today,'Verificar necessidade de rega de '+p.name,'Rega','Lembrete diário. Verifique a umidade do solo antes de regar.')
    if (phase==='seed' && ['direct','nursery'].includes(p.plantingMode) && !has(p,'germination')) {
      const days=dayRange(guide?.germination,true)
      if (days) add(p,'germination',datePlus(p.sowingDate||p.plantedAt,days),'Verificar germinação de '+p.name,'Observação','Referência da biblioteca: '+guide.germination+'. Acompanhe a emergência; o prazo pode variar.')
    }
    if (phase==='seedling' && p.plantingMode==='nursery' && !has(p,'transplant'))
      add(p,'transplant',p.phaseSince||today,'Avaliar se a muda está pronta para o transplantio: '+p.name,'Observação','Observe o desenvolvimento da muda antes de transplantar. Atualize a fase e a data quando fizer o transplantio.')
    if (!p.lastHarvest && !has(p,'harvest')) {
      const date=phase==='harvesting' ? p.phaseSince||today : harvestForecast(p,guide)
      add(p,'harvest',date,'Verificar previsão de colheita de '+p.name,'Colheita','Confira o ponto de colheita pelo desenvolvimento real do cultivo. A data é uma estimativa.')
    }
  }
  return added.length || tasks.length!==cleaned.length || cleaned!==original ? [...added,...tasks] : original
}

export const units = ['kg','g','unidades','maços','caixas','sacas','litros','mudas','pés']
export const lossReasons = ['Pragas','Doenças','Mudas ou plantas mortas','Clima','Falha de germinação','Danos na colheita','Danos no armazenamento','Outros']
export const recordDescription = record => [
  positive(record.quantity) && record.unit ? new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(Number(record.quantity))+' '+record.unit : '',
  record.type==='Perda' ? record.reason : '',
  record.notes
].filter(Boolean).join(' · ')
export function totalsByUnit(records) {
  const totals=new Map()
  for (const record of records) if (positive(record.quantity) && record.unit)
    totals.set(record.unit,(totals.get(record.unit)||0)+Number(record.quantity))
  return [...totals].map(([unit,quantity])=>({unit,quantity}))
}
export function applyCareRecord(data, record, editingId=null) {
  const prior=data.care.find(c=>c.id===editingId)
  const care=editingId==null ? [record,...data.care] : data.care.map(c=>c.id===editingId?record:c)
  const plants=data.plants.map(p=>{
    if (Number(p.id)!==Number(record.plantId) && Number(p.id)!==Number(prior?.plantId)) return p
    let patch={}
    if (record.type==='Rega' && Number(p.id)===Number(record.plantId)) patch.lastWatered=[p.lastWatered,record.date].filter(Boolean).sort().at(-1)
    if (record.type==='Colheita' || prior?.type==='Colheita') {
      const latest=care.filter(c=>Number(c.plantId)===Number(p.id)&&c.type==='Colheita').map(c=>c.date).filter(Boolean).sort().at(-1)
      patch.lastHarvest=(editingId==null ? [p.lastHarvest,latest].filter(Boolean).sort().at(-1) : latest)||''
      if (editingId==null && record.type==='Colheita' && Number(p.id)===Number(record.plantId) && phaseOf(p)!=='finished' && (!p.phaseSince || record.date>=p.phaseSince)) {
        patch.phase='harvesting'; patch.phaseSince=record.date
      }
    }
    return {...p,...patch}
  })
  return {...data,care,plants}
}
export function deleteCareRecord(data,id) {
  const record=data.care.find(c=>c.id===id)
  const care=data.care.filter(c=>c.id!==id)
  const plants=record?.type==='Colheita' ? data.plants.map(p=>Number(p.id)!==Number(record.plantId)?p:{...p,lastHarvest:care.filter(c=>Number(c.plantId)===Number(p.id)&&c.type==='Colheita').map(c=>c.date).filter(Boolean).sort().at(-1)||''}) : data.plants
  return {...data,care,plants}
}
