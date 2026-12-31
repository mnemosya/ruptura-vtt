/**
 * Paredes traçadas — geometria pura, sem DOM.
 *
 * Uma parede é uma polilinha em axial FRACIONÁRIO (a mesma coordenada
 * das anotações). As contas são feitas no plano do mundo com raio 1
 * (`hexParaPixel(p, 1)`), onde a distância entre centros vizinhos é √3 —
 * e um passo entre centros é 1 m, então metros = unidades / √3.
 *
 * O bloqueio de movimento vira um conjunto de PASSAGENS fechadas entre
 * células vizinhas: a reta entre os dois centros cruza alguma parede que
 * bloqueia. O token para na parede; só o narrador atravessa, de propósito
 * (ver `arrastoToken.ts`). O terreno bloqueado continua só avisando.
 */

import { type Hex, hexKey, hexParaPixel, hexVizinhos, pixelParaHex } from "@/lib/vtt/hex";
import type { PontoAxial } from "./escalaMapa";

/** Grade segura o movimento como a parede; na fase da visão, deixa a vista passar. */
export type TipoTraco = "parede" | "grade";

export interface ParedeCena {
  id: string;
  sceneId: string;
  tipo: TipoTraco;
  pontos: PontoAxial[];
  bloqueiaMovimento: boolean;
  revision: number;
}

export const MAX_PONTOS_PAREDE = 512;
const RAIZ3 = Math.sqrt(3);

type P = { x: number; y: number };
const mundo = (p: PontoAxial): P => hexParaPixel(p as Hex, 1);
const axial = (p: P): PontoAxial => ({ q: (RAIZ3 / 3) * p.x - p.y / 3, r: (2 / 3) * p.y });

export function pontosParedeValidos(pontos: unknown): pontos is PontoAxial[] {
  return Array.isArray(pontos) && pontos.length >= 2 && pontos.length <= MAX_PONTOS_PAREDE
    && pontos.every((p) => p && typeof p.q === "number" && typeof p.r === "number"
      && Number.isFinite(p.q) && Number.isFinite(p.r) && Math.abs(p.q) <= 10000 && Math.abs(p.r) <= 10000);
}

/** Payload de leitura/Realtime é dado externo: só uma linha completa e válida vira parede. */
export function paredeDeLinha(row: Record<string, unknown>): ParedeCena | null {
  if (typeof row.id !== "string" || typeof row.scene_id !== "string" || !pontosParedeValidos(row.pontos)
    || typeof row.bloqueia_movimento !== "boolean" || !Number.isInteger(row.revision)
    || (row.tipo !== "parede" && row.tipo !== "grade")) return null;
  return { id: row.id, sceneId: row.scene_id, tipo: row.tipo, pontos: row.pontos, bloqueiaMovimento: row.bloqueia_movimento, revision: Number(row.revision) };
}

/** Arredonda a 1/1000 de célula: o bastante para o mapa, pouco para o payload. */
export function arredondarPontos(pontos: PontoAxial[]): PontoAxial[] {
  return pontos.map((p) => ({ q: Math.round(p.q * 1000) / 1000, r: Math.round(p.r * 1000) / 1000 }));
}

export function distanciaMetros(a: PontoAxial, b: PontoAxial): number {
  const pa = mundo(a), pb = mundo(b);
  return Math.hypot(pb.x - pa.x, pb.y - pa.y) / RAIZ3;
}

export function comprimentoMetros(pontos: readonly PontoAxial[]): number {
  let total = 0;
  for (let i = 1; i < pontos.length; i++) total += distanciaMetros(pontos[i - 1], pontos[i]);
  return total;
}

/** "9,3 m" — uma casa decimal, vírgula, sem ",0". */
export function formatarMetros(m: number): string {
  const v = Math.round(m * 10) / 10;
  return `${Number.isInteger(v) ? v : v.toFixed(1).replace(".", ",")} m`;
}

/** Retângulo fechado de canto a canto, alinhado à tela (Sala). */
export function retanguloSala(a: PontoAxial, b: PontoAxial): PontoAxial[] {
  const pa = mundo(a), pb = mundo(b);
  return [pa, { x: pb.x, y: pa.y }, pb, { x: pa.x, y: pb.y }, pa].map(axial);
}

/** Quadrado de canto a canto: o lado é o maior dos dois (Sala com Shift). */
export function quadradoSala(a: PontoAxial, b: PontoAxial): PontoAxial[] {
  const pa = mundo(a), pb = mundo(b);
  const lado = Math.max(Math.abs(pb.x - pa.x), Math.abs(pb.y - pa.y));
  return retanguloSala(a, axial({ x: pa.x + (pb.x < pa.x ? -lado : lado), y: pa.y + (pb.y < pa.y ? -lado : lado) }));
}

function projetar(p: P, a: P, b: P): { ponto: P; t: number; d: number } {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  const ponto = { x: a.x + t * dx, y: a.y + t * dy };
  return { ponto, t, d: Math.hypot(p.x - ponto.x, p.y - ponto.y) };
}

export type Encaixe = { ponto: PontoAxial; tipo: "ponta" | "meio"; paredeId: string; segmento: number };

/**
 * Ímã: gruda numa ponta/quina se houver uma no raio; senão, no meio de
 * uma parede (junção em T). `raioMetros` vem da tela (px ÷ zoom), para o
 * alcance ser o mesmo em qualquer zoom.
 */
export function imantar(p: PontoAxial, paredes: readonly ParedeCena[], raioMetros: number, ignorar?: string): Encaixe | null {
  const alvo = mundo(p);
  const raio = raioMetros * RAIZ3;
  let melhorPonta: Encaixe | null = null, dPonta = raio;
  let melhorMeio: Encaixe | null = null, dMeio = raio;
  for (const w of paredes) {
    if (w.id === ignorar) continue;
    const pts = w.pontos.map(mundo);
    pts.forEach((v, i) => {
      const d = Math.hypot(v.x - alvo.x, v.y - alvo.y);
      if (d <= dPonta) { dPonta = d; melhorPonta = { ponto: w.pontos[i], tipo: "ponta", paredeId: w.id, segmento: Math.max(0, i - 1) }; }
    });
    for (let i = 1; i < pts.length; i++) {
      const pr = projetar(alvo, pts[i - 1], pts[i]);
      if (pr.d <= dMeio) { dMeio = pr.d; melhorMeio = { ponto: axial(pr.ponto), tipo: "meio", paredeId: w.id, segmento: i - 1 }; }
    }
  }
  return melhorPonta ?? melhorMeio;
}

/** Onde duas retas (ponto + direção) se cruzam; null se paralelas. */
function cruzamento(a: P, da: P, b: P, db: P): { ponto: P; ta: number; tb: number } | null {
  const det = da.x * db.y - da.y * db.x;
  if (Math.abs(det) < 1e-9) return null;
  const ta = ((b.x - a.x) * db.y - (b.y - a.y) * db.x) / det;
  const tb = ((b.x - a.x) * da.y - (b.y - a.y) * da.x) / det;
  return { ponto: { x: a.x + ta * da.x, y: a.y + ta * da.y }, ta, tb };
}

/**
 * Shift: o trecho que sai de `ancora` fica deitado, em pé ou a 45° da tela.
 * Numa quina entre dois trechos, endireita o que está mais perto de ficar
 * reto, e os dois quando o cursor chega perto do canto. O ímã só corre sobre a reta: para onde ela
 * cruza uma parede, ou alinhado com o ponto `alinhar` (o começo do traço,
 * para a sala fechar reta). `raioMetros` 0 desliga o ímã.
 */
export function endireitar(p: PontoAxial, ancoras: readonly PontoAxial[], opcoes: {
  paredes?: readonly ParedeCena[]; raioMetros?: number; ignorar?: string; alinhar?: PontoAxial;
} = {}): { ponto: PontoAxial; encaixe: Encaixe | null } {
  const alvo = mundo(p);
  const raio = (opcoes.raioMetros ?? 0) * RAIZ3;
  const longe = (v: P) => Math.hypot(v.x - alvo.x, v.y - alvo.y);
  const passo = Math.PI / 4;
  const retas = ancoras.map(mundo).map((o) => {
    const ang = Math.round(Math.atan2(alvo.y - o.y, alvo.x - o.x) / passo) * passo;
    const dir = { x: Math.cos(ang), y: Math.sin(ang) };
    const t = (alvo.x - o.x) * dir.x + (alvo.y - o.y) * dir.y;
    return { o, dir, ponto: { x: o.x + t * dir.x, y: o.y + t * dir.y } };
  }).sort((a, b) => longe(a.ponto) - longe(b.ponto));
  const reta = retas[0];
  if (!reta) return { ponto: p, encaixe: null };
  if (retas[1]) {
    const c = cruzamento(reta.o, reta.dir, retas[1].o, retas[1].dir);
    if (c && longe(c.ponto) <= raio) return { ponto: axial(c.ponto), encaixe: null };
  }
  let melhor: { ponto: P; encaixe: Encaixe | null } = { ponto: reta.ponto, encaixe: null }, d = raio;
  const perto = (v: P) => Math.hypot(v.x - reta.ponto.x, v.y - reta.ponto.y);
  if (raio > 0) {
    for (const w of opcoes.paredes ?? []) {
      if (w.id === opcoes.ignorar) continue;
      const pts = w.pontos.map(mundo);
      for (let i = 1; i < pts.length; i++) {
        const dir = { x: pts[i].x - pts[i - 1].x, y: pts[i].y - pts[i - 1].y };
        const c = cruzamento(reta.o, reta.dir, pts[i - 1], dir);
        // ta ~ 0 é o próprio começo do trecho: não é destino.
        if (!c || c.ta < 1e-6 || c.tb < -1e-6 || c.tb > 1 + 1e-6 || perto(c.ponto) > d) continue;
        d = perto(c.ponto);
        const naPonta = c.tb < 1e-6 ? i - 1 : c.tb > 1 - 1e-6 ? i : -1;
        const ponto = naPonta >= 0 ? w.pontos[naPonta] : axial(c.ponto);
        melhor = { ponto: mundo(ponto), encaixe: { ponto, tipo: naPonta >= 0 ? "ponta" : "meio", paredeId: w.id, segmento: i - 1 } };
      }
    }
    if (!melhor.encaixe && opcoes.alinhar) {
      const g = mundo(opcoes.alinhar);
      for (const eixo of [{ x: 0, y: 1 }, { x: 1, y: 0 }]) {
        const c = cruzamento(reta.o, reta.dir, g, eixo);
        if (c && c.ta > 1e-6 && perto(c.ponto) <= d) { d = perto(c.ponto); melhor = { ponto: c.ponto, encaixe: null }; }
      }
    }
  }
  return { ponto: melhor.encaixe?.ponto ?? axial(melhor.ponto), encaixe: melhor.encaixe };
}

/** A parede mais próxima do ponto, se estiver no raio — para selecionar com um clique. */
export function paredeSobPonto(p: PontoAxial, paredes: readonly ParedeCena[], raioMetros: number): ParedeCena | null {
  const alvo = mundo(p);
  let melhor: ParedeCena | null = null, dMelhor = raioMetros * RAIZ3;
  for (const w of paredes) {
    const pts = w.pontos.map(mundo);
    for (let i = 1; i < pts.length; i++) {
      const d = projetar(alvo, pts[i - 1], pts[i]).d;
      if (d <= dMelhor) { dMelhor = d; melhor = w; }
    }
  }
  return melhor;
}

function cruza(a: P, b: P, c: P, d: P): boolean {
  const o = (p: P, q: P, r: P) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  const eps = 1e-9;
  // Encostar conta: uma parede que passa exatamente por um centro fecha
  // as passagens dessa célula — senão daria para atravessá-la pulando
  // de centro em centro. Paralela sobre a reta dos centros não conta.
  if (Math.abs(d1) <= eps && Math.abs(d2) <= eps) return false;
  return d1 * d2 <= eps * eps && d3 * d4 <= eps * eps;
}

/** Chave da passagem entre duas células vizinhas, a mesma nos dois sentidos. */
export function chavePassagem(a: Hex, b: Hex): string {
  const ka = hexKey(a), kb = hexKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

// ── Aberturas: porta e janela presas num trecho da parede ────────────

export type TipoAbertura = "porta" | "janela";
export type EstadoPorta = "aberta" | "fechada" | "trancada" | "secreta";
export const ESTADOS_PORTA: readonly EstadoPorta[] = ["aberta", "fechada", "trancada", "secreta"];
export const LARGURA_MIN_ABERTURA = 0.25;
export const LARGURA_PADRAO_ABERTURA = 1;
export const PASSO_LARGURA_ABERTURA = 0.5;

export interface AberturaParede {
  id: string;
  paredeId: string;
  sceneId: string;
  tipo: TipoAbertura;
  /** Trecho da parede: entre o ponto `segmento` e o seguinte. */
  segmento: number;
  /** Centro da abertura no trecho, de 0 a 1. */
  t: number;
  larguraM: number;
  /** Só a porta tem estado. */
  estado: EstadoPorta | null;
  revision: number;
}

export function aberturaDeLinha(row: Record<string, unknown>): AberturaParede | null {
  const tipo = row.tipo, estado = row.estado ?? null;
  if (typeof row.id !== "string" || typeof row.wall_id !== "string" || typeof row.scene_id !== "string"
    || (tipo !== "porta" && tipo !== "janela")
    || !Number.isInteger(row.segmento) || typeof row.t !== "number" || typeof row.largura_m !== "number"
    || !Number.isInteger(row.revision)) return null;
  if (tipo === "porta" ? !ESTADOS_PORTA.includes(estado as EstadoPorta) : estado !== null) return null;
  return {
    id: row.id, paredeId: row.wall_id, sceneId: row.scene_id, tipo, segmento: Number(row.segmento),
    t: row.t, larguraM: row.largura_m, estado: estado as EstadoPorta | null, revision: Number(row.revision),
  };
}

/** Comprimento do trecho em metros (0 se o trecho não existe). */
export function comprimentoTrecho(parede: ParedeCena, segmento: number): number {
  const a = parede.pontos[segmento], b = parede.pontos[segmento + 1];
  return a && b ? distanciaMetros(a, b) : 0;
}

/** Intervalo [t0, t1] que a abertura ocupa no trecho, preso às pontas. */
export function intervaloAbertura(parede: ParedeCena, ab: Pick<AberturaParede, "segmento" | "t" | "larguraM">): [number, number] | null {
  const l = comprimentoTrecho(parede, ab.segmento);
  if (l <= 0) return null;
  const meia = Math.min(ab.larguraM, l) / 2 / l;
  const centro = Math.max(meia, Math.min(1 - meia, ab.t));
  return [centro - meia, centro + meia];
}

/** As duas pontas da abertura, em axial — para desenhar e para as alças. */
export function pontasAbertura(parede: ParedeCena, ab: Pick<AberturaParede, "segmento" | "t" | "larguraM">): [PontoAxial, PontoAxial] | null {
  const iv = intervaloAbertura(parede, ab);
  if (!iv) return null;
  const a = mundo(parede.pontos[ab.segmento]), b = mundo(parede.pontos[ab.segmento + 1]);
  const em = (t: number) => axial({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  return [em(iv[0]), em(iv[1])];
}

/**
 * Onde uma abertura de `larguraM` cabe se o clique cai em `p`: o trecho
 * mais próximo no raio, com o centro empurrado para dentro do trecho.
 * Trecho mais curto que a largura recebe uma abertura do tamanho dele.
 */
export function lugarDaAbertura(
  p: PontoAxial, paredes: readonly ParedeCena[], raioMetros: number, larguraM: number,
): { parede: ParedeCena; segmento: number; t: number; larguraM: number } | null {
  const alvo = mundo(p);
  let melhor: { parede: ParedeCena; segmento: number; t: number; larguraM: number } | null = null;
  let dMelhor = raioMetros * RAIZ3;
  for (const w of paredes) {
    const pts = w.pontos.map(mundo);
    for (let i = 1; i < pts.length; i++) {
      const pr = projetar(alvo, pts[i - 1], pts[i]);
      if (pr.d > dMelhor) continue;
      const l = distanciaMetros(w.pontos[i - 1], w.pontos[i]);
      if (l < LARGURA_MIN_ABERTURA) continue;
      const largura = Math.min(larguraM, l);
      const meia = largura / 2 / l;
      dMelhor = pr.d;
      melhor = { parede: w, segmento: i - 1, t: Math.max(meia, Math.min(1 - meia, pr.t)), larguraM: largura };
    }
  }
  return melhor;
}

/** Posição (0 a 1) do ponto projetado no trecho — para arrastar as pontas. */
export function tNoTrecho(p: PontoAxial, parede: ParedeCena, segmento: number): number {
  const a = parede.pontos[segmento], b = parede.pontos[segmento + 1];
  if (!a || !b) return 0;
  return projetar(mundo(p), mundo(a), mundo(b)).t;
}

/** A abertura sob o ponto, se houver uma no raio. */
export function aberturaSobPonto(
  p: PontoAxial, paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[], raioMetros: number,
): AberturaParede | null {
  const alvo = mundo(p);
  const porId = new Map(paredes.map((w) => [w.id, w]));
  let melhor: AberturaParede | null = null, dMelhor = raioMetros * RAIZ3;
  for (const ab of aberturas) {
    const w = porId.get(ab.paredeId);
    const pontas = w && pontasAbertura(w, ab);
    if (!pontas) continue;
    const d = projetar(alvo, mundo(pontas[0]), mundo(pontas[1])).d;
    if (d <= dMelhor) { dMelhor = d; melhor = ab; }
  }
  return melhor;
}

/** Porta aberta e janela deixam passar (dá para pular a janela); porta fechada segura. */
export function aberturaDeixaPassar(ab: Pick<AberturaParede, "tipo" | "estado">): boolean {
  return ab.tipo === "janela" || ab.estado === "aberta";
}

/** Passagens fechadas pelas paredes que bloqueiam movimento. */
export type BarreirasHex = ReadonlySet<string>;

/** Pedaços do trecho que seguem fechados depois de tirar os vãos que deixam passar. */
export function pedacosFechados(vaos: Array<[number, number]>): Array<[number, number]> {
  if (!vaos.length) return [[0, 1]];
  vaos.sort((x, y) => x[0] - y[0]);
  const out: Array<[number, number]> = [];
  let ini = 0;
  for (const [a, b] of vaos) {
    if (a > ini) out.push([ini, a]);
    ini = Math.max(ini, b);
  }
  if (ini < 1) out.push([ini, 1]);
  return out;
}

/** O que segura o token ali. Porta secreta conta como a parede em que está: o nome não pode entregá-la. */
export type OQueSegura = TipoTraco | "porta";

/** Pedaço reto de parede que segura o movimento, no plano do mundo com raio 1. */
export type TrechoFechado = readonly [P, P, OQueSegura];

/** As paredes que bloqueiam movimento, já sem os vãos por onde se passa. */
export function trechosFechados(paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[] = []): TrechoFechado[] {
  const trechos: TrechoFechado[] = [];
  const vaosPorParede = new Map<string, Map<number, Array<[number, number]>>>();
  const portas: TrechoFechado[] = [];
  const porId = new Map(paredes.map((w) => [w.id, w]));
  for (const ab of aberturas) {
    const w = porId.get(ab.paredeId);
    const iv = w?.bloqueiaMovimento ? intervaloAbertura(w, ab) : null;
    if (!w || !iv) continue;
    if (!aberturaDeixaPassar(ab)) {
      if (ab.estado === "secreta") continue;
      const a = mundo(w.pontos[ab.segmento]), b = mundo(w.pontos[ab.segmento + 1]);
      const em = (t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      portas.push([em(iv[0]), em(iv[1]), "porta"]);
      continue;
    }
    const porTrecho = vaosPorParede.get(w.id) ?? new Map<number, Array<[number, number]>>();
    porTrecho.set(ab.segmento, [...(porTrecho.get(ab.segmento) ?? []), iv]);
    vaosPorParede.set(w.id, porTrecho);
  }
  for (const w of paredes) {
    if (!w.bloqueiaMovimento) continue;
    const pts = w.pontos.map(mundo);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      for (const [t0, t1] of pedacosFechados(vaosPorParede.get(w.id)?.get(i - 1) ?? [])) {
        const a = { x: p0.x + (p1.x - p0.x) * t0, y: p0.y + (p1.y - p0.y) * t0 };
        const b = { x: p0.x + (p1.x - p0.x) * t1, y: p0.y + (p1.y - p0.y) * t1 };
        trechos.push([a, b, w.tipo]);
      }
    }
  }
  // A porta fechada vai por cima do próprio pedaço de parede, e na frente da lista: é o nome dela que vale.
  return [...portas, ...trechos];
}

export function barreirasDasParedes(paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[] = []): BarreirasHex {
  return passagensQueCruzam(trechosFechados(paredes, aberturas));
}

/** Passagens por dentro de uma janela: pular conta como terreno difícil. */
export function passagensPorJanela(paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[]): BarreirasHex {
  const porId = new Map(paredes.map((w) => [w.id, w]));
  return passagensQueCruzam(aberturas.flatMap((ab) => {
    const w = ab.tipo === "janela" ? porId.get(ab.paredeId) : undefined;
    const pontas = w?.bloqueiaMovimento ? pontasAbertura(w, ab) : null;
    return pontas ? [[mundo(pontas[0]), mundo(pontas[1])] as const] : [];
  }));
}

function passagensQueCruzam(trechos: readonly (readonly [P, P, ...unknown[]])[]): BarreirasHex {
  const fechadas = new Set<string>();
  for (const [a, b] of trechos) {
    // Células perto do pedaço: amostra a cada meia célula e junta as vizinhas.
    const candidatas = new Map<string, Hex>();
    const passos = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.5));
    for (let s = 0; s <= passos; s++) {
      const c = pixelParaHex(a.x + ((b.x - a.x) * s) / passos, a.y + ((b.y - a.y) * s) / passos, 1);
      for (const h of [c, ...hexVizinhos(c)]) candidatas.set(hexKey(h), h);
    }
    for (const h of candidatas.values()) {
      const ch = hexParaPixel(h, 1);
      for (const v of hexVizinhos(h)) {
        if (cruza(ch, hexParaPixel(v, 1), a, b)) fechadas.add(chavePassagem(h, v));
      }
    }
  }
  return fechadas;
}

/**
 * Até que fração do caminho reto de `de` a `para` dá para ir antes da
 * primeira parede; 1 = livre. Parede que passa pela própria saída não segura:
 * quem já está em cima dela tem de poder sair. Com `folga`, para antes: é o
 * corpo do token encostando, não o centro. De quem saiu de mais perto que
 * isso, cobra só parte da folga, para não ficar grudado no lugar.
 */
export function ateAParede(de: P, para: P, trechos: readonly TrechoFechado[], folga = 0): number {
  let livre = 1;
  const rx = para.x - de.x, ry = para.y - de.y;
  for (const [a, b] of trechos) {
    const sx = b.x - a.x, sy = b.y - a.y;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - de.x) * sy - (a.y - de.y) * sx) / den;
    const u = ((a.x - de.x) * ry - (a.y - de.y) * rx) / den;
    if (t <= 1e-6 || u < -1e-9 || u > 1 + 1e-9) continue;
    const dist = t * Math.abs(den) / Math.hypot(sx, sy);
    livre = Math.min(livre, t * (1 - Math.min(folga, dist * 0.8) / dist));
  }
  return livre;
}

/** O primeiro obstáculo no caminho reto de `de` a `para`, ou `null` se está livre. */
export function oQueSegura(de: Hex, para: Hex, trechos: readonly TrechoFechado[]): OQueSegura | null {
  const a = hexParaPixel(de, 1), b = hexParaPixel(para, 1);
  let achado: OQueSegura | null = null, perto = 1;
  for (const trecho of trechos) {
    const t = ateAParede(a, b, [trecho]);
    if (t < perto - 1e-9) { perto = t; achado = trecho[2]; }
  }
  return achado;
}

/** O centro da célula cai exatamente em cima de uma parede. */
export function centroNaParede(h: Hex, trechos: readonly TrechoFechado[]): boolean {
  const c = hexParaPixel(h, 1);
  return trechos.some(([a, b]) => {
    const sx = b.x - a.x, sy = b.y - a.y, l2 = sx * sx + sy * sy;
    const t = l2 ? Math.max(0, Math.min(1, ((c.x - a.x) * sx + (c.y - a.y) * sy) / l2)) : 0;
    return Math.hypot(c.x - a.x - sx * t, c.y - a.y - sy * t) < 1e-4;
  });
}

export function passagemFechada(barreiras: BarreirasHex | undefined, de: Hex, para: Hex): boolean {
  return !!barreiras && barreiras.size > 0 && barreiras.has(chavePassagem(de, para));
}
