/**
 * As luzes que todo ataque divide: risco, clarão, faíscas, pancada, escudo,
 * fumaça e rachadura. Valores das pranchetas, feitas a 64 px por metro: as
 * larguras fixas acompanham o zoom a partir daí.
 */

import type { PM } from "../area";
import { acaso, lim, type LinhaMontada, sai, sv } from "./motor";

export type Tela = CanvasRenderingContext2D;
export type Pt = [number, number];
export interface Vista {
  /** Pixels por metro. */ k: number;
  /** Do mapa, em metros, para a tela. */ P: (p: PM) => Pt;
  /** Pontos da tela por pixel do desenho. */ dpr: number;
  /** Onde o alvo está desenhado agora, para o que ficou cravado nele ir junto; `null` se ele saiu do mapa. */ corpo?: (l: LinhaMontada) => PM | null;
}
export type Faisca = readonly [angulo: number, alcance: number, largura: number];
export interface Tamanhos { rt: number; k: number; /** Larguras fixas. */ w: number; /** Desfoque da sombra, que não segue a escala da tela. */ b: number }
/** Uma linha do ataque na tela: o alvo parado, onde ele está agora e quanto a cobertura cedeu. */
export interface NaTela { l: LinhaMontada; B: Pt; Bm: Pt; raio: number; dcv: Pt }

export const T2 = Math.PI * 2;
export const QUE = "255,244,214", AMB = "255,180,92", VER = "255,107,125", AZU = "92,200,255", ROS = "255,226,231", GEL = "226,246,255", BRA = "255,255,255", CIN = "176,190,200", SAN = "225,60,80";
const LASCA = "226,178,120";
/** Corrido até o fim, o tiro ainda deixa um risco no ar. */
export const INTEIRO = 1e5;

/** A partir de `p`, `a` na direção `u` e `b` para a direita dela. */
export const dali = (p: Pt, u: Pt, a: number, b = 0): Pt => [p[0] + u[0] * a - u[1] * b, p[1] + u[1] * a + u[0] * b];
export const soma = (p: Pt, d: Pt): Pt => [p[0] + d[0], p[1] + d[1]];
export const meio = (a: Pt, b: Pt, x: number): Pt => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x];
export const virado = (an: number): Pt => [Math.cos(an), Math.sin(an)];
export const linha = (g: Tela, a: Pt, b: Pt) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
/** O ponto a `x` (0 a 1) do caminho, para onde ele vai ali e desde que `x` vai reto. */
export function noCaminho(ps: readonly Pt[], x: number): { p: Pt; u: Pt; reto: number } {
  const ms = ps.slice(1).map((p, i) => Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1])), L = ms.reduce((a, b) => a + b, 0);
  let d = lim(x, 0, 1) * L, i = 0;
  while (i < ms.length - 1 && d > ms[i]) d -= ms[i++];
  const u: Pt = ms[i] ? [(ps[i + 1][0] - ps[i][0]) / ms[i], (ps[i + 1][1] - ps[i][1]) / ms[i]] : [1, 0];
  return { p: dali(ps[i], u, d), u, reto: L ? ms.slice(0, i).reduce((a, b) => a + b, 0) / L : 0 };
}

/** Um risco de luz ao longo do caminho: a cabeça está em `x` (0 a 1) e a cauda some atrás dela. */
export function risco(g: Tela, ps: readonly Pt[], x: number, comp: number, larg: number, op: number) {
  const medidas = ps.slice(1).map((p, i) => Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1])), L = medidas.reduce((a, b) => a + b, 0), xh = lim(x, 0, 1), xt = lim(x - comp / L, 0, 1);
  if (L < 1 || op <= 0.01 || xh <= xt) return;
  /** Os trechos do caminho entre a cauda e a cabeça, e quanto do risco já passou em cada ponta. */
  const trechos: { c: Pt; h: Pt; de: number; ate: number }[] = [];
  let antes = 0;
  medidas.forEach((m, i) => {
    const a = antes / L, b = (antes + m) / L, p = ps[i], q = ps[i + 1], ini = Math.max(xt, a), fim = Math.min(xh, b);
    antes += m;
    if (fim <= ini) return;
    const em = (v: number): Pt => meio(p, q, (v - a) / (b - a));
    trechos.push({ c: em(ini), h: em(fim), de: (ini - xt) / (xh - xt), ate: (fim - xt) / (xh - xt) });
  });
  const cor = (f: number) => {
    if (f <= 0.55) return `rgba(${AMB},${0.85 * op * (f / 0.55)})`;
    const v = (f - 0.55) / 0.45, [a, b] = [AMB, QUE].map((c) => c.split(",").map(Number));
    return `rgba(${a.map((n, i) => n + (b[i] - n) * v).join(",")},${(0.85 + 0.15 * v) * op})`;
  };
  const so = trechos.length === 1 && trechos[0].de < 1e-9 && trechos[0].ate > 1 - 1e-9, tons = trechos.map(({ c, h, de, ate }) => {
    const halo = g.createLinearGradient(c[0], c[1], h[0], h[1]), fio = g.createLinearGradient(c[0], c[1], h[0], h[1]);
    halo.addColorStop(0, `rgba(${AMB},${so ? 0 : 0.3 * op * de})`); halo.addColorStop(1, `rgba(${AMB},${0.3 * op * (so ? 1 : ate)})`);
    fio.addColorStop(0, so ? `rgba(${AMB},0)` : cor(de));
    if (de < 0.55 && ate > 0.55) fio.addColorStop(so ? 0.55 : (0.55 - de) / (ate - de), `rgba(${AMB},${0.85 * op})`);
    fio.addColorStop(1, so ? `rgba(${QUE},${op})` : cor(ate));
    return { halo, fio };
  });
  // Na quina os trechos se encostam sem ponta redonda, para a luz não dobrar ali.
  const passar = (tom: "halo" | "fio", largura: number) => trechos.forEach(({ c, h }, i) => {
    g.lineCap = so || i === trechos.length - 1 ? "round" : "butt";
    g.strokeStyle = tons[i][tom]; g.lineWidth = largura; linha(g, c, h);
  });
  passar("halo", larg * 3.4);
  passar("fio", larg);
}

/** O mesmo risco ao longo de uma curva. */
export function rastro(g: Tela, pts: readonly Pt[], x: number, comp: number, larg: number, op: number) {
  const L = pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0), h = lim(x, 0, 1) * L, c = Math.max(0, h - comp), N = 16;
  if (op <= 0.01 || h <= c) return;
  for (let j = 0; j < N; j++) {
    const a = (j + 1) / N, p = noCaminho(pts, (c + (h - c) * j / N) / L).p, q = noCaminho(pts, (c + (h - c) * a) / L).p;
    g.lineCap = j === N - 1 ? "round" : "butt";
    g.strokeStyle = `rgba(${AMB},${0.3 * op * a})`; g.lineWidth = larg * 3.4; linha(g, p, q);
    g.strokeStyle = j > N - 4 ? `rgba(${QUE},${op})` : `rgba(${AMB},${0.85 * op * a})`; g.lineWidth = larg; linha(g, p, q);
  }
}
/** `N` trechos da curva que sai de `a`, puxada por `b` e `c`, e chega em `d`. */
export const curva = (a: Pt, b: Pt, c: Pt, d: Pt, N: number): Pt[] => Array.from({ length: N + 1 }, (_, i) => {
  const t = i / N, q = 1 - t, em = (e: 0 | 1) => q * q * q * a[e] + 3 * q * q * t * b[e] + 3 * q * t * t * c[e] + t * t * t * d[e];
  return [em(0), em(1)];
});
export function fio(g: Tela, pts: readonly Pt[], cor: string, a: number, larg: number) {
  if (a <= 0) return;
  g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = `rgba(${cor},${a})`; g.lineWidth = larg;
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
}

/** O clarão na boca da arma: uma língua para a frente e duas de lado. */
export function boca(g: Tela, p: Pt, fi: number, { rt, w: esc }: Tamanhos, s: number) {
  const a = 1 - s / 0.085;
  if (s < 0 || a <= 0) return;
  const e = sai(s / 0.04), r = rt * (0.3 + 0.28 * e), h = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
  h.addColorStop(0, `rgba(${QUE},${a})`); h.addColorStop(0.4, `rgba(${AMB},${0.6 * a})`); h.addColorStop(1, `rgba(${AMB},0)`);
  g.fillStyle = h; g.beginPath(); g.arc(p[0], p[1], r, 0, T2); g.fill();
  g.lineCap = "round"; g.strokeStyle = `rgba(${QUE},${a})`;
  for (const [an, l, w] of [[0, 0.9, 2.2], [1.2, 0.4, 1.5], [-1.2, 0.4, 1.5]]) {
    const d = virado(fi + an);
    g.lineWidth = w * esc; linha(g, dali(p, d, rt * 0.06), dali(p, d, rt * l * (0.45 + 0.55 * e)));
  }
}

export function faiscas(g: Tela, p: Pt, dir: number, { rt, w: esc }: Tamanhos, sh: number, cor: string, lista: readonly Faisca[], dur: number) {
  if (sh < 0 || sh > dur) return;
  const e = sai(sh / (dur * 0.62)), a = 1 - sh / dur;
  g.lineCap = "round";
  for (const [an, l, w] of lista) {
    const d = virado(dir + an), r1 = rt * l * e, [x0, y0] = dali(p, d, r1 * 0.45 + rt * 0.05), [x1, y1] = dali(p, d, r1), c = g.createLinearGradient(x0, y0, x1, y1);
    c.addColorStop(0, `rgba(${cor},${0.25 * a})`); c.addColorStop(1, `rgba(${BRA},${a})`);
    g.strokeStyle = c; g.lineWidth = w * esc; linha(g, [x0, y0], [x1, y1]);
  }
}

/** Uma luz redonda que some do centro para fora. */
export function clarao(g: Tela, p: Pt, r: number, tons: readonly (readonly [number, string])[]) {
  const q = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
  for (const [em, cor] of tons) q.addColorStop(em, cor);
  g.fillStyle = q; g.beginPath(); g.arc(p[0], p[1], r, 0, T2); g.fill();
}
export const anelDe = (g: Tela, p: Pt, r: number, cor: string, a: number, larg: number) => {
  if (a <= 0) return;
  g.strokeStyle = `rgba(${cor},${a})`; g.lineWidth = larg; g.beginPath(); g.arc(p[0], p[1], Math.max(0, r), 0, T2); g.stroke();
};
/** Bolas de fumaça que abrem, derivam e somem depois de `fica` segundos. */
export function nuvem(g: Tela, p: Pt, R: number, z: number, fica: number, cor: string, n: number, sem: number, op: number) {
  const a = Math.min(1, z / 0.12) * (1 - sv((z - fica) / 0.5)), e = sai(z / 0.35);
  if (z < 0 || a <= 0) return;
  for (let i = 0; i < n; i++) {
    const an = acaso(i, sem) * T2 + z * 0.15, c = dali(p, virado(an), R * 0.82 * Math.sqrt(acaso(i, sem + 1)) * e);
    clarao(g, c, Math.max(0, R * (0.2 + 0.22 * acaso(i, sem + 2)) * (0.5 + 0.5 * e)), [[0, `rgba(${cor},${op * a})`], [1, `rgba(${cor},0)`]]);
  }
}

export function impacto(g: Tela, p: Pt, { rt }: Tamanhos, sh: number) {
  const a = 1 - sh / 0.2;
  if (a > 0) clarao(g, p, rt * 0.75, [[0, `rgba(${ROS},${0.8 * a * a})`], [0.35, `rgba(${VER},${0.55 * a})`], [1, `rgba(${VER},0)`]]);
}
/** Pegou em `p`, vindo de `dir`: clarão, faíscas de volta e o trecho do anel por onde entrou, aceso um instante. */
export function pegou(g: Tela, p: Pt, dir: number, { l, B, Bm, raio }: NaTela, t: Tamanhos, sh: number) {
  if (sh < 0) return;
  impacto(g, p, t, sh);
  faiscas(g, p, dir + Math.PI, t, sh, VER, [[-1.05, 0.5, 1.6], [-0.5, 0.72, 1.8], [-0.08, 0.58, 1.5], [0.42, 0.78, 1.8], [0.98, 0.46, 1.5]], 0.24);
  const o = 1 - sv((sh - 0.1) / 0.42), an = Math.atan2(p[1] - B[1], p[0] - B[0]);
  if (l.parado || o <= 0) return;
  g.lineCap = "round"; g.strokeStyle = `rgba(255,240,243,${o})`; g.lineWidth = t.rt / 9.8 * 2.1; g.beginPath(); g.arc(Bm[0], Bm[1], raio, an - 0.3, an + 0.3); g.stroke();
}
/** A pancada: clarão branco, anel grosso que abre e riscos curtos em volta. */
export function baque(g: Tela, p: Pt, dir: number, t: Tamanhos, z: number, f: number) {
  if (z < 0) return;
  const { rt, w } = t, a = 1 - z / 0.18;
  if (a > 0) clarao(g, p, rt * (0.5 + 0.7 * sai(z / 0.08)) * f, [[0, `rgba(${BRA},${a})`], [0.4, `rgba(${ROS},${0.7 * a})`], [1, `rgba(${VER},0)`]]);
  if (z < 0.34) anelDe(g, p, rt * (0.4 + 1.5 * f * sai(z / 0.34)), BRA, 0.9 * (1 - z / 0.34), (4.2 - 3 * z / 0.34) * f * w);
  faiscas(g, p, dir, { ...t, rt: rt * f }, z, BRA, [[-2.5, 0.9, 2.6], [-1.75, 1.2, 3], [-1.1, 0.8, 2.4], [-0.45, 1.25, 3], [0.35, 0.85, 2.6], [1, 1.2, 3], [1.7, 0.9, 2.4], [2.45, 1.1, 2.8]], 0.22);
}
/** Rachaduras no chão, de `r0` a `r1` do centro: crescem (0 a 1) e somem com `op`. */
export function rachas(g: Tela, p: Pt, angs: readonly number[], r0: number, r1: number, { rt, w }: Tamanhos, cresce: number, op: number, sem: number) {
  if (op <= 0.01 || cresce <= 0) return;
  angs.forEach((an, i) => {
    const N = 5, L = (r1 - r0) * (0.72 + 0.28 * acaso(i, sem)) * cresce, u = virado(an);
    const pts = Array.from({ length: N + 1 }, (_, j) => dali(p, u, r0 + L * j / N, j ? (acaso(i * 7 + j, sem + 3) - 0.5) * rt * 0.36 : 0));
    fio(g, pts, "4,10,14", 0.8 * op, rt * 0.09); fio(g, pts.map((q) => soma(q, [w, w])), GEL, 0.3 * op, w);
  });
}

/** Quem bloqueou: um arco curto virado para o golpe. */
export function escudo(g: Tela, B: Pt, raio: number, fi: number, { rt, b }: Tamanhos, sh: number) {
  const a = sh < 0 ? sv((sh + 0.04) / 0.04) * 0.55 : 1 - sv((sh - 0.12) / 0.36);
  if (a <= 0) return;
  const an = fi + Math.PI, R = raio + rt * 0.3, e = sh < 0 ? 0 : 1 - sai(sh / 0.12);
  g.save(); g.lineCap = "round"; g.shadowColor = `rgba(${AZU},.9)`; g.shadowBlur = 14 * a * b; g.strokeStyle = `rgba(${AZU},${a})`; g.lineWidth = rt * (0.1 + 0.09 * e); g.beginPath(); g.arc(B[0], B[1], R, an - 0.72, an + 0.72); g.stroke(); g.restore();
  g.lineCap = "round"; g.strokeStyle = `rgba(${GEL},${a * (0.5 + 0.5 * e)})`; g.lineWidth = rt * 0.04; g.beginPath(); g.arc(B[0], B[1], R, an - 0.64, an + 0.64); g.stroke();
}
/** As faíscas azuis de quem segurou ou desviou. */
export const resvala = (g: Tela, p: Pt, fi: number, t: Tamanhos, sh: number) => faiscas(g, p, fi + Math.PI, { ...t, rt: t.rt * 0.8 }, sh, AZU, [[-1.35, 0.5, 1.5], [1.3, 0.44, 1.4], [-0.6, 0.36, 1.3]], 0.2);
/** Para onde sai o que bate no escudo: sobe na tela. */
export const desvio = (fi: number): Pt => { const r1 = fi + Math.PI - 0.95, r2 = fi + Math.PI + 0.95; return virado(Math.sin(r1) < Math.sin(r2) ? r1 : r2); };
/** O tiro bate no escudo e sai como um risco de luz. */
export function rebate(g: Tela, p: Pt, fi: number, t: Tamanhos, sh: number) {
  const x = sh / 0.12;
  if (sh < 0) return;
  if (x < 1) risco(g, [p, dali(p, desvio(fi), t.k * 1.35)], sai(x), t.k * 0.55 * (1 - 0.6 * x), larguraDoTiro(t) * 0.85, 0.85 * (1 - x));
  resvala(g, p, fi, t, sh);
}

/** O golpe parou na cobertura ou o tiro bateu nela: clarão, lascas e a marca no objeto. */
export function naCobertura(g: Tela, p: Pt, fi: number, t: Tamanhos, sh: number) {
  if (sh < 0) return;
  const { rt } = t, a = 1 - sh / 0.18;
  if (a > 0) clarao(g, p, rt * 0.7, [[0, `rgba(${QUE},${0.9 * a * a})`], [0.4, `rgba(${AMB},${0.5 * a})`], [1, `rgba(${AMB},0)`]]);
  faiscas(g, p, fi + Math.PI, t, sh, LASCA, [[-1.2, 0.5, 1.6], [-0.62, 0.82, 1.9], [-0.1, 0.6, 1.6], [0.45, 0.88, 1.9], [1.15, 0.5, 1.6]], 0.26);
  const o = 1 - sv((sh - 0.12) / 0.5), m = rt * 0.24, u = virado(fi);
  if (o > 0) { g.lineCap = "round"; g.strokeStyle = `rgba(255,236,204,${o})`; g.lineWidth = rt * 0.09; linha(g, dali(p, u, 0, -m), dali(p, u, 0, m)); }
}

/** O que se vê onde o ataque chegou: no alvo, na cobertura ou no escudo. `deLuz`: o que bate no escudo sai dele como um risco. */
export function chegou(g: Tela, n: NaTela, p: Pt, fi: number, t: Tamanhos, sh: number, deLuz: boolean) {
  if (n.l.fim === "cobre") return naCobertura(g, soma(p, n.dcv), fi, t, sh);
  if (n.l.fim === "acerta") return pegou(g, p, fi, n, t, sh);
  escudo(g, n.Bm, n.raio, fi, t, sh);
  if (deLuz) rebate(g, p, fi, t, sh); else resvala(g, p, fi, t, sh);
}
export const larguraDoTiro = ({ k, w }: Tamanhos): number => Math.max(1.6 * Math.min(1, w), k * 0.036);
