/**
 * O desenho do ataque na tela de cima: clarão, tiro, golpe, escudo e faíscas.
 * Valores das pranchetas ATD-Juntos e ATE-Defesas, feitas a 64 px por metro:
 * as larguras fixas acompanham o zoom a partir daí. Quem mexe os tokens e
 * mostra a etiqueta é o `pintorDoCombate`.
 */

import type { PM } from "../area";
import { type CenaMontada, lim, type LinhaMontada, posesDaCena, sai, sv, VARRE } from "./motor";

type Tela = CanvasRenderingContext2D;
type Pt = [number, number];
type Faisca = [angulo: number, alcance: number, largura: number];
export interface Vista { /** Pixels por metro. */ k: number; /** Do mapa, em metros, para a tela. */ P: (p: PM) => Pt; /** Pontos da tela por pixel do desenho. */ dpr: number }
interface Tamanhos { rt: number; k: number; /** Larguras fixas. */ w: number; /** Desfoque da sombra, que não segue a escala da tela. */ b: number }

const T2 = Math.PI * 2;
const QUE = "255,244,214", AMB = "255,180,92", VER = "255,107,125", AZU = "92,200,255", ROS = "255,226,231", GEL = "226,246,255", LASCA = "226,178,120";
/** Corrido até o fim, o tiro ainda deixa um risco no ar. */
const INTEIRO = 1e5;

/** Um risco de luz ao longo do caminho: a cabeça está em `x` (0 a 1) e a cauda some atrás dela. */
function risco(g: Tela, ps: readonly Pt[], x: number, comp: number, larg: number, op: number) {
  const medidas = ps.slice(1).map((p, i) => Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1])), L = medidas.reduce((a, b) => a + b, 0), xh = lim(x, 0, 1), xt = lim(x - comp / L, 0, 1);
  if (L < 1 || op <= 0.01 || xh <= xt) return;
  /** Os trechos do caminho entre a cauda e a cabeça, e quanto do risco já passou em cada ponta. */
  const trechos: { c: Pt; h: Pt; de: number; ate: number }[] = [];
  let antes = 0;
  medidas.forEach((m, i) => {
    const a = antes / L, b = (antes + m) / L, p = ps[i], q = ps[i + 1], ini = Math.max(xt, a), fim = Math.min(xh, b);
    antes += m;
    if (fim <= ini) return;
    const em = (v: number): Pt => { const f = (v - a) / (b - a); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; };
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
    g.strokeStyle = tons[i][tom]; g.lineWidth = largura; g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(h[0], h[1]); g.stroke();
  });
  passar("halo", larg * 3.4);
  passar("fio", larg);
}

/** O clarão na boca da arma: uma língua para a frente e duas de lado. */
function boca(g: Tela, p: Pt, fi: number, { rt, w: esc }: Tamanhos, s: number) {
  const a = 1 - s / 0.085;
  if (s < 0 || a <= 0) return;
  const e = sai(s / 0.04), r = rt * (0.3 + 0.28 * e), h = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
  h.addColorStop(0, `rgba(${QUE},${a})`); h.addColorStop(0.4, `rgba(${AMB},${0.6 * a})`); h.addColorStop(1, `rgba(${AMB},0)`);
  g.fillStyle = h; g.beginPath(); g.arc(p[0], p[1], r, 0, T2); g.fill();
  g.lineCap = "round"; g.strokeStyle = `rgba(${QUE},${a})`;
  for (const [an, l, w] of [[0, 0.9, 2.2], [1.2, 0.4, 1.5], [-1.2, 0.4, 1.5]]) {
    const d = fi + an, L = rt * l * (0.45 + 0.55 * e);
    g.lineWidth = w * esc; g.beginPath(); g.moveTo(p[0] + Math.cos(d) * rt * 0.06, p[1] + Math.sin(d) * rt * 0.06); g.lineTo(p[0] + Math.cos(d) * L, p[1] + Math.sin(d) * L); g.stroke();
  }
}

function faiscas(g: Tela, p: Pt, dir: number, { rt, w: esc }: Tamanhos, sh: number, cor: string, lista: readonly Faisca[], dur: number) {
  if (sh < 0 || sh > dur) return;
  const e = sai(sh / (dur * 0.62)), a = 1 - sh / dur;
  g.lineCap = "round";
  for (const [an, l, w] of lista) {
    const d = dir + an, r1 = rt * l * e, r0 = r1 * 0.45 + rt * 0.05, x0 = p[0] + Math.cos(d) * r0, y0 = p[1] + Math.sin(d) * r0, x1 = p[0] + Math.cos(d) * r1, y1 = p[1] + Math.sin(d) * r1;
    const c = g.createLinearGradient(x0, y0, x1, y1);
    c.addColorStop(0, `rgba(${cor},${0.25 * a})`); c.addColorStop(1, `rgba(255,255,255,${a})`);
    g.strokeStyle = c; g.lineWidth = w * esc; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
}

/** Uma luz redonda que some do centro para fora. */
function clarao(g: Tela, p: Pt, r: number, tons: readonly (readonly [number, string])[]) {
  const q = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
  for (const [em, cor] of tons) q.addColorStop(em, cor);
  g.fillStyle = q; g.beginPath(); g.arc(p[0], p[1], r, 0, T2); g.fill();
}

/** Quem bloqueou: um arco curto virado para o golpe. */
function escudo(g: Tela, B: Pt, raio: number, fi: number, { rt, b }: Tamanhos, sh: number) {
  const a = sh < 0 ? sv((sh + 0.04) / 0.04) * 0.55 : 1 - sv((sh - 0.12) / 0.36);
  if (a <= 0) return;
  const an = fi + Math.PI, R = raio + rt * 0.3, e = sh < 0 ? 0 : 1 - sai(sh / 0.12);
  g.save(); g.lineCap = "round"; g.shadowColor = `rgba(${AZU},.9)`; g.shadowBlur = 14 * a * b; g.strokeStyle = `rgba(${AZU},${a})`; g.lineWidth = rt * (0.1 + 0.09 * e); g.beginPath(); g.arc(B[0], B[1], R, an - 0.72, an + 0.72); g.stroke(); g.restore();
  g.lineCap = "round"; g.strokeStyle = `rgba(${GEL},${a * (0.5 + 0.5 * e)})`; g.lineWidth = rt * 0.04; g.beginPath(); g.arc(B[0], B[1], R, an - 0.64, an + 0.64); g.stroke();
}

/** Aparar: a arma de quem se defende entra no caminho do golpe e as duas se cruzam. */
function choque(g: Tela, p: Pt, fi: number, t: Tamanhos, z: number) {
  const { rt, b } = t, en = sai((z + 0.04) / 0.04), a = z < 0 ? en : 1 - sv((z - 0.08) / 0.17);
  if (z < -0.04 || a <= 0) return;
  const be = fi + Math.PI + 0.09 + 0.8 * (1 - en), tr = z > 0 ? rt * 0.05 * Math.exp(-26 * z) * Math.sin(T2 * 15 * z) : 0, c = Math.cos(be), q = Math.sin(be);
  const b0 = [p[0] - c * rt * 0.5 - q * tr, p[1] - q * rt * 0.5 + c * tr], b1 = [p[0] + c * rt * 0.62 - q * tr, p[1] + q * rt * 0.62 + c * tr];
  g.save(); g.lineCap = "round"; g.shadowColor = `rgba(${AZU},.9)`; g.shadowBlur = 12 * a * b; g.strokeStyle = `rgba(${AZU},${0.85 * a})`; g.lineWidth = rt * 0.13; g.beginPath(); g.moveTo(b0[0], b0[1]); g.lineTo(b1[0], b1[1]); g.stroke(); g.restore();
  g.lineCap = "round"; g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = rt * 0.055; g.beginPath(); g.moveTo(b0[0], b0[1]); g.lineTo(b1[0], b1[1]); g.stroke();
  if (z < 0) return;
  const f = 1 - z / 0.16;
  if (f > 0) clarao(g, p, rt * (0.6 + 0.65 * sai(z / 0.08)), [[0, `rgba(255,255,255,${f})`], [0.35, `rgba(${GEL},${0.7 * f})`], [1, `rgba(${AZU},0)`]]);
  faiscas(g, p, fi - Math.PI / 2, t, z, AZU, [[-2.2, 0.62, 1.6], [-1.25, 1.02, 2.1], [-0.5, 0.72, 1.7], [0.2, 1.25, 2.2], [0.95, 0.78, 1.7], [1.9, 0.58, 1.6]], 0.24);
}

/** O golpe parou na cobertura ou o tiro bateu nela: clarão, lascas e a marca no objeto. */
function naCobertura(g: Tela, p: Pt, fi: number, t: Tamanhos, sh: number) {
  if (sh < 0) return;
  const { rt } = t, a = 1 - sh / 0.18;
  if (a > 0) clarao(g, p, rt * 0.7, [[0, `rgba(${QUE},${0.9 * a * a})`], [0.4, `rgba(${AMB},${0.5 * a})`], [1, `rgba(${AMB},0)`]]);
  faiscas(g, p, fi + Math.PI, t, sh, LASCA, [[-1.2, 0.5, 1.6], [-0.62, 0.82, 1.9], [-0.1, 0.6, 1.6], [0.45, 0.88, 1.9], [1.15, 0.5, 1.6]], 0.26);
  const o = 1 - sv((sh - 0.12) / 0.5), m = rt * 0.24;
  if (o > 0) { g.lineCap = "round"; g.strokeStyle = `rgba(255,236,204,${o})`; g.lineWidth = rt * 0.09; g.beginPath(); g.moveTo(p[0] + Math.sin(fi) * m, p[1] - Math.cos(fi) * m); g.lineTo(p[0] - Math.sin(fi) * m, p[1] + Math.cos(fi) * m); g.stroke(); }
}

/** O golpe: um arco que varre a frente de quem ataca e deixa o corte no alvo. */
function corte(g: Tela, A: Pt, B: Pt, l: LinhaMontada, t: Tamanhos, s: number, des: Pt, dcv: Pt) {
  if (s < 0 || !l.arco) return;
  const { arco, angulo: fi } = l, { rt, k } = t, R = arco.raio * k, AB = arco.abertura, { tc } = arco, th0 = fi - AB, para = arco.para && s > tc, ths = th0 + 2 * AB * sv(tc / VARRE);
  // Parado no caminho, o arco recua um pouco e some.
  const th = para ? ths - 0.2 * sai((s - tc) / 0.09) : th0 + 2 * AB * sv(s / VARRE), fim = para ? 1 - sai((s - tc) / 0.15) : s > VARRE ? 1 - sai((s - VARRE) / 0.17) : 1;
  if (fim > 0) {
    const N = 28, ras = !para && s > VARRE ? 2 * AB : 1.3;
    g.lineCap = "butt";
    for (let j = 0; j < N; j++) {
      const q0 = Math.max(th0, th - ras * (1 - j / N)), q1 = th - ras * (1 - (j + 1) / N);
      if (q1 <= th0) continue;
      const w = Math.pow(Math.sin(Math.PI * lim(((q0 + q1) / 2 - th0) / (2 * AB), 0, 1)), 0.7), al = Math.pow((j + 1) / N, 1.6) * fim;
      g.strokeStyle = `rgba(${AMB},${0.28 * al})`; g.lineWidth = rt * 0.5 * w + 1; g.beginPath(); g.arc(A[0], A[1], R, q0, q1 + 0.012); g.stroke();
      g.strokeStyle = `rgba(${QUE},${al})`; g.lineWidth = rt * 0.24 * w * (0.45 + 0.55 * fim) + 0.6; g.beginPath(); g.arc(A[0], A[1], R, q0, q1 + 0.012); g.stroke();
    }
  }
  const p: Pt = [A[0] + Math.cos(ths) * R, A[1] + Math.sin(ths) * R], sc = s - tc;
  if (l.fim === "apara") return choque(g, p, fi, t, sc);
  if (l.fim === "bloqueia") {
    escudo(g, [B[0] + des[0], B[1] + des[1]], l.alvo.raio * k, fi + arco.escudo, t, sc);
    return faiscas(g, p, fi + Math.PI, { ...t, rt: rt * 0.8 }, sc, AZU, [[-1.35, 0.5, 1.5], [1.3, 0.44, 1.4], [-0.6, 0.36, 1.3]], 0.2);
  }
  if (l.fim === "cobre") return naCobertura(g, [p[0] + dcv[0], p[1] + dcv[1]], fi, t, sc);
  const o = 1 - sv((sc - 0.08) / 0.45);
  if (l.fim !== "acerta" || sc < 0 || o <= 0) return;
  // O corte anda com o alvo.
  g.save(); g.translate(des[0], des[1]); g.beginPath(); g.arc(B[0], B[1], l.alvo.raio * k * 0.95, 0, T2); g.clip(); g.lineCap = "butt";
  g.strokeStyle = `rgba(${VER},${o})`; g.lineWidth = rt * 0.12; g.beginPath(); g.arc(A[0], A[1], R, fi - AB, fi + AB); g.stroke();
  g.strokeStyle = `rgba(255,255,255,${o * (1 - sv(sc / 0.22))})`; g.lineWidth = rt * 0.05; g.beginPath(); g.arc(A[0], A[1], R, fi - AB, fi + AB); g.stroke(); g.restore();
  faiscas(g, [A[0] + Math.cos(fi) * R, A[1] + Math.sin(fi) * R], fi + Math.PI / 2, t, sc, VER, [[-0.55, 0.6, 1.6], [0.08, 0.85, 1.8], [0.6, 0.5, 1.5]], 0.24);
}

/** Um disparo: o clarão, o tiro no ar e o que acontece onde ele chega. */
function tiro(g: Tela, l: LinhaMontada, h: LinhaMontada["tiros"][number], B: Pt, t: Tamanhos, v: Vista, s: number, des: Pt, dcv: Pt) {
  const { rt, k } = t, fi = l.angulo, st = s - h.t0, sh = s - h.t1;
  if (st < 0) return;
  const larg = Math.max(1.6 * Math.min(1, t.w), k * 0.036), ida = h.ida.map(v.P), p1 = ida[ida.length - 1];
  boca(g, ida[0], Math.atan2(l.saida.y, l.saida.x), t, st);
  if (h.alem) {
    // Não pegou: passa raspando e some mais adiante. Sem quina, o caminho é uma reta só.
    const x = st / (h.t2 - h.t0), fim = v.P(h.alem), todo = l.fim === "desvia" ? [...ida, fim] : [...ida.slice(0, -1), fim];
    if (x < 1) risco(g, todo, x, k * 1.5, larg, 1 - sv((x - 0.7) / 0.3));
    if (sh >= 0) risco(g, todo, Math.min(x, 1), INTEIRO, larg * 0.6, 0.42 * (1 - sh / 0.16));
    if (l.fim === "desvia") faiscas(g, p1, fi + Math.PI, { ...t, rt: rt * 0.8 }, sh, AZU, [[-1.35, 0.5, 1.5], [1.3, 0.44, 1.4], [-0.6, 0.36, 1.3]], 0.2);
    return;
  }
  if (sh < 0) risco(g, ida, st / (h.t1 - h.t0), k * 1.5, larg, 1); else risco(g, ida, 1, INTEIRO, larg * 0.6, 0.5 * (1 - sh / 0.16));
  if (l.fim === "cobre") return naCobertura(g, [p1[0] + dcv[0], p1[1] + dcv[1]], fi, t, sh);
  const Bm: Pt = [B[0] + des[0], B[1] + des[1]];
  if (l.fim !== "acerta") {
    escudo(g, Bm, l.alvo.raio * k, fi, t, sh);
    if (sh < 0) return;
    // O desvio sobe na tela.
    const r1 = fi + Math.PI - 0.95, r2 = fi + Math.PI + 0.95, rd = Math.sin(r1) < Math.sin(r2) ? r1 : r2, x = sh / 0.12;
    if (x < 1) risco(g, [p1, [p1[0] + Math.cos(rd) * k * 1.35, p1[1] + Math.sin(rd) * k * 1.35]], sai(x), k * 0.55 * (1 - 0.6 * x), larg * 0.85, 0.85 * (1 - x));
    return faiscas(g, p1, fi + Math.PI, { ...t, rt: rt * 0.8 }, sh, AZU, [[-1.35, 0.5, 1.5], [1.3, 0.44, 1.4], [-0.6, 0.36, 1.3]], 0.2);
  }
  if (sh < 0) return;
  impacto(g, p1, t, sh);
  faiscas(g, p1, fi + Math.PI, t, sh, VER, [[-1.05, 0.5, 1.6], [-0.5, 0.72, 1.8], [-0.08, 0.58, 1.5], [0.42, 0.78, 1.8], [0.98, 0.46, 1.5]], 0.24);
  if (l.parado) return;
  // A marca: o trecho do anel onde o tiro entrou fica aceso um instante.
  const o = 1 - sv((sh - 0.1) / 0.42), an = Math.atan2(p1[1] - B[1], p1[0] - B[0]);
  if (o > 0) { g.lineCap = "round"; g.strokeStyle = `rgba(255,240,243,${o})`; g.lineWidth = rt / 9.8 * 2.1; g.beginPath(); g.arc(Bm[0], Bm[1], l.alvo.raio * k, an - 0.3, an + 0.3); g.stroke(); }
}

function impacto(g: Tela, p: Pt, { rt }: Tamanhos, sh: number) {
  const a = 1 - sh / 0.2;
  if (a > 0) clarao(g, p, rt * 0.75, [[0, `rgba(${ROS},${0.8 * a * a})`], [0.35, `rgba(${VER},${0.55 * a})`], [1, `rgba(${VER},0)`]]);
}

/** Quem olha não pode saber de onde veio: o golpe só estoura no alvo, para todos os lados. */
function semOrigem(g: Tela, l: LinhaMontada, B: Pt, t: Tamanhos, s: number) {
  if (l.fim !== "acerta" || l.parado) return;
  for (const { t1 } of l.tiros) {
    const sh = s - t1;
    if (sh < 0) continue;
    impacto(g, B, t, sh);
    faiscas(g, B, 0, t, sh, VER, [[0.3, 1.3, 1.6], [1.4, 1.15, 1.5], [2.5, 1.35, 1.8], [3.5, 1.1, 1.5], [4.6, 1.3, 1.8], [5.6, 1.2, 1.5]], 0.24);
  }
}

/** Desenha a cena no instante `s`; antes de começar, nada. */
export function pintarCena(g: Tela, m: CenaMontada, s: number, v: Vista) {
  const { cena: { de }, rt, linhas } = m, { corpos, objetos } = posesDaCena(m, s), w = Math.max(0.7, v.k / 64);
  const t: Tamanhos = { rt: rt * v.k, k: v.k, w, b: (v.dpr / 2) * (v.k / 64) };
  for (const l of linhas) {
    const B = v.P(l.alvo.em), pose = l.parado ? undefined : corpos.get(l.alvo.id), o = l.cobertura?.objeto ? objetos.get(l.cobertura.objeto) : undefined;
    const des: Pt = pose ? [pose.dx * v.k, pose.dy * v.k] : [0, 0], dcv: Pt = o ? [o.x * v.k, o.y * v.k] : [0, 0];
    if (!de) semOrigem(g, l, B, t, s);
    else if (l.arco) corte(g, v.P(de.em), B, l, t, s - l.tiros[0].t0, des, dcv);
    else for (const h of l.tiros) tiro(g, l, h, B, t, v, s, des, dcv);
  }
}

/** O retângulo da tela que a cena pode tocar, com a folga das faíscas. */
export function caixaDaCena(m: CenaMontada, v: Vista): { x: number; y: number; l: number; a: number } {
  const folga = 2.2 * m.rt * v.k + 12, ps = m.linhas.flatMap((l) => [v.P(l.alvo.em), ...(m.cena.de ? [v.P(m.cena.de.em)] : []), ...l.tiros.flatMap((h) => [...h.ida, ...(h.alem ? [h.alem] : [])].map(v.P))]);
  const reto = Math.max(0, ...m.linhas.map((l) => (l.arco ? l.arco.raio * v.k : 0)));
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]), x = Math.min(...xs) - folga - reto, y = Math.min(...ys) - folga - reto;
  return { x, y, l: Math.max(...xs) + folga + reto - x, a: Math.max(...ys) + folga + reto - y };
}
