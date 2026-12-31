/**
 * O que os explosivos, os cones e as flechas especiais têm em comum, das
 * pranchetas ATM-Explosivos, ATK-Flechas, ATG-Frio e ATJ-Energia. Tudo em
 * metros: 1 pixel de lá é `U`. Serve às magias e aos disparos.
 */

import { acaso, lim, RT, sai, sv } from "./motor";
import { clarao, faiscas, fio, GEL, linha, type Pt, QUE, type Tamanhos, type Tela, T2, VER } from "./pincel";

/** Um pixel das pranchetas de ataque, que contam 64 por metro. */
export const U = 1 / 64;
export const VRD = "170,235,120", VIO = "196,160,255", LAR = "255,138,60", ELE = "150,215,255", GAS = "230,220,150", FRI = "196,236,255", BRANCO = "255,255,255";
/** As medidas do pincel, em metros; `ponto`: um pixel da tela. */
export const medidas = (ponto: number): Tamanhos => ({ rt: RT, k: 1, w: Math.max(U, 0.7 * ponto), b: 1 });
const roda = (p: Pt, an: number, r: number): Pt => [p[0] + Math.cos(an) * r, p[1] + Math.sin(an) * r];
export const fecho = (g: Tela, ps: readonly Pt[]) => { g.beginPath(); ps.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
/** Pinta só dentro da área: a parede segura o resto. */
export const dentro = (g: Tela, area: readonly Pt[], fn: () => void) => { g.save(); fecho(g, area); g.clip(); fn(); g.restore(); };

export const anel = (g: Tela, p: Pt, r: number, cor: string, a: number, larg: number) => {
  if (a <= 0 || r <= 0) return;
  g.strokeStyle = `rgba(${cor},${a})`; g.lineWidth = larg; g.beginPath(); g.arc(p[0], p[1], r, 0, T2); g.stroke();
};
/** Clarão redondo que enche o raio e some. */
export function enche(g: Tela, p: Pt, R: number, z: number, dura: number, dentroDele: string, fora: string) {
  if (z < 0 || z > dura) return;
  const a = 1 - z / dura;
  clarao(g, p, R * (0.35 + 0.65 * sai(z / (dura * 0.4))), [[0, `rgba(${dentroDele},${a})`], [0.45, `rgba(${fora},${0.6 * a})`], [1, `rgba(${fora},0)`]]);
}
/** A borda da área: aparece com o estouro e some devagar. */
export function borda(g: Tela, area: readonly Pt[], z: number, dura: number, cor: string, w: number) {
  if (z < 0 || z > dura) return;
  const a = 1 - sv((z - dura * 0.5) / (dura * 0.5));
  fecho(g, area); g.fillStyle = `rgba(${cor},${0.1 * a})`; g.fill();
  g.strokeStyle = `rgba(${cor},${0.55 * a})`; g.lineWidth = 1.2 * w; g.lineJoin = "round"; g.stroke();
}
export function onda(g: Tela, p: Pt, R: number, z: number, dura: number, cor: string, larg: number) {
  if (z >= 0 && z <= dura) anel(g, p, R * sai(z / dura), cor, 0.9 * (1 - z / dura), larg * (1 - 0.7 * z / dura));
}
/** Bolas que abrem, derivam e somem depois de `fica` segundos. */
export function nuvem(g: Tela, p: Pt, R: number, z: number, fica: number, cor: string, n: number, sem: number, op = 0.34) {
  const a = Math.min(1, z / 0.12) * (1 - sv((z - fica) / 0.5)), e = sai(z / 0.35);
  if (z < 0 || a <= 0) return;
  for (let i = 0; i < n; i++) clarao(g, roda(p, acaso(i, sem) * T2 + z * 0.15, R * 0.82 * Math.sqrt(acaso(i, sem + 1)) * e), Math.max(2 * U, R * (0.2 + 0.22 * acaso(i, sem + 2)) * (0.5 + 0.5 * e)), [[0, `rgba(${cor},${op * a})`], [1, `rgba(${cor},0)`]]);
}
/** Arco elétrico: muda de desenho a cada 30 ms. */
export function arco(g: Tela, a: Pt, b: Pt, s: number, cor: string, op: number, larg: number, sem: number, amplo: number) {
  if (op <= 0.01) return;
  const N = 9, q = Math.floor(s / 0.03), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: Pt = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  const pts = Array.from({ length: N + 1 }, (_, i): Pt => { const t = i / N, j = i && i < N ? (acaso(i + q * 13, sem) - 0.5) * amplo : 0; return [a[0] + (b[0] - a[0]) * t + n[0] * j, a[1] + (b[1] - a[1]) * t + n[1] * j]; });
  fio(g, pts, cor, 0.35 * op, larg * 3.2); fio(g, pts, BRANCO, op, larg);
}
/** A eletricidade que corre pelo corpo. */
export function formiga(g: Tela, p: Pt, raio: number, s: number, z: number, dura: number, cor: string, w: number) {
  if (z < 0 || z > dura) return;
  const a = 1 - sv((z - dura * 0.6) / (dura * 0.4));
  for (let i = 0; i < 3; i++) { const q = Math.floor(s / 0.05) * 7 + i, a0 = acaso(q, 3) * T2; arco(g, roda(p, a0, raio * 0.95), roda(p, a0 + 0.8 + acaso(q, 4), raio * 0.95), s, cor, a, 1.4 * w, i + 5, 7 * U); }
}
/** Fogo visto de cima: três línguas que tremem. */
export function chama(g: Tela, p: Pt, r: number, s: number, op: number, sem: number) {
  if (op <= 0.01) return;
  for (let i = 0; i < 3; i++) {
    const f = 0.5 + 0.5 * Math.sin(s * (17 + i * 5) + sem * 3 + i * 2), x = p[0] + (i - 1) * r * 0.42, h = r * (0.8 + 0.7 * f), y = p[1] - h * 0.3, q = g.createRadialGradient(x, p[1], 0, x, y, h);
    q.addColorStop(0, `rgba(${QUE},${0.85 * op})`); q.addColorStop(0.4, `rgba(${LAR},${0.6 * op})`); q.addColorStop(1, `rgba(${LAR},0)`);
    g.fillStyle = q; g.beginPath(); g.ellipse(x, y, r * 0.42, h, 0, 0, T2); g.fill();
  }
}
/** O cone no chão. */
export function leque(g: Tela, area: readonly Pt[], cor: string, a: number, w: number) {
  if (a <= 0) return;
  fecho(g, area); g.fillStyle = `rgba(${cor},${Math.min(1, 0.16 * a)})`; g.fill();
  g.strokeStyle = `rgba(${cor},${Math.min(1, 0.5 * a)})`; g.lineWidth = w; g.stroke();
}
/** Gelo no chão: brilhos que piscam, num círculo ou no cone que vai para `fi` com meia abertura `AB`. */
export function brilhos(g: Tela, p: Pt, R: number, s: number, a: number, n: number, sem: number, w: number, fi = 0, AB = 0) {
  g.lineWidth = w;
  for (let i = 0; i < n; i++) {
    const [x, y] = roda(p, AB ? fi + (acaso(i, sem) - 0.5) * 2 * AB * 0.9 : acaso(i, sem) * T2, R * 0.95 * Math.sqrt(acaso(i, sem + 1))), l = (2.5 + 4 * acaso(i, sem + 2)) * U;
    g.strokeStyle = `rgba(${BRANCO},${0.75 * a * (0.5 + 0.5 * Math.sin(s * 5 + i))})`; linha(g, [x - l, y], [x + l, y]); linha(g, [x, y - l], [x, y + l]);
  }
}
/** O eletrônico que falha: faixas que piscam por cima do token. */
export function falha(g: Tela, p: Pt, raio: number, s: number, z: number, dura: number) {
  if (z < 0 || z > dura) return;
  const a = 1 - sv((z - dura * 0.55) / (dura * 0.45)), q = Math.floor(s / 0.045);
  for (let i = 0; i < 5; i++) { const w = raio * (0.6 + 1.2 * acaso(i + q * 3, 7)); g.fillStyle = `rgba(${i % 2 ? VIO : ELE},${0.6 * a})`; g.fillRect(p[0] + (acaso(i + q, 9) - 0.5) * raio * 0.8 - w / 2, p[1] + (acaso(i + q * 5, 2) - 0.5) * raio * 1.9, w, 2.5 * U); }
}
/** Sai da mão em 0 e cai em `ate` quando `x` chega a 1, subindo no meio do caminho. */
export function granada(g: Tela, de: Pt, ate: Pt, x: number, cor: string, w: number) {
  if (x < 0 || x > 1) return;
  const h = Math.sin(Math.PI * x), c: Pt = [de[0] + (ate[0] - de[0]) * x, de[1] + (ate[1] - de[1]) * x], r = RT * (0.17 + 0.08 * h), y = c[1] - RT * 0.9 * h, disco = (yy: number, raio: number) => { g.beginPath(); g.arc(c[0], yy, raio, 0, T2); };
  g.fillStyle = "rgba(4,10,14,.35)"; disco(c[1], r * 0.9); g.fill();
  g.fillStyle = "#c9d5de"; g.strokeStyle = "#0d141b"; g.lineWidth = 1.5 * w; disco(y, r); g.fill(); g.stroke();
  g.fillStyle = `rgb(${cor})`; disco(y, r * 0.45); g.fill();
}
const luzinha = (g: Tela, p: Pt, acesa: boolean) => { g.fillStyle = `rgba(${VER},${acesa ? 1 : 0.25})`; g.beginPath(); g.arc(p[0], p[1], 2.6 * U, 0, T2); g.fill(); };
/** A mina: um disco baixo com a luz vermelha. `ritmo`: quanto ela pisca. */
export function mina(g: Tela, p: Pt, s: number, ritmo: number, w: number) {
  g.fillStyle = "#27323b"; g.strokeStyle = "#0d141b"; g.lineWidth = 1.5 * w; g.beginPath(); g.arc(p[0], p[1], 8 * U, 0, T2); g.fill(); g.stroke();
  luzinha(g, p, Math.sin(s * ritmo) > 0);
}
export function carga(g: Tela, p: Pt, s: number, ritmo: number, w: number) {
  g.fillStyle = "#3b4650"; g.strokeStyle = "#0d141b"; g.lineWidth = 1.5 * w; g.beginPath(); g.rect(p[0] - 9 * U, p[1] - 6 * U, 18 * U, 12 * U); g.fill(); g.stroke();
  luzinha(g, p, Math.sin(s * ritmo) > 0);
}
/** `n` faíscas em volta, de comprimento sorteado. */
export const raios = (n: number, l: number, larg: number, sem: number) => Array.from({ length: n }, (_, i): [number, number, number] => [i * T2 / n + 0.2, l * (1 + 0.5 * acaso(i, sem)), larg]);
export const espalha = (g: Tela, p: Pt, R: number, z: number, cor: string, lista: readonly (readonly [number, number, number])[], dura: number, w: number) => faiscas(g, p, 0, { rt: R, k: 1, w, b: 1 }, z, cor, lista, dura);
/** Um fio esticado entre dois pontos. */
export function filamento(g: Tela, a: Pt, b: Pt, tenso: number, op: number, w: number) {
  if (op <= 0.01) return;
  g.lineCap = "round"; g.strokeStyle = `rgba(${GEL},${(0.6 + 0.4 * tenso) * op})`; g.lineWidth = (1.2 + 0.8 * tenso) * w; linha(g, a, b);
}

// ── Os disparos ─────────────────────────────────────────────────────

export const DO_ARSENAL = ["ofuscador", "jato", "onda", "plasma", "incinerador", "arpao", "fixacao", "flecha_eletrica", "flecha_explosiva", "flamejante", "toxica"] as const;
export type CenaDoArsenal = (typeof DO_ARSENAL)[number];
export const ehDoArsenal = (a: string | null): a is CenaDoArsenal => DO_ARSENAL.includes(a as CenaDoArsenal);
/** Voam como flecha: quem as desenha no ar é a cena da flecha. */
export const FLECHAS_ESPECIAIS: readonly string[] = ["arpao", "fixacao", "flecha_eletrica", "flecha_explosiva", "flamejante", "toxica"];
export const CONE = { metros: 4, meia: Math.PI / 8 };
/** Até onde o desenho sai do caminho do disparo e de quem foi pego (m). */
export const ALCANCE: Partial<Record<CenaDoArsenal, { de?: number; alvo?: number }>> = { jato: { de: CONE.metros + 0.4 }, onda: { de: 0.8, alvo: 0.9 }, plasma: { alvo: 2.1 }, incinerador: { alvo: 1.2 }, flecha_explosiva: { alvo: 1.5 } };

export interface TiroDoArsenal {
  /** Da boca da arma ao fim do caminho e, se passou do alvo, onde some. */ ida: readonly Pt[]; alem: Pt | null;
  /** Desde o disparo e desde o impacto (s). */ st: number; sh: number;
  /** Quanto leva até o impacto. */ voo: number;
  angulo: number;
  /** Pegou no corpo. */ pegou: boolean;
  /** Quem foi atingido, onde está agora. */ alvo: Pt; raio: number;
  ponto: number;
}
const ate = (a: Pt, b: Pt, x: number): Pt => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x];

/** Debaixo dos tokens. */
export function disparoNoChao(g: Tela, arma: CenaDoArsenal, x: TiroDoArsenal) {
  const { w } = medidas(x.ponto), [p0] = x.ida, p1 = x.ida[x.ida.length - 1];
  if (arma === "flecha_explosiva" && x.pegou) borda(g, volta(p1, 1), x.sh, 1.1, LAR, w);
  if (arma !== "jato") return;
  const { metros: L, meia: AB } = CONE, fi = x.angulo, a = sv((x.st - 0.12) / 0.3) * (1 - sv((x.st - 1.5) / 0.5));
  if (a <= 0) return;
  const q = g.createRadialGradient(p0[0], p0[1], 0, p0[0], p0[1], L);
  q.addColorStop(0, `rgba(${FRI},${0.05 * a})`); q.addColorStop(0.8, `rgba(${FRI},${0.16 * a})`); q.addColorStop(1, `rgba(${FRI},${0.05 * a})`);
  g.fillStyle = q; g.beginPath(); g.moveTo(p0[0], p0[1]); g.arc(p0[0], p0[1], L, fi - AB, fi + AB); g.closePath(); g.fill();
  g.strokeStyle = `rgba(${FRI},${0.4 * a})`; g.lineWidth = w; g.stroke();
  g.fillStyle = `rgba(235,250,255,${0.55 * a})`;
  for (let i = 0; i < 46; i++) { const [px, py] = roda(p0, fi + (acaso(i, 1) - 0.5) * 2 * AB * 0.94, L * Math.sqrt(0.04 + 0.94 * acaso(i, 2))); g.fillRect(px - U, py - U, 2 * U, 2 * U); }
}
const volta = (c: Pt, R: number): Pt[] => Array.from({ length: 48 }, (_, i) => roda(c, i * T2 / 48, R));

/** O que as flechas especiais e as armas de energia mostram por cima dos tokens, antes da marca de onde pegou. */
export function disparoNoAr(g: Tela, arma: CenaDoArsenal, x: TiroDoArsenal) {
  const { st, sh, ponto, alvo, raio, angulo: fi } = x, { w } = medidas(ponto), [p0] = x.ida, p1 = x.ida[x.ida.length - 1], larg = 0.036, fim = x.alem ?? p1;
  if (st < 0) return;
  if (arma === "ofuscador") { // um pulso de luz, sem estampido
    if (st < 0.24) { const a = 1 - st / 0.24; g.lineCap = "round"; g.strokeStyle = `rgba(255,180,92,${0.3 * a})`; g.lineWidth = (2 + 9 * a) * w; linha(g, p0, fim); g.strokeStyle = `rgba(${BRANCO},${a})`; g.lineWidth = 2.2 * w; linha(g, p0, fim); }
    if (x.pegou) { enche(g, alvo, RT * 2.8, sh, 0.55, BRANCO, QUE); espalha(g, alvo, RT * 1.5, sh, QUE, raios(8, 1.2, 2, 1), 0.4, w); }
  }
  if (arma === "jato") {
    const e = sai(st / 0.26), a = 1 - sv((st - 0.22) / 0.5);
    if (a > 0) for (let i = 0; i < 80; i++) {
      const c = roda(p0, fi + (acaso(i, 3) - 0.5) * 2 * CONE.meia, CONE.metros * e * (0.12 + 0.88 * acaso(i, 4)));
      g.fillStyle = `rgba(${acaso(i, 6) > 0.5 ? BRANCO : FRI},${(0.25 + 0.5 * acaso(i, 7)) * a})`; g.beginPath(); g.arc(c[0], c[1], RT * (0.05 + 0.1 * acaso(i, 5)) * (1 + e), 0, T2); g.fill();
    }
    if (x.pegou) congela(g, alvo, raio, sh);
  }
  if (arma === "onda") { // pressão: arcos de ar que correm até o alvo, sem cor nem clarão
    const L = Math.hypot(fim[0] - p0[0], fim[1] - p0[1]), v = x.voo * (L / (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1));
    [0, 0.022, 0.044].forEach((d, i) => {
      const q = (st - d) / v, abre = Math.min(0.2 - 0.1 * q, 0.5 / Math.max(0.1, L * q));
      if (q < 0 || q > 1.05) return;
      fio(g, Array.from({ length: 9 }, (_, j) => roda(p0, fi + (j / 4 - 1) * abre, Math.max(2 * U, L * q))), GEL, (0.75 - 0.2 * i) * (1 - 0.35 * q), larg * (1.8 - 0.4 * i));
    });
  }
  if (arma === "plasma") plasma(g, x, p0, p1, fim);
  if (arma === "incinerador" && st < 0.42) { // a descarga abre ao sair
    const a = 1 - sv((st - 0.12) / 0.3), y = sai(st / x.voo), e = ate(p0, ate(p0, p1, 1 + RT * 1.2 / (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1)), y), l = RT * (0.3 + 1.5 * y), q = g.createLinearGradient(p0[0], p0[1], e[0], e[1]);
    q.addColorStop(0, `rgba(${BRANCO},${a})`); q.addColorStop(0.5, `rgba(${QUE},${0.9 * a})`); q.addColorStop(1, `rgba(${LAR},${0.75 * a})`);
    g.fillStyle = q; g.beginPath(); g.moveTo(p0[0], p0[1]); g.arc(e[0], e[1], l, fi + Math.PI / 2, fi - Math.PI / 2, true); g.closePath(); g.fill();
  }
  if (arma === "flamejante" && sh < 0) for (let i = 0; i < 4; i++) { const y = lim(st / x.voo, 0, 1); chama(g, ate(p0, p1, y * (1 - i * 0.09)), RT * (0.3 - 0.05 * i), st, 1 - i * 0.22, i); }
  if (!x.pegou || sh < 0) return;
  // Onde a ponta entrou, indo com o alvo.
  const M: Pt = roda(alvo, fi + Math.PI, raio);
  if (arma === "flecha_eletrica") {
    enche(g, M, RT * 1.2, sh, 0.25, BRANCO, ELE);
    if (sh < 0.3) for (let i = 0; i < 4; i++) arco(g, M, roda(M, fi + 1.2 + i * 1.3, RT * 1.5), st, ELE, 1 - sh / 0.3, 1.6 * w, i + 2, 10 * U);
    formiga(g, alvo, raio, st, sh, 0.9, ELE, w);
  }
  if (arma === "flecha_explosiva") { enche(g, p1, 1.3, sh, 0.4, BRANCO, LAR); onda(g, p1, 1.15, sh, 0.35, BRANCO, 4 * w); espalha(g, p1, RT * 1.3, sh, LAR, raios(9, 1, 2.4, 3), 0.3, w); }
  if (arma === "flamejante") { enche(g, M, RT * 1.5, sh, 0.3, QUE, LAR); chama(g, roda(alvo, fi + Math.PI, RT * 0.5), RT * 0.5, st, Math.min(1, sh / 0.1) * (1 - sv((sh - 0.8) / 0.5)), 2); }
  if (arma === "toxica") nuvem(g, alvo, RT * 1.7, sh, 1.1, VRD, 9, 4, 0.3);
}
/** Uma massa luminosa, lenta; no impacto o campo se rompe em 2 m. */
function plasma(g: Tela, x: TiroDoArsenal, p0: Pt, p1: Pt, fim: Pt) {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, y = x.st / (x.voo * Math.hypot(fim[0] - p0[0], fim[1] - p0[1]) / L);
  if (y < 1) {
    const c = ate(p0, fim, y), r = RT * (0.34 + 0.04 * Math.sin(x.st * 90)), t = ate(p0, fim, Math.max(0, y - 0.22)), rg = g.createLinearGradient(t[0], t[1], c[0], c[1]);
    rg.addColorStop(0, "rgba(255,150,70,0)"); rg.addColorStop(1, "rgba(255,170,90,.5)"); g.lineCap = "round"; g.strokeStyle = rg; g.lineWidth = r * 1.3; linha(g, t, c);
    return clarao(g, c, r * 2.2, [[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,214,150,.95)"], [0.55, "rgba(255,140,60,.55)"], [1, "rgba(255,120,40,0)"]]);
  }
  const e = sai(x.sh / 0.3), a = 1 - sv(x.sh / 0.5), R = 2 * e;
  if (x.alem || a <= 0 || R <= 0) return;
  const q = g.createRadialGradient(p1[0], p1[1], R * 0.2, p1[0], p1[1], R);
  q.addColorStop(0, `rgba(255,236,200,${0.5 * a * (1 - e)})`); q.addColorStop(0.75, `rgba(255,150,70,${0.22 * a})`); q.addColorStop(1, "rgba(255,130,50,0)");
  g.fillStyle = q; g.beginPath(); g.arc(p1[0], p1[1], R, 0, T2); g.fill();
  anel(g, p1, R, "255,190,120", 0.9 * a, (1 + 3 * (1 - e)) * U);
}
/** O frio fica em quem foi pego: o anel se cobre de cristais. */
function congela(g: Tela, c: Pt, raio: number, sh: number) {
  const o = Math.min(1, sh / 0.08) * (1 - sv((sh - 0.7) / 0.5));
  if (sh < 0 || o <= 0) return;
  g.lineCap = "round"; anel(g, c, raio, FRI, 0.85 * o, raio * 0.12);
  g.strokeStyle = `rgba(240,251,255,${o})`; g.lineWidth = raio * 0.05;
  for (let i = 0; i < 12; i++) { const an = i / 12 * T2 + 0.2, p = roda(c, an, raio); linha(g, p, roda(p, an + (i % 2 ? 0.5 : -0.4), raio * (0.16 + 0.12 * (i % 3)))); }
}
