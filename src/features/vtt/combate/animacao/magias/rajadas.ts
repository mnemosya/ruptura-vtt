/** Rajada Elemental (MG1A): Ígnea, Gélida e Elétrica. Chega como ataque: o tiro sai em 0 e quem conta o tempo é o motor. Números e curvas da prancheta, em metros. */

import type { Disparo, LinhaMontada } from "../motor";
import { bolha, em, entra, faixa, type G, lim, lista, longe, luz, mix, type Pt, rnd, rumoDe, ruido, sai, soma, T2 } from "./base";

export type Elemento = "ignea" | "gelida" | "eletrica";
export const ELEMENTOS: readonly Elemento[] = ["ignea", "gelida", "eletrica"];
/** Até quando o jorro sai da mão. */
const JORRO = 0.5;
/** Quando o gelo se rompe, contando do tiro. */
const ROMPE = 3.4;
type Cor = readonly number[];
const FOGO: Cor[] = [[255, 246, 210], [255, 190, 80], [255, 110, 35], [170, 40, 18]], GELO: Cor[] = [[255, 255, 255], [205, 240, 255], [130, 200, 240]];
const tom = (ps: readonly Cor[], q: number) => { const u = lim(q, 0, 1) * (ps.length - 1), i = Math.min(ps.length - 2, Math.floor(u)); return ps[i].map((v, c) => Math.round(mix(v, ps[i + 1][c], u - i))).join(); };

/** O caminho de um tiro: da mão até onde pega ou some, com a quina no meio. */
interface Caminho { boca: Pt; fim: Pt; ang: number; /** Direção na chegada. */ ache: number; no: (s: number, lado?: number) => Pt; /** Pega em alguém. */ pega: boolean; alvo: Pt; raio: number; chega: number }
function caminhoDe(l: LinhaMontada, h: Disparo, de: Pt, raioDe: number, alvo: Pt): Caminho {
  const pega = l.fim === "acerta", p = (x: { x: number; y: number }): Pt => [x.x, x.y], quina = h.ida.length > 2 ? p(h.ida[1]) : null, para = quina ?? alvo, ang = rumoDe(de, para), boca = em(de, ang, Math.min(raioDe * 1.3, longe(de, para) * 0.6));
  const ultimo = pega ? em([l.alvo.em.x, l.alvo.em.y], rumoDe(quina ?? de, [l.alvo.em.x, l.alvo.em.y]) + Math.PI, l.alvo.raio) : p(h.alem ?? h.ida[h.ida.length - 1]), ps = quina ? [boca, quina, ultimo] : [boca, ultimo], d = ps.slice(1).map((q, i) => longe(ps[i], q)), D = d.reduce((a, b) => a + b, 0) || 1;
  const no = (s: number, lado = 0): Pt => { let m = s * D, i = 0; while (i < d.length - 1 && m > d[i]) m -= d[i++]; const a = rumoDe(ps[i], ps[i + 1]), k = d[i] ? m / d[i] : 0; return [mix(ps[i][0], ps[i + 1][0], k) - Math.sin(a) * lado, mix(ps[i][1], ps[i + 1][1], k) + Math.cos(a) * lado]; };
  return { boca, fim: ultimo, ang, ache: rumoDe(ps[ps.length - 2], ultimo), no, pega, alvo, raio: l.alvo.raio, chega: h.t1 - h.t0 };
}

/** O brilho laranja da Energética nas mãos, antes de soltar. */
const maos = (g: G, { boca, ang }: Caminho, RT: number, t: number) => soma(g, () => {
  const u = faixa(t, -0.6, 0), f = 1 - faixa(t, 0, 0.22);
  if (u <= 0 || f <= 0) return;
  const [x, y] = em(boca, ang + Math.PI, 0.1);
  bolha(g, x, y, RT * (0.3 + 0.5 * sai(u)) * (1.5 - 0.5 * f), "255,150,60", 0.7 * u * f); bolha(g, x, y, RT * 0.28 * (0.4 + 0.6 * u), "255,240,214", 0.95 * u * f);
  for (let i = 0; i < 8; i++) { const a = rnd(i * 3.3) * T2, v = (u * 1.6 + rnd(i * 7.1)) % 1, d = RT * 1.3 * (1 - v); bolha(g, x + Math.cos(a) * d, y + Math.sin(a) * d, 0.05, "255,190,110", 0.8 * v * u * f); }
});
/** Um jorro contínuo: cada gota leva `dur` para chegar. `t` corre como na prancheta, que solta em 1,1. */
const jorro = (g: G, C: Caminho, t: number, dur: number, o: { n: number; larg: Pt; tam: Pt; cores: readonly Cor[]; a: number }) => {
  for (let i = 0; i < o.n; i++) {
    const s = ((t / dur + rnd(i * 1.7)) % 1 + 1) % 1, te = t - s * dur;
    if (te < 0 || te > JORRO) continue;
    const [x, y] = C.no(s, (rnd(i * 5.3) - 0.5) * 2 * (o.larg[0] + o.larg[1] * s) + (ruido(i, (t + 1.1) * 9) - 0.5) * 0.08 * s);
    bolha(g, x, y, o.tam[0] + o.tam[1] * s, tom(o.cores, s * 0.9 + rnd(i) * 0.1), o.a * (1 - entra(s) * 0.7));
  }
};

const lasca = (sem: number, n: number, r0: number): Pt[] => lista(n, (i) => em([0, 0], i / n * T2 + (rnd(sem + i * 2.2) - 0.5) * 0.55, r0 * (0.72 + 0.5 * rnd(sem + i * 4.1))));
const RT0 = 0.4835, PLACAS = [{ o: [0, 0], p: lasca(1, 9, RT0 * 1.42), e: 0 }, { o: [0.44, 0.3], p: lasca(2, 7, RT0 * 0.8), e: 0.12 }, { o: [-0.5, 0.14], p: lasca(3, 7, RT0 * 0.72), e: 0.2 }, { o: [0.12, -0.52], p: lasca(4, 6, RT0 * 0.62), e: 0.28 }];
/** Gelo que se espalha pelo chão a partir dos pés: placas que crescem uma depois da outra. */
function placa(g: G, [x, y]: Pt, k: number, px: number, cres: number, q: number, trinca: boolean) {
  if (cres <= 0 || q >= 1) return;
  PLACAS.forEach((P, n) => {
    const c = sai(faixa(cres, P.e, P.e + 0.72)), N = P.p.length;
    if (c <= 0) return;
    for (let i = 0; i < N; i++) {
      const a = P.p[i], b = P.p[(i + 1) % N], m = Math.atan2(a[1] + b[1], a[0] + b[0]), d = q * (0.3 + 0.4 * rnd(n * 9 + i * 3.7));
      g.save(); g.translate(x + (P.o[0] * c + Math.cos(m) * d) * k, y + (P.o[1] * c + Math.sin(m) * d) * k); g.rotate(q * (rnd(n * 7 + i * 5.5) - 0.5) * 1.6); g.scale(c * k, c * k); g.globalAlpha *= 1 - q;
      const w = px / (c * k);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath(); g.fillStyle = (i + n) % 3 ? "rgba(170,222,250,.4)" : "rgba(222,244,255,.52)"; g.fill();
      g.strokeStyle = "rgba(244,252,255,.95)"; g.lineWidth = 1.3 * w; g.lineJoin = g.lineCap = "round"; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      if (i % 2 === 0) { g.strokeStyle = "rgba(255,255,255,.3)"; g.lineWidth = w; g.beginPath(); g.moveTo(a[0] * 0.25, a[1] * 0.25); g.lineTo(a[0] * 0.92, a[1] * 0.92); g.stroke(); }
      if (trinca) { g.strokeStyle = "rgba(18,58,88,.75)"; g.lineWidth = 1.2 * w; g.beginPath(); g.moveTo(0, 0); g.lineTo(a[0], a[1]); g.stroke(); }
      g.restore();
    }
  });
}

const relampago = (a: Pt, b: Pt, sem: number, desv: number, niv = 5): Pt[] => {
  let ps: Pt[] = [a, b];
  for (let n = 0; n < niv; n++) { const q: Pt[] = [ps[0]]; for (let i = 1; i < ps.length; i++) { const p = ps[i - 1], r = ps[i], L = longe(p, r) || 1, o = (rnd(sem * 13.7 + n * 31 + i * 7.3) - 0.5) * desv * L; q.push([(p[0] + r[0]) / 2 - (r[1] - p[1]) / L * o, (p[1] + r[1]) / 2 + (r[0] - p[0]) / L * o], r); } ps = q; }
  return ps;
};
const risca = (g: G, px: number, ps: readonly Pt[], a = 1, e = 1) => { g.lineCap = g.lineJoin = "round"; for (const [w, c, o] of [[7 * e, "70,140,255", 0.3], [3 * e, "150,210,255", 0.7], [1.2 * e, "255,255,255", 1]] as const) { g.strokeStyle = `rgba(${luz(c)},${o * a})`; g.lineWidth = w * px; g.beginPath(); ps.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); } };
const estala = (g: G, px: number, [x, y]: Pt, RT: number, t: number, a: number, n: number) => {
  if (a <= 0) return;
  const sem = Math.floor((t + 1.1) / 0.06), c: Pt = [x, y], r = RT * 1.05;
  for (let i = 0; i < n; i++) { if (rnd(sem * 3.1 + i) > 0.6) continue; const b = rnd(sem + i * 9.7) * T2, d = b + 0.6 + rnd(sem * 2 + i) * 0.9; risca(g, px, relampago(em(c, b, r), em(c, d, r), sem + i * 5, 0.5, 3), a, 0.7); }
};
const pisca = (u: number) => (u >= 0 && u < 0.07) || (u > 0.11 && u < 0.2) || (u > 0.25 && u < 0.31); // três clarões

export interface TiroElemental { l: LinhaMontada; h: Disparo; de: Pt; raioDe: number; /** O alvo como está desenhado agora. */ alvo: Pt }
/** Por baixo dos tokens: a queimadura, a geada e o gelo. */
export function rajadaNoChao(g: G, el: Elemento, x: TiroElemental, s: number, px: number) {
  const t = s - x.h.t0, C = caminhoDe(x.l, x.h, x.de, x.raioDe, x.alvo), th = C.chega, k = C.raio / RT0;
  if (el === "ignea" && C.pega) {
    const a = faixa(t, th, th + 0.2) * (1 - faixa(t, 2.5, 4.5)), [X, Y] = em([x.l.alvo.em.x, x.l.alvo.em.y], C.ache + Math.PI, 0.3), r = Math.max(1, k);
    if (a > 0) { bolha(g, X, Y, r, "6,4,3", 0.4 * a); for (let i = 0; i < 7; i++) { const b = rnd(i + 40) * T2; bolha(g, X + Math.cos(b) * r * 0.6, Y + Math.sin(b) * r * 0.6, r * 0.45, "6,4,3", 0.22 * a); } }
  }
  if (el !== "gelida") return;
  const a = 1 - faixa(t, 1.3, 3.1), cab = faixa(t, 0, 0.14);
  if (a > 0) { // o rastro frio que fica no chão
    g.strokeStyle = `rgba(208,240,255,${0.5 * a})`; g.lineWidth = px; g.beginPath();
    for (let i = 0; i < 70; i++) { const q = rnd(i * 2.4); if (q > cab) continue; const [X, Y] = C.no(q, (rnd(i * 4.2) - 0.5) * 0.3), r = 0.022 + 0.04 * rnd(i * 8.1), b = rnd(i) * T2; for (let j = 0; j < 3; j++) { const c = b + j * T2 / 6; g.moveTo(X - Math.cos(c) * r, Y - Math.sin(c) * r); g.lineTo(X + Math.cos(c) * r, Y + Math.sin(c) * r); } }
    g.stroke();
  }
  if (C.pega) placa(g, x.alvo, k, px, sai(faixa(t, th, th + 0.5)), faixa(t, ROMPE, ROMPE + 0.45), t > ROMPE - 0.25);
}
/** Por cima dos tokens: as mãos, o jorro e o que ele faz em quem pega. */
export function rajadaNoAr(g: G, el: Elemento, x: TiroElemental, s: number, px: number) {
  const t = s - x.h.t0, C = caminhoDe(x.l, x.h, x.de, x.raioDe, x.alvo), th = C.chega, u = t - th, RT = C.raio;
  if (el === "gelida" && C.pega) { // a película de gelo sobre o token
    const a = sai(faixa(t, th, th + 0.5)) * (1 - faixa(t, ROMPE, ROMPE + 0.2));
    if (a > 0) { g.fillStyle = `rgba(196,232,255,${0.2 * a})`; g.beginPath(); g.arc(x.alvo[0], x.alvo[1], RT, 0, T2); g.fill(); g.strokeStyle = `rgba(255,255,255,${0.75 * a})`; g.lineWidth = 1.6 * px; g.lineCap = "round"; g.beginPath(); g.arc(x.alvo[0], x.alvo[1], RT * 0.8, 2.2, 3.4); g.stroke(); }
  }
  maos(g, C, x.raioDe, t);
  soma(g, () => {
    if (el === "ignea") {
      const cab = faixa(t, 0, 0.16), cau = faixa(t, JORRO, JORRO + 0.16);
      if (cab > 0 && cau < 1) for (let i = 0; i <= 16; i++) { const q = mix(cau, cab, i / 16), [X, Y] = C.no(q, Math.sin(q * 15 - (t + 1.1) * 34) * 0.035 * q); bolha(g, X, Y, 0.1 + 0.2 * q, tom(FOGO, 0.4 + 0.5 * q), 0.2); }
      jorro(g, C, t, 0.16, { n: 120, larg: [0.015, 0.17], tam: [0.075, 0.17], cores: FOGO, a: 0.4 });
      if (C.pega) for (let i = 0; i < 26; i++) { // o fogo abre em volta do alvo
        const v = ((u / 0.32 + rnd(i * 2.9)) % 1 + 1) % 1, te = t - v * 0.32;
        if (te < th || te > JORRO) continue;
        const a = C.ache + Math.PI + (rnd(i * 7.7) - 0.5) * 3.8, r = RT * 0.9 + v * 0.7; bolha(g, x.alvo[0] + Math.cos(a) * r, x.alvo[1] + Math.sin(a) * r, 0.25 * (1 - v * 0.5), tom(FOGO, 0.25 + v * 0.75), 0.42 * (1 - v));
      }
      if (C.pega && u > 0) bolha(g, C.fim[0], C.fim[1], RT * 1.6, "255,210,150", 0.6 * (1 - faixa(t, th, JORRO + 0.15)));
    } else if (el === "gelida") {
      const cab = faixa(t, 0, 0.14), cau = faixa(t, JORRO, JORRO + 0.14);
      if (cab > 0 && cau < 1) { g.lineCap = g.lineJoin = "round"; for (const [w, c, o] of [[0.34, "130,205,255", 0.32], [0.12, "190,235,255", 0.5], [0.045, "255,255,255", 0.95]] as const) { g.strokeStyle = `rgba(${luz(c)},${o})`; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 12; i++) { const p = C.no(mix(cau, cab, i / 12)); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); } }
      jorro(g, C, t, 0.14, { n: 46, larg: [0.05, 0.16], tam: [0.06, 0.1], cores: GELO, a: 0.38 });
      if (C.pega && u > 0) bolha(g, C.fim[0], C.fim[1], RT * 1.5, "210,240,255", 0.55 * (1 - faixa(t, th, JORRO + 0.2)));
    } else {
      if (pisca(t)) {
        const sem = Math.floor(t / 0.045) + 3, meio = x.h.ida.length > 2 ? ([x.h.ida[1].x, x.h.ida[1].y] as Pt) : null, ps = meio ? [...relampago(C.boca, meio, sem, 0.22), ...relampago(meio, C.fim, sem + 7, 0.22)] : relampago(C.boca, C.fim, sem, 0.22);
        risca(g, px, ps, 1);
        [0.3, 0.62].forEach((f, i) => { const p = ps[Math.floor(ps.length * f)], a = C.ang + (i ? 1 : -1) * (0.5 + 0.5 * rnd(sem + i)), L = 0.5 + 0.5 * rnd(sem * 2 + i); risca(g, px, relampago(p, em(p, a, L), sem + 20 + i, 0.4, 3), 0.7, 0.6); });
        if (C.pega) bolha(g, C.fim[0], C.fim[1], RT * 2, "190,225,255", 0.7);
        bolha(g, C.boca[0], C.boca[1], x.raioDe, "190,225,255", 0.5);
      }
      if (C.pega) estala(g, px, x.alvo, RT, t, (t > 0 ? 1 : 0) * (1 - faixa(t, th + 0.3, th + 1.1)), 5);
    }
  });
}
