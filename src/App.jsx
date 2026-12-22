import { useEffect, useMemo, useState } from 'react'
import { Sprout, Plus, Sun, Droplets, Leaf, CalendarDays, Search, ChevronRight, X, Check, Flower2, Shovel, Crown } from 'lucide-react'

const starter = [
  { id: 1, name: 'Tomate', variety: 'Cereja', plantedAt: '2026-12-10', stage: 'Crescimento', water: 'Hoje', emoji: '🍅' },
  { id: 2, name: 'Manjericão', variety: 'Verde', plantedAt: '2026-12-14', stage: 'Muda', water: 'Amanhã', emoji: '🌿' },
]
const readPlants = () => {
  try { return JSON.parse(localStorage.getItem('meu-plantio-plants')) ?? starter }
  catch { return starter }
}
const today = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' }).format(new Date())

export default function App() {
  const [plants, setPlants] = useState(readPlants)
  const [tab, setTab] = useState('Início')
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ name: '', variety: '', plantedAt: new Date().toISOString().slice(0,10) })
  useEffect(() => localStorage.setItem('meu-plantio-plants', JSON.stringify(plants)), [plants])
  const filtered = useMemo(() => plants.filter(p => (p.name + ' ' + p.variety).toLowerCase().includes(search.toLowerCase())), [plants, search])
  const addPlant = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    setPlants(prev => [{ id: Date.now(), ...form, stage: 'Recém-plantado', water: 'Definir', emoji: '🌱' }, ...prev])
    setForm({ name: '', variety: '', plantedAt: new Date().toISOString().slice(0,10) })
    setShowForm(false); setTab('Plantios')
  }
  const removePlant = (id) => setPlants(prev => prev.filter(p => p.id !== id))
  const markWatered = (id) => setPlants(prev => prev.map(p => p.id === id ? { ...p, water: 'Regada hoje' } : p))
  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Sprout size={22}/></div><div><strong>Meu Plantio</strong><span>Seu cultivo, bem cuidado.</span></div></div>
      <button className="icon-button" aria-label="Premium" onClick={() => alert('A área Premium será implementada em uma próxima etapa.')}><Crown size={19}/></button>
    </header>
    <main>
      {tab === 'Início' && <>
        <section className="welcome"><div><span className="eyebrow">{today}</span><h1>Olá! Como está<br/>sua plantação?</h1><p>Um pouquinho de cuidado faz tudo crescer.</p></div><div className="sun-art"><Sun size={34}/><span>☘</span></div></section>
        <section className="stats">
          <div className="stat-card"><span className="stat-icon green"><Sprout size={18}/></span><strong>{plants.length}</strong><small>Plantios ativos</small></div>
          <div className="stat-card"><span className="stat-icon blue"><Droplets size={18}/></span><strong>{plants.filter(p=>p.water==='Hoje'||p.water==='Definir').length}</strong><small>Cuidados hoje</small></div>
        </section>
        <div className="section-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Seus plantios</h2></div><button className="text-button" onClick={()=>setTab('Plantios')}>Ver todos <ChevronRight size={16}/></button></div>
        {plants.length ? <div className="plant-list">{plants.slice(0,3).map(p=><PlantCard key={p.id} plant={p} onWater={markWatered}/>)}</div> : <Empty onAdd={()=>setShowForm(true)}/>}
        <section className="tip"><div className="tip-icon"><Sun size={20}/></div><div><b>Dica do dia</b><p>Observe suas plantas diariamente. Folhas, solo e iluminação ajudam a identificar o que elas precisam.</p></div></section>
      </>}
      {tab === 'Plantios' && <>
        <div className="page-title"><span className="eyebrow">SEU ESPAÇO VERDE</span><h1>Meus plantios</h1><p>Acompanhe cada planta de perto.</p></div>
        <label className="search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar planta..."/></label>
        {filtered.length ? <div className="plant-list">{filtered.map(p=><PlantCard key={p.id} plant={p} onWater={markWatered} onRemove={removePlant}/>)}</div> : <Empty onAdd={()=>setShowForm(true)}/>}
      </>}
      {tab === 'Calendário' && <div className="page-title"><span className="eyebrow">ORGANIZAÇÃO</span><h1>Calendário</h1><p>Seus cuidados em um só lugar.</p><div className="coming"><CalendarDays size={28}/><b>Seu calendário está sendo preparado</b><span>Na próxima etapa vamos adicionar regas, adubação e previsão de colheita.</span></div></div>}
      {tab === 'Cuidados' && <div className="page-title"><span className="eyebrow">ROTINA DE CULTIVO</span><h1>Cuidados</h1><p>Pequenas ações fazem a diferença.</p><div className="care-grid"><div><Droplets/><b>Rega</b><span>Registre quando molhar suas plantas.</span></div><div><Shovel/><b>Adubação</b><span>Acompanhe a nutrição do solo.</span></div><div><Flower2/><b>Colheita</b><span>Registre suas colheitas.</span></div></div></div>}
    </main>
    <button className="fab" onClick={()=>setShowForm(true)} aria-label="Adicionar plantio"><Plus size={25}/></button>
    <nav className="bottom-nav">{[['Início',Sprout],['Plantios',Leaf],['Cuidados',Droplets],['Calendário',CalendarDays]].map(([label,Icon])=><button key={label} className={tab===label?'active':''} onClick={()=>setTab(label)}><Icon size={20}/><span>{label}</span></button>)}</nav>
    {showForm && <div className="modal-backdrop" onClick={()=>setShowForm(false)}><form className="modal" onSubmit={addPlant} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">NOVO CULTIVO</span><h2>Adicionar plantio</h2></div><button type="button" className="icon-button" onClick={()=>setShowForm(false)}><X size={20}/></button></div><label>Nome da planta<input required autoFocus placeholder="Ex.: Tomate" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Variedade (opcional)<input placeholder="Ex.: Cereja" value={form.variety} onChange={e=>setForm({...form,variety:e.target.value})}/></label><label>Data do plantio<input type="date" value={form.plantedAt} onChange={e=>setForm({...form,plantedAt:e.target.value})}/></label><button className="primary-button" type="submit"><Check size={18}/> Salvar plantio</button></form></div>}
  </div>
}
function PlantCard({plant,onWater,onRemove}) {
 return <article className="plant-card"><div className="plant-emoji">{plant.emoji||'🌱'}</div><div className="plant-info"><b>{plant.name}</b><span>{plant.variety||'Meu cultivo'} · {plant.stage}</span><small><Droplets size={13}/> {plant.water}</small></div><div className="plant-actions"><button title="Marcar como regada" onClick={()=>onWater(plant.id)}><Droplets size={17}/></button>{onRemove&&<button title="Excluir plantio" onClick={()=>onRemove(plant.id)}><X size={17}/></button>}</div></article>
}
function Empty({onAdd}) { return <div className="empty"><span>🌱</span><b>Nenhum plantio por aqui ainda</b><p>Adicione sua primeira planta para começar.</p><button className="primary-button" onClick={onAdd}><Plus size={17}/> Adicionar planta</button></div> }