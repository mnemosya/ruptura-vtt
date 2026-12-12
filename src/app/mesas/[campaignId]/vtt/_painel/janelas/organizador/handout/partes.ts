/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Partes, barra de aparência e campos de cada pele (PRD 6.2), copiados
 * do `extra()` da prancheta E5-4. Os exemplos da prancheta (Beldran,
 * Vesna…) ficaram de fora: um handout novo nasce com texto neutro.
 */

import type { DocHandout } from "../../../../../../../../lib/campaign/narrativeActions";
import { PELES } from "./peles";

type Parte = DocHandout["doc"][number];

export const LIVRE = ["papel", "terminal", "dossie", "email", "jornal", "edito", "cartaz"];
export const ESTR = ["mensagem", "transcricao", "recibo", "credencial", "imagem", "item"];
export const nomeDaPele = (pid: string) => PELES.find((p) => p.id === pid)?.nome ?? pid;

export const ICS: Record<string, string> = {"grip-vertical": "M8.0 12.0a1.0 1.0 0 1 0 2.0 0a1.0 1.0 0 1 0 -2.0 0M8.0 5.0a1.0 1.0 0 1 0 2.0 0a1.0 1.0 0 1 0 -2.0 0M8.0 19.0a1.0 1.0 0 1 0 2.0 0a1.0 1.0 0 1 0 -2.0 0M14.0 12.0a1.0 1.0 0 1 0 2.0 0a1.0 1.0 0 1 0 -2.0 0M14.0 5.0a1.0 1.0 0 1 0 2.0 0a1.0 1.0 0 1 0 -2.0 0M14.0 19.0a1.0 1.0 0 1 0 2.0 0a1.0 1.0 0 1 0 -2.0 0", "arrow-left-right": "M8 3 4 7l4 4M4 7h16m16 21 4-4-4-4M20 17H4", "ban": "M2.0 12.0a10.0 10.0 0 1 0 20.0 0a10.0 10.0 0 1 0 -20.0 0M4.929 4.929 19.07 19.071", "trash-2": "M10 11v6M14 11v6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", "plus": "M5 12h14M12 5v14", "upload": "M12 3v12m17 8-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "images": "m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2M12.0 7.0a1.0 1.0 0 1 0 2.0 0a1.0 1.0 0 1 0 -2.0 0M10.0 2.0h10.0a2.0 2.0 0 0 1 2.0 2.0v10.0a2.0 2.0 0 0 1 -2.0 2.0h-10.0a2.0 2.0 0 0 1 -2.0 -2.0v-10.0a2.0 2.0 0 0 1 2.0 -2.0z", "crop": "M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2", "sigma": "M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2", "rotate-ccw": "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5", "check": "M20 6 9 17l-5-5", "mic-off": "M12 19v3M15 9.34V5a3 3 0 0 0-5.68-1.33M16.95 16.95A7 7 0 0 1 5 12v-2M18.89 13.23A7 7 0 0 0 19 12v-2m2 2 20 20M9 9v3a3 3 0 0 0 5.12 2.12"};

export const F4: Record<string, Record<string, string>> = { terminal: { tty: 'TTY/2' }, email: { pasta: 'Caixa de entrada', rotDe: 'De', rotPara: 'Para' }, jornal: { cidade: 'Beldran', credito: 'Foto: arquivo do Farol.' },
      credencial: { rotNome: 'Nome', rotCargo: 'Cargo', rotVerso: 'Verso' }, transcricao: { cab: 'Transcrição de áudio', rotDur: 'Duração' }, imagem: { cam: 'CAM 04', rec: 'REC' } };

export const BAR: Record<string, any[]> = {
      papel: [{ id: 'folha', nome: 'Folha', tipo: 'menu', ops: [['carta', 'Carta'], ['pautada', 'Pautada'], ['bilhete', 'Bilhete'], ['runico', 'Papel rúnico']], nota: 'Papel rúnico é uma tela fina e flexível: registra e apaga sem caneta, dura um mês.' },
        { id: 'tinta', nome: 'Tinta', tipo: 'cor', ops: [['azul', 'Azul', '#2c3f63'], ['preta', 'Preta', '#1d1d22'], ['vermelha', 'Vermelha', '#8a2427']], so: (_aj: Record<string, string>, runico: boolean) => !runico },
        { id: 'letra', nome: 'Letra', tipo: 'seg', ops: [['cursiva', 'Cursiva'], ['forma', 'De forma']], so: (_aj: Record<string, string>, runico: boolean) => !runico },
        { id: 'estado', nome: 'Gasto', tipo: 'liga', on: 'gasto', off: 'novo', so: (_aj: Record<string, string>, runico: boolean) => !runico }],
      mensagem: [{ id: 'leitura', nome: 'Confirmação', tipo: 'menu', ops: [['visto', 'Visto'], ['entregue', 'Entregue'], ['nenhuma', 'Nenhuma']] }],
      dossie: [{ id: 'carimbo', nome: 'Carimbo', tipo: 'menu', campo: 'carimbo', ops: [['confidencial', 'Confidencial'], ['secreto', 'Secreto'], ['arquivado', 'Arquivado'], ['nenhum', 'Sem carimbo']], nota: 'Escolher preenche o carimbo. O texto continua editável no documento.' },
        { id: 'carCor', nome: 'Tinta', tipo: 'cor', ops: [['vermelho', 'Vermelho', '#b3202f'], ['azul', 'Azul', '#3c5a86'], ['preto', 'Preto', '#1c242e']], so: (aj: Record<string, string>) => aj.carimbo !== 'nenhum' },
        { id: 'foto', nome: 'Foto', tipo: 'liga', on: 'sim', off: 'nao' }],
      recibo: [{ id: 'papel', nome: 'Papel', tipo: 'seg', ops: [['termico', 'Térmico'], ['nota', 'Nota']] }],
      terminal: [{ id: 'cor', nome: 'Cor', tipo: 'cor', ops: [['verde', 'Verde', '#7dffb0'], ['ambar', 'Âmbar', '#ffb547'], ['branco', 'Branco', '#e8eef2']] }, { id: 'cursor', nome: 'Cursor', tipo: 'liga', on: 'sim', off: 'nao' }],
      email: [{ id: 'marca', nome: 'Marca', tipo: 'menu', campo: 'marca', ops: [['nenhuma', 'Sem marca'], ['urgente', 'Urgente'], ['encaminhado', 'Encaminhado']], nota: 'Escolher preenche a marca. O texto continua editável no e-mail.' }, { id: 'anexo', nome: 'Anexo', tipo: 'liga', on: 'sim', off: 'nao', def: 'sim' }],
      jornal: [{ id: 'foto', nome: 'Foto', tipo: 'liga', on: 'sim', off: 'nao' }, { id: 'colunas', nome: 'Colunas', tipo: 'seg', ops: [['1', 'Uma'], ['2', 'Duas']] }],
      edito: [{ id: 'brasao', nome: 'Brasão', tipo: 'menu', ops: [['imperio', 'Império'], ['consorcio', 'Consórcio'], ['nenhum', 'Sem brasão']] }, { id: 'selo', nome: 'Selo', tipo: 'cor', ops: [['vermelho', 'Vermelho', '#a3231d'], ['preto', 'Preto', '#23262b'], ['dourado', 'Dourado', '#c19a3d']] }],
      cartaz: [{ id: 'tipo', nome: 'Tipo', tipo: 'menu', campo: 'titulo', presets: { propaganda: 'O porto trabalha' }, ops: [['procurado', 'Procurado'], ['recompensa', 'Recompensa'], ['propaganda', 'Propaganda'], ['aviso', 'Aviso']], nota: 'Escolher preenche o título e as cores. O título continua editável.' },
        { id: 'foto', nome: 'Foto', tipo: 'liga', on: 'sim', off: 'nao' }, { id: 'estado', nome: 'Desbotado', tipo: 'liga', on: 'desbotado', off: 'novo' }],
      credencial: [{ id: 'faixa', nome: 'Faixa', tipo: 'cor', ops: [['ciano', 'Ciano', '#00d4ff'], ['ambar', 'Âmbar', '#ff8a1f'], ['vermelho', 'Vermelho', '#ff5f74'], ['verde', 'Verde', '#22d3aa']] }, { id: 'foto', nome: 'Foto', tipo: 'liga', on: 'sim', off: 'nao' }],
      transcricao: [{ id: 'tempos', nome: 'Tempos', tipo: 'liga', on: 'sim', off: 'nao' }],
      imagem: [{ id: 'filtro', nome: 'Filtro', tipo: 'seg', ops: [['foto', 'Foto'], ['camera', 'Câmera'], ['polaroide', 'Polaroide']] }],
      // Item: escolher de qual item do Mercado é (ou objeto da história). Desenhado à parte em PeleItem.
      item: [{ id: 'mercado', nome: 'Item', tipo: 'mercado' }] };

export const ADDS: Record<string, [string, Parte][]> = {
      papel: [['Parágrafo', { k: 'p', x: 'Novo parágrafo.' }], ['Rasura', { k: 'tarja', w: '55%' }], ['Assinatura', { k: 'sig', x: '— V.' }]],
      mensagem: [['Balão do contato', { k: 'msg', lado: 'outro', x: 'Nova mensagem', t: '23:42' }], ['Balão seu', { k: 'msg', lado: 'eu', x: 'Nova mensagem', t: '23:42' }], ['Data', { k: 'sep', x: 'Hoje' }]],
      dossie: [['Campo', { k: 'campo', r: 'Campo', x: 'Valor' }], ['Parágrafo', { k: 'p', x: 'Novo parágrafo.' }], ['Tarja', { k: 'tarja', w: '60%' }], ['Assinatura', { k: 'sig', x: 'Assinatura' }]],
      recibo: [['Item', { k: 'item', x: 'Novo item', v: '0' }], ['Observação', { k: 'p', x: 'Observação.' }]],
      terminal: [['Linha', { k: 'p', x: '[00:00:00] nova linha' }], ['Tarja', { k: 'tarja', w: '50%' }], ['Prompt', { k: 'sig', x: '> _' }]],
      email: [['Parágrafo', { k: 'p', x: 'Novo parágrafo.' }], ['Assinatura', { k: 'sig', x: 'Nome\nCargo' }]],
      jornal: [['Parágrafo', { k: 'p', x: 'Novo parágrafo.' }], ['Intertítulo', { k: 'h', x: 'Intertítulo' }]],
      edito: [['Parágrafo', { k: 'p', x: 'Novo parágrafo.' }], ['Título', { k: 'h', x: 'Novo título' }]],
      cartaz: [['Nome', { k: 'h', x: 'Nome' }], ['Linha', { k: 'p', x: 'Nova linha.' }]],
      credencial: [['Linha do verso', { k: 'p', x: 'Nova linha.' }]],
      transcricao: [['Fala', { k: 'fala', r: 'Voz', t: '00:00', x: 'Nova fala.' }], ['Ação', { k: 'p', x: 'ação' }]],
      item: [['Parágrafo', { k: 'p', x: 'Novo parágrafo.' }]] };

const agora = () => {
  const d = new Date();
  return {
    dia: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
    diaAno: d.toLocaleDateString("pt-BR"),
    hora: d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    seg: d.toLocaleTimeString("pt-BR"),
  };
};

/** Campos de um handout novo: neutros, todos editáveis no documento. */
export function fNeutro(pele: string): Record<string, string> {
  const t = agora();
  const F: Record<string, Record<string, string>> = {
    papel: { data: t.dia, registro: `${t.dia} · ${t.hora}`, carga: "30 DIAS" },
    terminal: { sistema: "TERMINAL // REGISTRO" },
    dossie: { org: "ORGANIZAÇÃO", num: "Nº 0001", carimbo: "Confidencial", anexo: "Anexo 1" },
    mensagem: { contato: "Número desconhecido", hora: t.hora, status: `visto por último às ${t.hora}`, campo: "Mensagem" },
    email: { de: "remetente@dominio", para: "destinatario@dominio", assunto: "Sem assunto", data: `${t.diaAno} · ${t.hora}`, anexos: "anexo.pdf" },
    jornal: { nome: "Gazeta do Porto", edicao: `Edição de ${t.dia}` },
    cartaz: { valor: "1.000 aretz", frase: "Informações no posto da Guarda" },
    credencial: { orgao: "Organização", nome: "Nome", cargo: "Cargo", codigo: "ID-0000 · NÍVEL A" },
    recibo: { loja: "Estabelecimento", data: `${t.dia} · ${t.hora}`, totalRot: "Total", moeda: "aretz" },
    edito: { emissor: "Por ordem do Governo", assinatura: `Selado em ${t.dia}` },
    transcricao: { titulo: "Gravação", duracao: "00:00" },
    imagem: { legenda: "Legenda", carimboHora: `${t.diaAno} ${t.seg}` },
    item: { tag: "Objeto", nome: "Objeto", cat: "objeto" },
  };
  return F[pele] ?? {};
}

/** As partes com que um handout novo nasce, para já ver a pele ao escrever. */
export function docInicial(pele: string): Parte[] {
  const D: Record<string, Parte[]> = {
    papel: [{ k: "p", x: "Escreva aqui." }, { k: "sig", x: "— V." }],
    terminal: [{ k: "p", x: "[00:00:00] sistema iniciado" }, { k: "sig", x: "> _" }],
    dossie: [{ k: "h", x: "Relatório" }, { k: "campo", r: "Sujeito", x: "Nome" }, { k: "p", x: "Escreva aqui." }, { k: "sig", x: "Assinatura" }],
    email: [{ k: "p", x: "Escreva aqui." }, { k: "sig", x: "Nome\nCargo" }],
    jornal: [{ k: "p", x: "Escreva a notícia aqui." }],
    edito: [{ k: "h", x: "Título" }, { k: "p", x: "Escreva a ordem aqui." }],
    cartaz: [{ k: "h", x: "Nome" }, { k: "p", x: "Visto pela última vez em…" }],
    mensagem: [{ k: "sep", x: "Hoje" }, { k: "msg", lado: "outro", x: "Mensagem do contato", t: "23:30" }, { k: "msg", lado: "eu", x: "Sua resposta", t: "23:31" }],
    transcricao: [{ k: "fala", r: "Voz", t: "00:00", x: "Primeira fala." }],
    recibo: [{ k: "item", x: "Item", v: "0" }],
    credencial: [{ k: "p", x: "Acesso aos setores A e B." }],
    imagem: [],
    item: [{ k: "p", x: "Descreva o objeto." }],
  };
  return D[pele] ?? [{ k: "p", x: "Escreva aqui." }];
}
