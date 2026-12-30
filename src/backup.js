// The backup must contain record objects; invalid arrays cannot be saved over live data.
export const backupKeys=['plants','care','tasks','diary','expenses','revenues','productionPlans']
export function readBackupData(backup) {
  const restored=backup?.data
  if(backup?.app!=='Meu Plantio'||!restored||!Array.isArray(restored.plants))throw new Error('Arquivo inválido')
  for(const key of backupKeys){
    if(restored[key]===undefined)continue
    if(!Array.isArray(restored[key])||restored[key].some(record=>!record||typeof record!=='object'||Array.isArray(record)||record.id==null||!['number','string'].includes(typeof record.id)))throw new Error('Registros inválidos')
    const ids=restored[key].map(record=>String(record.id))
    if(new Set(ids).size!==ids.length)throw new Error('Identificadores duplicados')
  }
  return Object.fromEntries(backupKeys.map(key=>[key,restored[key]||[]]))
}
