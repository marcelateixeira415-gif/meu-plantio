import { useMemo, useState } from 'react'
import { guideDuration, guideHarvestAnchor, harvestAnchors, harvestAnchorLabel, harvestForecast, resolveHarvestAnchorDate, findGuide, phaseOf, phaseLabel, totalsByUnit, nextHarvestForecast, hasProduced } from './cultivation.js'
import { productionLots, productionLotTask, MAX_LOTS } from './production.js'
import { validDate } from './calendar.js'
import { daysText, nextRecordId } from './plantHelpers.js'
import { CalendarDays, Plus, Sprout, Pause, Play, Trash2, CheckCircle2 } from 'lucide-react'

const todayISO = () => {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
const formatDate = value => value ? new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(value+'T12:00:00')) : '—'
const emptyForm = () => ({ cropName:'', intervalDays:'15', startDate:todayISO(), harvestDays:'', harvestAnchor:'planting', lotQuantity:'', unit:'maços', targetQuantity:'', targetPeriod:'semana', notes:'' })

export default function ProductionPlanning({ plans, plants, tasks, care, cropGuides, onSave, onUpdate, onRegisterLot, onOpenPlant }) {
  const [form, setForm] = useState(emptyForm)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const crops = useMemo(() => (cropGuides || []).filter(item => item.name).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')), [cropGuides])
  const filteredCrops = crops.filter(item => item.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')))

  const handleCropInput = name => {
    const guide = crops.find(item => item.name.toLocaleLowerCase('pt-BR') === name.trim().toLocaleLowerCase('pt-BR'))
    const duration=guideDuration(guide)
    const anchor=guideHarvestAnchor(guide)
    setForm(prev => ({ ...prev, cropName:name, harvestAnchor:anchor||'planting', harvestDays:anchor && duration?.unit==='days' ? String(duration.amount) : '' }))
    setSearch(name)
  }
  const save = event => {
    event.preventDefault()
    if (!form.cropName.trim()||!validDate(form.startDate)||!Number.isInteger(Number(form.intervalDays))||Number(form.intervalDays)<1||Number(form.intervalDays)>365||!Number.isInteger(Number(form.harvestDays))||Number(form.harvestDays)<1||Number(form.harvestDays)>36500) return
    const plan = {
      id:nextRecordId(plans),
      cropName:form.cropName.trim(),
      intervalDays:Number(form.intervalDays),
      startDate:form.startDate,
      harvestDays:Number(form.harvestDays),
      harvestAnchor:form.harvestAnchor,
      lotQuantity:form.lotQuantity ? Number(form.lotQuantity) : null,
      unit:form.unit,
      targetQuantity:form.targetQuantity ? Number(form.targetQuantity) : null,
      targetPeriod:form.targetPeriod,
      notes:form.notes.trim(),
      active:true,
      registeredLots:[],
      lotsAhead:8,
      createdAt:todayISO()
    }
    onSave(plan)
    setForm(emptyForm())
    setSearch('')
    setShowForm(false)
  }
  const updatePlan = (id, patch) => onUpdate(plans.map(plan => plan.id === id ? {...plan,...patch} : plan))
  const removePlan = id => {
    if (window.confirm('Excluir este planejamento? Os plantios já registrados continuarão em Meus plantios.')) onUpdate(plans.filter(plan=>plan.id!==id))
  }

  return <section className="production-page">
    <div className="page-title">
      <span className="eyebrow">PLANEJAMENTO DA PRODUÇÃO</span>
      <h1>Produção contínua</h1>
      <p>Organize plantios em etapas para distribuir as colheitas ao longo do tempo.</p>
    </div>
    <details className="detail-note production-help">
      <summary>Como funciona</summary>
      <p>Escolha a cultura, defina o intervalo entre os plantios e a previsão de colheita. O aplicativo monta os próximos lotes. Os lotes previstos entram no calendário. Registre a data real ou vincule um plantio já cadastrado para acompanhar o desenvolvimento, as colheitas e as perdas.</p>
    </details>
    <button className="primary-button full-button" onClick={()=>setShowForm(value=>!value)}><Plus size={18}/>{showForm?'Fechar cadastro':'Criar planejamento'}</button>
    {showForm && <form className="production-form" onSubmit={save}>
      <label>Qual cultura deseja produzir?
        <input value={search} onChange={event=>handleCropInput(event.target.value)} list="production-crops" placeholder="Digite ou escolha uma cultura" required/>
        <datalist id="production-crops">{filteredCrops.map(item=><option key={item.name} value={item.name}/>)}</datalist>
      </label>
      <div className="form-two">
        <label>Intervalo entre plantios (dias)<input type="number" min="1" max="365" value={form.intervalDays} onChange={event=>setForm({...form,intervalDays:event.target.value})} required/></label>
        <label>Tempo estimado até colher (dias)<input type="number" min="1" max="36500" value={form.harvestDays} onChange={event=>setForm({...form,harvestDays:event.target.value})} required/></label>
      </div>
      <label>Início do prazo de colheita<select value={form.harvestAnchor} onChange={event=>setForm({...form,harvestAnchor:event.target.value,harvestDays:''})}>{harvestAnchors.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Data prevista do primeiro lote<input type="date" value={form.startDate} onChange={event=>setForm({...form,startDate:event.target.value})} required/></label>
      <div className="form-two">
        <label>Quantidade estimada por lote<input type="number" min="0" step="0.1" value={form.lotQuantity} onChange={event=>setForm({...form,lotQuantity:event.target.value})} placeholder="Opcional"/></label>
        <label>Unidade<select value={form.unit} onChange={event=>setForm({...form,unit:event.target.value})}>{['maços','kg','g','unidades','caixas','bandejas','sacas','litros'].map(unit=><option key={unit}>{unit}</option>)}</select></label>
      </div>
      <div className="form-two">
        <label>Meta de produção por período<input type="number" min="0" step="0.1" value={form.targetQuantity} onChange={event=>setForm({...form,targetQuantity:event.target.value})} placeholder="Opcional"/></label>
        <label>Período da meta<select value={form.targetPeriod} onChange={event=>setForm({...form,targetPeriod:event.target.value})}><option value="semana">Por semana</option><option value="mês">Por mês</option></select></label>
      </div>
      {Number(form.targetQuantity)>0 && Number(form.lotQuantity)>0 && <p className="muted">Com a quantidade informada, seriam necessários aproximadamente {Math.ceil(Number(form.targetQuantity)/Number(form.lotQuantity))} {Math.ceil(Number(form.targetQuantity)/Number(form.lotQuantity))===1?'lote colhido':'lotes colhidos'} por {form.targetPeriod} para alcançar a meta. É uma conta de referência baseada na produção estimada por lote.</p>}
      <label>Observações (opcional)<textarea rows="2" value={form.notes} onChange={event=>setForm({...form,notes:event.target.value})} placeholder="Ex.: canteiro, variedade, época de maior procura..."/></label>
      <button className="primary-button full-button" type="submit"><CheckCircle2 size={18}/> Salvar planejamento</button>
    </form>}
    {!plans.length && !showForm && <div className="empty"><Sprout size={34}/><b>Nenhum planejamento criado</b><p>Crie um planejamento para começar a distribuir seus plantios e colheitas.</p></div>}
    <div className="production-plans">
      {plans.map(plan => {
        const lots=productionLots(plan,plants)
        const linked=lots.flatMap(lot=>lot.plants)
        const linkedIds=new Set(linked.map(p=>String(p.id)))
        const records=care.filter(c=>linkedIds.has(String(c.plantId)))
        const harvested=totalsByUnit(records.filter(c=>c.type==='Colheita'))
        const losses=totalsByUnit(records.filter(c=>c.type==='Perda'))
        const registeredCount=lots.filter(lot=>lot.plants.length).length
        const nextLot=lots.find(lot=>!lot.plants.length)
        const totalsText=totals=>totals.map(t=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(t.quantity)+' '+t.unit).join(' · ')
        return <article className="production-plan-card" key={plan.id}>
          <div className="production-plan-head">
            <div className="production-icon"><Sprout size={21}/></div>
            <div className="production-plan-title"><b>{plan.cropName}</b><span>{Number(plan.intervalDays)===1?'Um lote por dia':'Um lote a cada '+daysText(plan.intervalDays)} · colheita estimada em {daysText(plan.harvestDays)}</span></div>
            <span className={'production-status '+(plan.active?'active':'paused')}>{plan.active?'Ativo':'Pausado'}</span>
          </div>
          {(plan.targetQuantity || plan.lotQuantity) && <div className="production-meta">
            {plan.lotQuantity ? <span>Por lote: {plan.lotQuantity} {plan.unit}</span> : null}
            {plan.targetQuantity ? <span>Meta: {plan.targetQuantity} {plan.unit}/{plan.targetPeriod}</span> : null}
          </div>}
          {plan.harvestAnchor&&<p className="muted">Prazo contado a partir de: {harvestAnchorLabel(plan.harvestAnchor).toLowerCase()}.</p>}
          {plan.notes && <p className="muted">{plan.notes}</p>}
          <div className="production-meta production-counts"><span>{registeredCount} {registeredCount===1?'lote registrado':'lotes registrados'}</span><span>{lots.length-registeredCount} {lots.length-registeredCount===1?'lote previsto':'lotes previstos'}</span></div>
          {(harvested.length>0||losses.length>0)&&<div className="detail-note"><b>Resultado dos plantios vinculados</b>{harvested.length>0&&<p>Colhido: {totalsText(harvested)}</p>}{losses.length>0&&<p>Perdas: {totalsText(losses)}</p>}</div>}
          <h3>Lotes e acompanhamento</h3>
          {lots.map(lot => {
            const reminder=productionLotTask(tasks,plan,lot.index)
            return <div className="production-lot" key={lot.index}>
              <div className="production-lot-number">{lot.index+1}</div>
              <div className="production-lot-info">
                <b>Plantio previsto: {formatDate(lot.plantingDate)}</b>
                <span>Colheita planejada: {formatDate(lot.harvestDate)}</span>
                {!lot.plants.length&&reminder&&reminder.date!==lot.plantingDate&&<span>Lembrete reprogramado: {formatDate(reminder.date)}</span>}
                {lot.plants.map(plant=>{
                  const guide=findGuide(cropGuides,plant)
                  const actualStart=plan.harvestAnchor?resolveHarvestAnchorDate(plant,plan.harvestAnchor):plant.plantedAt
                  const actualHarvest=care.filter(c=>String(c.plantId)===String(plant.id)&&c.type==='Colheita')
                  const latest=[plant.lastHarvest,...actualHarvest.map(c=>c.date)].filter(Boolean).sort().at(-1)
                  const forecast=phaseOf(plant)==='finished'?null:hasProduced(plant,guide)?nextHarvestForecast(plant,guide):harvestForecast(plant,guide)
                  return <div className="production-linked" key={plant.id}>
                    <strong>{plant.name}{plant.variety?' · '+plant.variety:''}</strong>
                    <span>{actualStart?'Início real do lote: '+formatDate(actualStart):'Marco do lote ainda não informado'} · {phaseLabel(plant)}</span>
                    {latest&&<span>Última colheita registrada: {formatDate(latest)}</span>}
                    {!latest&&forecast&&<span>Previsão atual do plantio: {formatDate(forecast)}</span>}
                    {latest&&forecast&&<span>Próxima previsão: {formatDate(forecast)}</span>}
                    {totalsByUnit(actualHarvest).length>0&&<span>Colhido: {totalsText(totalsByUnit(actualHarvest))}</span>}
                    <button className="text-button" onClick={()=>onOpenPlant(plant.id)}>Abrir plantio</button>
                  </div>
                })}
              </div>
              {lot.plants.length>0?<span className="lot-registered"><CheckCircle2 size={15}/> Registrado</span>:plan.active&&<button className="mini-action" onClick={()=>onRegisterLot(plan,lot.index)} aria-label={'Registrar ou vincular lote '+(lot.index+1)} title="Registrar ou vincular lote"><Plus size={17}/></button>}
            </div>
          })}
          <div className="production-actions"><button className="secondary-button" disabled={lots.length>=MAX_LOTS} onClick={()=>updatePlan(plan.id,{lotsAhead:Math.min(MAX_LOTS,lots.length+8)})}><Plus size={15}/> Adicionar mais 8 lotes</button>
            <button className="secondary-button" onClick={()=>updatePlan(plan.id,{active:!plan.active})}>{plan.active?<Pause size={15}/>:<Play size={15}/>} {plan.active?'Pausar':'Retomar'}</button>
            <button className="danger-button" onClick={()=>removePlan(plan.id)}><Trash2 size={15}/> Excluir planejamento</button>
          </div>
          {nextLot && <p className="muted">Próximo lote previsto para {formatDate(nextLot.plantingDate)}. As datas são estimativas e podem ser ajustadas conforme clima, água, solo e desenvolvimento da cultura.</p>}
        </article>
      })}
    </div>
    <p className="muted">Quando todos os lotes exibidos forem registrados, o planejamento abre mais oito automaticamente (até 1.000 lotes por planejamento). Os intervalos são definidos por você. A biblioteca pode sugerir o ciclo de colheita quando houver essa informação, mas a época adequada e a produtividade variam conforme variedade, região, manejo e clima. O planejamento não garante disponibilidade contínua de colheita.</p>
  </section>
}

