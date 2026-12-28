/**
 * Esferas de Impacto (ESA-Distorcao): suspensas em volta de quem conjurou,
 * apontando para quem vão atacar, no voo e na batida. São só uma dobra no
 * mapa: cada uma redesenha entortado o que está atrás dela. Os números são os
 * da prancheta; medidas em metros. A órbita é a única magia com memória: as
 * esferas correm atrás do lugar delas.
 */

import type { CenaMontada } from "../motor";
import { type Caixa, emVolta, type Foto, type G, lim, type Pt, rnd, sai, T2, unir, vai } from "./base";

const CAR = "224,69,95", ROS = "255,226,231";
/** Raio da esfera, da volta e da volta de quem aponta, em raios do token; `sep`: entre duas que vão ao mesmo alvo. */
const RB = 0.29, R = 1.4, RM = 1.8, W = 9, MX = 0.3, EL = 11, FAT = RB / 0.34, SEP = 0.33 * Math.max(0.88, FAT * 1.36), VOLTA_S = 22;
/** Até onde a dobra vai, em raios da esfera. */
const RO = 1.42;
/** Do disparo à saída, enquanto ela recua; quanto recua. */
export const RECUA_S = 0.1;
const RECUO = 0.13;
const BATIDA_S = 0.5, SOME_S = 0.3, NASCE_S = 0.34;

export interface Orbita {
  /** O efeito. */ id: string;
  de: string; raio: number;
  /** Quantas estão suspensas, já sem as que saíram. */ n: number;
  /** As que já foram gastas num ataque que ainda não se viu, e a quem vão. */ presas: readonly { cena: string; alvos: readonly { id: string; q: number }[] }[];
  /** Já estavam ali quando a cena abriu. */ prontas?: boolean;
}
export interface TelaDasEsferas {
  g: G; t: number; /** Pontos da tela por metro. */ K: number; /** Um pixel do navegador, em metros. */ u: number;
  calmo: boolean;
  corpo: (id: string) => Pt | null;
  foto: (c: Pt, meia: number) => Foto | null;
}
interface Bola { a: number; va: number; R: number; vR: number; x: number; y: number; vx: number; vy: number; nt: number; al: string | null; fx: number; wl: number; o: number; ta: number; tR: number; gr: string }
interface Voo { cena: string; p0: Pt; p1: Pt; quina: Pt | null; u: Pt; lado: number; t0: number; T: number; /** Pega no alvo. */ ok: boolean; /** Passa e some. */ some: boolean; rb: number; raio: number }
interface Estado { o: Orbita; b: Bola[]; apaga: { p: Pt; t: number; rb: number }[]; fase: number; nid: number; w: Pt | null; n: number }

const dA = (a: number, b: number) => { let d = (b - a) % T2; if (d > Math.PI) d -= T2; if (d < -Math.PI) d += T2; return d; };
/** Embaixo do token fica a barra de PV: quem passa por ali abre a volta. */
const folga = (a: number) => 0.36 * vai((Math.sin(a) - 0.5) / 0.36);
const leque = (g: G, [x, y]: Pt, a0: number, f: (c: number) => string) => { const c = g.createConicGradient(a0, x, y); for (let i = 0; i <= 12; i++) c.addColorStop(i / 12, f(0.5 + 0.5 * Math.cos(i / 12 * T2))); return c; };
const aro = (g: G, [x, y]: Pt, r: number) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, T2); };

/** Redesenha um disco lendo cada raio `q` em `f(q)`; `f` negativo vira a imagem do avesso. */
function dobra(T: TelaDasEsferas, c: Pt, raio: number, f: (q: number) => number, gi: (q: number) => number, al: number) {
  const { g, K, u } = T, H = raio * al, ft = T.foto(c, H);
  if (!ft) return;
  const N = Math.round(lim(raio * K / 0.85, 10, 50)), [x, y] = c;
  for (let j = 0; j < N; j++) {
    const q = raio * (1 - j / N), s = f(q), a = lim(Math.abs(s), 0.4 * u, H), an = gi(q) + (s < 0 ? Math.PI : 0);
    g.save(); aro(g, c, q); g.clip(); g.translate(x, y); if (an) g.rotate(an);
    g.drawImage(ft.cv, (x - a - ft.x) * ft.K, (y - a - ft.y) * ft.K, 2 * a * ft.K, 2 * a * ft.K, -q, -q, 2 * q, 2 * q);
    g.restore();
  }
}
/** `s`: força da dobra. */
function distorce(T: TelaDasEsferas, c: Pt, r: number, fx: number, al: boolean, s: number) {
  const tt = T.calmo ? 0 : T.t, G0 = (al ? 3.9 : 3) + 0.5 * Math.sin(tt * (al ? 5 : 1.1) + fx), A = T.calmo ? 0 : al ? 0.2 : 0.13;
  dobra(T, c, r * RO, (q) => { const u = q / r; return u >= 1 ? q - r * 0.62 * s * vai((RO - u) / (RO - 1)) : q + (r * 2.5 * (0.55 * u + 0.45 * u * u * u) - q) * s; },
    (q) => { const u = q / r; return s * (G0 * Math.pow(Math.max(0, 1 - u / RO), 1.5) + A * Math.sin(tt * (al ? 12 : 3.4) + fx - u * 7) * vai((RO - u) / 0.5)); }, 1.8);
}
function bola(T: TelaDasEsferas, c: Pt, r: number, fx: number, al: boolean, op: number, s: number) {
  if (r < 0.6 * T.u || op <= 0.01) return;
  if (s > 0.02) distorce(T, c, r, fx, al, s * op);
  const { g, u } = T, px = Math.max(0.8 * u, r / 16), tt = T.calmo ? 0 : T.t, a0 = -2.2 + tt * (al ? 2.2 : 0.35) + fx * 0.3;
  g.save(); g.globalAlpha = op * Math.min(1, Math.max(0, s));
  const h = g.createRadialGradient(c[0], c[1], r * 0.72, c[0], c[1], r * 1.34); h.addColorStop(0, "rgba(2,8,14,0)"); h.addColorStop(0.42, "rgba(2,8,14,.34)"); h.addColorStop(1, "rgba(2,8,14,0)");
  g.fillStyle = h; aro(g, c, r * 1.34); g.fill();
  // a luz se separa na beira: branco de um lado, carmesim do outro
  g.lineWidth = px * 1.7; g.strokeStyle = leque(g, c, a0 + Math.PI, (k) => `rgba(${CAR},${(al ? 1 : 0.8) * Math.pow(k, al ? 2 : 3.4)})`); aro(g, c, r); g.stroke();
  g.lineWidth = px * 0.9; g.strokeStyle = leque(g, c, a0, (k) => `rgba(${ROS},${(al ? 1 : 0.6) * Math.pow(k, al ? 2.6 : 5)})`); aro(g, c, r - px * 0.3); g.stroke();
  g.restore();
}
/** O alvo afunda para o lado do golpe e volta, e uma dobra fina corre por ele. */
function batida(T: TelaDasEsferas, p: Pt, [ux, uy]: Pt, rt: number, s: number) {
  const { g, K, u, calmo } = T, [x, y] = p, c: Pt = [x + ux * rt * 0.55, y + uy * rt * 0.55];
  g.save();
  const fu = calmo ? 0 : 1.75 * Math.exp(-9.5 * s) * Math.sin(T2 * s / 0.27) * (1 - vai((s - 0.26) / 0.12)), am = fu * rt * 0.3, Rb = rt * 1.3;
  if (Math.abs(am) > 0.15 * u) {
    const H = Rb + Math.abs(am) + 2 * u, ft = T.foto(c, H), N = Math.round(lim(Math.abs(am) * K / 0.5, 6, 40));
    for (let j = 0; ft && j < N; j++) { const z = 1 - j / N, w = 1 - z * z, m = am * w * w; g.save(); aro(g, c, Rb * z); g.clip(); g.drawImage(ft.cv, (c[0] - H - ft.x) * ft.K, (c[1] - H - ft.y) * ft.K, 2 * H * ft.K, 2 * H * ft.K, c[0] - H + ux * m, c[1] - H + uy * m, 2 * H, 2 * H); g.restore(); }
  }
  const q = lim(s / 0.4, 0, 1), Ro = rt * (0.3 + 1.4 * sai(q)), w = rt * 0.3, f = (1 - q) * (1 - q) * w * 0.95;
  if (!calmo && f > 0.1 * u) {
    const ft = T.foto(p, Ro + w + 2 * u), N = Math.round(lim(2 * w * K / 1.1, 8, 26));
    g.save(); aro(g, p, Ro + w); if (Ro > w) g.arc(x, y, Ro - w, 0, T2, true); g.clip();
    for (let j = 0; ft && j < N; j++) { const z = Ro + w - 2 * w * j / N; if (z <= 0.5 * u) break; const k = Math.cos((z - Ro) / w * Math.PI / 2), a = Math.max(0.4 * u, z - f * k * k); g.save(); aro(g, p, z); g.clip(); g.drawImage(ft.cv, (x - a - ft.x) * ft.K, (y - a - ft.y) * ft.K, 2 * a * ft.K, 2 * a * ft.K, x - z, y - z, 2 * z, 2 * z); g.restore(); }
    g.restore();
  }
  // um clarão carmesim no ponto do golpe e o fio da onda, mais forte para onde ela vai
  const cl = 1 - lim(s / 0.2, 0, 1);
  if (cl > 0) { const h = g.createRadialGradient(x, y, 0, x, y, rt * 0.95); h.addColorStop(0, `rgba(${ROS},${0.75 * cl * cl})`); h.addColorStop(0.3, `rgba(${CAR},${0.6 * cl})`); h.addColorStop(1, `rgba(${CAR},0)`); g.fillStyle = h; aro(g, p, rt * 0.95); g.fill(); }
  const o = (1 - q) * (1 - q * 0.4), di = Math.atan2(uy, ux);
  g.lineWidth = Math.max(0.8 * u, rt * 0.085 * (1 - q)); g.strokeStyle = leque(g, p, di, (k) => `rgba(${CAR},${o * (0.3 + 0.7 * k)})`); aro(g, p, Ro + g.lineWidth); g.stroke();
  g.lineWidth = Math.max(0.6 * u, rt * 0.05 * (1 - q)); g.strokeStyle = leque(g, p, di, (k) => `rgba(${ROS},${o * Math.pow(k, 1.6)})`); aro(g, p, Ro); g.stroke();
  g.restore();
}

/** Onde a esfera está `s` segundos depois do disparo da cena. */
function noVoo(v: Voo, s: number): { p: Pt; d: number; x: number } {
  const x = (s - v.t0) / v.T, [ux, uy] = v.u;
  if (x < 0) { const r = RECUO * sai((s - v.t0 + RECUA_S) / RECUA_S); return { p: [v.p0[0] - ux * r, v.p0[1] - uy * r], d: Math.atan2(uy, ux), x: 0 }; }
  const e = Math.pow(lim(x, 0, 1), 1.45), a: Pt = [v.p0[0] - ux * RECUO, v.p0[1] - uy * RECUO], i = 1 - e;
  if (v.quina) {
    const d1 = Math.hypot(v.quina[0] - a[0], v.quina[1] - a[1]), d2 = Math.hypot(v.p1[0] - v.quina[0], v.p1[1] - v.quina[1]), z = e * (d1 + d2), [q, w, k] = z < d1 ? [a, v.quina, z / d1] : [v.quina, v.p1, (z - d1) / (d2 || 1)];
    return { p: [q[0] + (w[0] - q[0]) * k, q[1] + (w[1] - q[1]) * k], d: Math.atan2(w[1] - q[1], w[0] - q[0]), x };
  }
  const c: Pt = [(a[0] + v.p1[0]) / 2 - uy * v.lado * 2, (a[1] + v.p1[1]) / 2 + ux * v.lado * 2];
  return { p: [i * i * a[0] + 2 * i * e * c[0] + e * e * v.p1[0], i * i * a[1] + 2 * i * e * c[1] + e * e * v.p1[1]], d: Math.atan2(2 * i * (c[1] - a[1]) + 2 * e * (v.p1[1] - c[1]), 2 * i * (c[0] - a[0]) + 2 * e * (v.p1[0] - c[0])), x };
}

export function criarEsferas() {
  const estados = new Map<string, Estado>();
  let voos: Voo[] = [];
  /** Ataques cujas esferas já saíram: não contam mais como presas. */
  const saiu = new Set<string>();
  /** Ainda tem esfera apontada para um ataque que não se viu. */
  const espera = (o: Orbita) => o.presas.some((p) => !saiu.has(p.cena));
  const lugar = (E: Estado, b: Bola): Pt => [E.w![0] + b.R * E.o.raio * Math.cos(b.a) + b.x, E.w![1] + b.R * E.o.raio * Math.sin(b.a) + b.y];

  function passo(E: Estado, w: Pt | null, dt: number, t: number, calmo: boolean, corpo: TelaDasEsferas["corpo"]) {
    if (!w) { E.w = null; return; }
    const presas = E.o.presas.filter((p) => !saiu.has(p.cena)), n = Math.max(0, E.o.n) + presas.reduce((s, p) => s + p.alvos.reduce((k, a) => k + a.q, 0), 0);
    if (E.w && !calmo) { const dx = w[0] - E.w[0], dy = w[1] - E.w[1]; if (dx || dy) for (const b of E.b) { b.x -= dx; b.y -= dy; const h = Math.hypot(b.x, b.y); if (h > MX) { b.x *= MX / h; b.y *= MX / h; } } }
    E.w = w;
    let mudou = false, k = 0;
    while (E.b.length < n) { const id = E.nid++; E.b.push({ a: E.fase + E.b.length * T2 / n, va: 0, R: R * 0.7, vR: 0, x: 0, y: 0, vx: 0, vy: 0, nt: E.n < 0 ? -9 : t + k++ * 0.07, al: null, fx: rnd(id * 3.7 + 1) * T2, wl: EL * (1 + 0.5 * rnd(id * 5.3 + 2)), o: 0, ta: 0, tR: R, gr: "" }); mudou = true; }
    while (E.b.length > n) { const b = E.b.filter((q) => !q.al).pop() ?? E.b[E.b.length - 1]; E.b.splice(E.b.indexOf(b), 1); E.apaga.push({ p: lugar(E, b), t, rb: RB * E.o.raio }); mudou = true; }
    E.n = n;
    // quem aponta para quem: a mais perto vai
    const mira = presas.flatMap((p) => p.alvos).flatMap(({ id, q }) => { const c = corpo(id); return c ? [{ id, q, a: Math.atan2(c[1] - w[1], c[0] - w[0]) }] : []; });
    for (const b of E.b) if (b.al && !mira.some((q) => q.id === b.al)) { b.al = null; mudou = true; }
    const mi: Bola[] = [];
    for (const q of mira) {
      const tem = E.b.filter((b) => b.al === q.id);
      while (tem.length > q.q) { tem.pop()!.al = null; mudou = true; }
      while (tem.length < q.q) { const l = E.b.filter((b) => !b.al).sort((x, y) => Math.abs(dA(x.a, q.a)) - Math.abs(dA(y.a, q.a)))[0]; if (!l) break; l.al = q.id; tem.push(l); mudou = true; }
      tem.sort((x, y) => dA(q.a, x.a) - dA(q.a, y.a)).forEach((b, i) => { b.ta = q.a + (i - (tem.length - 1) / 2) * SEP; b.tR = RM; b.gr = q.id; mi.push(b); });
    }
    for (let z = 0; z < 14; z++) mi.forEach((p, i) => mi.forEach((q, j) => { if (j <= i) return; const d = dA(p.ta, q.ta), o = SEP * (p.gr === q.gr ? 1 : 1.55) - Math.abs(d); if (o > 1e-3) { const s = (d < 0 ? -1 : 1) * o / 2; p.ta -= s; q.ta += s; } }));
    const li = E.b.filter((b) => !b.al), ps = T2 / Math.max(1, li.length);
    if (!calmo) E.fase += dt * T2 / VOLTA_S;
    li.sort((x, y) => dA(E.fase, x.a) - dA(E.fase, y.a));
    if (mudou && li.length) { let sx = 0, sy = 0; li.forEach((b, i) => { sx += Math.cos(b.a - i * ps); sy += Math.sin(b.a - i * ps); b.o = i; }); if (sx || sy) E.fase = Math.atan2(sy, sx); }
    li.sort((x, y) => x.o - y.o).forEach((b, i) => { b.ta = E.fase + i * ps; b.tR = R; });
    for (const b of E.b) {
      const tR = b.tR + folga(b.a) * (b.al ? 0.4 : 1), f = b.al ? W * 1.5 : W;
      if (calmo) { b.a = b.ta; b.R = tR; b.x = b.y = 0; continue; }
      for (let z = 0; z < 2; z++) { const h = dt / 2; b.va += (f * f * dA(b.a, b.ta) - 1.7 * f * b.va) * h; b.a += b.va * h; b.vR += (f * f * (tR - b.R) - 1.7 * f * b.vR) * h; b.R += b.vR * h; b.vx += (-b.wl * b.wl * b.x - 1.5 * b.wl * b.vx) * h; b.x += b.vx * h; b.vy += (-b.wl * b.wl * b.y - 1.5 * b.wl * b.vy) * h; b.y += b.vy * h; }
    }
    E.apaga = E.apaga.filter((q) => t - q.t < SOME_S);
  }

  /** As esferas deste ataque deixam a órbita, uma atrás da outra, cada uma por um lado. */
  function disparar(m: CenaMontada, corpo: TelaDasEsferas["corpo"]) {
    const { id, de } = m.cena;
    if (saiu.has(id)) return;
    saiu.add(id);
    if (!de) return;
    const E = [...estados.values()].find((e) => e.o.presas.some((p) => p.cena === id)) ?? [...estados.values()].find((e) => e.o.de === de.id), c = corpo(de.id) ?? [de.em.x, de.em.y];
    let k = 0;
    for (const l of m.linhas) l.tiros.forEach((h, i) => {
      const alvo: Pt = [l.alvo.em.x, l.alvo.em.y], b = E?.w ? E.b.find((x) => x.al === l.alvo.id) ?? E.b[0] : undefined, a0 = Math.atan2(alvo[1] - c[1], alvo[0] - c[0]) + (i - (l.tiros.length - 1) / 2) * SEP;
      const p0: Pt = b ? lugar(E!, b) : [c[0] + Math.cos(a0) * RM * de.raio, c[1] + Math.sin(a0) * RM * de.raio], quina: Pt | null = l.quina ? [l.quina.x, l.quina.y] : null, ok = l.fim === "acerta";
      if (b) { E!.b.splice(E!.b.indexOf(b), 1); E!.n = E!.b.length; }
      const para = quina ?? alvo, d0 = Math.hypot(para[0] - p0[0], para[1] - p0[1]) || 1, u: Pt = [(para[0] - p0[0]) / d0, (para[1] - p0[1]) / d0], ue: Pt = quina ? [l.chegada.x, l.chegada.y] : u, fim = h.alem ?? h.ida[h.ida.length - 1];
      const p1: Pt = ok ? [alvo[0] - ue[0] * l.alvo.raio * 0.75, alvo[1] - ue[1] * l.alvo.raio * 0.75] : [fim.x, fim.y], d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), lado = (k + i) % 2 ? 1 : -1;
      voos.push({ cena: id, p0, p1, quina, u, lado: lado * (Math.min(0.42, d * 0.13) + 0.08 * i) * (ok ? 1 : 0.15), t0: h.t0, T: Math.max(0.01, (h.alem ? h.t2 : h.t1) - h.t0), ok, some: !!h.alem, rb: RB * de.raio, raio: l.alvo.raio }); k++;
    });
  }

  function voando(T: TelaDasEsferas, v: Voo, s: number) {
    const { g } = T, a = noVoo(v, s);
    if (a.x >= 1) return;
    const [x, y] = a.p, r = v.rb, op = v.some ? 1 - lim((a.x - 0.86) / 0.14, 0, 1) : 1, ras: [number, number, number, number][] = [];
    if (a.x > 0) for (let z = 0; z <= 14; z++) { const q = s - z * 0.009; if (q < v.t0 && z) break; const b = noVoo(v, q); ras.push([b.p[0], b.p[1], b.d, 1 - z / 15]); }
    if (ras.length > 2) {
      const f = ras[ras.length - 1], c = g.createLinearGradient(x, y, f[0], f[1]), W2 = (p: (typeof ras)[number], s: number): Pt => [p[0] - Math.sin(p[2]) * r * 0.8 * p[3] * s, p[1] + Math.cos(p[2]) * r * 0.8 * p[3] * s];
      c.addColorStop(0, `rgba(${CAR},${0.38 * op})`); c.addColorStop(1, `rgba(${CAR},0)`); g.fillStyle = c; g.beginPath();
      ras.forEach((p, i) => { const q = W2(p, 1); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); [...ras].reverse().forEach((p) => { const q = W2(p, -1); g.lineTo(q[0], q[1]); }); g.fill();
    }
    ras.filter((_, i) => i && i % 4 === 0).reverse().forEach((p) => distorce(T, [p[0], p[1]], r * (0.5 + 0.4 * p[3]), p[3] * 5, true, 0.75 * p[3] * op));
    bola(T, a.p, r, 0, true, op, 1);
  }

  return {
    /** As órbitas que valem agora. A que sumiu apaga as suas. */
    por(lista: readonly Orbita[]) {
      for (const o of lista) { const E = estados.get(o.id); if (E) E.o = o; else if (o.n > 0 || espera(o)) estados.set(o.id, { o, b: [], apaga: [], fase: -Math.PI / 2, nid: 0, w: null, n: o.prontas ? -1 : 0 }); }
      for (const [id, E] of estados) if (!lista.some((o) => o.id === id)) E.o = { ...E.o, n: 0, presas: [] };
    },
    /** O ataque foi desfeito: se acontecer de novo, dispara de novo. */
    voltar(cena: string) { saiu.delete(cena); voos = voos.filter((v) => v.cena !== cena); },
    limpar() { estados.clear(); voos = []; saiu.clear(); },
    vazia: () => !estados.size && !voos.length,
    /** Anda um quadro. `cenas`: os ataques com esferas no ar e o instante de cada um. */
    andar(t: number, dt: number, calmo: boolean, corpo: TelaDasEsferas["corpo"], cenas: readonly { m: CenaMontada; s: number }[]) {
      for (const { m, s } of cenas) if (s >= -RECUA_S) disparar(m, corpo);
      voos = voos.filter((v) => cenas.some((c) => c.m.cena.id === v.cena && c.s < c.m.limpo));
      for (const [id, E] of estados) { passo(E, corpo(E.o.de), Math.min(0.034, dt), t, calmo, corpo); if (!E.b.length && !E.apaga.length && !E.o.n && !espera(E.o)) estados.delete(id); }
    },
    caixa(cenas: readonly { m: CenaMontada; s: number }[]): Caixa | null {
      const cs = [...[...estados.values()].flatMap((E) => (E.w ? [emVolta(E.w, E.o.raio * 3.2 + MX)] : [])), ...voos.flatMap((v) => (cenas.some((c) => c.m.cena.id === v.cena) ? [emVolta(v.p0, 1), emVolta(v.p1, v.raio * 2.4 + 0.6), ...(v.quina ? [emVolta(v.quina, 1)] : [])] : []))];
      return cs.length ? unir(...cs) : null;
    },
    pinta(T: TelaDasEsferas, cenas: readonly { m: CenaMontada; s: number }[]) {
      const de = (v: Voo) => cenas.find((c) => c.m.cena.id === v.cena)?.s;
      for (const v of voos) { const s = de(v); if (s !== undefined && v.ok && s >= v.t0 + v.T && s < v.t0 + v.T + BATIDA_S) batida(T, v.p1, v.quina ? (() => { const d = Math.hypot(v.p1[0] - v.quina![0], v.p1[1] - v.quina![1]) || 1; return [(v.p1[0] - v.quina![0]) / d, (v.p1[1] - v.quina![1]) / d] as Pt; })() : v.u, v.raio, s - v.t0 - v.T); }
      for (const E of estados.values()) {
        if (!E.w) continue;
        for (const b of E.b) {
          const u = T.calmo ? 1 : lim((T.t - b.nt) / NASCE_S, 0, 1);
          if (u > 0) bola(T, lugar(E, b), Math.max(3.2 * T.u, RB * E.o.raio * (b.al ? 1.1 : 1)), b.fx, !!b.al, 1, u < 1 ? sai(u) * (1 + 0.55 * Math.sin(u * Math.PI)) : 1);
        }
        for (const q of E.apaga) bola(T, q.p, q.rb, 0, false, 1, 1 - sai((T.t - q.t) / SOME_S));
      }
      for (const v of voos) { const s = de(v); if (s !== undefined) voando(T, v, s); }
    },
  };
}
export type Esferas = ReturnType<typeof criarEsferas>;
