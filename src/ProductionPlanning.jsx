import { useMemo, useState } from 'react'
import { guideDuration } from './cultivation.js'
import { daysText } from './plantHelpers.js'
import { CalendarDays, Plus, Sprout, Pause, Play, Trash2, CheckCircle2 } from 'lucide-react'

const todayISO = () => {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
const plusDays = (date, days) => {
  const d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + Number(days || 0))
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
const formatDate = value => value ? new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(value+'T12:00:00')) : '—'
const emptyForm = () => ({ cropName:'', intervalDays:'15', startDate:todayISO(), harvestDays:'', lotQuantity:'', unit:'maços', targetQuantity:'', targetPeriod:'semana', notes:'' })

export default function ProductionPlanning({ plans, cropGuides, onSave, onUpdate, onRegisterLot }) {
  const [form, setForm] = useState(emptyForm)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const crops = useMemo(() => (cropGuides || []).filter(item => item.name).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')), [cropGuides])
  const filteredCrops = crops.filter(item => item.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')))

  const handleCropInput = name => {
    const guide = crops.find(item => item.name.toLocaleLowerCase('pt-BR') === name.trim().toLocaleLowerCase('pt-BR'))
    const duration=guideDuration(guide)
    const confirmed=['plantio','semeadura'].includes(String(guide?.harvestAnchor||'').toLocaleLowerCase('pt-BR').trim())
    setForm(prev => ({ ...prev, cropName:name, harvestDays:confirmed && duration?.unit==='days' ? String(duration.amount) : '' }))
    setSearch(name)
  }
  const save = event => {
    event.preventDefault()
    if (!form.cropName || Number(form.intervalDays) < 1 || Number(form.harvestDays) < 1) return
    const plan = {
      id:Date.now(),
      cropName:form.cropName,
      intervalDays:Number(form.intervalDays),
      startDate:form.startDate,
      harvestDays:Number(form.harvestDays),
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

  return <section>
    <div className="page-title">
      <span className="eyebrow">PLANEJAMENTO DA PRODUÇÃO</span>
      <h1>Produção contínua</h1>
      <p>Organize plantios em etapas para distribuir as colheitas ao longo do tempo.</p>
    </div>
    <div className="detail-note">
      <b>Como funciona</b>
      <p>Escolha a cultura, defina o intervalo entre os plantios e a previsão de colheita. O aplicativo monta os próximos lotes. Quando plantar de verdade, registre o lote para acompanhar seu desenvolvimento em Meus plantios.</p>
    </div>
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
      <label>Data do primeiro plantio<input type="date" value={form.startDate} onChange={event=>setForm({...form,startDate:event.target.value})} required/></label>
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
        const registered = plan.registeredLots || []
        const lots = Array.from({length:Math.max(8,Number(plan.lotsAhead)||8)},(_,index)=>({index,plantingDate:plusDays(plan.startDate,index*Number(plan.intervalDays)),harvestDate:plusDays(plan.startDate,index*Number(plan.intervalDays)+Number(plan.harvestDays))}))
        const nextLot = lots.find(lot=>!registered.includes(lot.index))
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
          {plan.notes && <p className="muted">{plan.notes}</p>}
          <h3>Próximos lotes</h3>
          {lots.map(lot => <div className="production-lot" key={lot.index}>
            <div className="production-lot-number">{lot.index+1}</div>
            <div className="production-lot-info"><b>Plantio: {formatDate(lot.plantingDate)}</b><span>Colheita estimada: {formatDate(lot.harvestDate)}</span></div>
            {registered.includes(lot.index) ? <span className="lot-registered"><CheckCircle2 size={15}/> Registrado</span> : plan.active && <button className="mini-action" onClick={()=>onRegisterLot(plan,lot.index,lot.plantingDate)} aria-label={'Registrar lote '+(lot.index+1)}><Plus size={17}/></button>}
          </div>)}
          <div className="production-actions"><button className="secondary-button" onClick={()=>updatePlan(plan.id,{lotsAhead:Math.max(8,Number(plan.lotsAhead)||8)+8})}><Plus size={15}/> Adicionar mais 8 lotes</button>
            <button className="secondary-button" onClick={()=>updatePlan(plan.id,{active:!plan.active})}>{plan.active?<Pause size={15}/>:<Play size={15}/>} {plan.active?'Pausar':'Retomar'}</button>
            <button className="danger-button" onClick={()=>removePlan(plan.id)}><Trash2 size={15}/> Excluir planejamento</button>
          </div>
          {nextLot && <p className="muted">Próximo lote previsto para {formatDate(nextLot.plantingDate)}. As datas são estimativas e podem ser ajustadas conforme clima, água, solo e desenvolvimento da cultura.</p>}
        </article>
      })}
    </div>
    <p className="muted">Os intervalos são definidos por você. A biblioteca pode sugerir o ciclo de colheita quando houver essa informação, mas a época adequada e a produtividade variam conforme variedade, região, manejo e clima. O planejamento não garante disponibilidade contínua de colheita.</p>
  </section>
}

