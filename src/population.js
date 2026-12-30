export const populationEvent = type => ['Morte de plantas','Reposição de mudas'].includes(type)
export function populationSummary(plant,care) {
  const count=v=>v===''||v==null||!Number.isSafeInteger(Number(v))||Number(v)<0?null:Number(v)
  const initial=count(plant.initialQuantity)
  const base=count(plant.establishedQuantity)??(plant.populationUnit==='sementes'?count(plant.germinatedQuantity):['mudas','pés'].includes(plant.populationUnit)?initial:null)
  const events=care.filter(c=>Number(c.plantId)===Number(plant.id)&&populationEvent(c.type))
  const sum=type=>events.filter(c=>c.type===type).reduce((a,c)=>a+Number(c.quantity||0),0)
  const deaths=sum('Morte de plantas'), replacements=sum('Reposição de mudas')
  const total=base==null?null:base+replacements
  return {deaths,replacements,alive:total==null?null:total-deaths,rate:total>0?100*(total-deaths)/total:null}
}

export function reconcilePopulation(data) {
  const plants=data.plants.map(p=>{
    const pop=populationSummary(p,data.care)
    if(pop.alive===0&&pop.deaths>0&&(!p.populationLost||p.status!=='Finalizado')) return {...p,status:'Finalizado',populationLost:true,phaseBeforeLoss:p.phase}
    if(p.populationLost&&pop.alive>0) return {...p,status:'Ativo',populationLost:false,phase:p.phaseBeforeLoss||'growth'}
    return p
  })
  const lost=new Set(plants.filter(p=>p.populationLost).map(p=>String(p.id)))
  return {...data,plants,tasks:data.tasks.filter(t=>t.done||!lost.has(String(t.plantId)))}
}

