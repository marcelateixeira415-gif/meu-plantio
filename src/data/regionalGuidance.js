// Orientações de consulta, não regras do calendário. A UF é escolhida pelo usuário.
export const regions = [
  {code:'N',label:'Norte',states:[['AC','Acre'],['AP','Amapá'],['AM','Amazonas'],['PA','Pará'],['RO','Rondônia'],['RR','Roraima'],['TO','Tocantins']]},
  {code:'NE',label:'Nordeste',states:[['AL','Alagoas'],['BA','Bahia'],['CE','Ceará'],['MA','Maranhão'],['PB','Paraíba'],['PE','Pernambuco'],['PI','Piauí'],['RN','Rio Grande do Norte'],['SE','Sergipe']]},
  {code:'CO',label:'Centro-Oeste',states:[['DF','Distrito Federal'],['GO','Goiás'],['MT','Mato Grosso'],['MS','Mato Grosso do Sul']]},
  {code:'SE-REG',label:'Sudeste',states:[['ES','Espírito Santo'],['MG','Minas Gerais'],['RJ','Rio de Janeiro'],['SP','São Paulo']]},
  {code:'S',label:'Sul',states:[['PR','Paraná'],['RS','Rio Grande do Sul'],['SC','Santa Catarina']]}
]
export const locationStorageKey='meu-plantio-growing-location'
export function growingLocation(value){
  for(const region of regions){
    if(value===region.code)return {code:value,label:region.label,region:region.code,state:null}
    const state=region.states.find(([code])=>code===value)
    if(state)return {code:value,label:state[1]+' · '+region.label,region:region.code,state:state[0]}
  }
  return null
}
export const normalizeGrowingLocation=value=>growingLocation(value)?.code||''
export const zarcUrl='https://www.gov.br/agricultura/pt-br/assuntos/riscos-seguro/programa-nacional-de-zoneamento-agricola-de-risco-climatico/siszarc'
const cassavaSource='https://ainfo.cnptia.embrapa.br/digital/bitstream/item/131410/1/Recomendacoes-basicas.pdf#page=151'
const meioNorte='https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/68211/1/CircularTec41.pdf#page=2'
const maizeSource='https://www.embrapa.br/en/web/agencia-de-informacao-tecnologica/cultivos/milho/producao/plantio/espacamento-e-densidade'
const corianderSource='https://www.alice.cnptia.embrapa.br/alice/bitstream/doc/665076/1/Hortalicas-nao-convencionais-da-Amazonia-1474.pdf#page=114'
const cassavaWindows={
  AL:'maio e junho',CE:'janeiro a março',ES:'outubro a março',
  GO:'outubro a março',MT:'outubro a fevereiro',MS:'outubro a fevereiro',
  PB:'março e abril',PR:'setembro a dezembro',PE:'maio e junho',
  RJ:'março a julho',RN:'fevereiro e março',RS:'setembro a novembro',
  SP:'maio a julho',SE:'maio e junho'
}
const localCassava={
  BA:['Barreiras e Semiárido: outubro a dezembro; Recôncavo: abril a junho.','A referência é apenas para essas áreas da Bahia.'],
  MG:['Cerrado: outubro a dezembro; Zona da Mata: junho a setembro.','A referência é apenas para essas áreas de Minas Gerais.'],
  SC:['Alto Vale do Itajaí: agosto a novembro; Médio e Baixo Vale e litoral: julho a outubro.','A referência é apenas para essas áreas de Santa Catarina.']
}
const fold=value=>String(value||'').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
const entry=(scope,text,url)=>({scope,text,url,source:'Embrapa'})
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)
export function regionalGuidance(name,value){
  const location=growingLocation(value)
  if(!location)return {location:null,recommendations:[]}
  const crop=fold(name)
  const {region,state,label}=location
  const recommendations=[]
  if(['mandioca','mandioca-brava','aipim','macaxeira'].includes(crop)){
    if(state==='MA')recommendations.push(entry('Maranhão','Referência da Embrapa Meio-Norte: plantio entre dezembro e fevereiro, ajustado ao início das chuvas e à umidade do solo.',meioNorte))
    else if(state==='PI')recommendations.push(entry('Piauí','Referência da Embrapa Meio-Norte: plantio de novembro a janeiro, acompanhando o início das chuvas.',meioNorte))
    else if(own(cassavaWindows,state))recommendations.push(entry(label,'Referência técnica histórica de plantio: '+cassavaWindows[state]+'. Confirme as condições atuais de chuva e solo.',cassavaSource))
    else if(own(localCassava,state))recommendations.push(entry(label,localCassava[state].join(' '),cassavaSource))
    else if(region==='N')recommendations.push(entry('Amazônia, onde se aplicar','A publicação técnica registra plantio em diferentes meses na Amazônia e agosto a setembro em áreas de várzea. O regime de cheias e o município precisam ser considerados.',cassavaSource))
  }
  if(crop==='alface'&&['BA','PE'].includes(state))recommendations.push(entry('Alface-crespa no Submédio do Vale do São Francisco','Abril a agosto é a referência de semeadura para essa área. Em meses mais quentes, a qualidade pode cair; telas de sombreamento podem ajudar. Não se aplica a todo o estado.','https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1092024/1/Alface-Crespa.2018.pdf#page=2'))
  if(['milho','milho-verde'].includes(crop)){
    if(region==='S')recommendations.push(entry('Sul, primeira safra','Agosto a setembro é uma referência ampla de semeadura. Verifique temperatura, umidade e a janela aplicável ao município.',maizeSource))
    if(['CO','SE-REG'].includes(region))recommendations.push(entry('Centro-Oeste e Sudeste, primeira safra','Outubro a novembro é uma referência ampla, condicionada à distribuição das chuvas.',maizeSource))
    if(region==='NE')recommendations.push(entry('Nordeste, primeira safra','A Embrapa descreve o início do ano como período tradicional em parte da região. As chuvas variam muito dentro do Nordeste; consulte a janela municipal.','https://www.embrapa.br/web/milho-e-sorgo/cultivos'))
  }
  if(crop==='coentro'){
    if(region==='NE')recommendations.push(entry('Locais quentes, conforme a cultivar','A publicação descreve variedades tolerantes ao calor que podem ser cultivadas o ano todo em condições favoráveis. Não indica uma janela específica para todo o Nordeste.',corianderSource))
    if(region==='N')recommendations.push(entry('Amazônia, onde se aplicar','Cultivares adaptadas ao calor podem ser plantadas em diferentes meses, mas o excesso de umidade na estação chuvosa pode favorecer doenças. Observe a drenagem.',corianderSource))
    if(['S','SE-REG','CO'].includes(region))recommendations.push(entry('Centro-Sul, referência ampla','A publicação cita setembro a fevereiro como referência de plantio. Ajuste à temperatura do local e à cultivar.',corianderSource))
  }
  return {location,recommendations}
}
