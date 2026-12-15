/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Peles dos handouts (PRD 6.2), copiadas da prancheta E5-4 aprovada.
 * `resolvePele` traduz pele + ajustes em cores, fontes e medidas; a
 * página (`PaginaHandout`) só lê o resultado.
 */

export interface Pele {
  id: string; nome: string; ic: string; desc: string;
  aj: { id: string; nome: string; ops: string[][]; so?: (a: Record<string, string>) => boolean }[];
  f: Record<string, string>;
}

export const PELES: Pele[] = [
  { id: 'papel', nome: 'Papel', ic: 'M15 12h-5M15 8h-5M19 17V5a2 2 0 0 0-2-2H4M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3', desc: 'Carta, bilhete, página de diário.', aj: [
    { id: 'folha', nome: 'Folha', ops: [['carta', 'Carta'], ['pautada', 'Pautada'], ['bilhete', 'Bilhete'], ['runico', 'Rúnico']] },
    { id: 'tinta', nome: 'Tinta', ops: [['azul', 'Azul'], ['preta', 'Preta'], ['vermelha', 'Vermelha']], so: (a: Record<string, string>) => a.folha !== 'runico' },
    { id: 'letra', nome: 'Letra', ops: [['cursiva', 'Cursiva'], ['forma', 'De forma']], so: (a: Record<string, string>) => a.folha !== 'runico' },
    { id: 'estado', nome: 'Estado', ops: [['novo', 'Novo'], ['gasto', 'Gasto']], so: (a: Record<string, string>) => a.folha !== 'runico' }],
    f: { data: 'Beldran, 27/11', registro: '27/11 · 23:48', carga: '23 DIAS' } },
  { id: 'terminal', nome: 'Terminal', ic: 'm7 11 2-2-2-2M11 13h4M5.0 3.0h14.0a2.0 2.0 0 0 1 2.0 2.0v14.0a2.0 2.0 0 0 1 -2.0 2.0h-14.0a2.0 2.0 0 0 1 -2.0 -2.0v-14.0a2.0 2.0 0 0 1 2.0 -2.0z', desc: 'Tela, log de sistema.', aj: [
    { id: 'cor', nome: 'Cor', ops: [['verde', 'Verde'], ['ambar', 'Âmbar'], ['branco', 'Branco']] },
    { id: 'cursor', nome: 'Cursor', ops: [['sim', 'Piscando'], ['nao', 'Sem cursor']] }],
    f: { sistema: 'TERMINAL // DOCUMENTO' } },
  { id: 'dossie', nome: 'Dossiê', ic: 'M15.0 17.0h6.0a1.0 1.0 0 0 1 1.0 1.0v3.0a1.0 1.0 0 0 1 -1.0 1.0h-6.0a1.0 1.0 0 0 1 -1.0 -1.0v-3.0a1.0 1.0 0 0 1 1.0 -1.0zM10 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v2.5M20 17v-2a2 2 0 1 0-4 0v2', desc: 'Ficha corporativa, relatório com carimbo.', aj: [
    { id: 'carimbo', nome: 'Carimbo', ops: [['confidencial', 'Confidencial'], ['secreto', 'Secreto'], ['arquivado', 'Arquivado']] },
    { id: 'foto', nome: 'Foto', ops: [['nao', 'Sem foto'], ['sim', 'Com foto']] }],
    f: { org: 'CONSÓRCIO PORTUÁRIO DE BELDRAN', num: 'Nº 0091-K' } },
  { id: 'mensagem', nome: 'Mensagem', ic: 'M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719', desc: 'Conversa de celular, chat interceptado. Cada parágrafo vira um balão.', aj: [
    { id: 'leitura', nome: 'Confirmação', ops: [['visto', 'Visto'], ['entregue', 'Entregue'], ['nenhuma', 'Nenhuma']] }],
    f: { contato: 'Número desconhecido', hora: '23:41' } },
  { id: 'email', nome: 'E-mail', ic: 'm22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7M4.0 4.0h16.0a2.0 2.0 0 0 1 2.0 2.0v12.0a2.0 2.0 0 0 1 -2.0 2.0h-16.0a2.0 2.0 0 0 1 -2.0 -2.0v-12.0a2.0 2.0 0 0 1 2.0 -2.0z', desc: 'Correspondência. De, Para e Assunto se editam no próprio e-mail.', aj: [
    { id: 'marca', nome: 'Marca', ops: [['nenhuma', 'Nenhuma'], ['urgente', 'Urgente'], ['encaminhado', 'Encaminhado']] }],
    f: { de: 'v.okafor@consorcio.bel', para: 'conformidade@consorcio.bel', assunto: 'Sem assunto', data: '27/11/2026 · 22:14', anexos: 'anexo.pdf' } },
  { id: 'jornal', nome: 'Jornal', ic: 'M15 18h-5M18 14h-8M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2M11.0 6.0h6.0a1.0 1.0 0 0 1 1.0 1.0v2.0a1.0 1.0 0 0 1 -1.0 1.0h-6.0a1.0 1.0 0 0 1 -1.0 -1.0v-2.0a1.0 1.0 0 0 1 1.0 -1.0z', desc: 'Notícia. O nome do handout vira a manchete.', aj: [
    { id: 'foto', nome: 'Foto', ops: [['sim', 'Com foto'], ['nao', 'Sem foto']] },
    { id: 'colunas', nome: 'Colunas', ops: [['2', 'Duas'], ['1', 'Uma']] }],
    f: { nome: 'O Farol de Beldran', edicao: 'Sábado, 29 de novembro · Edição 4.102' } },
  { id: 'cartaz', nome: 'Cartaz', ic: 'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76ZM12 8L12 12M12 16L12.01 16', desc: 'Procurado, recompensa, propaganda, aviso.', aj: [
    { id: 'tipo', nome: 'Tipo', ops: [['procurado', 'Procurado'], ['recompensa', 'Recompensa'], ['propaganda', 'Propaganda'], ['aviso', 'Aviso']] },
    { id: 'foto', nome: 'Foto', ops: [['sim', 'Com foto'], ['nao', 'Sem foto']] },
    { id: 'estado', nome: 'Estado', ops: [['novo', 'Novo'], ['desbotado', 'Desbotado']] }],
    f: { valor: '5.000 aretz', frase: 'Informações no posto da Guarda' } },
  { id: 'credencial', nome: 'Credencial', ic: 'M16 10h2M16 14h2M6.17 15a3 3 0 0 1 5.66 0M7.0 11.0a2.0 2.0 0 1 0 4.0 0a2.0 2.0 0 1 0 -4.0 0M4.0 5.0h16.0a2.0 2.0 0 0 1 2.0 2.0v10.0a2.0 2.0 0 0 1 -2.0 2.0h-16.0a2.0 2.0 0 0 1 -2.0 -2.0v-10.0a2.0 2.0 0 0 1 2.0 -2.0z', desc: 'Crachá, cartão de acesso, identidade. O texto vira o verso.', aj: [
    { id: 'faixa', nome: 'Faixa', ops: [['ciano', 'Ciano'], ['ambar', 'Âmbar'], ['vermelho', 'Vermelho'], ['verde', 'Verde']] },
    { id: 'foto', nome: 'Foto', ops: [['sim', 'Com foto'], ['nao', 'Sem foto']] }],
    f: { orgao: 'Consórcio Portuário', nome: 'Nome', cargo: 'Cargo', codigo: 'CP-0000 · NÍVEL A' } },
  { id: 'recibo', nome: 'Recibo', ic: 'M12 17V7M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z', desc: 'Nota, manifesto, ingresso. Linhas "item … valor" viram itens e somam o total.', aj: [
    { id: 'papel', nome: 'Papel', ops: [['termico', 'Térmico'], ['nota', 'Nota comum']] }],
    f: { loja: 'Estabelecimento', data: '28/11 · 02:17' } },
  { id: 'edito', nome: 'Édito', ic: 'M10 18v-7M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949zM14 18v-7M18 18v-7M3 22h18M6 18v-7', desc: 'Ordem oficial, decreto, com brasão e selo.', aj: [
    { id: 'brasao', nome: 'Brasão', ops: [['imperio', 'Império'], ['consorcio', 'Consórcio'], ['nenhum', 'Nenhum']] },
    { id: 'selo', nome: 'Selo', ops: [['vermelho', 'Vermelho'], ['preto', 'Preto'], ['dourado', 'Dourado']] }],
    f: { emissor: 'Por ordem do Governo de Beldran', assinatura: 'Selado em Beldran, 01/12' } },
  { id: 'transcricao', nome: 'Transcrição', ic: 'M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3', desc: 'Áudio gravado, escuta. Linhas "NOME: fala" viram falas.', aj: [
    { id: 'tempos', nome: 'Tempos', ops: [['sim', 'Mostrar'], ['nao', 'Esconder']] }],
    f: { titulo: 'Gravação', duracao: '03:42' } },
  { id: 'imagem', nome: 'Imagem', ic: 'M5.0 3.0h14.0a2.0 2.0 0 0 1 2.0 2.0v14.0a2.0 2.0 0 0 1 -2.0 2.0h-14.0a2.0 2.0 0 0 1 -2.0 -2.0v-14.0a2.0 2.0 0 0 1 2.0 -2.0zM7.0 9.0a2.0 2.0 0 1 0 4.0 0a2.0 2.0 0 1 0 -4.0 0m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21', desc: 'Foto, planta, mapa, com legenda.', aj: [
    { id: 'filtro', nome: 'Filtro', ops: [['foto', 'Foto'], ['camera', 'Câmera'], ['polaroide', 'Polaroide']] }],
    f: { legenda: 'Legenda', carimboHora: '27/11/2026 23:02:17' } },
  { id: 'item', nome: 'Item', ic: 'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73zM12 22V12M3.29 7 12 12l8.71-5M7.5 4.27l9 5.15', desc: 'Objeto que o personagem leva. Pode ser um item do Mercado.', aj: [],
    f: { tag: 'Objeto', nome: 'Objeto', cat: 'objeto' } }];
const IC_EXTRA = { crown: 'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294zM5 21h14', anchor: 'M12 6v16m19 13 2-1a9 9 0 0 1-18 0l2 1M9 11h6M10.0 4.0a2.0 2.0 0 1 0 4.0 0a2.0 2.0 0 1 0 -4.0 0' };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolvePele(pid: string, ajSel: Record<string, string> | undefined, fSel: Record<string, any> | undefined, H: any): any {
  const P = PELES.find((p) => p.id === pid) ?? PELES[0];
  const aj: Record<string, string> = {}; P.aj.forEach((x) => { aj[x.id] = (ajSel || {})[x.id] || x.ops[0][0]; });
  const f = { ...P.f, ...(fSel || {}) };
  const a: Record<string, any> = { ...aj };
  if (pid === 'papel') {
    const tinta = { azul: '#22304a', preta: '#1d1d22', vermelha: '#7a1f22' }[aj.tinta];
    const forma = aj.letra === 'forma';
    const pautada = aj.folha === 'pautada', bilhete = aj.folha === 'bilhete', carta = aj.folha === 'carta', gasto = aj.estado === 'gasto';
    const dobra = (y: string) => 'linear-gradient(180deg, transparent calc(' + y + ' - 10px), rgba(90,60,25,.05) calc(' + y + ' - 1px), rgba(255,250,235,.45) ' + y + ', rgba(90,60,25,.1) calc(' + y + ' + 1px), transparent calc(' + y + ' + 14px))';
    const camadas: string[] = [];
    if (carta) camadas.push(dobra('33.5%'), dobra('66.5%'));
    if (pautada) camadas.push('linear-gradient(90deg, transparent 50px, rgba(200,60,60,.4) 50px 51px, transparent 51px)', 'repeating-linear-gradient(180deg, transparent 0 34px, rgba(70,110,160,.3) 34px 35px)');
    if (gasto) camadas.push('radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(120,80,30,.22) 100%)', 'radial-gradient(circle at 12% 88%, transparent 34px, rgba(110,70,30,.16) 35px, rgba(110,70,30,.05) 39px, transparent 41px)');
    camadas.push(bilhete ? 'linear-gradient(170deg, #f4ecd3, #ebe0bf)' : 'linear-gradient(170deg, #f1e9d6, #e6dbc1)');
    Object.assign(a, { tinta, fonte: forma ? "var(--hd-kalam), cursive" : "var(--hd-cedarville), cursive", tam: forma ? '19px' : '22px',
      lh: pautada ? '35px' : '1.6', mb: pautada ? '35px' : '16px', pad: pautada ? '70px 56px 70px 74px' : bilhete ? '46px 38px 40px' : '56px 62px 58px',
      larg: bilhete ? '440px' : '100%', rot: bilhete ? '1.4deg' : '-.6deg', fundo: camadas.join(', '), mancha: gasto ? '1' : '0', bilhete });
  }
  if (pid === 'terminal') { const c = { verde: ['#7dffb0', 'rgba(125,255,176,.4)'], ambar: ['#ffb547', 'rgba(255,181,71,.4)'], branco: ['#e8eef2', 'rgba(232,238,242,.3)'] }[aj.cor]!;
    Object.assign(a, { tcor: c[0], tglow: c[1], tborda: c[1], cursor: aj.cursor === 'sim' }); }
  if (pid === 'dossie') Object.assign(a, { carimbo: { confidencial: 'Confidencial', secreto: 'Secreto', arquivado: 'Arquivado' }[aj.carimbo], carCor: aj.carimbo === 'arquivado' ? '#3c5a86' : '#b3202f', foto: aj.foto === 'sim', carDir: aj.foto === 'sim' ? '170px' : '36px' });
  if (pid === 'mensagem') Object.assign(a, { inicial: (f.contato || '?').trim()[0].toUpperCase() });
  if (pid === 'email') { const m = { nenhuma: null, urgente: ['Urgente', '#fde3e3', '#b3202f'], encaminhado: ['Encaminhado', '#e3e8ee', '#4a5866'] }[aj.marca];
    Object.assign(a, { temMarca: !!m, marca: m ? m[0] : '', marcaFundo: m ? m[1] : '', marcaCor: m ? m[2] : '', temAnexo: !!f.anexos }); }
  if (pid === 'jornal') Object.assign(a, { foto: aj.foto === 'sim', colunas: aj.colunas });
  if (pid === 'cartaz') { const t = { procurado: ['PROCURADO', '#e9dfc6', '#1c1712', '#1c1712', '#1c1712', false], recompensa: ['RECOMPENSA', '#e9dfc6', '#1c1712', '#a3541b', '#1c1712', false],
      propaganda: ['O PORTO TRABALHA', '#b3202f', '#f3e9d2', '#f3e9d2', '#1a0d0d', false], aviso: ['AVISO', '#f2c230', '#111', '#111', '#111', true] }[aj.tipo]!;
    Object.assign(a, { titulo: t[0], cFundo: t[1], cTinta: t[2], cAcento: t[3], cBorda: t[4], listras: t[5], foto: aj.foto === 'sim', desbotado: aj.estado === 'desbotado' ? 'sepia(.45) saturate(.55) contrast(.88) brightness(1.05)' : '' }); }
  if (pid === 'credencial') Object.assign(a, { faixa: { ciano: '#00d4ff', ambar: '#ff8a1f', vermelho: '#ff5f74', verde: '#22d3aa' }[aj.faixa], foto: aj.foto === 'sim' });
  if (pid === 'recibo') { const tot = ((H && H.doc) || []).filter((b: any) => b.item).reduce((s: number, b: any) => s + (parseFloat(String(b.v).replace(/[^0-9,]/g, '').replace(',', '.')) || 0), 0);
    const termico = aj.papel === 'termico';
    Object.assign(a, { total: tot.toLocaleString('pt-BR') + ' aretz', rLarg: termico ? '360px' : '560px', rFundo: termico ? '#f7f5ef' : '#fdfdfb', rFonte: termico ? "var(--hd-courier), monospace" : "var(--font-corpo), sans-serif" }); }
  if (pid === 'edito') { const s = { vermelho: ['#e0574f', '#a3231d', '#5e100c'], preto: ['#5a5f66', '#23262b', '#0b0c0e'], dourado: ['#f2d27a', '#c19a3d', '#6e5416'] }[aj.selo]!;
    Object.assign(a, { temBrasao: aj.brasao !== 'nenhum', brasao: aj.brasao === 'consorcio' ? IC_EXTRA.anchor : IC_EXTRA.crown, selo: s[1], seloLuz: s[0], seloSombra: s[2], seloIc: aj.brasao === 'consorcio' ? IC_EXTRA.anchor : IC_EXTRA.crown }); }
  if (pid === 'transcricao') Object.assign(a, { tempos: aj.tempos === 'sim', colunasFala: aj.tempos === 'sim' ? '52px 86px 1fr' : '86px 1fr', recuo: aj.tempos === 'sim' ? '150px' : '98px' });
  if (pid === 'imagem') Object.assign(a, { camera: aj.filtro === 'camera', polaroide: aj.filtro === 'polaroide', fotoComum: aj.filtro === 'foto' });
  const runico = pid === 'papel' && aj.folha === 'runico';
  const pk: Record<string, boolean> = {}; PELES.forEach((p) => { pk[p.id] = p.id === pid; }); pk.papel = pid === 'papel' && !runico; pk.runico = runico;
  const leitura = pid === 'mensagem' ? { visto: ' · Visto', entregue: ' · Entregue', nenhuma: '' }[aj.leitura] : '';
  const doc = ((H && H.doc) || []).map((b: any, i: number, arr: any[]) => ({ h: !!b.h, p: !!b.p && !b.fala, sig: !!b.sig, campo: !!b.campo, tarja: !!b.tarja, item: !!b.item, eu: !!b.eu, apagada: !!b.apagada, fala: !!b.fala,
    x: b.h || b.p || b.sig || b.eu || b.x || '', r: b.r || '', t: b.t || '', v: b.v || '', w: b.w || '60%', lado: b.lado === 'eu' ? 'flex-end' : 'flex-start',
    leitura: b.eu && !arr.slice(i + 1).some((c: any) => c.eu) ? leitura : '',
    segs: String(b.x || b.p || '').split(/(\[inaudível\])/).filter(Boolean).map((sg: string) => ({ x: sg, inaud: sg === '[inaudível]', txt: sg !== '[inaudível]' })) }));
  const ajustes = P.aj.filter((x) => !x.so || x.so(aj));
  return { pk, a, f, doc, aj, ajustes, imgPlanta: !!(H && H.planta), imgCena: !(H && H.planta) };
}


export const TIPO: Record<string, { como: string; ic: string; cor: string }> = {
  mostrado: { como: 'Mostrado ao grupo', ic: 'M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3m7 21 5-5 5 5', cor: '#22d3aa' },
  entregue: { como: 'Entregue', ic: 'M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11zm21.854 2.147-10.94 10.939', cor: '#00d4ff' },
  liberado: { como: 'Liberado', ic: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87M5.0 7.0a4.0 4.0 0 1 0 8.0 0a4.0 4.0 0 1 0 -8.0 0', cor: '#00d4ff' },
  mapa: { como: 'Deixado no mapa', ic: 'M18 8c0 3.613-3.869 7.429-5.393 8.795a1 1 0 0 1-1.214 0C9.87 15.429 6 11.613 6 8a6 6 0 0 1 12 0M10.0 8.0a2.0 2.0 0 1 0 4.0 0a2.0 2.0 0 1 0 -4.0 0M8.714 14h-3.71a1 1 0 0 0-.948.683l-2.004 6A1 1 0 0 0 3 22h18a1 1 0 0 0 .948-1.316l-2-6a1 1 0 0 0-.949-.684h-3.712', cor: '#ff8a1f' },
  aberto: { como: 'Encontrado no mapa', ic: 'M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15', cor: '#00d4ff' } };
