/**
 * O mapa SEM GRADE — funções puras.
 *
 * Com a grade desligada nada do que se vê, se mede ou se faz passa por
 * célula: distância é linha reta em metros, o token fica no ponto exato e
 * ocupa um círculo. A célula sobra só como registro do banco, que guarda
 * âncora + deslocamento e exige rota de célula em célula: `ancorar` e
 * `rotaLogica` escrevem isso por baixo do que a mão fez.
 *
 * Escala 1 (`hexParaPixel(h, 1)`): 1 metro = √3 unidades.
 */

import { type Hex, hexDistancia, hexIguais, hexKey, hexLinha, hexNoRaio, hexParaPixel, pixelParaHex } from "@/lib/vtt/hex";
import { type RegiaoArea, pontoDentroDaRegiao } from "./areaEfeito";
import type { PontoAxial } from "./escalaMapa";
import { type MapaTerreno, type Medicao, type SegmentoRota, CUSTO_DIFICIL, terrenoEm } from "./movimento";
import { type BarreirasHex, type TrechoFechado, arredondarPontos, ateAParede, chavePassagem, distanciaMetros, formatarMetros } from "./paredes";
import { type Pegada, origemMecanica, projetarPegada } from "./pegada";

/** Cena sem a entrada gravada usa grade. */
export function usaGradeNasCamadas(camadas: { grade?: { visivel?: boolean } } | null | undefined): boolean {
  return camadas?.grade?.visivel !== false;
}

/** O espaço de um token: um círculo, em metros. */
export interface Corpo { centro: PontoAxial; raio: number }

const somar = (a: PontoAxial, b: PontoAxial): PontoAxial => ({ q: a.q + b.q, r: a.r + b.r });
export const subtrair = (a: PontoAxial, b: PontoAxial): PontoAxial => ({ q: a.q - b.q, r: a.r - b.r });
/** Três casas, como o banco guarda. */
export const arredondar = (p: PontoAxial): PontoAxial => arredondarPontos([p])[0];
export const celulaDe = (p: PontoAxial): Hex => { const m = hexParaPixel(p, 1); return pixelParaHex(m.x, m.y, 1); };

/** O menor círculo que cobre as células da pegada: 0,5 m num token de uma célula. */
export function raioDaPegada(pegada: Pegada): number {
  const o = origemMecanica(pegada);
  return Math.max(...pegada.map((c) => distanciaMetros(o, c))) + 0.5;
}
export function corpoDoToken(exato: PontoAxial, pegada: Pegada): Corpo {
  return { centro: somar(exato, origemMecanica(pegada)), raio: raioDaPegada(pegada) };
}

/** Encostar pode; ficar em cima, não. */
const FOLGA_ENTRE_CORPOS = 0.8;
export function corposSobrepostos(a: Corpo, b: Corpo): boolean {
  return distanciaMetros(a.centro, b.centro) < (a.raio + b.raio) * FOLGA_ENTRE_CORPOS;
}

/** Metros inteiros entre dois tokens, para alcance: lado a lado = 1. */
export function distanciaEntreCorpos(a: Corpo, b: Corpo): number {
  return Math.max(1, Math.round(distanciaMetros(a.centro, b.centro) - (a.raio - 0.5) - (b.raio - 0.5)));
}

export interface Pouso { ancora: Hex; offset: PontoAxial }

/**
 * Em que célula registrar um token parado em `exato`: a dele, ou uma vizinha
 * quando a dele já é de outro token. `null` = não há registro possível ali.
 * `semParede` diz se dá para ir em linha reta do ponto ao centro da célula.
 */
export function ancorar(
  exato: PontoAxial, pegada: Pegada, ocupados: ReadonlySet<string>,
  semParede: (centro: Hex) => boolean = () => true,
): Pouso | null {
  const p = arredondar(exato);
  const candidatas = hexNoRaio(celulaDe(p), 1)
    .filter((c) => Math.abs(p.q - c.q) <= 1 && Math.abs(p.r - c.r) <= 1)
    .sort((a, b) => distanciaMetros(a, p) - distanciaMetros(b, p));
  for (const c of candidatas) {
    if (!semParede(c) || projetarPegada(c, pegada).some((h) => ocupados.has(hexKey(h)))) continue;
    return { ancora: c, offset: arredondar(subtrair(p, c)) };
  }
  return null;
}

const VIZINHOS: readonly Hex[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

/**
 * A rota de célula em célula que o banco exige, desviando dos outros tokens.
 * Não é o caminho desenhado. Ficar na mesma célula vira ir e voltar a uma
 * vizinha livre. `null` = sem saída.
 */
export function rotaLogica(origem: Hex, destino: Hex, pegada: Pegada, ocupados: ReadonlySet<string>): Hex[] | null {
  const livre = (h: Hex) => !projetarPegada(h, pegada).some((c) => ocupados.has(hexKey(c)));
  const vizinhos = (h: Hex) => VIZINHOS.map((d) => ({ q: h.q + d.q, r: h.r + d.r }));
  if (hexIguais(origem, destino)) {
    const ida = vizinhos(origem).find(livre);
    return ida ? [origem, ida, origem] : null;
  }
  const reta = hexLinha(origem, destino);
  if (reta.slice(1).every(livre)) return reta;
  if (!livre(destino)) return null;
  const alcance = hexDistancia(origem, destino) + 12;
  const veioDe = new Map<string, Hex | null>([[hexKey(origem), null]]);
  let borda: Hex[] = [origem];
  while (borda.length > 0) {
    const proxima: Hex[] = [];
    for (const h of borda) for (const v of vizinhos(h)) {
      const k = hexKey(v);
      if (veioDe.has(k) || hexDistancia(origem, v) > alcance || !livre(v)) continue;
      veioDe.set(k, h);
      if (hexIguais(v, destino)) {
        const rota: Hex[] = [];
        for (let x: Hex | null = v; x; x = veioDe.get(hexKey(x)) ?? null) rota.unshift(x);
        return rota;
      }
      proxima.push(v);
    }
    borda = proxima;
  }
  return null;
}

/** A reta entre dois pontos passa por uma parede? */
export function cruzaParede(a: PontoAxial, b: PontoAxial, trechos: readonly TrechoFechado[]): boolean {
  if (trechos.length === 0) return false;
  // Um fio além: parar exatamente em cima da parede já conta.
  const de = hexParaPixel(a, 1), para = hexParaPixel(b, 1);
  return ateAParede(de, { x: para.x + (para.x - de.x) * 1e-4, y: para.y + (para.y - de.y) * 1e-4 }, trechos) < 1;
}

/** Metros de `p` até a reta de `a` a `b`. */
function desvio(p: PontoAxial, a: PontoAxial, b: PontoAxial): number {
  const m = hexParaPixel(p, 1), ma = hexParaPixel(a, 1), mb = hexParaPixel(b, 1);
  const dx = mb.x - ma.x, dy = mb.y - ma.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((m.x - ma.x) * dx + (m.y - ma.y) * dy) / l2)) : 0;
  return Math.hypot(m.x - ma.x - dx * t, m.y - ma.y - dy * t) / Math.sqrt(3);
}

/**
 * Tira o tremor da mão e guarda o contorno feito de propósito: só some o
 * ponto a menos de `tolerancia` metros da reta, e nunca se a reta passaria
 * por uma parede. Lê do começo para o fim, então uma quina que já apareceu
 * não muda de lugar enquanto a mão segue.
 */
export function limparCaminho(
  pontos: readonly PontoAxial[], tolerancia = 0.45, cruza: (a: PontoAxial, b: PontoAxial) => boolean = () => false,
): PontoAxial[] {
  if (pontos.length < 3) return [...pontos];
  const quinas = [pontos[0]];
  let base = 0;
  for (let k = 2; k < pontos.length; k++) {
    while (k - base >= 2) {
      let longe = 0, onde = base + 1;
      for (let i = base + 1; i < k; i++) {
        const d = desvio(pontos[i], pontos[base], pontos[k]);
        if (d > longe) { longe = d; onde = i; }
      }
      const parede = cruza(pontos[base], pontos[k]);
      if (longe <= tolerancia && !parede) break;
      if (parede || cruza(pontos[base], pontos[onde])) onde = k - 1;
      quinas.push(pontos[onde]);
      base = onde;
    }
  }
  quinas.push(pontos[pontos.length - 1]);
  return quinas;
}

// ── O token na mão ──────────────────────────────────────────────────

/** Por onde a mão passou, em pontos exatos. */
export interface TrilhaLivre {
  /** Só lugares alcançados sem parede no meio; o primeiro é onde o token estava. */
  pontos: PontoAxial[];
  /** Onde o token está agora: a mão, ou encostado na parede que o segura. */
  ponta: PontoAxial;
  barrado: boolean;
  /** Passou por uma parede com Alt. */
  atravessou: boolean;
}

export const iniciarTrilha = (origem: PontoAxial): TrilhaLivre => ({ pontos: [origem], ponta: origem, barrado: false, atravessou: false });

/** Metros entre dois pontos guardados, e o quanto perto conta como "voltou aqui". */
const PASSO_TRILHA = 0.15, VOLTOU = 0.35, TRILHA_MAX = 2000;
/** O corpo encosta na parede antes do centro. */
const FOLGA_DA_PAREDE = 0.62;

/**
 * A mão chegou em `mao`. A parede segura o token (e quem vai junto com ele,
 * em `grupo`); voltar por cima do próprio caminho corta o que sobrou.
 */
export function estenderTrilha(
  t: TrilhaLivre, mao: PontoAxial, trechos: readonly TrechoFechado[], atravessa = false, grupo: readonly PontoAxial[] = [{ q: 0, r: 0 }],
): TrilhaLivre {
  const daqui = t.pontos[t.pontos.length - 1];
  const cruza = (a: PontoAxial, b: PontoAxial) => cruzaEmGrupo(a, b, trechos, grupo);
  let atravessou = t.atravessou;
  if (atravessa) atravessou ||= cruza(daqui, mao);
  else if (trechos.length > 0) {
    let livre = 1;
    for (const d of grupo) livre = Math.min(livre, ateAParede(hexParaPixel(somar(daqui, d), 1), hexParaPixel(somar(mao, d), 1), trechos, FOLGA_DA_PAREDE));
    if (livre < 1) {
      const f = Math.max(0, livre);
      return { ...t, barrado: true, ponta: { q: daqui.q + (mao.q - daqui.q) * f, r: daqui.r + (mao.r - daqui.r) * f } };
    }
  }
  let pontos = t.pontos;
  let resto = 0, volta = -1;
  for (let i = pontos.length - 1; i >= 0; i--) {
    if (i < pontos.length - 1) resto += distanciaMetros(pontos[i], pontos[i + 1]);
    if (resto > 1 && distanciaMetros(pontos[i], mao) < VOLTOU && !cruza(pontos[i], mao)) volta = i;
  }
  if (volta >= 0) pontos = pontos.slice(0, volta + 1);
  const antes = pontos[pontos.length - 2];
  const troca = pontos.length > 1 && volta < 0 && !!antes
    && distanciaMetros(antes, mao) < PASSO_TRILHA && !cruza(antes, mao);
  if (troca || pontos.length >= TRILHA_MAX) pontos = [...pontos.slice(0, -1), mao];
  else if (distanciaMetros(pontos[pontos.length - 1], mao) > 0) pontos = [...pontos, mao];
  return { pontos, ponta: mao, barrado: false, atravessou };
}

export function cruzaEmGrupo(a: PontoAxial, b: PontoAxial, trechos: readonly TrechoFechado[], grupo: readonly PontoAxial[]): boolean {
  return trechos.length > 0 && grupo.some((d) => cruzaParede(somar(a, d), somar(b, d), trechos));
}

/** O caminho que se desenha, se mede e se grava. */
export function caminhoDaTrilha(t: TrilhaLivre, trechos: readonly TrechoFechado[], grupo: readonly PontoAxial[] = [{ q: 0, r: 0 }]): PontoAxial[] {
  const pontos = t.barrado ? [...t.pontos, t.ponta] : t.pontos;
  return limparCaminho(pontos, undefined, (a, b) => cruzaEmGrupo(a, b, trechos, grupo));
}

export interface MembroLivre {
  tokenId: string;
  /** Célula em que o banco o tem agora. */
  celula: Hex;
  /** Onde ele está de verdade. */
  exato: PontoAxial;
  pegada: Pegada;
}
export interface PousoLivre { tokenId: string; rota: Hex[]; offset: PontoAxial; trajeto: PontoAxial[] }

/** Encostou em alguém por pouco: até onde o token escorrega para o lado. */
const ESCORREGA_M = 0.4;
const EM_VOLTA: readonly PontoAxial[] = [1, 2, 3, 4].flatMap((d) => Array.from({ length: 16 }, (_, i) => {
  const a = (Math.PI / 8) * i, x = Math.cos(a) * d * (ESCORREGA_M / 4), y = Math.sin(a) * d * (ESCORREGA_M / 4), r = (y * Math.sqrt(3)) / 1.5;
  return { q: x - r / 2, r };
}));

/**
 * Onde o grupo para ao ser solto: no fim do caminho ou, se há alguém ali, no
 * vão livre logo ao lado; sem vão, no último lugar antes em que todos cabem. O caminho é o do primeiro membro.
 * `null` = não cabe em lugar nenhum: volta para onde estava.
 */
export function pousar(
  caminho: readonly PontoAxial[], membros: readonly MembroLivre[], alheios: readonly Corpo[], ocupados: ReadonlySet<string>,
  trechos: readonly TrechoFechado[] = [], atravessou = false,
): { caminho: PontoAxial[]; pousos: PousoLivre[] } | null {
  const grupo = membros.map((m) => subtrair(m.exato, membros[0].exato));
  let ate = [...caminho];
  // Uma porta que fechou no meio do gesto corta o caminho nela.
  if (!atravessou) {
    const i = ate.findIndex((p, k) => k > 0 && cruzaEmGrupo(ate[k - 1], p, trechos, grupo));
    if (i > 0) ate = ate.slice(0, i);
  }
  const montar = (percurso: PontoAxial[], registros: { rota: Hex[]; offset: PontoAxial }[]) => ({
    caminho: percurso,
    pousos: membros.map((m, i) => ({
      tokenId: m.tokenId, ...registros[i],
      trajeto: [m.exato, ...adensar(percurso).slice(1).map((x) => somar(x, grupo[i]))],
    })),
  });
  const ponta = ate[ate.length - 1];
  if (ate.length > 1) for (const d of [{ q: 0, r: 0 }, ...EM_VOLTA]) {
    const p = arredondar(somar(ponta, d));
    if (distanciaMetros(p, ate[0]) < 0.05 || cruzaEmGrupo(ponta, p, trechos, grupo)) continue;
    const registros = registrar(p, membros, alheios, ocupados, trechos);
    if (registros) return montar([...ate.slice(0, -1), p], registros);
  }
  while (ate.length > 1) {
    const fim = ate[ate.length - 1], antes = ate[ate.length - 2];
    const n = Math.max(1, Math.ceil(distanciaMetros(antes, fim) / 0.1));
    for (let k = n; k > 0; k--) {
      const f = k / n;
      const p = arredondar({ q: antes.q + (fim.q - antes.q) * f, r: antes.r + (fim.r - antes.r) * f });
      if (distanciaMetros(p, ate[0]) < 0.05 && ate.length === 2) return null;
      const registros = registrar(p, membros, alheios, ocupados, trechos);
      if (!registros) continue;
      return montar([...ate.slice(0, -1), p], registros);
    }
    ate = ate.slice(0, -1);
  }
  return null;
}

function registrar(
  p: PontoAxial, membros: readonly MembroLivre[], alheios: readonly Corpo[], ocupados: ReadonlySet<string>, trechos: readonly TrechoFechado[],
): { rota: Hex[]; offset: PontoAxial }[] | null {
  const lugares = membros.map((m) => arredondar(somar(p, subtrair(m.exato, membros[0].exato))));
  if (membros.some((m, i) => { const c = corpoDoToken(lugares[i], m.pegada); return alheios.some((o) => corposSobrepostos(c, o)); })) return null;
  const tomadas = new Set(ocupados);
  const out: { rota: Hex[]; offset: PontoAxial }[] = [];
  for (const [i, m] of membros.entries()) {
    const pouso = ancorar(lugares[i], m.pegada, tomadas, (c) => !cruzaParede(lugares[i], c, trechos)) ?? ancorar(lugares[i], m.pegada, tomadas);
    const rota = pouso && rotaLogica(m.celula, pouso.ancora, m.pegada, ocupados);
    if (!rota) return null;
    for (const c of projetarPegada(pouso.ancora, m.pegada)) tomadas.add(hexKey(c));
    out.push({ rota, offset: pouso.offset });
  }
  return out;
}

/** O mesmo caminho, com um ponto a cada `passo` metros no máximo. */
export function adensar(pontos: readonly PontoAxial[], passo = 1): PontoAxial[] {
  if (pontos.length === 0) return [];
  const out = [pontos[0]];
  for (let i = 1; i < pontos.length; i++) {
    const a = pontos[i - 1], b = pontos[i];
    const n = Math.max(1, Math.ceil(distanciaMetros(a, b) / passo - 1e-9));
    for (let k = 1; k <= n; k++) out.push(k === n ? b : { q: a.q + ((b.q - a.q) * k) / n, r: a.r + ((b.r - a.r) * k) / n });
  }
  return out;
}

const AMOSTRA_M = 0.1;

/**
 * Mede em linha reta. Terreno difícil e o espaço de outra criatura custam o
 * dobro só no pedaço percorrido dentro deles; pular uma janela custa 1 m a
 * mais. `raio` maior que o de uma célula faz o pior chão sob o token valer.
 */
export function medirLivre(
  pontos: readonly PontoAxial[], terreno: MapaTerreno, criaturas: readonly Corpo[] = [], janelas?: BarreirasHex, raio = 0.5,
): Medicao {
  const pontas = pontos.length ? [pontos[0], pontos[pontos.length - 1]] : [];
  const noCaminho = criaturas.filter((c) => !pontas.some((p) => distanciaMetros(p, c.centro) < c.raio));
  const borda = raio > 0.6
    ? VIZINHOS.map((d) => ({ q: d.q * (raio - 0.5), r: d.r * (raio - 0.5) })) : [];
  const segmentos: SegmentoRota[] = [];
  for (let i = 1; i < pontos.length; i++) {
    const de = pontos[i - 1], para = pontos[i];
    const distancia = distanciaMetros(de, para);
    const n = Math.max(1, Math.ceil(distancia / AMOSTRA_M));
    const bloqueios = new Map<string, Hex>();
    let custo = 0, antes = celulaDe(de);
    for (let k = 0; k < n && distancia > 0; k++) {
      const f = (k + 0.5) / n;
      const p = { q: de.q + (para.q - de.q) * f, r: de.r + (para.r - de.r) * f };
      const celula = celulaDe(p);
      let dificil = noCaminho.some((c) => distanciaMetros(p, c.centro) < c.raio);
      for (const c of [celula, ...borda.map((b) => celulaDe(somar(p, b)))]) {
        const tipo = terrenoEm(terreno, c);
        if (tipo === "dificil") dificil = true;
        if (tipo === "bloqueado") bloqueios.set(hexKey(c), c);
      }
      custo += (distancia / n) * (dificil ? CUSTO_DIFICIL : 1);
      if (!hexIguais(antes, celula) && !dificil && janelas?.has(chavePassagem(antes, celula))) custo += 1;
      antes = celula;
    }
    segmentos.push({ de, para, celulas: [], distancia, custo, invalido: bloqueios.size > 0, bloqueios: [...bloqueios.values()] });
  }
  const metros = segmentos.reduce((a, s) => a + s.distancia, 0);
  const custo = segmentos.reduce((a, s) => a + s.custo, 0);
  const atravessaBloqueio = segmentos.some((s) => s.invalido);
  return {
    rota: { pontos: [...pontos], segmentos, distanciaTotal: metros, custoTotal: custo, valida: segmentos.length > 0 && !atravessaBloqueio },
    metros, custo, cabeNoDeslocamento: null, atravessaBloqueio,
  };
}

/** O custo aparece diferente da distância na tela? */
export const custaMais = (metros: number, custo: number) => formatarMetros(metros) !== formatarMetros(custo);

/** "4,3 m" ou "4,3 m · custa 6,1 m". */
export function textoDaMedida(metros: number, custo: number): string {
  return custaMais(metros, custo) ? `${formatarMetros(metros)} · custa ${formatarMetros(custo)}` : formatarMetros(metros);
}

/** Um peso por trecho, em metros: a animação anda na mesma velocidade do começo ao fim. */
export function pesosDoTrajeto(trajeto: readonly PontoAxial[]): number[] {
  return trajeto.slice(1).map((p, i) => distanciaMetros(trajeto[i], p));
}

/** Metade do círculo dentro da área; a linha fina pega quem ela toca. `tam` é a escala da região. */
export function corpoNaArea(corpo: Corpo, regiao: RegiaoArea, tam: number): boolean {
  const c = hexParaPixel(corpo.centro, tam), raio = corpo.raio * Math.sqrt(3) * tam;
  if (regiao.forma === "segmento") return pontoDentroDaRegiao(c, regiao, raio);
  let dentro = 0, total = 0;
  for (let y = -9; y <= 9; y += 2) for (let x = -9; x <= 9; x += 2) {
    if (x * x + y * y > 100) continue;
    total++;
    if (pontoDentroDaRegiao({ x: c.x + (x / 10) * raio, y: c.y + (y / 10) * raio }, regiao)) dentro++;
  }
  return dentro * 2 >= total;
}

