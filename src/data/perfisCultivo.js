// Perfis iniciais documentados. "parcial" significa que ainda faltam dados
// para gerar um calendário agronômico completo e confiável.
export const perfisCultivo = {
  tomate: {
    status: 'parcial',
    scientificName: 'Solanum lycopersicum L.',
    profile: {
      plantingMethod: 'Produção de mudas em bandejas e posterior transplantio; a semeadura direta também é possível.',
      plantingWindow: null,
      cycleDays: null,
      wateringGuidance: 'Verificar a umidade do solo e as condições do cultivo. Não usar intervalo fixo sem considerar clima, solo e fase da planta.',
      regionalGuidance: 'A época de plantio precisa considerar localização, topografia, altitude, temperatura e distribuição das chuvas. A ficha ainda não contém janelas regionais validadas.',
      careNotes: ['Evitar áreas sujeitas a encharcamento.', 'Considerar o histórico da área e problemas fitossanitários anteriores.', 'Plantios muito adensados podem elevar a umidade junto à superfície e favorecer doenças.']
    },
    sourceIds: ['embrapaTomate']
  },
  alface: {
    status: 'parcial',
    scientificName: 'Lactuca sativa L.',
    profile: {
      plantingMethod: 'Produção de mudas e transplantio; o método deve ser ajustado ao tipo de alface e sistema de cultivo.',
      plantingWindow: null,
      cycleDays: null,
      wateringGuidance: 'Manter acompanhamento da umidade do solo, evitando tanto a falta quanto o excesso de água.',
      regionalGuidance: 'No Submédio do Vale do São Francisco, a Embrapa indica semeaduras de abril a agosto como mais adequadas. De outubro a março o cultivo também é possível, mas com menor produtividade e qualidade; telas de sombreamento podem auxiliar. Essa indicação não deve ser aplicada automaticamente a outras regiões.',
      careNotes: ['Escolher cultivar adequada à temperatura local.', 'Em condições mais quentes, avaliar sombreamento conforme a orientação técnica regional.']
    },
    sourceIds: ['embrapaAlface', 'abcsem2025']
  },
  milho: {
    status: 'parcial',
    scientificName: 'Zea mays L.',
    profile: {
      plantingMethod: 'Semeadura; densidade e espaçamento dependem do sistema de produção, cultivar e ambiente.',
      plantingWindow: null,
      cycleDays: null,
      wateringGuidance: 'Acompanhar a disponibilidade de água no solo, especialmente nos estádios de desenvolvimento e floração.',
      regionalGuidance: 'A época de semeadura varia conforme a região agroclimática. Em condições tropicais, a distribuição das chuvas geralmente determina a melhor época. A Embrapa cita agosto a setembro para o Sul e outubro a novembro para Centro-Oeste e Sudeste como referências gerais, não como calendário universal.',
      careNotes: ['Considerar umidade do solo, temperatura, radiação solar e fotoperíodo.', 'Ajustar a época à disponibilidade hídrica durante o ciclo.']
    },
    sourceIds: ['embrapaMilho']
  },
  mandioca: {
    status: 'parcial',
    scientificName: 'Manihot esculenta Crantz',
    profile: {
      plantingMethod: 'Plantio de manivas; o preparo e o sistema de plantio devem seguir a recomendação local.',
      plantingWindow: null,
      cycleDays: null,
      wateringGuidance: 'Acompanhar a umidade do solo no estabelecimento. O excesso de água também deve ser evitado.',
      regionalGuidance: 'O plantio normalmente ocorre no início da estação chuvosa, quando há umidade adequada para brotação e enraizamento. Para o Maranhão, a Circular Técnica 41 da Embrapa Meio-Norte indica plantio a partir de dezembro até fevereiro; essa referência estadual não substitui o ajuste ao município, solo e cultivar. Consultar o ZARC quando houver enquadramento para a cultura.',
      careNotes: ['Evitar plantio em solo encharcado.', 'Não usar uma data fixa nacional; consultar a recomendação local e o Zarc quando aplicável.']
    },
    sourceIds: ['embrapaMandioca', 'embrapaMandiocaMA', 'zarcMapa']
  },
  maracuja: {
    status: 'parcial',
    scientificName: 'Passiflora edulis Sims',
    profile: {
      plantingMethod: null,
      plantingWindow: null,
      cycleDays: null,
      wateringGuidance: 'Ajustar a irrigação à umidade do solo, clima e fase de desenvolvimento; não há intervalo fixo nesta ficha.',
      regionalGuidance: 'Cultura de clima tropical. A recomendação consultada indica solos profundos, férteis e bem drenados; ainda faltam dados para janelas específicas por região.',
      careNotes: ['Priorizar solo profundo e bem drenado.', 'O manejo inclui propagação, poda, polinização e adubação, conforme sistema e orientação técnica.']
    },
    sourceIds: ['embrapaMaracuja']
  },

  acelga: { status:'parcial', scientificName:null, profile:{ germinationDays:{min:5,max:8}, transplantDays:{min:25,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:60,max:70}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaHortasManual'] },
  agriao: { status:'parcial', scientificName:null, profile:{ germinationDays:{min:6,max:8}, transplantDays:null, directSow:false, wateringCheckDays:1, harvestDays:{min:60,max:70}, wateringGuidance:'Gosta de umidade; confira o solo com frequência e mantenha úmido sem encharcar.' }, sourceIds:['embrapaHortasManual','ematerRondonia'] },
  almeirao: { status:'parcial', scientificName:null, profile:{ germinationDays:{min:6,max:8}, transplantDays:{min:25,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:60,max:70}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaHortasManual','ematerRondonia'] },
  chicoria: { status:'parcial', scientificName:null, profile:{ germinationDays:{min:5,max:8}, transplantDays:{min:25,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:60,max:70}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaHortasManual'] },
  'couve-de-folha': { status:'parcial', scientificName:null, profile:{ germinationDays:{min:4,max:8}, transplantDays:{min:25,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:60,max:90}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaHortasManual','ematerRondonia'] },
  'couve-chinesa': { status:'parcial', scientificName:null, profile:{ germinationDays:{min:5,max:7}, transplantDays:{min:25,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:60,max:70}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['hortaNaturalApostila'] },
  'couve-de-bruxelas': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  espinafre: { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'espinafre-da-nova-zelandia': { status:'parcial', scientificName:null, profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:2, harvestDays:{min:60,max:80}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['catiHortalicas'] },
  rucula: { status:'parcial', scientificName:null, profile:{ germinationDays:{min:4,max:7}, transplantDays:null, directSow:true, wateringCheckDays:2, harvestDays:{min:35,max:50}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['catiHortalicas'] },
  mostarda: { status:'parcial', scientificName:null, profile:{ germinationDays:{min:4,max:7}, transplantDays:{min:20,max:30}, directSow:false, wateringCheckDays:2, harvestDays:{min:60,max:70}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['hortaNaturalApostila'] },
  repolho: { status:'parcial', scientificName:'Brassica oleracea var. capitata', profile:{ germinationDays:{min:4,max:8}, transplantDays:{min:28,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:90,max:120}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaProducaoMudas','ematerRondonia'] },
  'couve-flor': { status:'parcial', scientificName:'Brassica oleracea var. botrytis', profile:{ germinationDays:{min:4,max:8}, transplantDays:{min:28,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:90,max:120}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaProducaoMudas','ematerRondonia'] },
  brocolis: { status:'parcial', scientificName:'Brassica oleracea var. italica', profile:{ germinationDays:{min:4,max:8}, transplantDays:{min:28,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:90,max:100}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaProducaoMudas','ematerRondonia'] },
  salsao: { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  taioba: { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'ora-pro-nobis': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  bertalha: { status:'parcial', scientificName:null, profile:{ germinationDays:null, transplantDays:{min:25,max:35}, directSow:false, wateringCheckDays:2, harvestDays:{min:60,max:70}, wateringGuidance:'Verifique a umidade do solo; regue somente se necessário.' }, sourceIds:['embrapaHortasManual'] },
  jambu: { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },


  // Lote 2 — hortaliças de frutos. Campos sem fonte específica permanecem null.
  pimentao: { status:'parcial', scientificName:'Capsicum annuum L.', profile:{ germinationDays:{min:8,max:12}, transplantDays:{min:30,max:40}, directSow:false, wateringCheckDays:null, harvestDays:{min:90,max:110}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  pimenta: { status:'parcial', scientificName:'Capsicum spp.', profile:{ germinationDays:{min:10,max:10}, transplantDays:{min:40,max:40}, directSow:false, wateringCheckDays:null, harvestDays:{min:100,max:150}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  berinjela: { status:'parcial', scientificName:'Solanum melongena L.', profile:{ germinationDays:{min:5,max:13}, transplantDays:{min:20,max:30}, directSow:false, wateringCheckDays:null, harvestDays:{min:90,max:110}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  jilo: { status:'parcial', scientificName:'Solanum aethiopicum L.', profile:{ germinationDays:{min:5,max:13}, transplantDays:{min:20,max:30}, directSow:false, wateringCheckDays:null, harvestDays:{min:80,max:100}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  quiabo: { status:'parcial', scientificName:'Abelmoschus esculentus (L.) Moench', profile:{ germinationDays:{min:7,max:17}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:70,max:80}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  pepino: { status:'parcial', scientificName:'Cucumis sativus L.', profile:{ germinationDays:{min:3,max:6}, transplantDays:{min:20,max:20}, directSow:true, wateringCheckDays:null, harvestDays:{min:60,max:80}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  abobrinha: { status:'parcial', scientificName:'Cucurbita pepo L.', profile:{ germinationDays:{min:4,max:7}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:45,max:60}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  abobora: { status:'parcial', scientificName:'Cucurbita spp.', profile:{ germinationDays:{min:4,max:7}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:90,max:120}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  maxixe: { status:'parcial', scientificName:'Cucumis anguria L.', profile:{ germinationDays:{min:3,max:6}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:60,max:65}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  chuchu: { status:'parcial', scientificName:'Sechium edule (Jacq.) Sw.', profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:85,max:100}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  melancia: { status:'parcial', scientificName:'Citrullus lanatus (Thunb.) Matsum. & Nakai', profile:{ germinationDays:{min:4,max:12}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:85,max:105}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },
  melao: { status:'parcial', scientificName:'Cucumis melo L.', profile:{ germinationDays:{min:3,max:8}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:75,max:90}, wateringGuidance:'Confira a umidade do solo antes de regar; evite encharcar.' }, sourceIds:['embrapaCircTec11'] },

  // Lote 3 — raízes, bulbos e tubérculos. Dias conforme a publicação citada.
  cenoura: { status:'parcial', scientificName:'Daucus carota L.', profile:{ germinationDays:{min:6,max:7}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:80,max:110}, wateringGuidance:'Mantenha acompanhamento da umidade do solo, especialmente no estabelecimento.' }, sourceIds:['embrapaCircTec11'] },
  beterraba: { status:'parcial', scientificName:'Beta vulgaris L.', profile:{ germinationDays:{min:4,max:6}, transplantDays:{min:20,max:30}, directSow:true, wateringCheckDays:null, harvestDays:{min:60,max:70}, wateringGuidance:'Confira a umidade do solo e evite encharcamento.' }, sourceIds:['embrapaCircTec11','embrapaCatalogoHortalicas'] },
  rabanete: { status:'parcial', scientificName:'Raphanus sativus L.', profile:{ germinationDays:{min:3,max:4}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:25,max:30}, wateringGuidance:'Mantenha o solo uniformemente úmido, sem encharcar, para evitar rachaduras.' }, sourceIds:['embrapaCircTec11','embrapaCatalogoHortalicas'] },
  nabo: { status:'parcial', scientificName:'Brassica rapa var. rapa (L.) Thell.', profile:{ germinationDays:{min:4,max:6}, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:40,max:50}, wateringGuidance:'Acompanhe a umidade do solo durante o desenvolvimento das raízes.' }, sourceIds:['embrapaCircTec11','embrapaCatalogoHortalicas'] },
  cebola: { status:'parcial', scientificName:'Allium cepa L.', profile:{ germinationDays:{min:5,max:8}, transplantDays:{min:40,max:60}, directSow:false, wateringCheckDays:null, harvestDays:{min:130,max:170}, wateringGuidance:'Acompanhe a umidade do solo, sobretudo durante o desenvolvimento do bulbo.' }, sourceIds:['embrapaCircTec11'] },
  alho: { status:'parcial', scientificName:'Allium sativum L.', profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:120,max:140}, wateringGuidance:'O plantio é feito por bulbilhos; acompanhe a umidade sem encharcar.' }, sourceIds:['embrapaCircTec11'] },
  cebolinha: { status:'parcial', scientificName:'Allium fistulosum L.', profile:{ germinationDays:{min:8,max:8}, transplantDays:{min:30,max:30}, directSow:true, wateringCheckDays:null, harvestDays:{min:40,max:80}, wateringGuidance:'Confira a umidade do solo antes de regar.' }, sourceIds:['embrapaCircTec11'] },
  batata: { status:'parcial', scientificName:'Solanum tuberosum L.', profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:90,max:120}, wateringGuidance:'Acompanhe a umidade do solo, principalmente na tuberização.' }, sourceIds:['embrapaCircTec11','senarRaizes'] },
  'batata-doce': { status:'parcial', scientificName:'Ipomoea batatas (L.) Lam.', profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:90,max:150}, wateringGuidance:'O plantio é feito por ramas; acompanhe a umidade no estabelecimento.' }, sourceIds:['embrapaCircTec11','senarRaizes'] },
  'mandioquinha': { status:'parcial', scientificName:'Arracacia xanthorrhiza Bancr.', profile:{ germinationDays:null, transplantDays:null, directSow:false, wateringCheckDays:null, harvestDays:{min:240,max:360}, wateringGuidance:'Acompanhe a umidade do solo e evite encharcamento.' }, sourceIds:['senarRaizes'] },
  inhame: { status:'parcial', scientificName:'Dioscorea spp.', profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:210,max:270}, wateringGuidance:'Plantio por rizomas; mantenha umidade adequada no estabelecimento.' }, sourceIds:['embrapaCircTec11','senarRaizes'] },
  cara: { status:'parcial', scientificName:'Dioscorea spp.', profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:120,max:180}, wateringGuidance:'Plantio por partes vegetativas; acompanhe a umidade do solo.' }, sourceIds:['embrapaCircTec11','senarRaizes'] },
  gengibre: { status:'parcial', scientificName:'Zingiber officinale Roscoe', profile:{ germinationDays:null, transplantDays:null, directSow:true, wateringCheckDays:null, harvestDays:{min:240,max:270}, wateringGuidance:'Plantio por rizomas; mantenha umidade adequada sem encharcar.' }, sourceIds:['senarRaizes'] },
,

  // Entradas adicionais importadas da planilha da usuária; aguardam validação técnica.
  'abobora-moranga': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'abobora-japonesa': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'milho-verde': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'feijao-vagem': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'ervilha-de-vagem': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'ervilha-de-grao': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'feijao-de-corda': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'feijao-mungo': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'feijao-azuki': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'ervilha-seca': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'pitaya': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'figo': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'mandioca-brava': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'gergelim-preto': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'capim-braquiaria': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] },
  'pimenta-de-cheiro': { status:'catalogo', scientificName:null, profile:null, sourceIds:[] }
}
