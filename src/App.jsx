import { useEffect, useMemo, useRef, useState } from 'react'
import { loadPlanilhaCultivos } from './data/planilhaCultivos'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import ProductionPlanning from './ProductionPlanning.jsx'
import { detachMissingFinancialLinks, financialPlantLabel, financialRecordPatch } from './finance.js'
import { readBackupData } from './backup.js'
import { regions, growingLocation, normalizeGrowingLocation, regionalGuidance, locationStorageKey, zarcUrl } from './data/regionalGuidance.js'
import { availableProductionLot, findProductionPlan, sameCrop, linkablePlants, linkProductionPlant, createProductionPlant, unlinkProductionPlant, updateProductionPlans, syncRegisteredLots, reconcileProductionTasks } from './production.js'
import { cleanAutomaticTasks, nextRecordId, copyPlantForm, wateringIntervalText } from './plantHelpers.js'
import { phases, phaseOf, phaseLabel, defaultPhase, propagationMethods, propagationOf, propagationLabel, isSeedStage, findGuide, harvestForecast, harvestForecastAnchor, harvestAnchors, harvestAnchorLabel, resolveHarvestAnchorDate, fullProductionDate, fullProductionForecast, nextHarvestForecast, hasProduced, latestHarvestDate, cycleOf, cycleLabels, durationUnits, reconcileCultivationTasks, units, lossReasons, recordDescription, totalsByUnit, applyCareRecord, deleteCareRecord, taskKind } from './cultivation.js'
import { buildCalendarNotifications, replaceCalendarNotifications, completeCalendarTask, canRescheduleTask, suggestRescheduling, applyRescheduling } from './calendar.js'
import { StatusBar, Style } from '@capacitor/status-bar'

import {
  Sprout, Plus, Sun, Droplets, Leaf, CalendarDays, Search, ChevronRight,
  X, Check, Flower2, Shovel, Pencil, Trash2, BookOpen, Clock3,
  ClipboardList, CircleCheck, CalendarPlus, ArrowLeft, Camera, Heart,
  CloudSun, Scissors, Apple, Filter, Info, Settings, MoreVertical, Copy, AlertTriangle
} from 'lucide-react'

const STORAGE_KEY = 'meu-plantio-dados-v2'
const todayISO = () => {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
const formatMoney = (value) => new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(value)||0)
const formatDate = (value) => { const date=new Date(value+'T12:00:00'); return value && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('pt-BR', {day:'2-digit',month:'short',year:'numeric'}).format(date) : 'Não informada' }
const loadData = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved) return syncRegisteredLots(detachMissingFinancialLinks({ plants: saved.plants || [], care: saved.care || [], tasks: cleanAutomaticTasks(saved.tasks || [], saved.care || []), diary: saved.diary || [], expenses: saved.expenses || [], revenues: saved.revenues || [], productionPlans: saved.productionPlans || [] }))
    const oldPlants = JSON.parse(localStorage.getItem('meu-plantio-plants') || '[]')
    return { plants: oldPlants, care: [], tasks: [], diary: [], expenses: [], revenues: [], productionPlans: [] }
  } catch { return { plants: [], care: [], tasks: [], diary: [], expenses: [], revenues: [], productionPlans: [] } }
}
const reconcileAllTasks=(data,guides,today)=>{
  const tasks=reconcileCultivationTasks(data,guides,today)
  return reconcileProductionTasks({...data,tasks})
}
const careTypes = [
  { value:'Rega', icon:Droplets }, { value:'Adubação', icon:Shovel },
  { value:'Poda', icon:Scissors }, { value:'Colheita', icon:Apple },
  { value:'Observação', icon:BookOpen }, { value:'Perda', icon:AlertTriangle }, {value:'Morte de plantas',icon:AlertTriangle}, {value:'Reposição de mudas',icon:Sprout}
]

function compressPlantPhoto(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const scale = Math.min(1, 1000 / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(image.width * scale)
      canvas.height = Math.round(image.height * scale)
      const context = canvas.getContext('2d')
      if (!context) { URL.revokeObjectURL(objectUrl); reject(new Error('Não foi possível processar a foto.')); return }
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(objectUrl)
      resolve(canvas.toDataURL('image/jpeg', 0.72))
    }
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('Não foi possível abrir esta imagem.')) }
    image.src = objectUrl
  })
}

const populationEvent = type => ['Morte de plantas','Reposição de mudas'].includes(type)
function populationSummary(plant,care) {
  const count=v=>v===''||v==null||!Number.isSafeInteger(Number(v))||Number(v)<0?null:Number(v)
  const initial=count(plant.initialQuantity)
  const base=count(plant.establishedQuantity)??(plant.populationUnit==='sementes'?count(plant.germinatedQuantity):['mudas','pés'].includes(plant.populationUnit)?initial:null)
  const events=care.filter(c=>Number(c.plantId)===Number(plant.id)&&populationEvent(c.type))
  const sum=type=>events.filter(c=>c.type===type).reduce((a,c)=>a+Number(c.quantity||0),0)
  const deaths=sum('Morte de plantas'), replacements=sum('Reposição de mudas')
  const total=base==null?null:base+replacements
  return {deaths,replacements,alive:total==null?null:total-deaths,rate:total>0?100*(total-deaths)/total:null}
}

function reconcilePopulation(data) {
  const plants=data.plants.map(p=>{
    const pop=populationSummary(p,data.care)
    if(pop.alive===0&&pop.deaths>0&&(!p.populationLost||p.status!=='Finalizado')) return {...p,status:'Finalizado',populationLost:true,phaseBeforeLoss:p.phase}
    if(p.populationLost&&pop.alive>0) return {...p,status:'Ativo',populationLost:false,phase:p.phaseBeforeLoss||'growth'}
    return p
  })
  const lost=new Set(plants.filter(p=>p.populationLost).map(p=>String(p.id)))
  return {...data,plants,tasks:data.tasks.filter(t=>t.done||!lost.has(String(t.plantId)))}
}

const emptyPlant = () => ({ reviewMonths:6, initialQuantity:'', populationUnit:'mudas', germinatedQuantity:'', establishedQuantity:'', name:'', variety:'', plantingMode:'', propagationMethod:'unknown', sowingDate:'', plantedAt:todayISO(), location:'', wateringDays:'2', harvestDays:'', harvestDaysSource:'auto', harvestDurationUnit:'days', harvestAnchor:'', fullProductionAmount:'', fullProductionUnit:'years', fullProductionAnchor:'', cycleType:'auto', recurringHarvestAmount:'', recurringHarvestUnit:'months', alreadyProducing:false, previousHarvestDate:'', phase:'unknown', notes:'', photo:'' })
export default function App() {
  const [data, setData] = useState(loadData)
  const [cropGuides, setCropGuides] = useState([])
  const [guidesReady, setGuidesReady] = useState(false)
  const [cultivationRegion,setCultivationRegion] = useState(()=>normalizeGrowingLocation(localStorage.getItem(locationStorageKey)))
  useEffect(()=>{ if(cultivationRegion)localStorage.setItem(locationStorageKey,cultivationRegion); else localStorage.removeItem(locationStorageKey) },[cultivationRegion])
  const [notificationTime, setNotificationTime] = useState(() => localStorage.getItem('meu-plantio-notification-time') || '08:00')
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => localStorage.getItem('meu-plantio-notifications-enabled') === 'true')
  const [calendarToday,setCalendarToday]=useState(todayISO)
  const [notificationRefresh,setNotificationRefresh]=useState(0)
  const notificationQueue=useRef(Promise.resolve())
  const [theme, setTheme] = useState(() => localStorage.getItem('meu-plantio-theme') || 'system')
  const [tab, setTab] = useState('Início')
  const [menuOpen, setMenuOpen] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [modal, setModal] = useState('')
  const [rescheduleDraft,setRescheduleDraft]=useState([])
  const [lotDraft,setLotDraft]=useState(null)
  const [lotPlantId,setLotPlantId]=useState('')
  const [editingId, setEditingId] = useState(null)
  const [duplicating, setDuplicating] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('Todas')
  const [libraryQuery, setLibraryQuery] = useState('')
  const [libraryCategory, setLibraryCategory] = useState('Todas')
  const [plantForm, setPlantForm] = useState(emptyPlant)
  const [careForm, setCareForm] = useState({ plantId:'', type:'Rega', date:todayISO(), notes:'', quantity:'', unit:'kg', reason:'' })
  const [editingCareId, setEditingCareId] = useState(null)
  const [reviewForm,setReviewForm]=useState(null)
  const [taskForm, setTaskForm] = useState({ plantId:'', title:'', type:'Rega', date:todayISO(), notes:'' })
  const [diaryForm, setDiaryForm] = useState({ plantId:'', date:todayISO(), title:'', notes:'' })
  const [financeForm, setFinanceForm] = useState({ plantId:'', date:todayISO(), category:'Sementes', description:'', amount:'', notes:'' })
  const [revenueForm, setRevenueForm] = useState({ plantId:'', date:todayISO(), description:'Venda da colheita', amount:'', quantity:'', notes:'' })
  const [editingExpenseId, setEditingExpenseId] = useState(null)
  const [editingRevenueId, setEditingRevenueId] = useState(null)

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(data)), [data])
  useEffect(() => {
    localStorage.setItem('meu-plantio-theme', theme)
    const resolvedTheme = theme === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme
    document.documentElement.dataset.theme = resolvedTheme
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: resolvedTheme === 'dark' ? Style.Dark : Style.Light }).catch(() => {})
      StatusBar.setBackgroundColor({ color: resolvedTheme === 'dark' ? '#1e2d23' : '#ffffff' }).catch(() => {})
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolvedTheme === 'dark' ? '#17231b' : '#28583a')
  }, [theme])
  useEffect(() => {
    if (theme !== 'system' || !window.matchMedia) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const updateTheme = () => { document.documentElement.dataset.theme = media.matches ? 'dark' : 'light'; if (Capacitor.isNativePlatform()) { StatusBar.setStyle({style:media.matches?Style.Dark:Style.Light}).catch(()=>{}); StatusBar.setBackgroundColor({color:media.matches?'#1e2d23':'#ffffff'}).catch(()=>{}) }; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', media.matches ? '#17231b' : '#28583a') }
    media.addEventListener?.('change', updateTheme)
    return () => media.removeEventListener?.('change', updateTheme)
  }, [theme])
  useEffect(() => {
    localStorage.setItem('meu-plantio-notification-time', notificationTime)
    localStorage.setItem('meu-plantio-notifications-enabled', String(notificationsEnabled))
  }, [notificationTime, notificationsEnabled])
  useEffect(() => { loadPlanilhaCultivos().then(setCropGuides).catch(() => setCropGuides([])).finally(()=>setGuidesReady(true)) }, [])
  useEffect(() => {
    const tick=()=>setCalendarToday(todayISO())
    const refresh=()=>{tick();setNotificationRefresh(n=>n+1)}
    const visible=()=>{if(document.visibilityState==='visible') refresh()}
    const timer=window.setInterval(tick,30000)
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',visible)
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',visible)}
  }, [])
  useEffect(() => {
    if (!guidesReady) return
    setData(prev => {
      const tasks=reconcileAllTasks(prev,cropGuides,calendarToday)
      return tasks===prev.tasks ? prev : {...prev,tasks}
    })
  }, [data.plants,data.tasks,data.care,data.productionPlans,cropGuides,guidesReady,calendarToday])
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !guidesReady) return
    let cancelled=false
    notificationQueue.current=notificationQueue.current.catch(()=>{}).then(async()=>{
      if(cancelled) return
      const tasks=reconcileAllTasks(data,cropGuides,calendarToday)
      const notifications=notificationsEnabled?buildCalendarNotifications({...data,tasks},notificationTime):[]
      await replaceCalendarNotifications(LocalNotifications,notifications,notificationsEnabled,()=>cancelled)
    }).catch(error=>console.warn('Não foi possível configurar as notificações locais:',error))
    return ()=>{cancelled=true}
  }, [data.plants,data.tasks,data.care,data.productionPlans,cropGuides,guidesReady,calendarToday,notificationTime,notificationsEnabled,notificationRefresh])
  const plants = data.plants
  const selectedPlant = plants.find(p => p.id === selectedId)
  const visiblePlants = useMemo(() => plants.filter(p => {
    const match = (p.name+' '+(p.variety||'')+' '+(p.location||'')).toLowerCase().includes(query.toLowerCase())
    const status = filter === 'Todas' || (filter === 'Ativos' ? p.status !== 'Finalizado' : p.status === 'Finalizado')
    return match && status
  }), [plants, query, filter])
  const todayTasks = data.tasks.filter(t => t.date === calendarToday && !t.done && !t.planPaused)
  const overdueTasks = data.tasks.filter(t => t.date < calendarToday && !t.done && !t.planPaused)
  const reschedulableOverdue=overdueTasks.filter(t=>canRescheduleTask(data,t))
  const upcomingTasks = data.tasks.filter(t => t.date >= calendarToday && !t.done && !t.planPaused).sort((a,b)=>a.date.localeCompare(b.date))
  const update = (key, value) => setData(prev => ({ ...prev, [key]: value }))
  const changeNotifications = async enabled => {
    if (!enabled) { setNotificationsEnabled(false); return }
    try {
      if (Capacitor.isNativePlatform()) {
        let permission = await LocalNotifications.checkPermissions()
        if (permission.display !== 'granted') permission = await LocalNotifications.requestPermissions()
        if (permission.display !== 'granted') {
          window.alert('As notificações não foram autorizadas. Você pode permitir nas configurações do Android.')
          setNotificationsEnabled(false)
          return
        }
      }
      setNotificationsEnabled(true)
    } catch (error) {
      window.alert('Não foi possível ativar as notificações neste aparelho.')
      setNotificationsEnabled(false)
    }
  }
  const deleteAllLocalData = async () => {
    if (!window.confirm('Apagar todos os plantios, fotos, cuidados, tarefas, planejamentos de produção contínua, diário e lançamentos financeiros deste aparelho? Essa ação não pode ser desfeita. Faça um backup antes, se quiser guardar seus dados.')) return
    try {
      if (Capacitor.isNativePlatform()) {
        notificationQueue.current=notificationQueue.current.catch(()=>{}).then(()=>replaceCalendarNotifications(LocalNotifications,[],false))
        await notificationQueue.current
      }
      ;['meu-plantio-dados-v2','meu-plantio-plants','meu-plantio-notification-time','meu-plantio-notifications-enabled',locationStorageKey].forEach(key => localStorage.removeItem(key))
      setData({ plants:[], care:[], tasks:[], diary:[], expenses:[], revenues:[], productionPlans:[] })
      setCultivationRegion('')
      setNotificationTime('08:00')
      setNotificationsEnabled(false)
      setSelectedId(null)
      setTab('Início')
      window.alert('Os dados locais do Meu Plantio foram apagados deste aparelho.')
    } catch (error) {
      window.alert('Não foi possível concluir a exclusão. Tente novamente.')
    }
  }
  const exportBackup = async () => {
    try {
      const backup = { app:'Meu Plantio', formatVersion:2, exportedAt:new Date().toISOString(), data, preferences:{ notificationTime, notificationsEnabled, cultivationRegion } }
      const json = JSON.stringify(backup,null,2)
      const filename = 'meu-plantio-backup-'+todayISO()+'.json'
      if (Capacitor.isNativePlatform()) {
        const file = await Filesystem.writeFile({ path:filename, data:json, directory:Directory.Cache, encoding:Encoding.UTF8 })
        await Share.share({ title:'Backup do Meu Plantio', text:'Guarde este arquivo em um local seguro.', url:file.uri, dialogTitle:'Salvar backup do Meu Plantio' })
        return
      }
      const blob = new Blob([json], {type:'application/json'})
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link); link.click(); link.remove()
      setTimeout(()=>URL.revokeObjectURL(url),1500)
      window.alert('Backup preparado. Guarde o arquivo JSON em um local seguro. Ele inclui seus plantios, fotos, cuidados, colheitas, perdas, tarefas, diário e financeiro.')
    } catch(error) {
      console.warn('Não foi possível exportar o backup:', error)
      window.alert('Não foi possível exportar o backup. Tente novamente.')
    }
  }
  const importBackup = event => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const backup = JSON.parse(String(reader.result||''))
        let safeData = readBackupData(backup)
        if (!window.confirm('Restaurar este backup? Os dados atuais deste aparelho serão substituídos pelos dados do arquivo.')) return
        safeData.tasks = cleanAutomaticTasks(safeData.tasks, safeData.care)
        safeData=syncRegisteredLots(detachMissingFinancialLinks(safeData))
        localStorage.setItem(STORAGE_KEY,JSON.stringify(safeData))
        if (backup.preferences?.notificationTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(backup.preferences.notificationTime)) setNotificationTime(backup.preferences.notificationTime)
        if (typeof backup.preferences?.notificationsEnabled === 'boolean') setNotificationsEnabled(backup.preferences.notificationsEnabled)
        if (backup.preferences && Object.prototype.hasOwnProperty.call(backup.preferences,'cultivationRegion')) setCultivationRegion(normalizeGrowingLocation(backup.preferences.cultivationRegion))
        setData(safeData); setSelectedId(null); setModal('')
        window.alert('Backup restaurado. Confira seus plantios e registros.')
      } catch(error) { window.alert('Este arquivo não parece ser um backup válido do Meu Plantio. Seus dados atuais foram mantidos.') }
      finally { event.target.value = '' }
    }
    reader.onerror = () => { window.alert('Não foi possível ler o arquivo selecionado.'); event.target.value = '' }
    reader.readAsText(file)
  }

  const openNewPlant = () => { setLotDraft(null); setDuplicating(false); setEditingId(null); setPlantForm(emptyPlant()); setModal('plant') }
  const openDuplicatePlant = plant => { setLotDraft(null); setEditingId(null); setDuplicating(true); setPlantForm({...copyPlantForm(plant, emptyPlant(), {perennial:cycleOf(plant,findGuide(cropGuides,plant))==='perennial'}),propagationMethod:propagationOf(plant),phase:defaultPhase(plant.plantingMode,propagationOf(plant)),harvestAnchor:plant.harvestAnchor??(plant.harvestDays?'registered':''),fullProductionAnchor:plant.fullProductionAnchor??(plant.fullProductionAmount?'registered':'')}); setModal('plant') }
  const openEditPlant = plant => {
    setLotDraft(null); setDuplicating(false); setEditingId(plant.id)
    const perennial=cycleOf(plant,findGuide(cropGuides,plant))==='perennial'
    const legacyUnconfirmed=perennial&&plant.harvestDaysSource==null&&plant.productionPlanId==null
    setPlantForm({...emptyPlant(),...plant,plantingMode:plant.plantingMode||'other',propagationMethod:propagationOf(plant),phase:phaseOf(plant),
      harvestDays:legacyUnconfirmed?'':plant.harvestDays??'',harvestDaysSource:legacyUnconfirmed?'auto':plant.harvestDaysSource,harvestAnchor:plant.harvestAnchor??(!legacyUnconfirmed&&plant.harvestDays?'registered':''),fullProductionAnchor:plant.fullProductionAnchor??(plant.fullProductionAmount?'registered':'')})
    setModal('plant')
  }
  const savePlant = e => {
    e.preventDefault()
    if (!plantForm.name.trim()) return
    if(editingId&&populationSummary({...plantForm,id:editingId},data.care).alive<0){window.alert('A quantidade informada é inferior às perdas registradas. Confira os registros.');return}
    const lot=lotDraft&&!editingId&&!duplicating?availableProductionLot(data,lotDraft.planId,lotDraft.index):null
    if(lotDraft&&!editingId&&!duplicating&&(!lot||!sameCrop(lot.plan,plantForm)||plantForm.plantedAt>todayISO())) {
      window.alert('Confira se o lote está disponível, se a cultura corresponde ao planejamento e se o plantio já ocorreu.');return
    }
    const linkedPlan=editingId?findProductionPlan(data,plantForm.productionPlanId):null
    if(linkedPlan&&!sameCrop(linkedPlan,plantForm)){window.alert('Desvincule o lote antes de alterar a cultura deste plantio.');return}
    if((lot||linkedPlan)&&plantForm.plantedAt>todayISO()){window.alert('Informe a data em que o plantio realmente ocorreu.');return}
    if (propagationOf(plantForm)==='seed' && plantForm.plantingMode==='seedling' && plantForm.sowingDate && plantForm.sowingDate>plantForm.plantedAt) {
      window.alert('A data da semeadura não pode ser posterior ao transplantio.'); return
    }
    if (plantForm.alreadyProducing && plantForm.previousHarvestDate && (plantForm.previousHarvestDate>todayISO()||plantForm.previousHarvestDate<plantForm.plantedAt)) { window.alert('Informe uma data de colheita entre o plantio e hoje.'); return }
    const guide=findGuide(cropGuides,plantForm)
    const fullDate=fullProductionDate(plantForm), firstDate=harvestForecast(plantForm,guide)
    if (cycleOf(plantForm,guide)==='perennial' && fullDate && firstDate && fullDate<firstDate) {
      window.alert('Informe um prazo válido de produção plena, igual ou posterior à previsão da primeira colheita, ou deixe o campo em branco.'); return
    }
    setData(prev=>{
      const current=prev.plants.find(p=>p.id===editingId)
      const type=cycleOf(plantForm,findGuide(cropGuides,plantForm))
      const currentPhase=phaseOf({...plantForm,status:'Ativo'})
      const phase=type!=='perennial'&&currentPhase==='betweenHarvests'?'growth':currentPhase
      const status=phase==='finished'?'Finalizado':'Ativo'
      const patch={...plantForm,name:plantForm.name.trim(),status,phase,phaseSince:current && phaseOf(current)===phase ? current.phaseSince||todayISO() : todayISO(),...(type!=='perennial'?{alreadyProducing:false,previousHarvestDate:''}:{})}
      const plant=current?{...current,...patch}:{...patch,id:nextRecordId(prev.plants),createdAt:todayISO()}
      if(lotDraft&&!editingId&&!duplicating) return createProductionPlant(prev,lotDraft.planId,lotDraft.index,plant,todayISO())
      return reconcilePopulation({...prev,plants:current?prev.plants.map(p=>p.id===current.id?plant:p):[plant,...prev.plants]})
    })
    setModal(''); setLotDraft(null); setTab(lot?'Produção contínua':editingId?'Detalhes':'Plantios')
  }
  const deletePlant = (id) => {
    const plant=data.plants.find(p=>p.id===id)
    const linked=plant&&findProductionPlan(data,plant.productionPlanId)
    if (!window.confirm('Excluir este plantio, cuidados, tarefas e diário relacionados? As receitas e despesas serão mantidas como lançamentos sem plantio.'+(linked?' O lote voltará a ficar disponível no planejamento.':''))) return
    setData(prev => syncRegisteredLots(detachMissingFinancialLinks({ ...prev, plants:prev.plants.filter(p=>String(p.id)!==String(id)), care:prev.care.filter(c=>String(c.plantId)!==String(id)), tasks:prev.tasks.filter(t=>String(t.plantId)!==String(id)), diary:prev.diary.filter(d=>String(d.plantId)!==String(id)) },prev.plants.filter(p=>String(p.id)===String(id)))))
    setSelectedId(null); setTab('Plantios')
  }
  const openCare = (plantId='',type='Rega') => {
    setEditingCareId(null)
    setCareForm({plantId:String(plantId||''),type,date:todayISO(),notes:'',quantity:'',unit:type==='Perda'?'unidades':'kg',reason:''})
    setModal('care')
  }
  const editCare = record => {
    setEditingCareId(record.id)
    setCareForm({...record,plantId:String(record.plantId),quantity:String(record.quantity??''),unit:record.unit||'kg',reason:record.reason||''})
    setModal('care')
  }
  const deleteCare = record => {
    const candidate=deleteCareRecord(data,record.id)
    if(candidate.plants.some(p=>populationSummary(p,candidate.care).alive<0)){window.alert('A exclusão deixaria o saldo de plantas negativo. Corrija primeiro os registros de morte.');return}
    if (window.confirm('Excluir este registro?')) setData(prev=>reconcilePopulation(deleteCareRecord(prev,record.id)))
  }
  const saveCare = e => {
    e.preventDefault()
    if (!careForm.plantId || !careForm.date || careForm.date>todayISO()) return
    const population=populationEvent(careForm.type)
    const detailed=population||['Colheita','Perda'].includes(careForm.type)
    const quantity=Number(careForm.quantity)
    if (detailed && (!Number.isFinite(quantity)||quantity<=0||(!population&&!units.includes(careForm.unit)))) return
    if (careForm.type==='Perda' && !lossReasons.includes(careForm.reason)) return
    if(population){
      const plant=data.plants.find(p=>Number(p.id)===Number(careForm.plantId))
      if(!plant||!Number.isSafeInteger(quantity)||careForm.date<plant.plantedAt){window.alert('Informe uma quantidade inteira e uma data válida.');return}
      const records=[...data.care.filter(c=>c.id!==editingCareId),{...careForm,quantity}]
      if(data.plants.some(p=>populationSummary(p,records).alive<0)){window.alert('A alteração deixaria um saldo de plantas negativo.');return}
      if(populationSummary(plant,records).alive==null||populationSummary(plant,records).alive<0){window.alert('Informe a quantidade de plantas estabelecidas e confira o saldo de plantas vivas.');return}
    }
    setData(prev=>{
      const record={...careForm, id:editingCareId??nextRecordId(prev.care), plantId:Number(careForm.plantId), createdAt:careForm.createdAt||Date.now()}
      if (detailed) record.quantity=quantity
      if(population) record.unit='unidades'
      if(!detailed) { delete record.quantity; delete record.unit }
      if (record.type!=='Perda') delete record.reason
      return reconcilePopulation(applyCareRecord(prev,record,editingCareId))
    })
    setModal('')
  }
  const openTask = (plantId='') => { setTaskForm({ plantId:String(plantId||''), title:'', type:'Rega', date:todayISO(), notes:'' }); setModal('task') }
  const saveTask = (e) => {
    e.preventDefault()
    if (!taskForm.title.trim()) return
    update('tasks', [{ ...taskForm, id:nextRecordId(data.tasks), plantId:Number(taskForm.plantId)||null, done:false }, ...data.tasks])
    setModal('')
  }
  const toggleTask = id => {
    const task=data.tasks.find(t=>t.id===id)
    if (!task||task.dismissed||task.planPaused) return
    if(taskKind(task)==='review'){
      if(task.done)return
      const plant=data.plants.find(p=>String(p.id)===String(task.plantId))
      if(!plant||phaseOf(plant)==='finished')return
      if(task.date>todayISO()){window.alert('Esta verificação ainda não está prevista para hoje.');return}
      setReviewForm({taskId:id,plantId:plant.id,phase:phaseOf(plant),condition:'Normal',notes:''})
      setModal('review');return
    }
    if(task.productionPlanTask){
      if(!task.done) registerProductionLot({id:task.productionPlanId},task.productionLotIndex)
      return
    }
    if (task.dailyWatering) {
      if (task.done) return
      if (task.date>todayISO()) {window.alert('Esta verificação está programada para uma data futura. Se você regou hoje, registre em Cuidados.');return}
      if (!window.confirm('Você regou este plantio hoje? Confirme para registrar a rega. Se não foi necessário regar, use a opção de dispensar a tarefa.')) return
    }
    setData(prev=>completeCalendarTask(prev,id,todayISO()))
  }
  const saveReview=e=>{
    e.preventDefault()
    if(!reviewForm)return
    const today=todayISO()
    setData(prev=>{
      const task=prev.tasks.find(t=>t.id===reviewForm.taskId&&!t.done&&taskKind(t)==='review')
      const plant=prev.plants.find(p=>p.id===reviewForm.plantId)
      if(!task||!plant||phaseOf(plant)==='finished')return prev
      const record={id:nextRecordId(prev.care),plantId:plant.id,type:'Observação',date:today,createdAt:Date.now(),taskId:task.id,notes:'Acompanhamento: '+reviewForm.condition+' · Fase: '+(phases.find(([key])=>key===reviewForm.phase)?.[1]||'Não informada')+(reviewForm.notes.trim()?' · '+reviewForm.notes.trim():'')}
      return {...prev,care:[record,...prev.care],plants:prev.plants.map(p=>p.id===plant.id?{...p,phase:reviewForm.phase,phaseSince:phaseOf(p)===reviewForm.phase?p.phaseSince||today:today}:p),tasks:prev.tasks.map(t=>t.id===task.id?{...t,done:true,reviewCompletedAt:today}:t)}
    })
    setModal('');setReviewForm(null)
  }
  const openReschedule = ids => {
    const draft=suggestRescheduling(data,ids,todayISO())
    if (!draft.length) {window.alert('Não há tarefas pendentes que possam ser reprogramadas.');return}
    setRescheduleDraft(draft)
    setModal('reschedule')
  }
  const changeReschedule = (id,patch) => setRescheduleDraft(prev=>prev.map(row=>row.id===id?{...row,...patch}:row))
  const saveReschedule = e => {
    e.preventDefault()
    const today=todayISO()
    if (applyRescheduling(data,rescheduleDraft,today)===data) {
      window.alert('Nenhuma data foi alterada. Verifique as datas e se as tarefas ainda estão pendentes.')
      return
    }
    setData(prev=>applyRescheduling(prev,rescheduleDraft,today))
    setModal('')
  }
  const removeTask = id => {
    const task=data.tasks.find(t=>t.id===id)
    if (!task) return
    if (task.productionPlanTask) {
      if(!window.confirm('Dispensar o lembrete deste lote? O lote continuará disponível no planejamento.')) return
      setData(prev=>({...prev,tasks:prev.tasks.map(t=>t.id===id?{...t,done:true,dismissed:true}:t)}))
    } else if (taskKind(task)) {
      if (!window.confirm(task.dailyWatering?'Dispensar esta verificação sem registrar rega? A próxima seguirá o intervalo cadastrado.':'Dispensar esta tarefa automática sem registrar um cuidado?')) return
      setData(prev=>({...prev,tasks:prev.tasks.map(t=>t.id===id?{...t,done:true,dismissed:true}:t)}))
    } else setData(prev=>({...prev,tasks:prev.tasks.filter(t=>t.id!==id)}))
  }
  const openDiary = (plantId='') => { setDiaryForm({ plantId:String(plantId||''), date:todayISO(), title:'', notes:'' }); setModal('diary') }
  const openExpense = () => { setEditingExpenseId(null); setFinanceForm({ plantId:'', date:todayISO(), category:'Sementes', description:'', amount:'', notes:'' }); setModal('expense') }
  const editExpense = item => { setEditingExpenseId(item.id); setFinanceForm({...item,plantId:String(item.plantId||''),amount:String(item.amount)}); setModal('expense') }
  const deleteExpense = id => { if(window.confirm('Excluir este gasto?')) update('expenses',(data.expenses||[]).filter(item=>item.id!==id)) }
  const openRevenue = () => { setEditingRevenueId(null); setRevenueForm({ plantId:'', date:todayISO(), description:'Venda da colheita', amount:'', quantity:'', notes:'' }); setModal('revenue') }
  const editRevenue = item => { setEditingRevenueId(item.id); setRevenueForm({...item,plantId:String(item.plantId||''),amount:String(item.amount)}); setModal('revenue') }
  const deleteRevenue = id => { if(window.confirm('Excluir esta receita?')) update('revenues',(data.revenues||[]).filter(item=>item.id!==id)) }
  const saveExpense = (e) => { e.preventDefault(); const record=financialRecordPatch(financeForm,editingExpenseId??nextRecordId(data.expenses)); if(!record)return; update('expenses',editingExpenseId?(data.expenses||[]).map(item=>item.id===editingExpenseId?record:item):[record,...(data.expenses||[])]); setEditingExpenseId(null); setModal('') }
  const saveRevenue = (e) => { e.preventDefault(); const record=financialRecordPatch(revenueForm,editingRevenueId??nextRecordId(data.revenues)); if(!record)return; update('revenues',editingRevenueId?(data.revenues||[]).map(item=>item.id===editingRevenueId?record:item):[record,...(data.revenues||[])]); setEditingRevenueId(null); setModal('') }
  const saveDiary = (e) => {
    e.preventDefault()
    if (!diaryForm.notes.trim() && !diaryForm.title.trim()) return
    update('diary', [{...diaryForm,id:Date.now(),plantId:Number(diaryForm.plantId)}, ...data.diary])
    setModal('')
  }
  const openPlant = (id) => { setSelectedId(id); setTab('Detalhes') }
  const registerProductionLot = (plan,index) => {
    const target=availableProductionLot(data,plan.id,index)
    if(!target){window.alert('Este lote não está disponível. Confira o planejamento.');return}
    setLotDraft({planId:target.plan.id,index:target.lot.index})
    setLotPlantId('')
    setModal('production-lot')
  }
  const lotTarget=lotDraft?availableProductionLot(data,lotDraft.planId,lotDraft.index):null
  const existingLotPlants=lotTarget?linkablePlants(data,lotTarget.plan,todayISO()):[]
  const openNewLotPlant=()=>{
    if(!lotTarget)return
    setEditingId(null);setDuplicating(false)
    setPlantForm({...emptyPlant(),name:lotTarget.plan.cropName,harvestDays:String(lotTarget.plan.harvestDays),harvestDaysSource:'manual',harvestDurationUnit:'days',harvestAnchor:lotTarget.plan.harvestAnchor||'',plantedAt:todayISO()})
    setModal('plant')
  }
  const confirmLotLink=e=>{
    e.preventDefault()
    if(!lotTarget||linkProductionPlant(data,lotDraft.planId,lotDraft.index,lotPlantId,todayISO())===data){window.alert('Não foi possível vincular este plantio. Confira se o lote e o plantio continuam disponíveis.');return}
    setData(prev=>linkProductionPlant(prev,lotDraft.planId,lotDraft.index,lotPlantId,todayISO()))
    setLotDraft(null);setModal('');setTab('Produção contínua')
  }
  const unlinkLot=id=>{
    if(!window.confirm('Desvincular este plantio do lote? Seus cuidados, colheitas e demais registros serão preservados. O lote voltará a ficar disponível.'))return
    setData(prev=>unlinkProductionPlant(prev,id))
  }

  const formGuide=findGuide(cropGuides,plantForm)
  const formCycle=cycleOf(plantForm,formGuide)
  const suggestedCycle=cycleOf({...plantForm,cycleType:'auto'},formGuide)

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Sprout size={22}/></div><div><strong>Meu Plantio</strong></div></div>
      <div className="top-menu-wrap"><button className="icon-button menu-trigger" aria-label="Abrir menu" aria-expanded={menuOpen} onClick={()=>setMenuOpen(value=>!value)}><MoreVertical size={21}/></button>{menuOpen && <><button className="menu-dismiss" aria-label="Fechar menu" onClick={()=>setMenuOpen(false)}></button><div className="top-menu">{[['Diário',BookOpen],['Biblioteca',Flower2],['Produção contínua',Sprout],['Configurações',Settings],['Apoiar o projeto',Heart]].map(([label,Icon])=><button key={label} onClick={()=>{setTab(label);setMenuOpen(false)}}><Icon size={18}/><span>{label}</span><ChevronRight size={15}/></button>)}</div></>}</div>
    </header>
    <main>
      {tab === 'Início' && <Home plants={plants} tasks={todayTasks} overdue={overdueTasks} guides={cropGuides} onGo={setTab} onAdd={openNewPlant} onTask={toggleTask} onReschedule={id=>openReschedule([id])} onOpen={openPlant}/>}
      {tab === 'Plantios' && <section className="cultivation-list-page">
        <PageTitle eyebrow="GESTÃO DE CULTIVOS" title="Meus plantios" subtitle="Consulte seus cultivos e previsões."/>
        <label className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar planta ou local..."/></label>
        <div className="filter-row"><Filter size={15}/>{['Todas','Ativos','Finalizados'].map(f=><button key={f} className={filter===f?'selected':''} onClick={()=>setFilter(f)}>{f}</button>)}</div>
        {visiblePlants.length ? <div className="plant-list">{visiblePlants.map(p=><PlantCard key={p.id} plant={p} guide={findGuide(cropGuides,p)} onOpen={()=>openPlant(p.id)} onWater={()=>openCare(p.id)}/>)}</div> : <Empty onAdd={openNewPlant}/>}
      </section>}
      {tab === 'Detalhes' && selectedPlant && <PlantDetails cultivationRegion={cultivationRegion} onRegionSettings={()=>setTab('Configurações')} plant={selectedPlant} productionPlan={findProductionPlan(data,selectedPlant.productionPlanId)} onOpenPlan={()=>setTab('Produção contínua')} onUnlinkLot={()=>unlinkLot(selectedId)} guide={findGuide(cropGuides,selectedPlant)} onHarvest={()=>openCare(selectedId,'Colheita')} onLoss={()=>openCare(selectedId,'Perda')} onDeath={()=>openCare(selectedId,'Morte de plantas')} onReplacement={()=>openCare(selectedId,'Reposição de mudas')} onEditCare={editCare} onDeleteCare={deleteCare} care={data.care.filter(c=>c.plantId===selectedId)} diary={data.diary.filter(d=>d.plantId===selectedId)} tasks={data.tasks.filter(t=>t.plantId===selectedId)} onBack={()=>setTab('Plantios')} onEdit={()=>openEditPlant(selectedPlant)} onDuplicate={()=>openDuplicatePlant(selectedPlant)} onDelete={()=>deletePlant(selectedId)} onCare={()=>openCare(selectedId)} onTask={()=>openTask(selectedId)} onDiary={()=>openDiary(selectedId)} onTaskDone={toggleTask} onReschedule={id=>openReschedule([id])}/>}
      {tab === 'Detalhes' && !selectedPlant && <Empty onAdd={openNewPlant}/>}
      {tab === 'Cuidados' && <section className="care-page"><PageTitle eyebrow="ROTINA DE CULTIVO" title="Cuidados" subtitle="Registros de manejo e produção."/>
        <button className="primary-button full-button" onClick={()=>openCare() }><Plus size={17}/> Registrar cuidado</button>
        <div className="care-grid">{careTypes.map(({value,icon:Icon})=><div key={value}><Icon/><b>{value}</b><span>{value==='Rega'?'Registre quando molhar suas plantas.':value==='Adubação'?'Acompanhe a nutrição do solo.':value==='Poda'?'Anote podas e manutenção.':value==='Colheita'?'Registre quantidade e unidade colhidas.':value==='Perda'?'Registre perdas e suas causas.':'Anote observações importantes.'}</span></div>)}</div>
        <h2 className="subheading">Histórico de cuidados</h2>
        {data.care.length ? <div className="record-list">{data.care.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).map(c=><CareRecord key={c.id} record={c} plantName={plants.find(p=>p.id===c.plantId)?.name||'Plantio removido'} onEdit={editCare} onDelete={deleteCare}/>)}</div> : <p className="muted">Seus registros de rega, adubação, poda, colheita e perdas aparecerão aqui.</p>}
      </section>}
      {tab === 'Calendário' && <section className="calendar-page"><PageTitle eyebrow="ORGANIZAÇÃO" title="Calendário" subtitle="Agenda de atividades dos cultivos."/>
        <button className="primary-button full-button" onClick={()=>openTask()}><CalendarPlus size={17}/> Adicionar tarefa</button>
        {reschedulableOverdue.length>0&&<button className="reschedule-review" onClick={()=>openReschedule(reschedulableOverdue.map(t=>t.id))}><Clock3 size={18}/> Revisar tarefas atrasadas ({reschedulableOverdue.length})</button>}
        {overdueTasks.length>0 && <TaskSection title="Atrasadas" tasks={overdueTasks} plants={plants} onToggle={toggleTask} onRemove={removeTask} onReschedule={id=>openReschedule([id])} overdue/>}
        <TaskSection title="Para hoje" tasks={todayTasks} plants={plants} onToggle={toggleTask} onRemove={removeTask} onReschedule={id=>openReschedule([id])}/>
        <TaskSection title="Próximas tarefas" tasks={upcomingTasks.filter(t=>t.date!==calendarToday)} plants={plants} onToggle={toggleTask} onRemove={removeTask} onReschedule={id=>openReschedule([id])}/>
        {!data.tasks.length && <div className="empty"><CalendarDays size={32}/><b>Nenhuma tarefa cadastrada</b><p>Crie lembretes de rega, adubação, poda e colheita.</p></div>}
      </section>}
      {tab === 'Diário' && <section className="diary-page"><PageTitle eyebrow="REGISTROS DE CAMPO" title="Diário de cultivo" subtitle="Anotações e acompanhamento dos cultivos."/>
        <button className="primary-button full-button" onClick={()=>openDiary()}><Plus size={17}/> Nova anotação</button>
        {data.diary.length ? <div className="record-list">{data.diary.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(d=><article className="diary-card" key={d.id}><span className="eyebrow">{formatDate(d.date)} · {plants.find(p=>p.id===d.plantId)?.name||'Anotação geral'}</span><b>{d.title||'Anotação do cultivo'}</b><p>{d.notes}</p></article>)}</div> : <div className="empty"><BookOpen size={32}/><b>Nenhuma anotação registrada</b><p>Registre observações sobre o desenvolvimento dos cultivos.</p></div>}
      </section>}
      {tab === 'Financeiro' && <section className="finance-page"><PageTitle eyebrow="GESTÃO DO CULTIVO" title="Financeiro" subtitle="Receitas, despesas e resultado dos cultivos."/>
      {(() => { const expenses=data.expenses||[], revenues=data.revenues||[]; const totalCost=expenses.reduce((sum,item)=>sum+Number(item.amount||0),0); const totalRevenue=revenues.reduce((sum,item)=>sum+Number(item.amount||0),0); const totalResult=totalRevenue-totalCost; const byPlant=plants.map(plant=>{const cost=expenses.filter(x=>Number(x.plantId)===Number(plant.id)).reduce((s,x)=>s+Number(x.amount||0),0);const revenue=revenues.filter(x=>Number(x.plantId)===Number(plant.id)).reduce((s,x)=>s+Number(x.amount||0),0);return {plant,cost,revenue,result:revenue-cost}}).filter(x=>x.cost||x.revenue);const generalCost=expenses.filter(x=>!x.plantId).reduce((s,x)=>s+Number(x.amount||0),0);const generalRevenue=revenues.filter(x=>!x.plantId).reduce((s,x)=>s+Number(x.amount||0),0);return <><div className="detail-grid finance-summary"><div><small>Total de gastos</small><b>{formatMoney(totalCost)}</b></div><div><small>Receitas</small><b>{formatMoney(totalRevenue)}</b></div><div className={"finance-result "+(totalResult<0?"negative":totalResult>0?"positive":"neutral")}><small>Resultado geral</small><b>{formatMoney(totalResult)}</b></div></div><p className="muted">Resultado = receitas menos gastos registrados. Lançamentos gerais também entram no resultado geral.</p><div className="detail-actions"><button onClick={openExpense}><Plus size={16}/> Registrar gasto</button><button onClick={openRevenue}><Plus size={16}/> Registrar receita</button></div><h2 className="subheading">Resultado por cultivo</h2>{byPlant.length?byPlant.map(item=><article className="record-row" key={item.plant.id}><span className="record-icon"><Sprout size={17}/></span><div><b>{item.plant.name}</b><small>Gastos: {formatMoney(item.cost)} · Receitas: {formatMoney(item.revenue)}</small><p><strong>Resultado: {formatMoney(item.result)}</strong>{item.revenue>0?' · Margem: '+(item.result/item.revenue*100).toFixed(1).replace('.',',')+'%':''}</p></div></article>):<p className="muted">Associe gastos e receitas a um plantio para acompanhar o resultado de cada cultivo.</p>}{(generalCost||generalRevenue)>0&&<p className="muted">Lançamentos gerais (sem plantio): gastos {formatMoney(generalCost)} · receitas {formatMoney(generalRevenue)} · resultado {formatMoney(generalRevenue-generalCost)}.</p>}<h2 className="subheading">Gastos registrados</h2>{expenses.length?expenses.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(item=><FinanceRecord key={item.id} title={item.description||item.category} date={item.date} description={financialPlantLabel(item,plants)+' · '+item.category+' · '+formatMoney(item.amount)} onEdit={()=>editExpense(item)} onDelete={()=>deleteExpense(item.id)}/>):<p className="muted">Seus gastos com sementes, adubos e materiais aparecerão aqui.</p>}<h2 className="subheading">Receitas das colheitas</h2>{revenues.length?revenues.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(item=><FinanceRecord key={item.id} title={item.description||'Receita'} date={item.date} description={financialPlantLabel(item,plants)+' · '+formatMoney(item.amount)+(item.quantity?' · '+item.quantity+' colhido(s)':'')} onEdit={()=>editRevenue(item)} onDelete={()=>deleteRevenue(item.id)}/>):<p className="muted">Registre aqui o dinheiro recebido com suas colheitas.</p>}</>})()}</section>}
      {tab === 'Biblioteca' && <CultivationLibrary cultivationRegion={cultivationRegion} setCultivationRegion={setCultivationRegion} guides={cropGuides} ready={guidesReady} query={libraryQuery} setQuery={setLibraryQuery} category={libraryCategory} setCategory={setLibraryCategory}/>}
      {tab === 'Produção contínua' && <ProductionPlanning plans={data.productionPlans || []} plants={plants} tasks={data.tasks} care={data.care} cropGuides={cropGuides} onSave={plan=>setData(prev=>updateProductionPlans(prev,[plan,...(prev.productionPlans||[])]))} onUpdate={plans=>setData(prev=>updateProductionPlans(prev,plans))} onRegisterLot={registerProductionLot} onOpenPlant={openPlant}/>}
      {tab === 'Configurações' && <section className="settings-page"><PageTitle eyebrow="PREFERÊNCIAS" title="Configurações" subtitle="Preferências, notificações e dados locais."/>
        <div className="detail-note"><b>Aparência</b><p>Escolha como o Meu Plantio deve aparecer neste aparelho.</p><label className="settings-label">Tema do aplicativo<select value={theme} onChange={e=>setTheme(e.target.value)}><option value="system">Seguir tema do celular</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label></div>
        <div className="detail-note"><b>Região de cultivo</b><RegionSelector value={cultivationRegion} onChange={setCultivationRegion}/><p>Escolha a região ou o estado onde cultiva. A escolha é opcional, fica neste aparelho e não usa GPS.</p></div>
        <div className="detail-note"><b>Notificações de cuidados</b><p>Receba um resumo dos cuidados e tarefas no dia programado, no horário escolhido.</p><label className="settings-check"><input type="checkbox" checked={notificationsEnabled} onChange={e=>changeNotifications(e.target.checked)}/> Ativar notificações do calendário</label><label className="settings-label">Horário do lembrete<input type="time" value={notificationTime} disabled={!notificationsEnabled} onChange={e=>{if(e.target.value)setNotificationTime(e.target.value)}}/></label><p className="muted">As verificações recorrentes de rega são programadas para os próximos 60 dias e renovadas ao abrir o app. O aplicativo só solicita a permissão quando você ativa os lembretes. O Android também permite alterar essa autorização nas configurações do aparelho.</p></div>
        <div className="detail-note"><b>Backup dos seus dados</b><p>Seus plantios, fotos, cuidados, colheitas, perdas, tarefas, diário, gastos, receitas e planejamentos de produção contínua ficam armazenados neste aparelho. Exporte uma cópia para guardar em outro local.</p><button className="primary-button full-button" onClick={exportBackup}><ClipboardList size={17}/> Exportar backup</button><label className="settings-label">Restaurar backup<input type="file" accept=".json,application/json" onChange={importBackup}/></label><p className="muted">A restauração substitui os dados atuais deste aparelho. Faça um backup antes de restaurar.</p></div>
        <div className="detail-note"><b>Privacidade e dados</b><p>Consulte como o Meu Plantio utiliza e armazena as informações inseridas no aplicativo.</p><button className="secondary-button full-button" onClick={()=>setTab('Privacidade')}>Ler Política de Privacidade</button><p className="muted">Você também pode apagar todos os dados armazenados localmente neste aparelho.</p><button className="danger-button" onClick={deleteAllLocalData}><Trash2 size={16}/> Apagar todos os meus dados</button></div>
        <button className="primary-button full-button" onClick={()=>setTab('Início')}>Concluir</button></section>}
      {tab === 'Privacidade' && <section><PageTitle eyebrow="SEUS DADOS" title="Política de Privacidade" subtitle="Meu Plantio — atualizada em 29 de dezembro de 2026."/>
        <div className="detail-note"><b>1. Quem é responsável</b><p>Esta política se aplica ao aplicativo Meu Plantio. O canal de atendimento e solicitações sobre privacidade é a página de suporte do projeto no GitHub: github.com/marcelateixeira415-gif/meu-plantio/issues.</p></div>
        <div className="detail-note"><b>2. Quais informações são usadas</b><p>O aplicativo permite que você registre nome e variedade dos cultivos, datas, locais, observações, fotos, tarefas, registros de cuidados, colheitas e perdas, diário, despesas, receitas e planejamentos de produção contínua. Você também pode escolher uma região ou UF de cultivo, sem uso do GPS. Esses dados são inseridos por você e ficam armazenados localmente no espaço de dados do aplicativo no aparelho.</p></div>
        <div className="detail-note"><b>3. Como os dados são utilizados</b><p>As informações são utilizadas para exibir e organizar seus plantios, calendário, lembretes e controles pessoais. O aplicativo não exige criação de conta e não oferece sincronização em nuvem. O projeto não utiliza anúncios nem ferramentas de análise de uso integradas ao aplicativo.</p></div>
        <div className="detail-note"><b>4. Compartilhamento, fotos e notificações</b><p>O aplicativo não envia seus registros para um servidor próprio. Ao exportar um backup, você escolhe no seletor de compartilhamento do Android onde salvar ou com quem compartilhar o arquivo. Fotos escolhidas por você são processadas no aparelho e guardadas junto aos registros. As notificações são locais e só são ativadas se você conceder permissão.</p><p>O aplicativo pode apresentar links para fontes externas de informação. Ao abrir um link, você sai do ambiente do aplicativo e passa a estar sujeito às práticas do site visitado.</p></div>
        <div className="detail-note"><b>5. Armazenamento, segurança e retenção</b><p>Os registros permanecem no armazenamento local do aplicativo até que você os exclua, apague os dados do aplicativo ou desinstale o app. Não existe cópia remota mantida pelo Meu Plantio. Como o armazenamento é local, proteja o aparelho e mantenha backups em local seguro. A segurança de arquivos exportados depende do local e do serviço escolhido por você.</p></div>
        <div className="detail-note"><b>6. Seus controles e exclusão</b><p>Você pode exportar e restaurar uma cópia em Configurações. A opção “Apagar todos os meus dados” remove os registros locais do aplicativo e cancela os lembretes pendentes. A exclusão não apaga cópias de backup que você tenha salvo ou compartilhado fora do aplicativo; essas cópias devem ser excluídas diretamente do local onde foram guardadas.</p></div>
        <div className="detail-note"><b>7. Crianças e adolescentes</b><p>O Meu Plantio não solicita dados pessoais para criar uma conta. Se um responsável identificar que informações foram compartilhadas voluntariamente em um canal externo de suporte, poderá solicitar orientação pelo canal de contato indicado nesta política.</p></div>
        <div className="detail-note"><b>8. Alterações e contato</b><p>Esta política poderá ser atualizada para refletir mudanças no aplicativo. A versão vigente ficará disponível nesta tela e na página pública do projeto. Para dúvidas ou solicitações relacionadas à privacidade, use github.com/marcelateixeira415-gif/meu-plantio/issues.</p><p className="muted">Versão 1.3 · Atualizada em 29 de dezembro de 2026.</p><p><a href="https://github.com/marcelateixeira415-gif/meu-plantio/blob/main/public/politica-de-privacidade.html" target="_blank" rel="noopener noreferrer">Abrir a versão pública desta política</a></p></div>
        <button className="primary-button full-button" onClick={()=>setTab('Configurações')}>Voltar às configurações</button></section>}
      {tab === 'Apoiar o projeto' && <SupportProject/>}
    </main>
    <button className="fab" onClick={()=>tab==='Calendário'?openTask():tab==='Diário'?openDiary():tab==='Financeiro'?openExpense():openNewPlant()} aria-label="Adicionar"><Plus size={25}/></button>
    <nav className="bottom-nav" aria-label="Navegação principal">{[['Início',Sprout],['Plantios',Leaf],['Cuidados',Droplets],['Calendário',CalendarDays],['Financeiro',ClipboardList]].map(([label,Icon])=><button key={label} className={tab===label?'active':''} aria-current={tab===label?'page':undefined} onClick={()=>setTab(label)}><Icon size={19}/><span>{label}</span></button>)}</nav>

    {modal==='production-lot'&&lotTarget&&<Modal title={'Registrar lote '+(lotTarget.lot.index+1)} eyebrow="PRODUÇÃO CONTÍNUA" onClose={()=>{setModal('');setLotDraft(null)}}>
      <div className="detail-note"><b>{lotTarget.plan.cropName}</b><p>Plantio previsto: {formatDate(lotTarget.lot.plantingDate)}. Registre apenas o plantio que realmente ocorreu, informando a data e a fase reais.</p></div>
      <button className="primary-button full-button" onClick={openNewLotPlant}><Plus size={18}/> Cadastrar novo plantio</button>
      <form onSubmit={confirmLotLink}><label>Ou vincular um plantio existente<select required value={lotPlantId} onChange={e=>setLotPlantId(e.target.value)}><option value="">Selecione um plantio</option>{existingLotPlants.map(p=><option key={p.id} value={p.id}>{p.name}{p.variety?' · '+p.variety:''}{p.location?' · '+p.location:''} · {formatDate(p.plantedAt)}{p.status==='Finalizado'?' · Finalizado':''}</option>)}</select></label>
        {!existingLotPlants.length&&<p className="muted">Nenhum plantio da mesma cultura, já realizado e sem vínculo, está disponível.</p>}
        <button type="submit" className="primary-button full-button" disabled={!lotPlantId}><Check size={18}/> Confirmar vínculo</button>
      </form>
    </Modal>}
    {modal==='plant' && <Modal title={lotTarget&&!editingId&&!duplicating?'Registrar novo plantio do lote '+(lotTarget.lot.index+1):editingId?'Editar plantio':duplicating?'Duplicar plantio':'Adicionar plantio'} eyebrow="SEU JARDIM" onClose={()=>setModal('')}><form onSubmit={savePlant}>
      {lotTarget&&!editingId&&!duplicating&&<p className="muted">Plantio previsto para {formatDate(lotTarget.lot.plantingDate)}. Confirme a data real, a fase e o marco da previsão de colheita antes de salvar.</p>}
      {duplicating && <p className="muted">Revise as informações e a data do novo plantio. O histórico e os registros do original não serão copiados.</p>}
      <label>Nome da planta<input required autoFocus readOnly={Boolean(lotDraft||editingId&&findProductionPlan(data,plantForm.productionPlanId))} placeholder="Ex.: Tomate" value={plantForm.name} onChange={e=>setPlantForm({...plantForm,name:e.target.value})}/></label>
      <label>Variedade<input placeholder="Ex.: Cereja" value={plantForm.variety} onChange={e=>setPlantForm({...plantForm,variety:e.target.value})}/></label>
      <label>Tipo de cultivo<select value={plantForm.cycleType||'auto'} onChange={e=>{const cycleType=e.target.value;const next=cycleOf({...plantForm,cycleType},formGuide);setPlantForm({...plantForm,cycleType,phase:next!=='perennial'&&plantForm.phase==='betweenHarvests'?'growth':plantForm.phase,...(next==='perennial'&&plantForm.harvestDaysSource==null?{harvestDays:'',harvestDaysSource:'auto'}:{})})}}>
        <option value="auto">Automático — {cycleLabels[suggestedCycle]}</option><option value="cycle">Ciclo definido (replantio ao fim do ciclo)</option><option value="perennial">Perene / produção por várias safras</option><option value="unknown">Não sei / não informado</option>
      </select><small>{formCycle==='perennial'?'O cultivo permanece ativo após a colheita. Informe separadamente a primeira produção, a produção plena e o intervalo entre as colheitas.':'A sugestão é editável e depende da forma como você cultiva a planta.'}</small></label>
      <label>Forma de plantio atual
        <select required value={plantForm.plantingMode || ''} onChange={e=>setPlantForm({...plantForm,plantingMode:e.target.value,phase:defaultPhase(e.target.value,propagationOf(plantForm)),plantedAt:e.target.value==='seedling'&&plantForm.plantingMode==='nursery'?todayISO():plantForm.plantedAt,sowingDate:e.target.value==='direct'?'':plantForm.plantingMode==='direct'&&propagationOf(plantForm)==='seed'?plantForm.plantedAt:plantForm.sowingDate})}>
          <option value="">Selecione uma opção</option><option value="direct">Plantio direto no local definitivo</option><option value="nursery">Sementeira ou viveiro / antes do transplantio</option><option value="seedling">Muda já transplantada para o local definitivo</option><option value="other">Outra situação de plantio</option>
        </select>
      </label>
      <label>Método de propagação<select value={propagationOf(plantForm)} onChange={e=>{const propagationMethod=e.target.value;const next={...plantForm,propagationMethod};const phase=plantForm.phase;setPlantForm({...next,phase:phase==='unknown'||phase==='seed'||(!editingId&&phase===defaultPhase(plantForm.plantingMode,propagationOf(plantForm)))?defaultPhase(plantForm.plantingMode,propagationMethod):phase})}}>
        {propagationMethods.map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select><small>Escolha o material usado para iniciar o cultivo. Se não souber a origem, deixe como não informado ou selecione muda pronta.</small></label>
      {propagationOf(plantForm)==='seed' && ['seedling','nursery','other'].includes(plantForm.plantingMode) && <label>Data original da semeadura (opcional)<input type="date" value={plantForm.sowingDate || ''} max={plantForm.plantingMode==='seedling'?plantForm.plantedAt||undefined:undefined} onChange={e=>setPlantForm({...plantForm,sowingDate:e.target.value})}/><small>Informe somente se souber quando a semente foi semeada. Não será presumida a partir da data do cadastro.</small></label>}
      {formCycle==='perennial'&&<label>Intervalo de acompanhamento (meses)<input required type="number" min="1" max="60" step="1" value={plantForm.reviewMonths??6} onChange={e=>setPlantForm({...plantForm,reviewMonths:e.target.value})}/><small>O calendário lembrará você de verificar a fase e o desenvolvimento.</small></label>}
      <label>Fase atual da planta<select required value={plantForm.phase||'unknown'} onChange={e=>setPlantForm({...plantForm,phase:e.target.value})}>{phases.filter(([key])=>(key!=='seed'||isSeedStage(plantForm))&&(key!=='betweenHarvests'||formCycle==='perennial'||plantForm.phase==='betweenHarvests')).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><small>Atualize a fase quando o cultivo avançar. As tarefas automáticas são ajustadas à fase informada.</small></label>
      <label>{plantForm.plantingMode === 'seedling' ? 'Data do transplantio para o local definitivo' : plantForm.plantingMode==='nursery'?'Data de início no viveiro ou sementeira':plantForm.plantingMode==='direct'&&propagationOf(plantForm)==='seed'?'Data da semeadura':'Data do plantio'}<input required type="date" max={lotDraft||findProductionPlan(data,plantForm.productionPlanId)?todayISO():undefined} value={plantForm.plantedAt} onChange={e=>setPlantForm({...plantForm,plantedAt:e.target.value})}/></label>
      <div className="form-two"><label>Quantidade plantada<input type="number" min="1" step="1" placeholder="Opcional" value={plantForm.initialQuantity??''} onChange={e=>setPlantForm({...plantForm,initialQuantity:e.target.value})}/></label><label>Unidade<select value={plantForm.populationUnit||'mudas'} onChange={e=>setPlantForm({...plantForm,populationUnit:e.target.value})}>{['sementes','mudas','pés','touceiras','covas'].map(u=><option key={u}>{u}</option>)}</select></label></div>
      {plantForm.populationUnit==='sementes'&&<label>Quantidade germinada (opcional)<input type="number" min="0" max={plantForm.initialQuantity||undefined} step="1" value={plantForm.germinatedQuantity??''} onChange={e=>setPlantForm({...plantForm,germinatedQuantity:e.target.value})}/></label>}
      <label>Plantas estabelecidas (opcional)<input type="number" min="0" max={plantForm.populationUnit==='sementes'&&plantForm.germinatedQuantity!==''?plantForm.germinatedQuantity:plantForm.initialQuantity||undefined} step="1" value={plantForm.establishedQuantity??''} onChange={e=>setPlantForm({...plantForm,establishedQuantity:e.target.value})}/></label>
      <label>Local do plantio<input placeholder="Ex.: Canteiro do quintal" value={plantForm.location} onChange={e=>setPlantForm({...plantForm,location:e.target.value})}/></label>
      <label>Foto do plantio<input type="file" accept="image/*" capture="environment" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const photo=await compressPlantPhoto(file);setPlantForm(prev=>({...prev,photo}))}catch{window.alert('Não foi possível carregar esta foto. Tente outra imagem.')}}}/></label>
      {plantForm.photo && <div style={{display:'grid',gap:8}}><img src={plantForm.photo} alt="Prévia da foto do plantio" style={{width:'100%',maxHeight:180,objectFit:'cover',borderRadius:14}}/><button type="button" className="secondary-button" onClick={()=>setPlantForm(prev=>({...prev,photo:''}))}>Remover foto</button></div>}
      <label>Intervalo de rega (dias)<input type="number" min="1" max="60" value={plantForm.wateringDays} onChange={e=>setPlantForm({...plantForm,wateringDays:e.target.value})}/></label>
      <div className="cultivation-schedule">
        {formCycle==='perennial'&&<><label className="settings-check"><input type="checkbox" checked={Boolean(plantForm.alreadyProducing)} onChange={e=>setPlantForm({...plantForm,alreadyProducing:e.target.checked,previousHarvestDate:e.target.checked?plantForm.previousHarvestDate:'',phase:e.target.checked&&['seed','seedling','unknown'].includes(plantForm.phase)?'betweenHarvests':!e.target.checked&&plantForm.phase==='betweenHarvests'&&!plantForm.lastHarvest?'growth':plantForm.phase})}/> Já produziu antes do cadastro</label>{plantForm.alreadyProducing&&<label>Data da última colheita anterior (opcional)<input type="date" min={plantForm.plantedAt||undefined} max={todayISO()} value={plantForm.previousHarvestDate||''} onChange={e=>setPlantForm({...plantForm,previousHarvestDate:e.target.value})}/><small>Esta data será usada como referência; não cria um registro de quantidade.</small></label>}</>}
        <b>{formCycle==='perennial'?'Primeira colheita':'Previsão de colheita'}</b>
        <div className="form-two"><label>Prazo estimado<input type="number" min="1" max={plantForm.harvestDurationUnit==='years'?100:plantForm.harvestDurationUnit==='months'?1200:36500} step="1" placeholder="Opcional" value={plantForm.harvestDays||''} onChange={e=>setPlantForm({...plantForm,harvestDays:e.target.value,harvestDaysSource:e.target.value?'manual':'auto'})}/></label><label>Unidade do prazo<select value={plantForm.harvestDurationUnit||'days'} onChange={e=>setPlantForm({...plantForm,harvestDurationUnit:e.target.value,harvestDaysSource:plantForm.harvestDays?'manual':'auto'})}>{durationUnits.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
        {plantForm.harvestDays&&<AnchorField label="Contar o prazo de colheita a partir de" value={plantForm.harvestAnchor} onChange={harvestAnchor=>setPlantForm({...plantForm,harvestAnchor,harvestDaysSource:'manual'})} plant={plantForm}/>}
        {harvestForecast(plantForm,formGuide)&&<p className="muted">Colheita estimada: {formatDate(harvestForecast(plantForm,formGuide))}.</p>}
        {formGuide?.harvest&&<p className="muted">Referência da biblioteca ({formGuide.name}): {formGuide.harvest}. Marco: {formGuide.harvestAnchor||'Não confirmado'}. {formGuide.calendar&&!formGuide.calendar.harvest?'O prazo é informativo; defina manualmente a previsão do seu plantio.':''}</p>}
        <p className="muted">Deixe em branco se não souber. Só será usada uma data automática quando a referência tiver unidade e marco de início claros.</p>
        {!plantForm.harvestDays&&harvestForecastAnchor(plantForm,formGuide)&&!resolveHarvestAnchorDate(plantForm,harvestForecastAnchor(plantForm,formGuide))&&<p className="muted">A referência aguarda a data de {harvestAnchorLabel(harvestForecastAnchor(plantForm,formGuide)).toLowerCase()} para calcular a colheita.</p>}

        {formCycle==='perennial'&&<><b>Produção plena (opcional)</b><div className="form-two"><label>Prazo até produção plena<input type="number" min="1" max={plantForm.fullProductionUnit==='days'?36500:plantForm.fullProductionUnit==='months'?1200:100} step="1" placeholder="Opcional" value={plantForm.fullProductionAmount||''} onChange={e=>setPlantForm({...plantForm,fullProductionAmount:e.target.value})}/></label><label>Unidade do prazo<select value={plantForm.fullProductionUnit||'years'} onChange={e=>setPlantForm({...plantForm,fullProductionUnit:e.target.value})}>{durationUnits.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>{plantForm.fullProductionAmount&&<AnchorField label="Contar o prazo de produção plena a partir de" value={plantForm.fullProductionAnchor} onChange={fullProductionAnchor=>setPlantForm({...plantForm,fullProductionAnchor})} plant={plantForm}/>}<p className="muted">Tempo estimado até o cultivo atingir seu potencial de produção. Pode ser maior que o prazo da primeira colheita. Deixe em branco se não souber.</p>{fullProductionForecast({...plantForm,status:'Ativo',phase:'growth'},formGuide)&&<p className="muted">Produção plena estimada: {formatDate(fullProductionForecast({...plantForm,status:'Ativo',phase:'growth'},formGuide))}.</p>}</>}
        {formCycle==='perennial'&&<><b>Colheitas seguintes</b><div className="form-two"><label>Intervalo aproximado<input type="number" min="1" max={plantForm.recurringHarvestUnit==='years'?100:plantForm.recurringHarvestUnit==='days'?36500:1200} step="1" placeholder="Opcional" value={plantForm.recurringHarvestAmount||''} onChange={e=>setPlantForm({...plantForm,recurringHarvestAmount:e.target.value})}/></label><label>Unidade do intervalo<select value={plantForm.recurringHarvestUnit||'months'} onChange={e=>setPlantForm({...plantForm,recurringHarvestUnit:e.target.value})}>{durationUnits.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div><p className="muted">A próxima colheita será estimada a partir da última registrada. Informe um intervalo adequado ao seu cultivo ou deixe em branco para registrar as safras manualmente.</p></>}
      </div>
      <label>Observações<textarea rows="3" placeholder="Anote detalhes do plantio..." value={plantForm.notes} onChange={e=>setPlantForm({...plantForm,notes:e.target.value})}/></label>
      <button className="primary-button full-button" type="submit"><Check size={18}/> Salvar plantio</button>
    </form></Modal>}
    {modal==='care' && <Modal title={editingCareId!=null?'Editar registro':careForm.type==='Colheita'?'Registrar colheita':careForm.type==='Perda'?'Registrar perda':'Registrar cuidado'} eyebrow="HISTÓRICO" onClose={()=>setModal('')}><form onSubmit={saveCare}>
      <label>Planta<select required value={careForm.plantId} onChange={e=>setCareForm({...careForm,plantId:e.target.value})}><option value="">Selecione uma planta</option>{plants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Tipo de cuidado<select disabled={editingCareId!=null} value={careForm.type} onChange={e=>setCareForm({...careForm,type:e.target.value,quantity:'',unit:e.target.value==='Perda'?'unidades':'kg',reason:''})}>{careTypes.map(t=><option key={t.value}>{t.value}</option>)}</select></label>
      {populationEvent(careForm.type)&&<label>Quantidade de plantas<input required type="number" min="1" step="1" value={careForm.quantity} onChange={e=>setCareForm({...careForm,quantity:e.target.value})}/></label>}
      {['Colheita','Perda'].includes(careForm.type)&&<><div className="form-two"><label>Quantidade {careForm.type==='Colheita'?'colhida':'perdida'}<input required type="number" min="0.001" step="0.001" value={careForm.quantity} onChange={e=>setCareForm({...careForm,quantity:e.target.value})}/></label><label>Unidade<select required value={careForm.unit} onChange={e=>setCareForm({...careForm,unit:e.target.value})}>{units.map(unit=><option key={unit}>{unit}</option>)}</select></label></div>{careForm.type==='Perda'&&<label>Motivo da perda<select required value={careForm.reason} onChange={e=>setCareForm({...careForm,reason:e.target.value})}><option value="">Selecione o motivo</option>{lossReasons.map(reason=><option key={reason}>{reason}</option>)}</select></label>}</>}
      <label>Data<input required type="date" max={todayISO()} value={careForm.date} onChange={e=>setCareForm({...careForm,date:e.target.value})}/></label>
      <label>Observações<textarea rows="3" placeholder="O que foi feito?" value={careForm.notes} onChange={e=>setCareForm({...careForm,notes:e.target.value})}/></label>
      <button className="primary-button full-button" type="submit" disabled={!careForm.plantId}><Check size={18}/> Salvar registro</button>
    </form></Modal>}
    {modal==='review'&&reviewForm&&<Modal title="Acompanhamento do cultivo" eyebrow="VERIFICAÇÃO PERIÓDICA" onClose={()=>setModal('')}><form onSubmit={saveReview}>
      <label>Fase atual<select value={reviewForm.phase} onChange={e=>setReviewForm({...reviewForm,phase:e.target.value})}>{phases.filter(([key])=>key!=='finished'&&(key!=='seed'||isSeedStage(data.plants.find(p=>p.id===reviewForm.plantId)||{}))).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Desenvolvimento<select value={reviewForm.condition} onChange={e=>setReviewForm({...reviewForm,condition:e.target.value})}>{['Normal','Atrasado','Problemas identificados'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Observações<textarea rows="3" value={reviewForm.notes} onChange={e=>setReviewForm({...reviewForm,notes:e.target.value})}/></label>
      <button className="primary-button full-button" type="submit">Salvar acompanhamento</button>
    </form></Modal>}
    {modal==='reschedule' && <Modal title={rescheduleDraft.length>1?'Reprogramar tarefas':'Reprogramar tarefa'} eyebrow="CALENDÁRIO" onClose={()=>setModal('')}><form onSubmit={saveReschedule}>
      <p className="muted">Confira as novas datas antes de confirmar. Apenas os lembretes serão alterados; as previsões de cultivo e os registros de cuidados permanecem.</p>
      <div className="reschedule-list">{rescheduleDraft.map(row=><div className="reschedule-entry" key={row.id}>
        {rescheduleDraft.length>1?<label className="reschedule-checkbox"><input type="checkbox" checked={row.selected} onChange={e=>changeReschedule(row.id,{selected:e.target.checked})}/><b>{row.title}</b></label>:<b>{row.title}</b>}
        <small>Data atual: {formatDate(row.from)}</small>
        {row.watering&&<small>Confira a umidade do solo hoje, mesmo que adie o lembrete.</small>}
        <label>Nova data sugerida<input type="date" required={row.selected} min={row.min} disabled={!row.selected} value={row.date} onChange={e=>changeReschedule(row.id,{date:e.target.value})}/></label>
      </div>)}</div>
      <button type="submit" className="primary-button full-button" disabled={!rescheduleDraft.some(row=>row.selected&&row.date!==row.from)}><Check size={18}/> Confirmar reprogramação</button>
      <button type="button" className="text-button reschedule-cancel" onClick={()=>setModal('')}>Cancelar</button>
    </form></Modal>}
    {modal==='task' && <Modal title="Nova tarefa" eyebrow="AGENDA" onClose={()=>setModal('')}><form onSubmit={saveTask}>
      <label>Nome da tarefa<input required placeholder="Ex.: Regar canteiro" value={taskForm.title} onChange={e=>setTaskForm({...taskForm,title:e.target.value})}/></label>
      <label>Planta (opcional)<select value={taskForm.plantId} onChange={e=>setTaskForm({...taskForm,plantId:e.target.value})}><option value="">Tarefa geral</option>{plants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Tipo<select value={taskForm.type} onChange={e=>setTaskForm({...taskForm,type:e.target.value})}>{careTypes.map(t=><option key={t.value}>{t.value}</option>)}</select></label>
      <label>Data<input required type="date" value={taskForm.date} onChange={e=>setTaskForm({...taskForm,date:e.target.value})}/></label>
      <label>Observações<textarea rows="2" value={taskForm.notes} onChange={e=>setTaskForm({...taskForm,notes:e.target.value})}/></label>
      <button className="primary-button full-button" type="submit"><Check size={18}/> Salvar tarefa</button>
    </form></Modal>}
    {modal==='expense' && <Modal title={editingExpenseId?"Editar gasto":"Registrar gasto"} eyebrow="FINANCEIRO" onClose={()=>setModal('')}><form onSubmit={saveExpense}><label>Plantio (opcional)<select value={financeForm.plantId} onChange={e=>setFinanceForm({...financeForm,plantId:e.target.value})}><option value="">Gasto geral</option>{plants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Categoria<select value={financeForm.category} onChange={e=>setFinanceForm({...financeForm,category:e.target.value})}>{['Sementes','Mudas','Adubo','Esterco','Defensivos','Materiais','Mão de obra','Transporte','Outros'].map(x=><option key={x}>{x}</option>)}</select></label><label>Descrição<input required value={financeForm.description} onChange={e=>setFinanceForm({...financeForm,description:e.target.value})} placeholder="Ex.: Sementes de tomate"/></label><label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={financeForm.amount} onChange={e=>setFinanceForm({...financeForm,amount:e.target.value})}/></label><label>Data<input type="date" value={financeForm.date} onChange={e=>setFinanceForm({...financeForm,date:e.target.value})}/></label><label>Observações<textarea rows="2" value={financeForm.notes} onChange={e=>setFinanceForm({...financeForm,notes:e.target.value})}/></label><button className="primary-button full-button" type="submit"><Check size={18}/> Salvar gasto</button></form></Modal>}
    {modal==='revenue' && <Modal title={editingRevenueId?"Editar receita":"Registrar receita"} eyebrow="COLHEITA E VENDAS" onClose={()=>setModal('')}><form onSubmit={saveRevenue}><label>Plantio (opcional)<select value={revenueForm.plantId} onChange={e=>setRevenueForm({...revenueForm,plantId:e.target.value})}><option value="">Receita geral</option>{plants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Descrição<input required value={revenueForm.description} onChange={e=>setRevenueForm({...revenueForm,description:e.target.value})}/></label><label>Valor recebido (R$)<input required type="number" min="0.01" step="0.01" value={revenueForm.amount} onChange={e=>setRevenueForm({...revenueForm,amount:e.target.value})}/></label><label>Quantidade vendida (opcional)<input value={revenueForm.quantity} onChange={e=>setRevenueForm({...revenueForm,quantity:e.target.value})} placeholder="Ex.: 12 kg"/></label><label>Data<input type="date" value={revenueForm.date} onChange={e=>setRevenueForm({...revenueForm,date:e.target.value})}/></label><label>Observações<textarea rows="2" value={revenueForm.notes} onChange={e=>setRevenueForm({...revenueForm,notes:e.target.value})}/></label><button className="primary-button full-button" type="submit"><Check size={18}/> Salvar receita</button></form></Modal>}
    {modal==='diary' && <Modal title="Nova anotação" eyebrow="DIÁRIO DE CULTIVO" onClose={()=>setModal('')}><form onSubmit={saveDiary}>
      <label>Planta (opcional)<select value={diaryForm.plantId} onChange={e=>setDiaryForm({...diaryForm,plantId:e.target.value})}><option value="">Meu jardim</option>{plants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Data<input type="date" value={diaryForm.date} onChange={e=>setDiaryForm({...diaryForm,date:e.target.value})}/></label>
      <label>Título<input placeholder="Ex.: Primeiras flores" value={diaryForm.title} onChange={e=>setDiaryForm({...diaryForm,title:e.target.value})}/></label>
      <label>Anotação<textarea rows="5" placeholder="O que aconteceu com sua planta?" value={diaryForm.notes} onChange={e=>setDiaryForm({...diaryForm,notes:e.target.value})}/></label>
      <button className="primary-button full-button" type="submit"><Check size={18}/> Salvar anotação</button>
    </form></Modal>}
  </div>
}


function RegionSelector({value,onChange}) {
  return <label className="settings-label">Onde você cultiva?<select value={value} onChange={e=>onChange(normalizeGrowingLocation(e.target.value))}>
    <option value="">Não informar</option>
    <optgroup label="Regiões do Brasil">{regions.map(region=><option key={region.code} value={region.code}>{region.label}</option>)}</optgroup>
    {regions.map(region=><optgroup key={region.code} label={'Estados · '+region.label}>{region.states.map(([code,label])=><option key={code} value={code}>{label}</option>)}</optgroup>)}
  </select></label>
}
function RegionalRecommendation({crop,location,compact=false,onSettings}) {
  const {location:chosen,recommendations}=regionalGuidance(crop,location)
  if(!chosen)return compact?null:<div className="detail-note"><b>Orientações regionais</b><p>Escolha a região de cultivo para consultar orientações disponíveis.</p><button className="secondary-button" onClick={onSettings}>Escolher região</button></div>
  return <details className={'regional-recommendation'+(compact?' compact':'')}><summary>Orientações regionais{recommendations.length?' · '+recommendations.length+' referência(s)':''}</summary>
    <p><strong>Local selecionado:</strong> {chosen.label}</p>
    {recommendations.length?recommendations.map((item,index)=><div key={index} className="regional-reference"><p><strong>{item.scope}</strong></p><p>{item.text}</p><a href={item.url} target="_blank" rel="noopener noreferrer">Consultar fonte · {item.source}</a></div>):<p>Sem orientação regional específica confirmada para este cultivo na região selecionada. Consulte a assistência técnica local.</p>}
    <p>Considere o município, a cultivar, o solo e as condições do local. As referências não alteram suas tarefas ou previsões automaticamente.</p><p><a href={zarcUrl} target="_blank" rel="noopener noreferrer">Consultar o ZARC (quando disponível para a cultura)</a></p>
  </details>
}
function CultivationLibrary({guides,ready,query,setQuery,category,setCategory,cultivationRegion,setCultivationRegion}) {
  const items=useMemo(()=>guides.map((row,index)=>({...row,id:String(index+1),category:row.group})),[guides])
  const loadError=ready&&!items.length
  const categories = [...new Set(items.map(item => item.category).filter(Boolean))]
  const filtered = items.filter(item => {
    const fold=value=>String(value).toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    const matchesText = fold(item.name+' '+item.plantingMethod+' '+item.notes).includes(fold(query))
    return matchesText && (category === 'Todas' || item.category === category)
  })
  return <section className="cultivation-library-page">
    <PageTitle eyebrow="GUIA DE CULTIVO" title="Biblioteca de plantas" subtitle="Fichas técnicas, prazos e referências regionais."/>
    <div className="library-summary"><div><strong>{items.length || '—'}</strong><span>cultivos cadastrados</span></div><div><strong>{categories.length || '—'}</strong><span>grupos de cultivo</span></div></div>
    <div className="detail-note"><RegionSelector value={cultivationRegion} onChange={setCultivationRegion}/><p>{growingLocation(cultivationRegion)?'As fichas mostram referências disponíveis para o local selecionado.':'Escolha uma região ou um estado para consultar referências locais.'} A seleção não altera o calendário.</p></div>
    <label className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar cultivo ou observação..."/></label>
    <label className="library-filter">Categoria<select value={category} onChange={e=>setCategory(e.target.value)}><option value="Todas">Todas</option>{categories.map(item=><option key={item}>{item}</option>)}</select></label>
    {loadError && <p className="muted">Não foi possível carregar a biblioteca neste aparelho. Atualize o aplicativo e tente novamente.</p>}
    <div className="library-results"><b>{filtered.length} {filtered.length===1?'resultado':'resultados'}</b>{filtered.map(item=><details className="library-card" key={item.id}><summary className="library-entry-heading"><span className="library-plant-icon" aria-hidden="true"><Sprout size={22}/></span><span className="library-entry-title"><b>{item.name}</b><span>{item.category}</span></span><ChevronRight size={18} className="library-chevron"/></summary><div className="library-card-content">
      <p><strong>Tipo de cultivo (sugestão):</strong> {cycleLabels[cycleOf(item,item)]}</p>
      <p><strong>Como plantar:</strong> {item.plantingMethod || 'Não informado'}</p>
      <p><strong>Quantidade por cova:</strong> {item.amountPerHole || 'Não informado'}</p>
      <p><strong>Germinação:</strong> {item.germination || 'Não informado'}</p>
      <p><strong>Muda vai para o canteiro:</strong> {item.transplant || 'Não informado'}</p>
      <p><strong>Tempo até colher:</strong> {item.harvest || 'Não informado'}</p>
      <p><strong>Contagem da colheita:</strong> {item.harvestAnchor || 'Marco não informado'}</p>
      <p><strong>Frequência indicativa de verificação do solo:</strong> {item.watering || 'Observar a umidade do solo'}</p>
      {item.wateringGuidance && <p><strong>Como verificar a rega:</strong> {item.wateringGuidance}</p>}
      {item.notes && <p><strong>Observações:</strong> {item.notes}</p>}
      <p><strong>Calendário:</strong> {item.reviewNote}</p>
      {item.calendar?.germination&&<p><strong>Germinação:</strong> verificação indicativa apenas para semeadura confirmada.</p>}
      {item.sourceStatus==='geral'&&<p className="muted">Referência geral de hortas; os valores individuais ainda precisam de confirmação.</p>}
      {item.sources && <p><strong>Para saber mais:</strong> {item.sources.split(/\r?\n|;\s*/).filter(Boolean).map((source,index) => { const url = source.match(/https?:\/\/[^\s]+/); return url ? <a key={index} href={url[0]} target="_blank" rel="noreferrer">Consultar referência {index+1}</a> : <span key={index}>{source}</span> })}</p>}
      {!item.sources && <p><strong>Referência:</strong> Sem referência específica confirmada. Os valores originais são apenas indicativos.</p>}
      <RegionalRecommendation crop={item.name} location={cultivationRegion} compact/>
    </div></details>)}</div>
    {!filtered.length && !loadError && <div className="empty"><b>{items.length ? 'Nenhum cultivo encontrado' : 'Carregando biblioteca...'}</b><p>{items.length ? 'Tente outro nome ou categoria.' : 'Os cultivos serão exibidos em instantes.'}</p></div>}
    <p className="muted library-note">Os prazos marcados com asterisco são referências indicativas e não são usados automaticamente. A frequência de rega é uma verificação da umidade, não uma ordem para regar. Os prazos variam conforme cultivar, clima e manejo.</p>
  </section>
}

function PageTitle({eyebrow,title,subtitle}) { return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div> }
function Home({plants,tasks,overdue,guides,onGo,onAdd,onTask,onReschedule,onOpen}) {
  const next = [...overdue,...tasks].slice(0,3)
  const active = plants.filter(p=>p.status!=='Finalizado')
  return <section className="home-dashboard">
    <section className="welcome"><div><span className="eyebrow">{new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long'}).format(new Date())}</span><h1>Painel de cultivo</h1><p>Acompanhe seus plantios e atividades.</p></div></section>
    <section className="stats"><div className="stat-card"><span className="stat-icon green"><Sprout size={18}/></span><strong>{active.length}</strong><small>Plantios ativos</small></div><div className="stat-card"><span className="stat-icon blue"><Droplets size={18}/></span><strong>{tasks.length+overdue.length}</strong><small>Tarefas pendentes</small></div></section>
    <div className="section-heading"><div><h2>Seus plantios</h2></div><button className="text-button" onClick={()=>onGo('Plantios')}>Ver todos <ChevronRight size={16}/></button></div>
    {active.length?<div className="plant-list">{active.slice(0,3).map(p=><PlantCard key={p.id} plant={p} guide={findGuide(guides,p)} onOpen={()=>onOpen(p.id)} onWater={()=>onGo('Cuidados')}/>)}</div>:<Empty onAdd={onAdd}/>}
    <div className="section-heading task-heading"><div><h2>Tarefas pendentes</h2></div><button className="text-button" onClick={()=>onGo('Calendário')}>Agenda <ChevronRight size={16}/></button></div>
    {next.length?next.map(t=><TaskRow key={t.id} task={t} plantName="Tarefa" onToggle={onTask} onReschedule={onReschedule}/>):<p className="muted">Nenhuma tarefa pendente para hoje. Você pode organizar sua rotina na agenda.</p>}
  </section>
}
function PlantCard({plant,guide,onOpen,onWater}) {
  const perennial=cycleOf(plant,guide)==='perennial'
  const produced=hasProduced(plant,guide)
  const nextHarvest = phaseOf(plant)==='finished'?null:produced?nextHarvestForecast(plant,guide):harvestForecast(plant,guide)
  return <article className="plant-card" onClick={onOpen} role="button" tabIndex="0" onKeyDown={e=>(e.key==='Enter'||e.key===' ')&&(e.preventDefault(),onOpen?.())}>
    <div className="plant-emoji" aria-hidden="true"><Sprout size={24}/></div><div className="plant-info"><b>{plant.name}</b><span>{plant.variety||'Meu cultivo'}{plant.location?' · '+plant.location:''}</span><small><Sprout size={13}/> {plant.populationLost?'Plantio perdido':phaseLabel(plant)}{perennial?' · Perene':''}</small><small><CalendarDays size={13}/> Plantio em {formatDate(plant.plantedAt)}</small>{nextHarvest&&<small><Apple size={13}/> {perennial?(produced?'Próxima colheita:':'Primeira colheita estimada:'):'Colheita estimada:'} {formatDate(nextHarvest)}</small>}</div>
    {onWater&&<button className="plant-action" aria-label={"Registrar cuidado de "+plant.name} title="Registrar cuidado" onClick={e=>{e.stopPropagation();onWater()}}><Droplets size={17}/></button>}
  </article>
}
function AnchorField({label,value,onChange,plant}) {
  return <label>{label}<select value={value||''} onChange={e=>onChange(e.target.value)}>
    <option value="">Não informado</option>{harvestAnchors.map(([key,name])=><option key={key} value={key}>{name}</option>)}
    {value==='registered'&&<option value="registered">Data cadastrada (regra anterior)</option>}
  </select><small>{resolveHarvestAnchorDate(plant,value)?'Data inicial: '+formatDate(resolveHarvestAnchorDate(plant,value)):'Sem data inicial confirmada. A previsão ficará pendente até informar o marco e sua data.'}</small></label>
}
function PlantDetails({plant,cultivationRegion,onRegionSettings,productionPlan,onOpenPlan,onUnlinkLot,guide,care,diary,tasks,onHarvest,onLoss,onDeath,onReplacement,onEditCare,onDeleteCare,onBack,onEdit,onDuplicate,onDelete,onCare,onTask,onDiary,onTaskDone,onReschedule}) {
  const harvest = phaseOf(plant)==='finished'?null:harvestForecast(plant,guide)
  const harvests=care.filter(c=>c.type==='Colheita'), losses=care.filter(c=>c.type==='Perda')
  const cycle=cycleOf(plant,guide), perennial=cycle==='perennial'
  const firstRecorded=harvests.map(c=>c.date).filter(Boolean).sort()[0]
  const next=nextHarvestForecast(plant,guide), produced=hasProduced(plant,guide), last=latestHarvestDate(plant,guide)
  const fullProduction=fullProductionForecast(plant,guide)
  const population=populationSummary(plant,care)
  return <section className="cultivation-detail-page"><button className="back-button" onClick={onBack}><ArrowLeft size={17}/> Voltar aos plantios</button>
    <div className="detail-hero">{plant.photo ? <img src={plant.photo} alt={"Foto de "+plant.name} style={{width:"100%",maxHeight:240,objectFit:"cover",borderRadius:6,marginBottom:12}}/> : <div className="detail-emoji" aria-hidden="true"><Sprout size={30}/></div>}<span className="eyebrow">DETALHES DO CULTIVO</span><h1>{plant.name}</h1><p>{plant.variety||'Variedade não informada'}{plant.location?' · '+plant.location:''}</p><span className="status-pill">{plant.populationLost?'Plantio perdido':phaseLabel(plant)}</span><small>{cycleLabels[cycle]}</small></div>
    <div className="detail-note"><b>Quantidade do plantio</b><div className="detail-grid"><div><small>Quantidade inicial</small><b>{plant.initialQuantity?`${plant.initialQuantity} ${plant.populationUnit||'unidades'}`:'Não informada'}</b></div>{plant.populationUnit==='sementes'&&<div><small>Germinadas</small><b>{plant.germinatedQuantity!==''&&plant.germinatedQuantity!=null?plant.germinatedQuantity:'Não informado'}</b></div>}<div><small>Plantas estabelecidas</small><b>{plant.establishedQuantity!==''&&plant.establishedQuantity!=null?plant.establishedQuantity:'Não informado'}</b></div></div><div className="detail-grid"><div><small>Plantas vivas estimadas</small><b>{population.alive??'Não informado'}</b></div><div><small>Mortes registradas</small><b>{population.deaths}</b></div><div><small>Reposições</small><b>{population.replacements}</b></div><div><small>Sobrevivência</small><b>{population.rate==null?'Não informada':population.rate.toFixed(1)+'%'}</b></div></div><div className="detail-actions"><button onClick={onEdit}>Atualizar quantidades</button><button onClick={onDeath}>Registrar morte</button><button onClick={onReplacement}>Repor mudas</button></div></div>
    {productionPlan&&<div className="detail-note"><b>Produção contínua · Lote {Number(plant.productionLotIndex)+1}</b><p>{productionPlan.cropName}</p><div className="production-actions"><button className="secondary-button" onClick={onOpenPlan}><CalendarDays size={16}/> Ver planejamento</button><button className="secondary-button" onClick={onUnlinkLot}>Desvincular lote</button></div></div>}
    <div className="detail-actions plant-detail-actions"><button onClick={onEdit}><Pencil size={16}/> Editar</button><button onClick={onDuplicate}><Copy size={16}/> Duplicar</button><button onClick={onCare}><Droplets size={16}/> Cuidado</button><button onClick={onTask}><CalendarPlus size={16}/> Tarefa</button><button onClick={onDiary}><BookOpen size={16}/> Diário</button><button onClick={onHarvest}><Apple size={16}/> Colheita</button><button onClick={onLoss}><AlertTriangle size={16}/> Perdas</button></div>
    <div className="detail-grid"><div><small>{plant.plantingMode==='nursery'?'Início da muda / sementeira':plant.plantingMode==='seedling'?'Data do transplantio':'Data do plantio'}</small><b>{formatDate(plant.plantedAt)}</b></div>
      {perennial?<><div><small>{firstRecorded?'Primeira colheita registrada':'Primeira colheita estimada'}</small><b>{formatDate(firstRecorded||(produced?null:harvest))}</b></div><div><small>Produção plena estimada</small><b>{formatDate(fullProduction)}</b></div><div><small>Última colheita</small><b>{formatDate(last)}</b></div><div><small>Próxima colheita estimada</small><b>{formatDate(next)}</b></div></>:<div><small>{plant.lastHarvest?'Última colheita':'Colheita estimada'}</small><b>{formatDate(plant.lastHarvest||harvest)}</b></div>}
      <div><small>Método de propagação</small><b>{propagationLabel(plant)}</b></div>
      <div><small>Marco da previsão de colheita</small><b>{harvestAnchorLabel(harvestForecastAnchor(plant,guide))}</b></div>{perennial&&plant.fullProductionAmount&&<div><small>Marco da produção plena</small><b>{harvestAnchorLabel(plant.fullProductionAnchor??'registered')}</b></div>}
      <div><small>Intervalo de rega</small><b>{wateringIntervalText(plant.wateringDays)}</b></div><div><small>Última rega</small><b>{formatDate(plant.lastWatered)}</b></div></div>
    {perennial&&phaseOf(plant)!=='finished'&&<div className="detail-note"><b>Cultivo perene</b><p>O plantio continua ativo entre as safras. {produced?(next?'A próxima previsão considera a última colheita e o intervalo informado.':'Informe a data da última colheita e o intervalo em Editar ou registre uma colheita, se quiser uma nova previsão automática.'):(harvest?'A primeira colheita é uma estimativa.':'Defina um prazo para a primeira colheita em Editar, caso conheça a data de produção.')}</p>{guide?.harvest&&<p>Referência da biblioteca ({guide.name}): {guide.harvest}.</p>}</div>}
    <RegionalRecommendation crop={guide?.name||plant.name} location={cultivationRegion} onSettings={onRegionSettings}/>
    {plant.notes&&<div className="detail-note"><b>Observações</b><p>{plant.notes}</p></div>}
    <ProductionHistory title="Colheitas" records={harvests} onAdd={onHarvest} onEdit={onEditCare} onDelete={onDeleteCare}/>
    <ProductionHistory title="Perdas" records={losses} onAdd={onLoss} onEdit={onEditCare} onDelete={onDeleteCare}/>
    <h2 className="subheading">Tarefas deste plantio</h2>{tasks.length?tasks.map(t=><TaskRow key={t.id} task={t} onToggle={onTaskDone} onReschedule={onReschedule}/>):<p className="muted">Nenhuma tarefa cadastrada.</p>}
    <h2 className="subheading">Histórico de cuidados</h2>{care.some(c=>!['Colheita','Perda'].includes(c.type))?care.filter(c=>!['Colheita','Perda'].includes(c.type)).slice().sort((a,b)=>b.date.localeCompare(a.date)).map(c=><Record key={c.id} title={c.type} date={c.date} description={c.notes}/>):<p className="muted">Nenhum cuidado registrado ainda.</p>}
    <h2 className="subheading">Diário</h2>{diary.length?diary.map(d=><article className="diary-card" key={d.id}><span className="eyebrow">{formatDate(d.date)}</span><b>{d.title||'Anotação'}</b><p>{d.notes}</p></article>):<p className="muted">Nenhuma anotação para esta planta.</p>}
    <button className="danger-button" onClick={onDelete}><Trash2 size={16}/> Excluir plantio</button>
  </section>
}
function CareRecord({record,plantName,onEdit,onDelete}) {
  const detailed=['Colheita','Perda'].includes(record.type)
  const description=[plantName, populationEvent(record.type)?`${record.quantity} plantas`:recordDescription(record)].filter(Boolean).join(' · ')
  return <article className="record-row"><span className="record-icon">{record.type==='Perda'?<AlertTriangle size={17}/>:record.type==='Colheita'?<Apple size={17}/>:<Leaf size={17}/>}</span><div className="care-record-content"><b>{record.type}</b><small>{formatDate(record.date)}</small>{description&&<p>{description}</p>}</div>{detailed&&<div className="care-record-actions"><button className="mini-action" aria-label={'Editar '+record.type.toLowerCase()} onClick={()=>onEdit(record)}><Pencil size={15}/></button><button className="mini-action" aria-label={'Excluir '+record.type.toLowerCase()} onClick={()=>onDelete(record)}><Trash2 size={15}/></button></div>}</article>
}
function ProductionHistory({title,records,onAdd,onEdit,onDelete}) {
  const totals=totalsByUnit(records)
  return <section><div className="section-heading production-history-heading"><h2 className="subheading">{title}</h2><button className="text-button" onClick={onAdd}><Plus size={15}/> Registrar</button></div>
    {totals.length>0&&<div className="production-totals">{totals.map(({unit,quantity})=><div key={unit}><small>Total em {unit}</small><b>{new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(quantity)} {unit}</b></div>)}</div>}
    {records.length?<div className="record-list">{records.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(record=><CareRecord key={record.id} record={record} onEdit={onEdit} onDelete={onDelete}/>)}</div>:<p className="muted">Nenhum registro ainda.</p>}
  </section>
}
function TaskSection({title,tasks,plants,onToggle,onRemove,onReschedule,overdue}) { return <div className="task-section"><h2 className="subheading">{title} {tasks.length>0&&<span>{tasks.length}</span>}</h2>{tasks.length?tasks.map(t=><TaskRow key={t.id} task={t} plantName={plants.find(p=>p.id===t.plantId)?.name} onToggle={onToggle} onRemove={onRemove} onReschedule={onReschedule} overdue={overdue}/>):<p className="muted">Nenhuma tarefa nesta seção.</p>}</div> }
function TaskRow({task,plantName,onToggle,onRemove,onReschedule,overdue}) { return <article className={'task-row '+(overdue?'overdue':'')}><button className={'task-check '+(task.done?'done':'')} disabled={task.dismissed||(task.dailyWatering||task.productionPlanTask)&&task.done} onClick={()=>onToggle(task.id)} aria-label={task.dismissed?"Tarefa dispensada":task.productionPlanTask?"Registrar plantio do lote":task.done?"Reabrir tarefa":"Concluir tarefa"}>{task.done&&<Check size={14}/>}</button><div className="task-copy"><b>{task.title||task.type}</b><span>{plantName||task.type} · {formatDate(task.date)}</span>{task.dismissed&&<small>Dispensada sem registro de cuidado.</small>}{task.notes&&<small>{task.notes}</small>}{Array.isArray(task.rescheduleHistory)&&task.rescheduleHistory.length>0&&<details className="reschedule-history"><summary>Reprogramada · ver histórico</summary>{task.rescheduleHistory.map((change,index)=><small key={index}>{formatDate(change.from)} → {formatDate(change.to)} · confirmado em {formatDate(change.confirmedOn)}</small>)}</details>}{onReschedule&&!task.done&&!task.dismissed&&<button type="button" className="text-button task-reschedule" onClick={()=>onReschedule(task.id)}><Clock3 size={14}/> Reprogramar</button>}</div>{onRemove&&<button className="mini-action" onClick={()=>onRemove(task.id)} aria-label="Excluir tarefa"><X size={16}/></button>}</article> }
function Record({title,date,description}) { return <article className="record-row"><span className="record-icon"><Leaf size={17}/></span><div><b>{title}</b><small>{formatDate(date)}</small>{description&&<p>{description}</p>}</div></article> }
function FinanceRecord({title,date,description,onEdit,onDelete}) { return <article className="record-row"><span className="record-icon"><ClipboardList size={17}/></span><div style={{flex:1,minWidth:0}}><b>{title}</b><small>{formatDate(date)}</small>{description&&<p>{description}</p>}<div style={{display:'flex',gap:8,marginTop:6}}><button type="button" className="mini-action" onClick={onEdit} aria-label="Editar lançamento"><Pencil size={15}/></button><button type="button" className="mini-action" onClick={onDelete} aria-label="Excluir lançamento"><Trash2 size={15}/></button></div></div></article> }
function Empty({onAdd}) { return <div className="empty"><Sprout size={32}/><b>Nenhum plantio por aqui ainda</b><p>Adicione sua primeira planta para começar.</p><button className="primary-button" onClick={onAdd}><Plus size={17}/> Adicionar planta</button></div> }
function Modal({title,eyebrow,onClose,children}) { return <div className="modal-backdrop" onClick={onClose}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button type="button" className="icon-button" onClick={onClose}><X size={20}/></button></div>{children}</div></div> }
function SupportProject() { const pixKey = '09249d34-ea40-4234-820c-578b4d6d8c2e'; return <section><PageTitle eyebrow="PROJETO INDEPENDENTE" title="Apoie o Meu Plantio" subtitle="O aplicativo é gratuito e continuará gratuito para todos."/><div className="premium-card"><Heart size={30}/><h2>Gostou do Meu Plantio?</h2><p>Se este aplicativo ajuda você a cuidar das suas plantas, pode apoiar voluntariamente o desenvolvimento do projeto.</p></div><div className="detail-note"><b>Contribuição voluntária</b><p>A contribuição é opcional. Não oferece vantagens, não desbloqueia funções e não altera os limites do aplicativo. Todas as pessoas continuam tendo acesso aos mesmos recursos, contribuindo ou não.</p></div><div className="detail-note"><b>Contribua via Pix</b><p>Chave aleatória:</p><p style={{wordBreak:'break-all',fontWeight:700}}>{pixKey}</p><button className="primary-button full-button" onClick={()=>{navigator.clipboard?.writeText(pixKey);window.alert('Chave Pix copiada. Obrigado por apoiar o Meu Plantio!')}}><Heart size={17}/> Copiar chave Pix</button></div><p className="muted">Obrigado por ajudar a manter e melhorar o Meu Plantio. O apoio é espontâneo e não altera o acesso às funcionalidades.</p></section> }

