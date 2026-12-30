// Preserve financial history when an associated planting is removed.
export function detachMissingFinancialLinks(data, removedPlants = []) {
  const active = new Set((data.plants || []).map(plant => String(plant.id)))
  const removed = new Map(removedPlants.map(plant => [String(plant.id), plant.name]))
  let changed = false
  const detach = records => {
    let modified = false
    const output = (records || []).map(record => {
      if (record.plantId == null || record.plantId === '' || record.plantId === 0 || active.has(String(record.plantId))) return record
      modified = true
      return {...record, plantId:null, formerPlantName:removed.get(String(record.plantId)) || record.formerPlantName || 'Plantio excluído'}
    })
    if(modified) changed=true
    return modified?output:records
  }
  const expenses=detach(data.expenses), revenues=detach(data.revenues)
  return changed?{...data,expenses,revenues}:data
}

export function financialPlantLabel(record, plants) {
  const plant=record.plantId==null?null:plants.find(p=>String(p.id)===String(record.plantId))
  if(plant) return plant.name
  if(record.formerPlantName) return record.formerPlantName==='Plantio excluído'?record.formerPlantName:record.formerPlantName+' (plantio excluído)'
  return record.plantId?'Plantio excluído':'Geral'
}

export function financialRecordPatch(form,id) {
  const amount=Number(String(form.amount).replace(',','.'))
  if(!Number.isFinite(amount)||amount<=0)return null
  const record={...form,id,plantId:Number(form.plantId)||null,amount}
  if(record.plantId)delete record.formerPlantName
  return record
}
