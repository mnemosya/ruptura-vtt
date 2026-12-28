/**
 * O desenho do sucesso crítico: a lâmina de luz que atravessa o impacto
 * enquanto o quadro está parado, e o efeito de cada propriedade. Curvas e
 * números das pranchetas ATR (opção B) e ATS (opção E), a 64 px por metro.
 */

import type { LinhaMontada } from "./motor";
import { acaso, type CenaMontada, lim, sai, sv } from "./motor";
import { CAIU_EM, PARADA } from "./criticos";
import { anelDe, clarao, dali, GEL, linha, meio, type NaTela, type Pt, QUE, ROS, type Tamanhos, type Tela, T2, virado, type Vista } from "./pincel";
import { corridoAte } from "./relogio";

const SG1 = "112,8,26", SG2 = "206,28,50", SG3 = "255,160,172", FG1 = "255,84,24", FG2 = "255,160,42", FG3 = "255,234,156";
/** Onde o golpe pegou, para onde ia e onde o corpo está agora. */
interface Geo { u: Pt; n: Pt; fi: number; /** O raio do corpo. */ R: number; B: Pt; M: Pt; t: Tamanhos }

const dura = (z: number, fim: number) => (z < 0 ? 0 : Math.min(1, z / 0.12) * (1 - sv((z - fim) / 0.4)));
const vibra = (s: number, i: number) => 0.5 + 0.28 * Math.sin(s * 21 + i * 2.4) + 0.22 * Math.sin(s * 12.3 + i * 4.1);

/** `zr`: segundos do relógio desde o golpe, com a parada. */
function corteDeLuz(g: Tela, { u, n, R, B, t: { rt } }: Geo, zr: number, comLado: boolean) {
  if (zr < 0 || zr > PARADA + 0.18) return;
  const a = zr < PARADA ? 1 : 1 - (zr - PARADA) / 0.18, p = comLado ? dali(B, u, -R) : B, L = rt * (2.3 + 1.3 * sai(zr / (PARADA + 0.18)));
  for (const [cor, m, op] of [[ROS, 3.6, 0.3], ["255,255,255", 1, 1]] as const) {
    const w = rt * 0.075 * m * a;
    g.fillStyle = `rgba(${cor},${op * a})`; g.beginPath();
    [dali(p, n, L), dali(p, u, w), dali(p, n, -L), dali(p, u, -w)].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fill();
  }
}
/** Contusão: a pancada sai pelo outro lado. */
function pancada(g: Tela, { fi, R, B, t: { w } }: Geo, z: number) {
  if (z < 0 || z > 0.36) return;
  g.lineCap = "round";
  [1.3, 1.52, 1.74].forEach((r, i) => {
    const zz = z - i * 0.035;
    if (zz < 0) return;
    g.strokeStyle = `rgba(255,240,243,${(1 - z / 0.36) * (1 - i * 0.25)})`; g.lineWidth = (3 - i * 0.7) * w;
    g.beginPath(); g.arc(B[0], B[1], R * (r + 0.28 * sai(zz / 0.3)), fi - 0.5 + i * 0.08, fi + 0.5 - i * 0.08); g.stroke();
  });
}
/** Ofuscamento: depois do clarão, um risco de luz fica atravessado na vista. */
function riscoDeLuz(g: Tela, { R, M, t: { w } }: Geo, z: number, s: number) {
  if (z < 0.1 || z > 2.2) return;
  const a = Math.min(1, (z - 0.1) / 0.1) * (1 - sv((z - 1.1) / 1.1)) * (0.82 + 0.18 * Math.sin(s * 31)), L = R * (2.5 - 0.8 * sv(z / 2.2));
  g.save(); g.translate(M[0], M[1]); g.scale(1, 0.1); clarao(g, [0, 0], L, [[0, `rgba(${QUE},${0.75 * a})`], [1, `rgba(${QUE},0)`]]); g.restore();
  const q = g.createLinearGradient(M[0] - L, 0, M[0] + L, 0);
  q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.5, `rgba(255,255,255,${a})`); q.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = q; g.fillRect(M[0] - L, M[1] - 1.1 * w, 2 * L, 2.2 * w);
}
/** Precisão: o tiro passa limpo pelo centro e segue como uma agulha. `fim`: onde ela acaba. */
function agulha(g: Tela, { u, R, B, M, t: { w } }: Geo, z: number, fim: Pt) {
  if (z < 0 || z > 0.55) return;
  const a = 1 - sv((z - 0.14) / 0.4), p0 = dali(B, u, R), p1 = meio(p0, fim, sai(z / 0.1)), zc = z / 0.26;
  if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.5) {
    const q = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
    q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, "rgba(255,255,255,0)");
    g.lineCap = "butt"; g.strokeStyle = q; g.lineWidth = 1.5 * w; linha(g, p0, p1);
  }
  if (zc < 1) {
    anelDe(g, M, R * 0.55 * (1 - sai(zc)), "255,255,255", 0.95 * (1 - zc * zc), 1.4 * w);
    g.fillStyle = `rgba(255,255,255,${1 - zc})`; g.beginPath(); g.arc(M[0], M[1], 2.2 * w, 0, T2); g.fill();
  }
}
/** O ícone Sword do Lucide, com contorno escuro. */
const ESPADA = "M9.5 17.5 21 6V3h-3L6.5 14.5 M11 19l-6-6 M8 16l-4 4 M5 21l-2-2";
function marcador(g: Tela, p: Pt, e: number, gi: number, w: number) {
  g.save(); g.translate(p[0], p[1]); g.scale(e * w, e * w);
  g.fillStyle = "#0f2735"; g.beginPath(); g.arc(0, 0, 15, 0, T2); g.fill();
  g.strokeStyle = `rgba(${GEL},.7)`; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 14.5, 0, T2); g.stroke();
  g.rotate(gi); g.scale(17 / 24, 17 / 24); g.translate(-12, -12); g.lineCap = g.lineJoin = "round";
  const d = new Path2D(ESPADA);
  for (const [cor, larg] of [["#0d141b", 4.8], ["#e8f4fb", 2.2]] as const) { g.strokeStyle = cor; g.lineWidth = larg; g.stroke(d); }
  g.restore();
}
/** Desarme: o item é arrancado da mão, quica e para em `p2`; daí em diante, o marcador do mapa fica no lugar. */
function itemCai(g: Tela, { u, n, R, B, t: { rt, w } }: Geo, z: number, p2: Pt) {
  if (z < 0) return;
  const p0 = dali(B, n, R * 0.75), p1 = dali(dali(p2, n, -rt * 0.4), u, -rt * 0.2), v1 = Math.min(1, z / 0.32), v2 = lim((z - 0.32) / 0.18, 0, 1);
  if (z < CAIU_EM + 0.08) {
    const p = v1 < 1 ? meio(p0, p1, v1) : meio(p1, p2, sai(v2)), alt = v1 < 1 ? Math.sin(Math.PI * v1) : 0.3 * Math.sin(Math.PI * v2);
    g.fillStyle = "rgba(4,10,14,.4)"; g.beginPath(); g.arc(p[0] + 2 * w, p[1] + 4 * w, 14 * w, 0, T2); g.fill();
    marcador(g, [p[0], p[1] - 14 * alt * w], 1 + 0.22 * alt, v1 < 1 ? 1.2 + (1 - v1) * 11 : (1 - sai(v2)) * 1.2, w);
  }
  [0.32, 0.5].forEach((em, i) => { const zz = z - em; if (zz > 0 && zz < 0.26) anelDe(g, i ? p2 : p1, (4 + (i ? 9 : 15) * sai(zz / 0.26)) * w, GEL, 0.7 * (1 - zz / 0.26), 1.2 * w); });
}
/** Empurrão: a freada, do lado para onde o corpo foi. */
function freada(g: Tela, { fi, R, M, t: { w } }: Geo, z: number) {
  const zs = z - 0.3;
  if (zs <= 0 || zs >= 0.34) return;
  g.lineCap = "round";
  [1.26, 1.46].forEach((r, i) => { g.strokeStyle = `rgba(${GEL},${(1 - zs / 0.34) * (1 - i * 0.35)})`; g.lineWidth = (2.4 - i * 0.8) * w; g.beginPath(); g.arc(M[0], M[1], R * (r + 0.2 * sai(zs / 0.34)), fi - 0.55, fi + 0.55); g.stroke(); });
}
/** Sangramento: o corte fica aberto no alvo e o sangue escorre dele. */
function corteQueSangra(g: Tela, { u, R, M, t: { w, b } }: Geo, z: number) {
  const a = 1 - sv((z - 2.57) / 0.36), L = R * 0.8 * sai(z / 0.1);
  if (z < 0 || a <= 0 || L < 1) return;
  const c: Pt = [M[0] - u[0] * R * 0.1, M[1] - u[1] * R * 0.1 - R * 0.22], d = virado(-0.5), lg = 2.3 * w, bate = Math.pow(Math.max(0, Math.sin(z * T2 / 0.62)), 8);
  g.save(); g.globalAlpha *= a;
  // O sangue desce do corte em fios que afinam e terminam em gota.
  ([[-0.8, 19, 0.15, 1.7], [-0.38, 10, 0.5, 1.3], [0.06, 26, 0.28, 2], [0.5, 14, 0.7, 1.5], [0.84, 7, 0.95, 1.2]] as const).forEach(([em, lm, t0, wt], i) => {
    const l = lm * (1 - Math.exp(-1.2 * Math.max(0, z - t0)));
    if (l < 0.5) return;
    const [x, y] = dali(c, d, L * em), rh = (wt + 0.8) * w, wb = wt * 0.5 * w, wc = wt * w, yf = y + l * w;
    g.fillStyle = `rgb(${SG2})`; g.beginPath(); g.moveTo(x - wc, y); g.lineTo(x + wc, y); g.lineTo(x + wb, yf); g.lineTo(x - wb, yf); g.closePath(); g.fill();
    g.fillStyle = "rgb(228,42,64)"; g.beginPath(); g.arc(x, yf, rh, 0, T2); g.fill();
    g.fillStyle = `rgba(${SG3},.9)`; g.beginPath(); g.arc(x - rh * 0.35, yf - rh * 0.35, rh * 0.3, 0, T2); g.fill();
    const zk = (z - t0 - 1) % 1.05;
    if (i % 2 === 0 && z - t0 > 1 && zk < 0.4) { const q = zk / 0.4; g.fillStyle = `rgba(${SG2},${1 - q})`; g.beginPath(); g.arc(x, yf + rh + 15 * q * q * w, 1.9 * w, 0, T2); g.fill(); }
  });
  const a0 = dali(c, d, -L), a1 = dali(c, d, L);
  g.shadowColor = "rgba(255,40,70,.9)"; g.shadowBlur = (4 + 7 * bate) * b; g.fillStyle = "rgb(232,46,68)";
  g.beginPath(); g.moveTo(a0[0], a0[1]); g.quadraticCurveTo(...dali(c, d, 0, lg * 2), a1[0], a1[1]); g.quadraticCurveTo(...dali(c, d, 0, -lg * 2), a0[0], a0[1]); g.closePath(); g.fill();
  g.shadowBlur = 0; g.lineCap = "round"; g.strokeStyle = `rgb(${SG1})`; g.lineWidth = 1.5 * w; linha(g, dali(c, d, -L * 0.78), dali(c, d, L * 0.78));
  g.restore();
}
/** Uma língua de fogo: da base, na direção `an`, com meia largura `w` e altura `h`; `cv` entorta a ponta. */
function lingua(g: Tela, b: Pt, an: number, w: number, h: number, cv: number) {
  const [dx, dy] = virado(an), P = (x: number, y: number): Pt => [b[0] - dy * x + dx * y, b[1] + dx * x + dy * y], k = cv >= 0 ? 1 : -1, a = P(-w, 0);
  g.beginPath(); g.moveTo(a[0], a[1]);
  g.bezierCurveTo(...P(-w * (1.3 - 0.25 * k), h * 0.34), ...P(cv - w * 0.5, h * 0.7), ...P(cv, h));
  g.bezierCurveTo(...P(cv + w * 0.5, h * 0.7), ...P(w * (1.3 + 0.25 * k), h * 0.34), ...P(w, 0));
  g.quadraticCurveTo(...P(0, -w * 0.8), a[0], a[1]); g.closePath();
}
function labareda(g: Tela, b: Pt, an: number, w: number, h: number, cv: number, op: number) {
  if (h < 1 || op <= 0) return;
  for (const [cor, fw, fh, fa] of [[FG1, 1, 1, 0.9], [FG2, 0.62, 0.7, 0.95], [FG3, 0.3, 0.4, 1]] as const) { g.fillStyle = `rgba(${cor},${fa * op})`; lingua(g, b, an, w * fw, h * fh, cv * fh); g.fill(); }
}
/** Queimadura: o fogo sobe por trás do alvo. */
function fogoAtras(g: Tela, { R, M, t: { b } }: Geo, z: number, s: number) {
  const a = dura(z - 0.04, 2.25);
  if (a <= 0) return;
  const c: Pt = [M[0], M[1] - R * 0.5], q = g.createRadialGradient(c[0], c[1], R * 0.6, c[0], c[1], R * 2.5);
  q.addColorStop(0, `rgba(${FG1},${0.42 * a})`); q.addColorStop(1, `rgba(${FG1},0)`);
  g.fillStyle = q; g.beginPath(); g.arc(c[0], c[1], R * 2.5, 0, T2); g.fill();
  g.save(); g.shadowColor = `rgba(${FG1},${0.8 * a})`; g.shadowBlur = 8 * b;
  [-1.02, 0.98, -0.66, 0.62, -0.3, 0.3, 0].forEach((x, i) => {
    const liga = sai((z - 0.04 - 0.035 * i) / 0.3), h = R * (1.75 + 0.6 * vibra(s, i + 3)) * (1 - 0.34 * Math.abs(x)) * liga;
    labareda(g, [M[0] + x * R, M[1] + R * 0.12], -Math.PI / 2 + 0.16 * Math.sin(s * 3.3 + i * 1.9), R * 0.34, h, h * 0.16 * Math.sin(s * 5.6 + i * 2.1), a);
  });
  g.restore();
}
/** Queimadura: e lambe a borda de baixo. */
function fogoNaFrente(g: Tela, { R, M, t: { rt, w, b } }: Geo, z: number, s: number) {
  const a = dura(z - 0.04, 2.25);
  if (a <= 0) return;
  g.strokeStyle = `rgba(${FG2},${0.75 * a})`; g.lineWidth = rt / 9.8 * 1.5; g.beginPath(); g.arc(M[0], M[1], R, 0, T2); g.stroke();
  g.save(); g.shadowColor = `rgba(${FG1},${0.7 * a})`; g.shadowBlur = 6 * b;
  [0.3, 2.84, 0.72, 2.42, 1.15, 1.99, 1.57].forEach((th, i) => {
    const liga = sai((z - 0.1 - 0.04 * i) / 0.3), h = R * (0.5 + 0.36 * vibra(s, i + 11)) * (i % 2 ? 0.8 : 1) * liga;
    labareda(g, dali(M, virado(th), R * 1.04), -Math.PI / 2 + 0.22 * Math.sin(s * 3.7 + i * 2.3), R * 0.2, h, h * 0.2 * Math.sin(s * 6.1 + i), 0.92 * a);
  });
  g.restore();
  for (let i = 0; i < 12; i++) {
    const v = s * 0.9 + acaso(i, 81), ph = v - Math.floor(v), x = M[0] + (acaso(i + Math.floor(v) * 13, 82) - 0.5) * R * 1.9 + Math.sin(s * 4 + i) * 3 * w, y = M[1] - R * (0.2 + 2.1 * ph);
    g.fillStyle = `rgba(${ph < 0.4 ? FG3 : FG2},${a * (1 - ph)})`; g.beginPath(); g.arc(x, y, (1.9 * (1 - ph) + 0.5) * w, 0, T2); g.fill();
  }
}

function geoDe(m: CenaMontada, { l, B, Bm, raio }: NaTela, t: Tamanhos, v: Vista, s: number): Geo {
  // Parado o corpo, o efeito vai aonde o token for.
  const agora = s >= m.assenta && !l.parado ? v.corpo?.(l) : null;
  return { u: [l.chegada.x, l.chegada.y], n: [l.lateral.x, l.lateral.y], fi: l.angulo, R: raio, B, M: agora ? v.P(agora) : Bm, t };
}
const comCritico = (alvos: readonly NaTela[]) => alvos.flatMap((n) => (n.l.critico ? [{ n, c: n.l.critico }] : []));

/** Por cima dos tokens. `corrido`: o relógio desde o começo da cena, com as paradas. */
export function pintarCriticos(g: Tela, m: CenaMontada, s: number, corrido: number, t: Tamanhos, v: Vista, alvos: readonly NaTela[]) {
  for (const { n, c } of comCritico(alvos)) {
    const G = geoDe(m, n, t, v, s), z = s - c.t, tem = (x: (typeof c.efeitos)[number]) => c.efeitos.includes(x);
    if (!n.l.parado) {
      if (tem("contusao")) pancada(g, G, z);
      if (tem("ofuscamento")) riscoDeLuz(g, G, z, s);
      if (tem("precisao")) agulha(g, G, z, v.P(c.agulha));
      if (tem("sangramento")) corteQueSangra(g, G, z);
      if (tem("queimadura")) fogoNaFrente(g, G, z, s);
      if (c.empurra) freada(g, G, z);
      if (c.cai) itemCai(g, G, z, v.P(c.cai));
    }
    corteDeLuz(g, G, corrido - corridoAte(c.t, m.paradas, m.inicio), !!m.cena.de);
  }
}
const arde = (l: LinhaMontada) => !l.parado && !!l.critico?.efeitos.includes("queimadura");
export const ardeNoChao = (m: CenaMontada): boolean => m.linhas.some(arde);
/** Por baixo dos tokens. */
export function pintarCriticosNoChao(g: Tela, m: CenaMontada, s: number, t: Tamanhos, v: Vista, alvos: readonly NaTela[]) {
  for (const { n, c } of comCritico(alvos)) if (arde(n.l)) fogoAtras(g, geoDe(m, n, t, v, s), s - c.t, s);
}
