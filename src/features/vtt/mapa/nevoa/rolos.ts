/**
 * Onde ficam os rolos de cada fumaça e como eles se mexem. Os rolos são
 * repartidos pelo espaço que a fumaça ocupa de verdade, já parado nas
 * paredes. Medidas em unidades do mapa; dentro do rolo, em raios da fumaça.
 */

import { dentroDoPoligono, poligonoVisivel, type P, type Segmento } from "../../dominio/visao";
import { caixaDe } from "../../dominio/nevoa";
import { BOLHAS, MAX_ROLOS } from "./glslNevoa";

type Bolha = [x: number, y: number, raio: number, luz: number];
export interface Rolo { x: number; y: number; t: number; luz: number; bolhas: Bolha[]; vivo?: boolean; base?: boolean }

/** Sorteio com semente: a mesma fumaça sai igual para todo mundo. */
export function azar(s: number) {
  return () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s ^= s + Math.imul(s ^ (s >>> 7), 61 | s); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; };
}
const entre = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Um rolo: bolhas que se fundem, cada uma com a sua luz. */
export function rolo(r: () => number, x: number, y: number, t: number, luz: number, vivo?: boolean): Rolo {
  const grande = t > 0.36, n = grande ? 6 : t > 0.2 ? 5 : 4, a0 = r() * 6.28, es = 0.84 + r() * 0.14, an = r() * 3.14;
  const bolhas: Bolha[] = [[x, y, t * (grande ? 0.7 : 0.66), 0]];
  for (let i = 1; i < n; i++) {
    const a = a0 + (i * 6.283) / (n - 1) + (r() - 0.5) * 0.5, z = t * (grande ? 0.4 + r() * 0.18 : 0.46 + r() * 0.18), d = t - z, u = Math.cos(a) * d, v = Math.sin(a) * d * es;
    bolhas.push([x + u * Math.cos(an) - v * Math.sin(an), y + u * Math.sin(an) + v * Math.cos(an), z, 0]);
  }
  for (const c of bolhas) { const k = luz - ((c[0] - x) * 0.6 + (c[1] - y) * 0.8) / t; c[3] = k < 0.36 ? 0 : k > 0.8 ? 1 : entre(0.46 + k * 0.52, 0.5, 0.88); }
  const acesas = bolhas.filter((c) => c[3] > 0);
  if (acesas.length < 3 && Math.max(0, ...acesas.map((c) => c[3])) < 0.86) for (const c of acesas) c[3] = 0;
  return { x, y, t, luz, bolhas, vivo };
}

/** Três massas grandes, médias em volta, pequenas juntas em dois cantos. */
function massas(r: () => number): [number, number, number, boolean?][] {
  const out: [number, number, number, boolean?][] = [], g = r() * 6.28;
  for (let i = 0; i < 3; i++) { const a = g + (i * 6.283) / 3 + (r() - 0.5) * 0.5, t = 0.5 + r() * 0.08; out.push([Math.cos(a) * (0.94 - t), Math.sin(a) * (0.94 - t), t]); }
  for (let i = 0; i < 6; i++) { const a = g + 1.05 + (i * 6.283) / 6 + (r() - 0.5) * 0.35, t = 0.25 + r() * 0.1, d = 0.98 - t; out.push([Math.cos(a) * d, Math.sin(a) * d, t]); }
  for (const b of [g + r() * 6.28, g + 2.4 + r() * 2]) for (let i = 0; i < 2; i++) { const a = b + (i - 0.5) * 0.42, t = 0.13 + r() * 0.06; out.push([Math.cos(a) * (0.98 - t * 0.9), Math.sin(a) * (0.98 - t * 0.9), t, true]); }
  return out;
}

const ateLado = (p: P, { a, b }: Segmento) => {
  const vx = b.x - a.x, vy = b.y - a.y, k = entre(((p.x - a.x) * vx + (p.y - a.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
  return Math.hypot(p.x - a.x - vx * k, p.y - a.y - vy * k);
};
const cruzam = (p: P, q: P, s: Segmento) => {
  const c = (u: P, v: P, w: P) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
  return c(p, q, s.a) * c(p, q, s.b) <= 0 && c(s.a, s.b, p) * c(s.a, s.b, q) <= 0;
};
const lados = (c: readonly P[]): Segmento[] => c.map((a, i) => ({ a, b: c[(i + 1) % c.length] }));

export interface DesenhoDaFumaca {
  rolos: Rolo[];
  /** Raio e centro, no mapa. */
  R: number;
  O: P;
  K: number;
  B: number;
  /** Extremos dos rolos, em raios: x0, x1, y0, y1. */
  caixa: [number, number, number, number];
  /** Até onde cada rolo pode aparecer: a parede da frente corta. */
  corte: P[][];
}

/** `raio`: só nas formas redondas. `partes`: o que a fumaça ocupa. */
export function montarFumaca({ raio, centro, area, partes, paredes, semente }: {
  raio: number | null; centro: P; area: number; partes: readonly (readonly P[])[]; paredes: readonly Segmento[]; semente: number;
}): DesenhoDaFumaca {
  const redonda = raio !== null, R = raio ?? Math.sqrt(area / Math.PI) * 1.1, O = centro, r = azar([2, 12, 31, 23, 9, 5, 16, 44][semente % 8]);
  const naForma = (p: P) => partes.some((c) => dentroDoPoligono(p, c)), noMapa = (x: number, y: number): P => ({ x: O.x + x * R, y: O.y + y * R });
  const cortada = !redonda || partes.some((c) => c.some((p) => Math.hypot(p.x - O.x, p.y - O.y) < R * 0.97));
  // Emenda entre dois pedaços da mesma forma não é borda.
  const borda = partes.flatMap((c) => lados(c).filter((s) => { const m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }; return !partes.some((o) => o !== c && dentroDoPoligono(m, o)); }));
  const cx = caixaDe(partes), perto = paredes.filter((s) => Math.max(s.a.x, s.b.x) > cx.minX - R && Math.min(s.a.x, s.b.x) < cx.maxX + R && Math.max(s.a.y, s.b.y) > cx.minY - R && Math.min(s.a.y, s.b.y) < cx.maxY + R);
  let P0: [number, number, number, boolean?][] = redonda ? massas(r).map(([x, y, t, v]) => [x * 1.06, y * 1.06, t * 1.06, v]) : [];
  if (cortada) P0 = P0.filter(([x, y]) => naForma(noMapa(x, y)));

  // Preenche o que sobrou, sempre pelo maior rolo que cabe.
  const celulas: { x: number; y: number; d: number; livre: boolean }[] = [];
  const x0 = (cx.minX - O.x) / R, x1 = (cx.maxX - O.x) / R, y0 = (cx.minY - O.y) / R, y1 = (cx.maxY - O.y) / R, passo = Math.max(0.085, Math.sqrt(((x1 - x0) * (y1 - y0)) / 20000));
  for (let x = x0 + 0.04; x < x1; x += passo) for (let y = y0 + 0.04; y < y1; y += passo) {
    const p = noMapa(x, y);
    if (naForma(p)) celulas.push({ x, y, d: Math.min(...borda.map((s) => ateLado(p, s))) / R, livre: true });
  }
  const cobrir = ([x, y, t]: readonly [number, number, number, boolean?]) => {
    const w = noMapa(x, y), frente = perto.filter((s) => ateLado(w, s) < t * R);
    for (const c of celulas) if (c.livre && Math.hypot(c.x - x, c.y - y) < t * 0.82 && !frente.some((s) => cruzam(w, noMapa(c.x, c.y), s))) c.livre = false;
  };
  P0.forEach(cobrir);
  while (P0.length < (redonda ? 26 : MAX_ROLOS - 1)) {
    const teto = P0.length < 3 ? 0.52 : P0.length < 12 ? 0.34 : 0.24, livres = celulas.filter((c) => c.livre);
    if (livres.length <= celulas.length * 0.02) break;
    let melhor: [number, number, number] | null = null, ganho = 1;
    for (const c of celulas) {
      const t = Math.min(teto, c.d * 1.02 + 0.12);
      let g = 0;
      for (const q of livres) if (Math.hypot(c.x - q.x, c.y - q.y) < t * 0.82) g++;
      g *= 0.8 + 0.2 * Math.abs(Math.sin(c.x * 91 + c.y * 57 + semente));
      if (g > ganho) { ganho = g; melhor = [c.x, c.y, t]; }
    }
    if (!melhor) break;
    P0.push(melhor);
    cobrir(melhor);
  }

  const fundo = Math.max(0.2, ...partes.flat().map((p) => Math.abs((p.x - O.x) * 0.6 + (p.y - O.y) * 0.8) / R)), K = redonda ? 1 : 1 / fundo;
  const luz = (x: number, y: number) => entre(0.62 - (x * 0.6 + y * 0.8) * K * 0.7 + (r() - 0.5) * 0.1, 0, 1);
  P0.sort((p, q) => p[1] + p[2] * 0.55 - (q[1] + q[2] * 0.55));
  const chao = Math.min(0.72, ...perto.map((s) => ateLado(O, s) / R - 0.04));
  const rolos: Rolo[] = [
    ...(redonda && chao > 0.1 ? [{ x: 0, y: 0, t: chao + 0.08, luz: 0, bolhas: [[0, 0, chao, 0]] as Bolha[], base: true }] : []),
    ...P0.map(([x, y, t, v]) => rolo(r, x, y, t, luz(x, y), v)),
  ];
  const corte = rolos.map((l) => {
    const w = noMapa(l.x, l.y), q = l.t * R * 1.28 + 12, roda = Array.from({ length: 20 }, (_, i) => ({ x: w.x + Math.cos((i * Math.PI) / 10) * q, y: w.y + Math.sin((i * Math.PI) / 10) * q }));
    const frente = perto.filter((s) => ateLado(w, s) < q);
    return frente.length ? poligonoVisivel(w, [...frente, ...lados(roda)], caixaDe([roda], 1)) : roda;
  }).filter((c) => c.length > 2);
  return {
    rolos, R, O, K, B: redonda ? 1 : 0.5, corte,
    caixa: [Math.min(...rolos.map((l) => l.x - l.t)), Math.max(...rolos.map((l) => l.x + l.t)), Math.min(...rolos.map((l) => l.y - l.t)), Math.max(...rolos.map((l) => l.y + l.t))],
  };
}

const bolhas = new Float32Array(MAX_ROLOS * BOLHAS * 4), corpos = new Float32Array(MAX_ROLOS * 4);
/** O movimento: massas balançam, médias incham, pequenas nascem e somem na borda. Devolve sempre os mesmos vetores. */
export function mexer(rolos: readonly Rolo[], t: number, id: number) {
  bolhas.fill(0);
  corpos.fill(0);
  rolos.forEach((l, i) => {
    const f = i * 2.399 + id * 1.7, grande = l.t > 0.36, D = Math.hypot(l.x, l.y) || 1, ux = l.x / D, uy = l.y / D;
    let k = 1, dx = 0, dy = 0, ro = 0;
    if (l.vivo) { const u = (((t / 15 + f / 6.283) % 1) + 1) % 1; k = Math.sin(Math.PI * u) ** 0.7; dx = ux * (u - 1) * 0.22; dy = uy * (u - 1) * 0.22; ro = u * 0.9; }
    else if (!l.base) { const am = grande ? 0.03 : 0.042, s = Math.sin(t * 0.44 + f); k = 1 + (grande ? 0.035 : 0.075) * s; dx = am * Math.sin(t * 0.33 + f * 1.3) + ux * am * 0.5 * s; dy = am * 0.8 * Math.sin(t * 0.27 + f * 1.9) + uy * am * 0.5 * s; ro = (grande ? 0.16 : 0.26) * Math.sin(t * 0.23 + f * 1.1); }
    const co = Math.cos(ro), se = Math.sin(ro);
    corpos.set([l.x + dx, l.y + dy, l.luz, l.t * Math.max(k, 0.01)], i * 4);
    l.bolhas.forEach((c, j) => {
      const x = (c[0] - l.x) * k, y = (c[1] - l.y) * k, z = c[2] * k * (l.base ? 1 : 1 + 0.05 * Math.sin(t * 0.57 + f + j * 1.9));
      bolhas.set([l.x + dx + x * co - y * se, l.y + dy + x * se + y * co, z < 0.012 ? 0 : z, c[3]], (i * BOLHAS + j) * 4);
    });
  });
  return { bolhas, corpos };
}

export interface BancoDeRolos { x: number; y: number; R: number; fundo: boolean; id: number; rolos: Rolo[]; caixa: [number, number, number, number] }
/** O desenho dos bancos se repete no mapa a cada tanto. */
export const BANCOS_A_CADA = [1440, 940] as const;
/** Cada banco: três massas numa fila torta, poucas médias e pequenas juntas nas pontas. */
export function montarBancos(): BancoDeRolos[] {
  const r = azar(29), out: BancoDeRolos[] = [];
  for (let i = 0; i < 16; i++) {
    const x = i % 4, y = (i / 4) | 0, fundo = (x + y) % 2 === 1, R = (fundo ? 215 : 240) + r() * 60, an = -0.45 + r() * 0.8, co = Math.cos(an), se = Math.sin(an), cu = (r() - 0.5) * 0.5;
    const pts: [number, number, number, boolean][] = [], por = (u: number, v: number, t: number, w = false) => pts.push([u * co - v * se, u * se + v * co, t, w]);
    const g = r() < 0.5 ? 1 : -1;
    for (const [u, t] of [[-0.74, 0.44], [0.04, 0.58], [0.78, 0.4]]) por(u * g + (r() - 0.5) * 0.14, cu * (u * u - 0.3) + (r() - 0.5) * 0.2, t + r() * 0.06);
    for (const [u, la] of [[-0.42, 1], [0.44, 1], [-1.02, -1], [0.4, -1], [1.1, 1]]) { const t = 0.24 + r() * 0.1; por(u * g + (r() - 0.5) * 0.18, cu * (u * u - 0.3) + la * (0.36 + r() * 0.14) * (1 - 0.3 * Math.abs(u)), t); }
    const la = r() < 0.5 ? 1 : -1;
    for (let k = 0; k < 3; k++) por(la * (1.2 + k * 0.15 + r() * 0.05), cu * 1.1 + (k % 2 ? 0.16 : -0.1) + (r() - 0.5) * 0.08, 0.19 - k * 0.045, k > 0);
    pts.sort((p, q) => p[1] + p[2] * 0.55 - (q[1] + q[2] * 0.55));
    const luz = (a: number, b: number) => entre(0.62 - (a * 0.5 + b * 0.9) * 0.72 + (r() - 0.5) * 0.1, 0, 1);
    const bx = 40 + (x + 0.5 + (y % 2 ? 0.24 : -0.24) + (r() - 0.5) * 0.26) * 360, by = -20 + (y + 0.5 + (r() - 0.5) * 0.34) * 235;
    r(); // Sorteio sem uso: sem ele, os bancos seguintes mudariam de lugar.
    const rolos = pts.map(([a, b, t, w]) => rolo(r, a, b, t, luz(a, b), w)), m = (k: "x" | "y", s: number) => rolos.map((l) => l[k] + s * (l.t * 1.1 + 0.13));
    out.push({ x: bx, y: by, R, fundo, id: i + 1, rolos, caixa: [Math.min(...m("x", -1)), Math.min(...m("y", -1)), Math.max(...m("x", 1)), Math.max(...m("y", 1))] });
  }
  return out.sort((a, b) => Number(b.fundo) - Number(a.fundo) || a.y - b.y);
}
