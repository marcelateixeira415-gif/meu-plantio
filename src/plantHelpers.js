// Preserve manual activities and historical care records during cleanup.
const harvestFallback = task => task.type === 'Colheita' &&
  String(task.title || '').startsWith('Verificar previsão de colheita de ') &&
  String(task.notes || '').startsWith('Previsão calculada com o prazo informado no cadastro do plantio.')

// The original calculated date remains the reference when only a reminder is moved.
export const taskBaseDate = task => task.scheduleBaseDate || task.date

export const isAutomaticHarvest = task => Boolean(task.generatedHarvest || harvestFallback(task))

export function cleanAutomaticTasks(tasks, care = []) {
  const linked = new Set(care.filter(record => record.taskId != null).map(record => record.taskId))
  const chosen = new Map()
  const removed = new Set()
  let changed = false
  const normalized = tasks.map(task => {
    if (!task.generatedHarvest && harvestFallback(task)) {
      changed = true
      return { ...task, generatedHarvest:true }
    }
    return task
  })
  normalized.forEach((task, index) => {
    const kind = task.dailyWatering ? 'daily' : task.generatedHarvest ? 'harvest' : null
    if (!kind || task.plantId == null || !task.date) return
    const key = JSON.stringify([String(task.plantId), kind, taskBaseDate(task), kind==='harvest'&&task.harvestStage==='next'?['next',task.harvestAnchorDate]:''])
    if (!chosen.has(key)) { chosen.set(key, index); return }
    const previousIndex = chosen.get(key)
    const previous = normalized[previousIndex]
    // Never remove a task referenced by a distinct care record.
    if (linked.has(previous.id) && linked.has(task.id) && previous.id !== task.id) return
    const priority = item => (linked.has(item.id) ? 4 : 0) + (item.done ? 2 : 0) + (item.scheduleBaseDate ? 1 : 0)
    if (priority(task) > priority(previous)) {
      removed.add(previousIndex)
      chosen.set(key, index)
    } else {
      removed.add(index)
    }
  })
  return removed.size ? normalized.filter((_,index) => !removed.has(index)) : changed ? normalized : tasks
}

export function nextRecordId(records, now = Date.now()) {
  const ids = new Set(records.map(record => Number(record.id)))
  let id = now
  while (ids.has(id)) id++
  return id
}

export function copyPlantForm(plant, empty, { perennial = false } = {}) {
  // Copy editable settings only, never identities, histories, photos or plan links.
  const result = { ...empty }
  for (const key of ['name','variety','location','wateringDays','harvestDays','notes','plantingMode','cycleType','harvestDurationUnit','recurringHarvestAmount','recurringHarvestUnit','propagationMethod','harvestAnchor','fullProductionAmount','fullProductionUnit','fullProductionAnchor']) {
    if (plant[key] != null) result[key] = plant[key]
  }
  result.plantingMode ||= 'other'
  // Do not turn an unconfirmed legacy perennial estimate into a new forecast.
  const hasPlan = plant.productionPlanId != null
  if (perennial && plant.harvestDaysSource == null && !hasPlan) {
    result.harvestDays = ''
    result.harvestDaysSource = 'auto'
  } else {
    result.harvestDaysSource = plant.harvestDaysSource ?? (hasPlan ? 'manual' : undefined)
  }
  // Remove the generated lot labels, while preserving real, user-edited settings.
  if (hasPlan && plant.productionLotIndex != null) {
    const lot = 'Lote ' + (Number(plant.productionLotIndex) + 1)
    if (result.variety === lot) result.variety = ''
    if (result.notes === lot + ' do planejamento de produção contínua.') result.notes = ''
  }
  return result
}

export const wateringIntervalText = value => Number(value || 2) === 1 ? 'Diariamente' : 'A cada ' + (value || 2) + ' dias'
export const daysText = value => value + (Number(value) === 1 ? ' dia' : ' dias')
