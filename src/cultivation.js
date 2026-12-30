import { nextWateringDate, wateringInterval, validDate } from './calendar.js'
import { cleanAutomaticTasks, isAutomaticHarvest, nextRecordId, taskBaseDate } from './plantHelpers.js'

export const phases = [
  ['unknown','Não informada'], ['seed','Semeadura / germinação'], ['seedling','Muda'],
  ['growth','Desenvolvimento'], ['flowering','Floração'], ['fruiting','Frutificação'],
  ['harvesting','Colheita'], ['betweenHarvests','Entre safras / descanso'], ['finished','Finalizado']
]
export const propagationMethods = [
  ['unknown','Não informado'], ['seed','Semente'], ['seedling','Muda pronta (origem desconhecida)'],
  ['cutting','Estaca / estaquia'], ['graft','Enxertia'], ['maniva','Maniva'], ['division','Divisão de touceira'],
  ['bulb','Bulbo'], ['tuber','Tubérculo'], ['rhizome','Rizoma'], ['layering','Alporquia / mergulhia'], ['other','Outro método']
]
export function propagationOf(plant) {
  if (plant.propagationMethod != null) return propagationMethods.some(([key])=>key===plant.propagationMethod) ? plant.propagationMethod : 'unknown'
  // Before this field existed, direct meant sowing explicitly. A recorded original
  // sowing date also confirms historical seed origin; nursery alone does not.
  return plant.plantingMode==='direct'||plant.sowingDate ? 'seed' : 'unknown'
}
export const propagationLabel = plant => propagationMethods.find(([key])=>key===propagationOf(plant))?.[1] || 'Não informado'
export const isSeedStage = plant => propagationOf(plant)==='seed' && ['direct','nursery'].includes(plant.plantingMode)
export const defaultPhase = (mode,method='unknown') => mode==='seedling'||method==='seedling'&&mode ? 'seedling' :
  ['direct','nursery'].includes(mode)&&method==='seed' ? 'seed' :
  ['direct','other'].includes(mode)&&method!=='unknown' ? 'growth' : 'unknown'
export const phaseOf = plant => {
  if (plant.status==='Finalizado') return 'finished'
  const phase=plant.phase || (plant.lastHarvest?'harvesting':plant.plantingMode==='seedling'?'growth':'unknown')
  return phase==='seed'&&!isSeedStage(plant) ? defaultPhase(plant.plantingMode,propagationOf(plant)) : phase
}
export const phaseLabel = plant => phases.find(([key])=>key===phaseOf(plant))?.[1] || 'Não informada'
const normalizeName = value => String(value||'').trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ')
const guideNameKey=value=>normalizeName(value).replace(/[‐‑–—-]/g,' ').replace(/\s+/g,' ')
export const findGuide = (guides, plant) => {
  const name=guideNameKey(plant.name)
  const alias=/^cafe (conilon|robusta|arabica)$/.test(name)?'cafe':/^(aipim|macaxeira)$/.test(name)?'mandioca':name
  return guides.find(guide=>guideNameKey(guide.name)===name)||guides.find(guide=>guideNameKey(guide.name)===alias)
}

// Suggestions only, based on familiar commercial cultivation systems. Mixed
// systems or unknown crops are left for the grower to classify explicitly.
const perennialNames = new Set('cafe|cafe conilon|cafe robusta|cafe arabica|cafeeiro|cacau|cacaueiro|manga|mangueira|goiaba|goiabeira|acerola|limao|limoeiro|laranja|laranjeira|tangerina|coco|coqueiro|caju|cajueiro|jabuticaba|pitanga|graviola|ata|jaca|tamarindo|roma|amora|uva|caja|bacuri|cupuacu|acai|pitaya|figo|carambola|abacate|abacateiro|banana|bananeira|pimenta-do-reino|louro|alecrim|hortela|oregano|tomilho|capim-santo|babosa|ora-pro-nobis|macauba|urucum|cana-de-acucar|capim-elefante|capim-braquiaria|palma-forrageira'.split('|'))
const cycleNames = new Set('alface|acelga|almeirao|rucula|repolho|couve-flor|brocolis|tomate|pimentao|berinjela|jilo|quiabo|pepino|abobrinha|abobora|abobora-moranga|abobora-japonesa|maxixe|melancia|melao|milho-verde|feijao-vagem|cenoura|beterraba|rabanete|nabo|cebola|alho|batata|batata-doce|mandioca|mandioca-brava|mandioquinha|inhame|cara|gengibre|curcuma|coentro|salsa|abacaxi|algodao|fumo'.split('|'))
export const cycleOf = (plant,guide) => {
  if (['perennial','cycle','unknown'].includes(plant.cycleType)) return plant.cycleType
  const name=normalizeName(plant.name), listedName=normalizeName(guide?.name)
  if (perennialNames.has(name)||perennialNames.has(listedName)) return 'perennial'
  if (cycleNames.has(name)||cycleNames.has(listedName) || guide?.group==='Grãos') return 'cycle'
  return 'unknown'
}
export const cycleLabels = {perennial:'Perene / produção recorrente',cycle:'Ciclo de cultivo definido',unknown:'Ciclo não informado'}
export const durationUnits = [['days','Dias'],['months','Meses'],['years','Anos']]
const isPerennial = (plant,guide) => cycleOf(plant,guide)==='perennial'
const datePlus = (value, days) => {
  if (!validDate(value) || !Number.isInteger(days)) return null
  const d = new Date(value+'T12:00:00')
  if (!Number.isFinite(d.getTime())) return null
  d.setDate(d.getDate()+days)
  const result=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
  return validDate(result)?result:null
}
export function addDuration(date,amount,unit='days') {
  const n=Number(amount)
  if (!Number.isInteger(n)||n<=0||!validDate(date)) return null
  if (unit==='days') return datePlus(date,n)
  if (unit!=='months'&&unit!=='years') return null
  const d=new Date(date+'T12:00:00')
  if (!Number.isFinite(d.getTime())) return null
  const day=d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth()+n*(unit==='years'?12:1))
  const end=new Date(d.getFullYear(),d.getMonth()+1,0).getDate()
  d.setDate(Math.min(day,end))
  if (!Number.isFinite(d.getTime())||d.getFullYear()>9999) return null
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
const positive = value => Number.isFinite(Number(value)) && Number(value)>0
const dayRange = (text, bare = false) => {
  const match = String(text||'').trim().match(bare ?
    /^(\d+)\s*(?:[–—-]\s*\d+|a\s+\d+)?\s*(?:dias?\b|\*?\s*$)/i :
    /^(\d+)\s*(?:[–—-]\s*\d+|a\s+\d+)?\s*dias?\b/i)
  return match && positive(match[1]) ? Number(match[1]) : null
}
// Only an unambiguous leading range with a confirmed unit and anchor
// may supply an automatic date. Do not turn a fruit's age into a tree's age.
function auditedHarvestRule(guide) {
  const rule=guide?.calendar?.harvest
  return rule&&Number.isInteger(rule.min)&&rule.min>0&&Number.isInteger(rule.max)&&rule.max>=rule.min&&['days','months','years'].includes(rule.unit)&&['sowing','transplant','planting'].includes(rule.anchor)?rule:null
}
export function guideDuration(guide) {
  if (guide?.calendar) {
    const rule=auditedHarvestRule(guide)
    return rule?{amount:rule.min,unit:rule.unit}:null
  }
  const match=String(guide?.harvest||'').trim().match(/^(\d+)\s*(?:[–—-]\s*\d+|a\s+\d+)?\s*(dias?|meses|mês|anos?)\b/i)
  if (!match || !positive(match[1])) return null
  const unit=/^dia/i.test(match[2])?'days':/^an/i.test(match[2])?'years':'months'
  return {amount:Number(match[1]),unit}
}
export const harvestAnchors = [['sowing','Semeadura'],['transplant','Transplantio'],['planting','Plantio no local definitivo']]
export const harvestAnchorLabel = anchor => harvestAnchors.find(([key])=>key===anchor)?.[1] || (anchor==='registered'?'Data cadastrada (regra anterior)':'Não informado')
export function resolveHarvestAnchorDate(plant,anchor) {
  if (anchor==='registered') return plant.plantedAt || null // legacy estimates only
  if (anchor==='sowing') return propagationOf(plant)==='seed' ? (plant.plantingMode==='direct' ? plant.plantedAt||null : plant.sowingDate||null) : null
  if (anchor==='transplant') return plant.plantingMode==='seedling' ? plant.plantedAt||null : null
  if (anchor==='planting') return ['direct','seedling','other'].includes(plant.plantingMode) ? plant.plantedAt||null : null
  return null
}
export function guideHarvestAnchor(guide) {
  if (guide?.calendar) return auditedHarvestRule(guide)?.anchor||''
  const anchor=normalizeName(guide?.harvestAnchor)
  if (anchor==='semeadura') return 'sowing'
  if (['transplantio','plantio da muda','plantio das mudas'].includes(anchor)) return 'transplant'
  if (anchor==='plantio') return 'planting'
  return ''
}
export function harvestForecastAnchor(plant,guide) {
  if (plant.harvestDaysSource==='manual' || plant.productionPlanId!=null && plant.harvestDaysSource!=='auto')
    return plant.harvestAnchor ?? 'registered'
  if (guide?.calendar) return guideHarvestAnchor(guide) || (plant.harvestDaysSource==null && ['sowing','transplant','planting','registered'].includes(plant.harvestAnchor) && positive(plant.harvestDays)?plant.harvestAnchor:'')
  return guideHarvestAnchor(guide) || (plant.harvestAnchor==null && plant.harvestDaysSource==null && positive(plant.harvestDays) ? 'registered' : '')
}
export function harvestForecast(plant, guide) {
  if (plant.harvestDaysSource==='manual' || plant.productionPlanId!=null && plant.harvestDaysSource!=='auto')
    return addDuration(resolveHarvestAnchorDate(plant,harvestForecastAnchor(plant,guide)),plant.harvestDays,plant.harvestDurationUnit||'days')
  const anchor=guideHarvestAnchor(guide)
  const duration=guideDuration(guide)
  // A confirmed reference with an unknown date must wait, not fall back to a different event.
  if (duration&&anchor) return addDuration(resolveHarvestAnchorDate(plant,anchor),duration.amount,duration.unit)
  // Preserve older manual-looking estimates only when not marked as automatic.
  if (isPerennial(plant,guide) && plant.harvestDaysSource==null) return null
  if (guide?.calendar && !['sowing','transplant','planting','registered'].includes(plant.harvestAnchor)) return null
  if (plant.harvestDaysSource==null&&Number(plant.harvestDays)===90&&/\b(?:meses|mês|anos?)\b/i.test(guide?.harvest||'')) return null
  return plant.harvestDaysSource==null && positive(plant.harvestDays)?addDuration(resolveHarvestAnchorDate(plant,plant.harvestAnchor??'registered'),plant.harvestDays,plant.harvestDurationUnit||'days'):null
}
// Full production is an independent, optional grower-supplied estimate.
export function fullProductionDate(plant) {
  return addDuration(resolveHarvestAnchorDate(plant,plant.fullProductionAnchor??'registered'),plant.fullProductionAmount,plant.fullProductionUnit||'years')
}
export function fullProductionForecast(plant,guide) {
  if (!isPerennial(plant,guide) || phaseOf(plant)==='finished') return null
  const estimate=fullProductionDate(plant)
  const first=harvestForecast(plant,guide)
  return estimate && (!first || estimate>=first) ? estimate : null
}
export const hasProduced = (plant,guide) => Boolean(plant.lastHarvest || (isPerennial(plant,guide)&&(plant.alreadyProducing||phaseOf(plant)==='betweenHarvests')))
export const latestHarvestDate = (plant,guide) => [plant.lastHarvest,isPerennial(plant,guide)&&plant.alreadyProducing?plant.previousHarvestDate:null].filter(Boolean).sort().at(-1)||null
export function nextHarvestForecast(plant,guide) {
  if (!isPerennial(plant,guide)||!hasProduced(plant,guide)||phaseOf(plant)==='finished') return null
  return addDuration(latestHarvestDate(plant,guide),plant.recurringHarvestAmount,plant.recurringHarvestUnit||'months')
}
export function germinationForecast(plant,guide) {
  if (!isSeedStage(plant)||phaseOf(plant)!=='seed'||hasProduced(plant,guide)) return null
  const raw=guide?.calendar?.germination
  const days=guide?.calendar?(raw?.unit==='days'&&Number.isInteger(raw.min)&&raw.min>0&&Number.isInteger(raw.max)&&raw.max>=raw.min?raw.min:null):dayRange(guide?.germination,true)
  const sowed=resolveHarvestAnchorDate(plant,'sowing')
  return days&&sowed ? datePlus(sowed,days) : null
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
  const waterDates=new Map(data.plants.map(p=>[String(p.id),nextWateringDate(p,cleaned,data.care,today)]))
  const reviewDate=p=>{
    const last=cleaned.filter(t=>String(t.plantId)===String(p.id)&&taskKind(t)==='review'&&t.done).map(t=>taskBaseDate(t)).filter(validDate).sort().at(-1)
    const interval=Number(p.reviewMonths||6)
    return addDuration(last||p.plantedAt,Number.isInteger(interval)&&interval>0?interval:6,'months')
  }
  // Only remove pending, automatically generated tasks that no longer fit the actual phase.
  const tasks = cleaned.filter(t=>{
    const p=byPlant.get(String(t.plantId)), kind=taskKind(t)
    if (!kind || t.done || linked.has(t.id)) return true
    if (!p) return false
    const phase=phaseOf(p), baseDate=taskBaseDate(t)
    if (phase==='finished') return false
    if (kind==='review') return isPerennial(p,guideFor(p))&&baseDate===reviewDate(p)
    if (kind==='harvest'&&isPerennial(p,guideFor(p))&&baseDate>addDuration(today,6,'months')) return false
    if (kind==='watering') return t.wateringSchedule===true && baseDate===waterDates.get(String(p.id))
    if (kind==='germination') return germinationForecast(p,guideFor(p))===baseDate
    if (kind==='transplant') return !hasProduced(p,guideFor(p)) && ((phase==='unknown' && p.plantingMode!=='seedling') || phase==='seedling' && p.plantingMode==='nursery')
    if (kind==='harvest') {
      const guide=guideFor(p)
      if (t.harvestStage==='next') {
        return isPerennial(p,guide)&&hasProduced(p,guide)&&t.harvestAnchorDate===latestHarvestDate(p,guide)&&baseDate===nextHarvestForecast(p,guide)
      }
      if (hasProduced(p,guide)) return false
      if (isPerennial(p,guide)) {
        const forecast=phase==='harvesting'?p.phaseSince||today:harvestForecast(p,guide)
        return t.harvestStage==='first' && baseDate===forecast
      }
      if (p.harvestDaysSource==null && Number(p.harvestDays)===90 && /\b(?:meses|mês|anos?)\b/i.test(guide?.harvest||'') && p.productionPlanId==null) return false
      const forecast=phase==='harvesting' ? p.phaseSince||today : harvestForecast(p,guide)
      if (guide?.calendar || p.harvestDaysSource!=null || p.harvestAnchor!=null || (guideHarvestAnchor(guide)&&guideDuration(guide)) || phase==='harvesting') return forecast===baseDate
    }
    return true
  })
  const added=[]
  const has = (p,kind,match=()=>true) => [...tasks,...added].some(t=>String(t.plantId)===String(p.id)&&taskKind(t)===kind&&match(t))
  const add = (p,kind,date,title,type,notes,extra={}) => {
    if (!date) return
    added.push({id:nextRecordId([...tasks,...added]),plantId:p.id,title,type,date,notes,done:false,
      ...(kind==='watering'?{dailyWatering:true}:kind==='harvest'?{generatedHarvest:true}:{phaseTask:kind}), ...extra})
  }
  for (const p of data.plants) {
    const phase=phaseOf(p)
    if (phase==='finished') continue
    const guide=guideFor(p)
    const review=reviewDate(p)
    if(isPerennial(p,guide)&&review&&!has(p,'review',t=>!t.done&&taskBaseDate(t)===review))
      add(p,'review',review,'Verificar fase de '+p.name,'Observação','Confira o desenvolvimento, a saúde e a fase atual do cultivo.')
    const waterDate=waterDates.get(String(p.id))
    if (waterDate && !has(p,'watering',t=>!t.done && taskBaseDate(t)===waterDate))
      add(p,'watering',waterDate,'Verificar necessidade de rega de '+p.name,'Rega','Verifique a umidade do solo antes de regar. Intervalo: '+wateringInterval(p)+(wateringInterval(p)===1?' dia.':' dias.'),{wateringSchedule:true})
    const germination=germinationForecast(p,guide)
    if (germination && !has(p,'germination'))
      add(p,'germination',germination,'Verificar germinação de '+p.name,'Observação','Referência da biblioteca: '+guide.germination+'. Acompanhe a emergência; o prazo pode variar.')
    if (!hasProduced(p,guide) && phase==='seedling' && p.plantingMode==='nursery' && !has(p,'transplant'))
      add(p,'transplant',p.phaseSince||today,'Avaliar se a muda está pronta para o transplantio: '+p.name,'Observação','Observe o desenvolvimento da muda antes de transplantar. Atualize a fase e a data quando fizer o transplantio.')
    if (!hasProduced(p,guide) && !has(p,'harvest',t=>t.harvestStage!=='next')) {
      const date=phase==='harvesting' ? p.phaseSince||today : harvestForecast(p,guide)
      const perennial=isPerennial(p,guide)
      if(!perennial||date<=addDuration(today,6,'months')) add(p,'harvest',date,perennial?'Verificar primeira colheita de '+p.name:'Verificar previsão de colheita de '+p.name,'Colheita','Confira o ponto de colheita pelo desenvolvimento real do cultivo. A data é uma estimativa.',{harvestStage:'first'})
    }
    if (hasProduced(p,guide) && isPerennial(p,guide)) {
      const date=nextHarvestForecast(p,guide), anchor=latestHarvestDate(p,guide)
      if (date && date<=addDuration(today,6,'months') && !has(p,'harvest',t=>t.harvestStage==='next' && t.harvestAnchorDate===anchor && taskBaseDate(t)===date))
        add(p,'harvest',date,'Acompanhar próxima colheita de '+p.name,'Colheita','Estimativa calculada a partir da última colheita e do intervalo informado. Ajuste conforme a safra e as condições do cultivo.',{harvestStage:'next',harvestAnchorDate:anchor})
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
