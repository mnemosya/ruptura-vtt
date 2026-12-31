/**
 * Visão — geometria pura, sem DOM.
 *
 * Com a visão ligada na cena, paredes escondem o que está atrás delas.
 * Grade e janela deixam a vista passar; porta só quando aberta. A conta
 * é a varredura angular clássica: um raio para cada ponta de parede (e
 * um pouco para cada lado dela), cortado na parede mais próxima; os
 * pontos, em ordem de ângulo, formam o polígono do que se vê.
 *
 * Também mora aqui o "Conferir" do Montar: as FRESTAS (pontas que quase
 * encostam, por onde a vista vazaria) e o jeito de uni-las.
 *
 * Mesmo plano das paredes: mundo com raio 1, 1 m = √3 unidades.
 */

import { hexParaPixel, pixelParaHex, type Hex } from "@/lib/vtt/hex";
import type { PontoAxial } from "./escalaMapa";
import {
  type AberturaParede, type ParedeCena, intervaloAbertura, pedacosFechados, pontasAbertura,
} from "./paredes";

const RAIZ3 = Math.sqrt(3);
export type P = { x: number; y: number };
/**
 * Um trecho que tapa a vista. Com `bloco`, é a borda de um objeto: a vista só
 * para ao SAIR dele, então o próprio objeto aparece inteiro, e quem está
 * dentro enxerga para fora. Os lados vão em sentido horário na tela.
 */
export type Segmento = { a: P; b: P; bloco?: readonly (readonly P[])[] };

export const paraMundo = (p: PontoAxial): P => hexParaPixel(p as Hex, 1);
export const paraAxial = (p: P): PontoAxial => ({ q: (RAIZ3 / 3) * p.x - p.y / 3, r: (2 / 3) * p.y });

/** A abertura deixa a VISTA passar? Janela sempre; porta só aberta. */
export function aberturaDeixaVer(ab: Pick<AberturaParede, "tipo" | "estado">): boolean {
  return ab.tipo === "janela" || (ab.tipo === "porta" && ab.estado === "aberta");
}

/** A abertura deixa passar FUMAÇA? Só porta aberta: o vidro segura. */
export const aberturaDeixaFumaca = (ab: Pick<AberturaParede, "tipo" | "estado">): boolean => ab.tipo === "porta" && ab.estado === "aberta";

/** Os pedaços de parede que tapam a vista, já sem janelas e portas abertas. Grade não tapa. */
export function segmentosQueTapam(
  paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[] = [], livre: typeof aberturaDeixaVer = aberturaDeixaVer,
): Segmento[] {
  const vaos = new Map<string, Array<[number, number]>>();
  const porId = new Map(paredes.map((w) => [w.id, w]));
  for (const ab of aberturas) {
    const w = porId.get(ab.paredeId);
    if (!w || !livre(ab)) continue;
    const iv = intervaloAbertura(w, ab);
    if (!iv) continue;
    const k = `${w.id}:${ab.segmento}`;
    vaos.set(k, [...(vaos.get(k) ?? []), iv]);
  }
  const out: Segmento[] = [];
  for (const w of paredes) {
    if (w.tipo === "grade") continue;
    const pts = w.pontos.map(paraMundo);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 1e-9) continue;
      for (const [t0, t1] of pedacosFechados(vaos.get(`${w.id}:${i - 1}`) ?? [])) {
        if (t1 - t0 < 1e-6) continue;
        out.push({
          a: { x: p0.x + (p1.x - p0.x) * t0, y: p0.y + (p1.y - p0.y) * t0 },
          b: { x: p0.x + (p1.x - p0.x) * t1, y: p0.y + (p1.y - p0.y) * t1 },
        });
      }
    }
  }
  return out;
}

/** Distância ao longo do raio (origem + t·dir) até o segmento, ou null. */
function raioNoSegmento(o: P, dx: number, dy: number, s: Segmento): number | null {
  const ex = s.b.x - s.a.x, ey = s.b.y - s.a.y;
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-12 || (s.bloco && den < 0)) return null;
  const fx = s.a.x - o.x, fy = s.a.y - o.y;
  const t = (fx * ey - fy * ex) / den;
  const u = (fx * dy - fy * dx) / den;
  if (t < 0 || u < -1e-9 || u > 1 + 1e-9) return null;
  return t;
}

/** Quem está dentro de um objeto não é tapado por ele. */
const semOsEmVolta = (o: P, segmentos: readonly Segmento[]): readonly Segmento[] => {
  let fora: Set<unknown> | null = null;
  for (const { bloco } of segmentos) if (bloco && !fora?.has(bloco) && bloco.some((c) => dentroDoPoligono(o, c))) (fora ??= new Set()).add(bloco);
  return fora ? segmentos.filter((s) => !fora.has(s.bloco)) : segmentos;
};

export type Caixa = { minX: number; minY: number; maxX: number; maxY: number };

/**
 * Polígono do que se vê de `origem`, preso à `caixa` (a borda da cena).
 * Pontos em ordem de ângulo; vazio se a origem cai fora da caixa. `teto`
 * limita a distância em cada direção (névoa).
 */
export function poligonoVisivel(origem: P, segmentos: readonly Segmento[], caixa: Caixa, teto?: (dx: number, dy: number) => number): P[] {
  const { minX, minY, maxX, maxY } = caixa;
  if (origem.x <= minX || origem.x >= maxX || origem.y <= minY || origem.y >= maxY) return [];
  const borda: Segmento[] = [
    { a: { x: minX, y: minY }, b: { x: maxX, y: minY } },
    { a: { x: maxX, y: minY }, b: { x: maxX, y: maxY } },
    { a: { x: maxX, y: maxY }, b: { x: minX, y: maxY } },
    { a: { x: minX, y: maxY }, b: { x: minX, y: minY } },
  ];
  // Só o que está dentro da caixa conta; um segmento que cruza a borda continua valendo.
  const todos = [...semOsEmVolta(origem, segmentos), ...borda];
  const angulos: number[] = [];
  if (teto) for (let i = 0; i < 220; i++) angulos.push(-Math.PI + ((i + 0.37) * Math.PI) / 110);
  const EPS = 1e-5;
  for (const s of todos) {
    for (const p of [s.a, s.b]) {
      const ang = Math.atan2(p.y - origem.y, p.x - origem.x);
      angulos.push(ang - EPS, ang, ang + EPS);
    }
  }
  angulos.sort((x, y) => x - y);
  const out: Array<P & { ang: number }> = [];
  let ultimo = Number.NaN;
  for (const ang of angulos) {
    if (Math.abs(ang - ultimo) < 1e-9) continue;
    ultimo = ang;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let melhor = Number.POSITIVE_INFINITY;
    for (const s of todos) {
      const t = raioNoSegmento(origem, dx, dy, s);
      if (t !== null && t < melhor) melhor = t;
    }
    if (!Number.isFinite(melhor)) continue;
    if (teto) melhor = Math.min(melhor, teto(dx, dy));
    out.push({ x: origem.x + dx * melhor, y: origem.y + dy * melhor, ang });
  }
  return out.map(({ x, y }) => ({ x, y }));
}

/** O ponto `alvo` é visto de `origem`? (Nenhum segmento corta a reta entre os dois.) */
export function seVe(origem: P, alvo: P, segmentos: readonly Segmento[]): boolean {
  const dx = alvo.x - origem.x, dy = alvo.y - origem.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) return true;
  for (const s of semOsEmVolta(origem, segmentos)) {
    const t = raioNoSegmento(origem, dx / d, dy / d, s);
    if (t !== null && t < d - 1e-6) return false;
  }
  return true;
}

/** Onde a reta até o alvo bate primeiro; `null` se nada tapa. */
export function ondeAVistaPara(origem: P, alvo: P, segmentos: readonly Segmento[]): { ponto: P; segmento: Segmento } | null {
  const dx = alvo.x - origem.x, dy = alvo.y - origem.y, d = Math.hypot(dx, dy);
  if (d < 1e-9) return null;
  let perto = d - 1e-6, segmento: Segmento | null = null;
  for (const s of semOsEmVolta(origem, segmentos)) {
    const t = raioNoSegmento(origem, dx / d, dy / d, s);
    if (t !== null && t < perto) { perto = t; segmento = s; }
  }
  return segmento && { ponto: { x: origem.x + (dx / d) * perto, y: origem.y + (dy / d) * perto }, segmento };
}

// ── Frestas ─────────────────────────────────────────────────────────

/** Abaixo disso a vista vaza; acima já é um vão que alguém quis deixar. */
export const FRESTA_MAX_M = 0.5;
/** Pontas mais perto que isso já estão juntas. */
const JUNTAS_M = 0.01;

export type AlvoFresta =
  | { tipo: "ponta"; paredeId: string; indice: number }
  | { tipo: "meio"; paredeId: string; segmento: number };

export interface Fresta {
  /** Chave estável enquanto as paredes não mudam. */
  id: string;
  paredeId: string;
  /** Índice da ponta solta (0 ou o último). */
  indice: number;
  /** Ponta solta e o ponto onde ela deveria encostar, em axial. */
  de: PontoAxial;
  para: PontoAxial;
  alvo: AlvoFresta;
  distanciaM: number;
}

function projetar(p: P, a: P, b: P): { ponto: P; t: number } {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return { ponto: { x: a.x + dx * t, y: a.y + dy * t }, t };
}

const fechada = (w: ParedeCena): boolean => {
  const a = w.pontos[0], b = w.pontos[w.pontos.length - 1];
  return w.pontos.length > 2 && !!a && !!b && Math.hypot(paraMundo(a).x - paraMundo(b).x, paraMundo(a).y - paraMundo(b).y) / RAIZ3 < JUNTAS_M;
};

/**
 * Pontas soltas que quase encostam numa ponta ou no meio de outra parede
 * (ou da mesma, do outro lado). Cada par de pontas aparece uma vez só.
 * Grade conta: uma grade que não fecha também deixa passar.
 */
export function acharFrestas(paredes: readonly ParedeCena[], maxM = FRESTA_MAX_M): Fresta[] {
  const out: Fresta[] = [];
  const pares = new Set<string>();
  const pontas: Array<{ w: ParedeCena; i: number; p: P }> = [];
  for (const w of paredes) {
    if (w.pontos.length < 2 || fechada(w)) continue;
    pontas.push({ w, i: 0, p: paraMundo(w.pontos[0]) });
    pontas.push({ w, i: w.pontos.length - 1, p: paraMundo(w.pontos[w.pontos.length - 1]) });
  }
  for (const solta of pontas) {
    let melhor: { d: number; para: P; alvo: AlvoFresta } | null = null;
    // Já encostada em alguma coisa? Então não é fresta.
    let encostada = false;
    for (const outra of pontas) {
      if (outra === solta) continue;
      const d = Math.hypot(outra.p.x - solta.p.x, outra.p.y - solta.p.y) / RAIZ3;
      if (d < JUNTAS_M) { encostada = true; break; }
      if (d <= maxM && (!melhor || d < melhor.d)) melhor = { d, para: outra.p, alvo: { tipo: "ponta", paredeId: outra.w.id, indice: outra.i } };
    }
    if (encostada) continue;
    for (const w of paredes) {
      const pts = w.pontos.map(paraMundo);
      for (let s = 1; s < pts.length; s++) {
        // O trecho que nasce desta ponta não conta.
        if (w.id === solta.w.id && (s - 1 === solta.i || s === solta.i)) continue;
        const { ponto, t } = projetar(solta.p, pts[s - 1], pts[s]);
        // Bater numa ponta do trecho já foi visto acima.
        if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        const d = Math.hypot(ponto.x - solta.p.x, ponto.y - solta.p.y) / RAIZ3;
        if (d < JUNTAS_M) { encostada = true; break; }
        if (d <= maxM && (!melhor || d < melhor.d)) melhor = { d, para: ponto, alvo: { tipo: "meio", paredeId: w.id, segmento: s - 1 } };
      }
      if (encostada) break;
    }
    if (encostada || !melhor) continue;
    if (melhor.alvo.tipo === "ponta") {
      const k = [`${solta.w.id}:${solta.i}`, `${melhor.alvo.paredeId}:${melhor.alvo.indice}`].sort().join("|");
      if (pares.has(k)) continue;
      pares.add(k);
    }
    out.push({
      id: `${solta.w.id}:${solta.i}`,
      paredeId: solta.w.id, indice: solta.i,
      de: paraAxial(solta.p), para: paraAxial(melhor.para),
      alvo: melhor.alvo, distanciaM: melhor.d,
    });
  }
  return out;
}

/** Os pontos novos da parede depois de unir a fresta: a ponta solta vai até o alvo. */
export function unirFresta(parede: ParedeCena, fresta: Fresta): PontoAxial[] {
  const pontos = parede.pontos.slice();
  pontos[fresta.indice] = { ...fresta.para };
  return pontos;
}


// ── Visão dos tokens ────────────────────────────────────────────────

/** Ponto dentro do polígono (par-ímpar). */
export function dentroDoPoligono(q: P, pts: readonly P[]): boolean {
  let c = false;
  for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
    const pa = pts[a], pb = pts[b];
    if ((pa.y > q.y) !== (pb.y > q.y) && q.x < ((pb.x - pa.x) * (q.y - pa.y)) / (pb.y - pa.y) + pa.x) c = !c;
  }
  return c;
}

/**
 * Quais alvos alguma das fontes enxerga. As próprias fontes sempre se
 * veem. Sem fonte, ninguém vê nada.
 */
export function alvosVistos<T extends { id: string; centro: P }>(fontes: readonly T[], alvos: readonly T[], segmentos: readonly Segmento[]): Set<string> {
  const vistos = new Set(fontes.map((f) => f.id));
  for (const alvo of alvos) {
    if (vistos.has(alvo.id)) continue;
    if (fontes.some((f) => seVe(f.centro, alvo.centro, segmentos))) vistos.add(alvo.id);
  }
  return vistos;
}

// ── Área explorada ──────────────────────────────────────────────────

/** As células da grade da cena, na mesma ordem do mapa. */
export function celulasDaCena(largura: number, altura: number): Hex[] {
  const out: Hex[] = [];
  for (let r = 0; r < altura; r++) for (let q = 0; q < largura; q++) out.push({ q: q - Math.floor(r / 2), r });
  return out;
}

/** A borda da cena no mundo de raio 1: a mesma folga de duas unidades que o mapa usa. */
export function caixaDasCelulas(celulas: readonly Hex[]): Caixa {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of celulas) {
    const p = hexParaPixel(c, 1);
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  return { minX: minX - 2, minY: minY - 2, maxX: maxX + 2, maxY: maxY + 2 };
}

/** Células cujo centro alguma fonte enxerga, como "q,r". */
export function celulasVistas(
  fontes: readonly P[], celulas: readonly Hex[], segmentos: readonly Segmento[], caixa: Caixa,
  teto?: (fonte: P, dx: number, dy: number) => number,
): string[] {
  const vistas = new Set<string>();
  for (const f of fontes) {
    const poli = poligonoVisivel(f, segmentos, caixa, teto && ((dx, dy) => teto(f, dx, dy)));
    if (poli.length < 3) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poli) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    for (const c of celulas) {
      const k = `${c.q},${c.r}`;
      if (vistas.has(k)) continue;
      const p = hexParaPixel(c, 1);
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      if (dentroDoPoligono(p, poli)) vistas.add(k);
    }
  }
  return [...vistas];
}

// ── Portas no jogo ──────────────────────────────────────────────────

export type PortaNoMapa = {
  abertura: AberturaParede;
  /** Meio da porta, em axial. */
  centro: PontoAxial;
  /** Um ponto de cada lado da porta, no mundo de raio 1 — para saber se alguém a vê. */
  lados: [P, P];
};

/** Portas com o meio já calculado. Janela não tem ícone: não abre. */
export function portasNoMapa(paredes: readonly ParedeCena[], aberturas: readonly AberturaParede[]): PortaNoMapa[] {
  const porId = new Map(paredes.map((w) => [w.id, w]));
  const out: PortaNoMapa[] = [];
  for (const ab of aberturas) {
    if (ab.tipo !== "porta") continue;
    const w = porId.get(ab.paredeId);
    const pontas = w && pontasAbertura(w, ab);
    if (!pontas) continue;
    const a = paraMundo(pontas[0]), b = paraMundo(pontas[1]);
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / l * 0.35, ny = (b.x - a.x) / l * 0.35;
    out.push({ abertura: ab, centro: paraAxial(c), lados: [{ x: c.x + nx, y: c.y + ny }, { x: c.x - nx, y: c.y - ny }] });
  }
  return out;
}

/** Metros do centro do token ao meio da porta. O mesmo limite e a mesma conta de `vtt_usar_porta`. Vale também para o interruptor. */
export const ALCANCE_PORTA_M = 2.5;
export function portaAoAlcance(porta: Pick<PortaNoMapa, "centro">, lugares: readonly PontoAxial[]): boolean {
  const p = paraMundo(porta.centro);
  return lugares.some((l) => { const c = paraMundo(l); return Math.hypot(c.x - p.x, c.y - p.y) / Math.sqrt(3) <= ALCANCE_PORTA_M; });
}

/** Portas que alguma fonte vê agora ou que o grupo já explorou. */
export function portasVistas<T extends { lados: readonly P[] }>(
  fontes: readonly P[], portas: readonly T[], segmentos: readonly Segmento[], explorado?: ReadonlySet<string>,
  alcanca: (fonte: P, alvo: P) => boolean = () => true,
): T[] {
  return portas.filter((p) => p.lados.some((lado) => {
    if (explorado?.size) {
      const h = pixelParaHex(lado.x, lado.y, 1);
      if (explorado.has(`${h.q},${h.r}`)) return true;
    }
    return fontes.some((f) => seVe(f, lado, segmentos) && alcanca(f, lado));
  }));
}
