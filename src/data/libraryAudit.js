// Revisão do catálogo: as fichas preservam as referências indicativas da
// planilha, mas somente regras com unidade, marco e contexto definidos
// podem gerar previsões. Uma fonte geral não comprova todos os campos.
const CARTILHA='https://www.cnpma.embrapa.br/down_site/horta/cartilha_horta_final2010.pdf'
const HORTAS='https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/927690/1/HORTA-EM-PEQUENOS-ESPACOS-4-IMP-2017.pdf#page=36'
const COENTRO='https://ainfo.cnptia.embrapa.br/digital/bitstream/doc/1172517/1/TS-CNPH-42188.pdf#page=24'
const TOMATE='https://www.atermaisdigital.cnptia.embrapa.br/web/tomate-de-mesa/preparo-do-solo-e-plantio'
const TOMATE_VIVEIRO='https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1149476/1/Producao-Integrada-Tomate-Tutorado-cap-3.pdf#page=11'
const BATATA_DOCE='https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1162902/1/PraticasCultivoBatataDoce.pdf#page=20'
const BATATA_DOCE_MATA='https://www.embrapa.br/en/web/agencia-de-informacao-tecnologica/territorios/territorio-mata-sul-pernambucana/atividades-economicas/cultivos/raizes-e-tuberculos/batata-doce/colheita'
const MANDIOCA='https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1117995/1/CARTILHAAIPIMLucianaAINFO.pdf#page=9'
const MANDIOCA_CERRADO='https://sistemasdeproducao.cnptia.embrapa.br/FontesHTML/Mandioca/mandioca_cerrados/colheita.htm'
const CAFE='https://www.atermaisdigital.cnptia.embrapa.br/web/cafe/faseformacao'
const CONILON='https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1042799/1/bp100.pdf#page=11'
const BANANA='https://www.embrapa.br/web/agencia-de-informacao-tecnologica/cultivos/banana/producao/tratos-culturais/colheita'
const MAMAO='https://ainfo.cnptia.embrapa.br/digital/bitstream/item/101792/1/500perguntasmamao.pdf#page=67'
const MARACUJA='https://ainfo.cnptia.embrapa.br/digital/bitstream/item/154667/1/Maracuja-500perguntas500respostas-ebook-pdf.pdf#page=199'
const MARACUJA_MATA='https://www.embrapa.br/en/web/agencia-de-informacao-tecnologica/territorios/territorio-mata-sul-pernambucana/atividades-economicas/cultivos/fruticultura/maracuja/colheita'
const days=(min,max,anchor='sowing')=>({min,max,unit:'days',anchor})
const months=(min,max,anchor='planting')=>({min,max,unit:'months',anchor})
const sowing=(min,max,extra={})=>({harvest:min+'–'+max+' dias após a semeadura',harvestAnchor:'Semeadura',harvestRule:days(min,max),addSources:[CARTILHA],...extra})

// Valores com referência específica revisitada nesta etapa, mais correções
// explícitas de interpretação. Não extrapolar ciclos de cultivar ou região.
const corrections={
  'Alface':sowing(50,70,{harvest:'50–70 dias a partir da semeadura; varia com época e cultivar',transplant:'Quando a muda tiver 3–4 folhas'}),
  'Almeirão':sowing(50,80,{plantingMethod:'Semeadura direta'}),
  'Couve-chinesa':sowing(90,100,{transplant:'Muda com 3–4 folhas; avaliar também a formação das raízes'}),
  'Espinafre':sowing(70,80,{harvestRule:null,reviewNote:'O nome comercial espinafre pode designar espécies diferentes. Confirme qual cultivar está sendo cultivada antes de programar o prazo.'}),
  'Rúcula':sowing(30,40,{plantingMethod:'Semeadura direta como referência; também se podem produzir mudas conforme o sistema',transplant:'Não se aplica à semeadura direta'}),
  'Repolho':sowing(80,100,{transplant:'Muda com 3–4 folhas; confirmar o desenvolvimento'}),
  'Brócolis':sowing(80,90,{harvest:'80–90 dias da semeadura, como referência para ramos ou cabeça; cultivares podem variar'}),
  'Jiló':sowing(80,100,{transplant:'Muda com 3–4 folhas; avaliar vigor e tamanho'}),
  'Pimentão':sowing(90,100),
  'Quiabo':sowing(60,100,{harvest:'60–100 dias da semeadura, conforme época e cultivar; colheitas repetidas'}),
  'Rabanete':sowing(20,25,{harvest:'20–25 dias da semeadura na cartilha; cultivar e clima podem ampliar o prazo'}),
  'Salsa':sowing(60,70),
  'Coentro':sowing(30,60,{harvest:'30–60 dias após a semeadura para colher folhas; a produção de sementes tem outro ciclo',germination:'3–5 dias',germinationRule:{min:3,max:5,unit:'days'},addSources:[CARTILHA,COENTRO]}),
  'Tomate':sowing(90,100,{harvest:'90–100 dias desde a semeadura, como referência de horta; o ciclo muda conforme cultivar e sistema',transplant:'20–35 dias após a semeadura, conforme o desenvolvimento da muda',germination:'2–5 dias em condições adequadas de viveiro; pode variar',germinationRule:{min:2,max:5,unit:'days'},addSources:[CARTILHA,TOMATE,TOMATE_VIVEIRO]}),
  'Batata-doce':{harvest:'90–180 dias após o plantio das ramas, conforme cultivar, finalidade e região; referências distintas indicam 90–120 e 110–180 dias',harvestAnchor:'Plantio',harvestRule:days(90,180,'planting'),addSources:[BATATA_DOCE,BATATA_DOCE_MATA]},
  'Mandioca':{harvest:'Cultivares precoces: 9–12 meses; semiprecoces: 14–16 meses; tardias: 18–20 meses, após o plantio',harvestAnchor:'Plantio (depende da cultivar e finalidade)',harvestRule:null,addSources:[MANDIOCA,MANDIOCA_CERRADO],reviewNote:'Escolha a cultivar e o objetivo da produção antes de definir um prazo manual.'},
  'Mandioca-brava':{harvest:'18–24 meses para indústria em referência do Cerrado; a cultivar e o sistema podem alterar o ciclo',harvestAnchor:'Plantio (referência regional)',harvestRule:null,addSources:[MANDIOCA_CERRADO]},
  'Café':{harvest:'Primeira produção em escala de anos. Em avaliação de café Conilon, a primeira colheita ocorreu 23 meses depois do plantio; não é prazo universal.',harvestAnchor:'Plantio da muda no campo (varia por cultivar e sistema)',harvestRule:null,addSources:[CAFE,CONILON],reviewNote:'Informe o prazo da primeira safra em meses ou anos e o intervalo das seguintes. A idade de maturação do fruto não é a idade do cafeeiro.'},
  'Banana':{harvest:'Primeiro cacho: 11–13 meses em condições tropicais irrigadas; 15–18 meses em clima subtropical sem irrigação; 21–24 meses em regiões mais frias',harvestAnchor:'Plantio da muda no campo',harvestRule:null,addSources:[BANANA],reviewNote:'As condições são diferentes entre os sistemas; escolha o prazo compatível com sua região e manejo.'},
  'Mamão':{harvest:'8–10 meses após o plantio das mudas no campo, conforme região',harvestAnchor:'Plantio',harvestRule:months(8,10),addSources:[MAMAO]},
  'Maracujá':{harvest:'6–9 meses do plantio definitivo, conforme cultivar, região e irrigação',harvestAnchor:'Plantio',harvestRule:months(6,9),addSources:[MARACUJA,MARACUJA_MATA]},
  'Chicória':{harvestRule:null,reviewNote:'O prazo da referência amazônica não pode ser generalizado para todas as plantas comercializadas como chicória.'},
  'Coco':{harvestRule:null,reviewNote:'Os meses informados são de desenvolvimento do fruto, não o tempo entre plantio e primeira colheita.'},
  'Caju':{harvestRule:null,reviewNote:'Florescimento, maturação dos frutos e primeira produção são eventos diferentes; informe a previsão para a sua cultivar.'},
  'Pitanga':{harvestRule:null,reviewNote:'O prazo citado refere-se a muda enxertada; a primeira produção não deve ser calculada para uma planta de origem desconhecida.'},
  'Gergelim-preto':{harvestRule:null,reviewNote:'Falta referência específica para cultivar de semente preta; não use automaticamente o ciclo do gergelim genérico.'},
  'Milho':{harvest:'Para grão seco, a maturação fisiológica ocorre por volta de 55–60 dias após a floração; a colheita depende da umidade e da cultivar.',harvestAnchor:'Floração / maturação do grão',harvestRule:null,addSources:['https://www.infoteca.cnptia.embrapa.br/bitstream/doc/253920/1/CT597Milho.pdf#page=198'],reviewNote:'Milho para grão seco não utiliza a mesma previsão do milho-verde. Defina um prazo próprio para o ciclo da sua cultivar.'},
  'Feijão-de-corda':{harvest:'O ciclo varia com a cultivar. Cultivares superprecoces chegam à maturidade em até 60 dias da semeadura; outras demandam mais tempo.',harvestAnchor:'Semeadura / maturidade',harvestRule:null,addSources:['https://www.embrapa.br/web/agencia-de-informacao-tecnologica/cultivos/feijao-caupi/pre-producao/caracteristicas-e-relacoes-com-o-ambiente/caracteristicas-da-planta/ciclo-da-planta']},
  'Amendoim':{harvest:'Em estudo da cultivar Botutatu, o maior rendimento de sementes ocorreu aos 129 dias da semeadura; o ponto depende da cultivar e do sistema.',harvestAnchor:'Semeadura (cultivar específica)',harvestRule:null,addSources:['https://apct.sede.embrapa.br/pab/pt_BR/article/view/4886']},
  'Arroz':{watering:'Verificar a disponibilidade de água conforme o sistema de cultivo*'},
  'Capim-braquiária':{watering:'Acompanhar a umidade e a distribuição das chuvas*'},
  'Palma-forrageira':{watering:'Ajustar a água à fase de estabelecimento, chuva e solo*'}
}
// Regras já documentadas na biblioteca anterior; não ampliam o escopo da
// referência. Só mantemos as que possuem fonte, unidade e marco compatíveis.
const previousRules={
  'Couve-de-bruxelas':days(90,120),
  'Couve-flor':days(90,110,'planting'),
  'Melancia':days(65,75,'planting'),
  'Melão':days(55,65,'planting'),
  'Milho-verde':days(70,90,'planting'),
  'Physalis':months(3,5,'transplant'),
  'Cenoura':days(80,120),
  'Girassol':days(90,130),
  'Abacaxi':months(15,24),
  'Morango':days(60,80,'planting')
}
const generalTable=new Set(['Abobrinha','Acelga','Agrião','Alecrim','Alface','Alho','Alho-poró','Almeirão','Berinjela','Beterraba','Brócolis','Cebola','Cebolinha','Cenoura','Chicória','Chuchu','Couve-de-folha','Coentro','Couve-flor','Ervilha-torta','Ervilha-de-grão','Espinafre','Hortelã','Jiló','Manjericão','Morango','Mostarda','Orégano','Pepino','Pimenta','Pimentão','Quiabo','Rabanete','Repolho','Rúcula','Salsa','Tomate'])
const numericRange=/^(\d+)\s*(?:[–—-]\s*(\d+))?\s*(\*)?$/
const safeSourceList=text=>String(text||'').split(/\r?\n|;\s*/).map(s=>s.trim()).filter(s=>/^https?:\/\/[^\s]+$/i.test(s))
const fixNote=notes=>String(notes||'').trim().replace(/Não indicad[ao] no Nordeste/gi,'Avaliar a adaptação da cultivar ao clima e à região; a ficha não estabelece restrição regional.')
function displayTime(value,kind) {
  const s=String(value||'').trim()
  if(!s||s==='—')return 'Não informado / pode não se aplicar ao método de propagação'
  if(kind==='transplant'&&/^Direto$/i.test(s))return 'Não se aplica ao plantio direto'
  const m=s.match(numericRange)
  if(!m)return s
  const range=m[2]?m[1]+'–'+m[2]:m[1]
  // The original germination field is in days; a bare harvest number has no
  // sufficiently explicit unit to become a numerical duration.
  return kind==='germination'?range+(Number(m[2]||m[1])===1?' dia':' dias')+(m[3]||''):range+(m[3]||'')+' (unidade não confirmada)'
}
export function auditLibrary(rows) {
  return rows.map(original=>{
    const patch=corrections[original.name]||{}
    const {harvestRule,germinationRule,addSources=[],reviewNote,...fields}=patch
    const row={...original,...fields}
    const originalSources=safeSourceList(original.sources)
    const sources=[...new Set([...originalSources,...addSources,...(generalTable.has(row.name)?[HORTAS]:[])])]
    const priorRule=originalSources.length?previousRules[row.name]||null:null
    const harvest=Object.prototype.hasOwnProperty.call(patch,'harvestRule')?harvestRule:priorRule
    const g=String(original.germination||'').match(numericRange)
    // Unstarred, numerical seed-emergence checks from the supplied spreadsheet
    // are retained if the cultivation had references. Never schedule a starred
    // or unit-ambiguous estimate, and only run when the farmer confirms seed origin.
    const seedCheck=g&&!g[3]&&originalSources.length&&Number(g[1])>0&&Number(g[2]||g[1])>=Number(g[1])?{min:Number(g[1]),max:Number(g[2]||g[1]),unit:'days'}:null
    const germination=Object.prototype.hasOwnProperty.call(patch,'germinationRule')?germinationRule:seedCheck
    const sourceStatus=addSources.length?'revisada':originalSources.length?'referencia':generalTable.has(row.name)?'geral':'pendente'
    const neutralNote=/não localizei|nesta rodada|valor original preservado/i.test(row.technicalNote||'')?'':String(row.technicalNote||'').trim()
    const watering=/^Só na seca/i.test(row.watering)?'Ajustar à chuva e à umidade do solo*':row.watering
    return {...row,notes:fixNote(row.notes),germination:displayTime(row.germination,'germination'),transplant:displayTime(row.transplant,'transplant'),harvest:displayTime(row.harvest,'harvest'),
      watering,sourceStatus,sources:sources.join('\n'),technicalNote:reviewNote||(addSources.length?'':neutralNote),
      searchResult:sourceStatus==='pendente'?'Referência específica pendente.':'Referência bibliográfica disponível; a adequação ao cultivo deve ser confirmada.',
      confidence:sourceStatus==='pendente'?'Referência específica pendente.':harvest?'Estimativa com unidade e marco definidos.':'Informação indicativa; confirmar cultivar e sistema.',
      calendar:{harvest:harvest||null,germination:germination||null},
      reviewNote:reviewNote||(!harvest?'O prazo de colheita é apenas informativo; confirme um prazo e um marco no cadastro para gerar uma previsão.':'A data automática é o início de uma janela de observação e não garante a colheita.')
    }
  })
}
