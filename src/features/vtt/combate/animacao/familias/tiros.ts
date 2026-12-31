/** Striker (Sobretensão), Sidewinder (Trajetória Serpentina), Aftershock (Aceleração Terminal) e Blackbloom (Padrão Adaptativo). */

import type { PM } from "../../area";
import { flecha } from "../figuras";
import { acaso, type Disparo, lim, type LinhaMontada, mola, sai, sv } from "../motor";
import {
  AMB, anelDe, baque, boca, BRA, chegou, CIN, clarao, curva, dali, escudo, faiscas, fio, GEL, INTEIRO, larguraDoTiro, linha, meio, naCobertura, noCaminho, pegou, type Pt, rastro, rebate, resvala, risco, soma, T2, type Tamanhos, type Tela, VER, virado,
} from "../pincel";
import { U } from "../estouros";
import { acertou, caminhoDe, chegaEm, chegaPor, desloca, dist, eixoDe, type Montador, pm, pt, type Quadro, tam } from "./base";

const passa = (l: LinhaMontada) => l.fim === "erra" || l.fim === "esquiva";
const fimDaIda = (h: Disparo): Pt => pt(h.ida[h.ida.length - 1]);

// ── Striker ─────────────────────────────────────────────────────────

/** A puxada sobe os estágios da Sobretensão e solta as flechas juntas. */
export const striker: Montador = ({ f, de, linhas, rt }) => {
  const [l] = linhas;
  if (linhas.length > 1 || l.quina) return null;
  const A = pt(de.em), u = pt(l.saida), n: Pt = [-u[1], u[0]], fi = Math.atan2(u[1], u[0]), ra = de.raio, usados = f.cargas ?? 0, maximo = f.maximo ?? 0, flechas = Math.max(1, l.tiros.length), forca = usados || flechas > 1 ? 1.35 : 1;
  const rb = ra + rt * 0.55, La = rt * 1.05, cheia = rt * 0.98, sol = rb * Math.cos(0.72) - cheia + La - rt * 0.12, saida = dali(A, u, sol - rt * 0.12);
  for (const [i, h] of l.tiros.entries()) {
    h.t0 = 0;
    if (acertou(l)) h.ida = [pm(saida), pm(dali(pt(l.alvo.em), u, -(l.alvo.raio - rt * 0.08)))]; else h.ida = [pm(saida), ...h.ida.slice(1)];
    const t1 = Math.max(0.02, dist(saida, fimDaIda(h)) / 75);
    h.t1 = t1; h.t2 = h.alem ? t1 + dist(fimDaIda(h), pt(h.alem)) / 75 : 0;
    // As que saem juntas batem uma vez só.
    if (i) h.ida = l.tiros[0].ida;
  }
  const { t1 } = l.tiros[0], lados = flechas > 1 ? [-1, 1] : [0];
  return {
    propria: true, inicio: -0.45, limpo: t1 + 0.65, quieto: -0.03,
    quem: (s) => (s < 0 ? -0.12 * sv((s + 0.4) / 0.34) : 0.1 * mola(s, 5, 14) - 0.12 * Math.exp(-30 * s)), eixo: l.saida,
    pulsos: () => [[t1, forca]],
    cima: (q) => {
      const { g, s, t, ns: [m] } = q, { w } = t, te = s < 0 ? sv((s + 0.4) / 0.34) : 0, vis = Math.min(1, (s + 0.45) / 0.08) * (1 - sv((s - 0.2) / 0.25)), ab = 0.6 + 0.12 * te;
      const pux = s < 0 ? rt * 0.2 + (cheia - rt * 0.2) * te : -rt * 0.16 * Math.exp(-22 * s) * Math.cos(T2 * 9 * s), Ac = soma(A, q.des), nock = dali(Ac, u, rb * Math.cos(ab) - pux);
      if (vis > 0) {
        g.save(); g.globalAlpha *= vis; g.lineCap = "round";
        for (const [cor, larg] of [["#0d141b", 0.17], ["#cfdbe4", 0.09]] as const) { g.strokeStyle = cor; g.lineWidth = rt * larg; g.beginPath(); g.arc(Ac[0], Ac[1], rb, fi - ab, fi + ab); g.stroke(); }
        fio(g, [dali(Ac, virado(fi - ab), rb), nock, dali(Ac, virado(fi + ab), rb)], GEL, 0.95, 1.3 * w);
        // Os estágios a mais da Sobretensão acendem no arco.
        (maximo === 1 ? [[0, 0.93]] : maximo > 1 ? [[-0.2, 0.5], [0.2, 0.93]] : []).forEach(([d, de], i) => { g.fillStyle = i < usados && (s >= 0 || te >= de) ? `rgb(${AMB})` : "rgba(13,20,27,.9)"; const p = dali(Ac, virado(fi + d), rb); g.beginPath(); g.arc(p[0], p[1], rt * 0.085, 0, T2); g.fill(); });
        g.restore();
      }
      const [h] = l.tiros, todo = caminhoDe(h, l.fim), p1 = fimDaIda(h), d = acertou(l) ? desloca(q, m) : l.fim === "cobre" ? m.dcv : [0, 0] as Pt;
      for (const x of lados) {
        const lat = dali([0, 0], n, x * rt * 0.13), por = (p: Pt, an: number, o: number, cravada: boolean) => flecha(g, soma(p, lat), an, t, o, cravada);
        if (s < 0) { if (vis > 0) por(dali(nock, u, La - rt * 0.12), fi, vis, false); continue; }
        const ate = h.alem ? h.t2 : t1, y = s / ate;
        if (y < 1) {
          const c = noCaminho(todo, y), r = Math.min(1.4, y * tam(todo)), a = soma(dali(c.p, c.u, -r), lat), b = soma(c.p, lat), o = h.alem ? 1 - sv((y - 0.7) / 0.3) : 1;
          if (r > U) { const k = g.createLinearGradient(a[0], a[1], b[0], b[1]); k.addColorStop(0, `rgba(${GEL},0)`); k.addColorStop(1, `rgba(${GEL},${0.45 * o})`); g.lineCap = "round"; g.strokeStyle = k; g.lineWidth = 1.6 * w; linha(g, a, b); }
          por(c.p, Math.atan2(c.u[1], c.u[0]), o, false);
        } else if (!h.alem && d) por(soma(p1, d), l.angulo, 1 - sv((s - t1 - 0.25) / 0.4), true);
      }
      if (!h.alem) chegou(g, m, p1, l.angulo, t, s - t1, false); else if (l.fim === "desvia") resvala(g, p1, l.angulo, t, s - t1);
    },
  };
};

// ── Sidewinder ──────────────────────────────────────────────────────

/** Em cada disparo da Rajada: quanto a curva abre, de que lado ela entra no alvo e quanto abre até o segundo. */
const CURVAS = [[-1.4, 0.75, 0.5], [1.1, -0.6, -0.45], [-0.5, 0.2, 1.1]] as const, SO_UM = [1.4, 0.75, 0.4] as const;
interface Voo { l: LinhaMontada; h: Disparo; pts: Pt[]; fim: number; ts: number; segundo: boolean; u: Pt }
/** O projétil contorna a cobertura e, quando acerta, segue até outro alvo. */
export const serpentina: Montador = ({ de, linhas, ateAParede }) => {
  const A = pt(de.em), primeiras = linhas.filter((l) => !l.vemDe), total = primeiras.reduce((n, l) => n + l.tiros.length, 0), rajada = total > 1, voos: Voo[] = [], n0 = new Map<LinhaMontada, Voo[]>();
  if (primeiras.some((l) => l.quina)) return null;
  const livre = (ps: readonly Pt[]) => ps.every((p, i) => { const q = pm(p); return !i || ateAParede(pm(ps[i - 1]), q) === q; });
  for (const l of primeiras) {
    const B = pt(l.alvo.em), u = pt(l.saida), n: Pt = [-u[1], u[0]], D = l.distancia, fi = Math.atan2(u[1], u[0]), meus: Voo[] = [];
    l.tiros.forEach((h, j) => {
      const [abre, entra] = rajada ? CURVAS[(h.n) % CURVAS.length] : SO_UM, p0 = pt(h.ida[0]);
      const montar = (lado: number): { pts: Pt[]; c2: Pt; p1: Pt } => {
        const off = abre * lado * Math.min(1, D / 4), an = fi + Math.PI + entra * lado, p1 = acertou(l) ? dali(B, virado(an), l.alvo.raio) : fimDaIda(h), c2 = dali(B, u, -D * 0.3, -off);
        return { pts: curva(p0, dali(p0, u, D * 0.28, -off), c2, p1, 40), c2, p1 };
      };
      const x = [1, -1].map(montar).find((q) => livre(q.pts)) ?? montar(0.05), d = dist(x.c2, x.p1) || 1, e: Pt = [(x.p1[0] - x.c2[0]) / d, (x.p1[1] - x.c2[1]) / d];
      h.t0 = h.n * 0.08; h.t1 = h.t0 + 0.02 + tam(x.pts) / 60;
      h.ida = [pm(p0), pm(x.p1)];
      const alem = h.alem && pt(h.alem);
      if (alem) h.t2 = h.t1 + dist(x.p1, alem) / 60;
      if (acertou(l) && !j) chegaPor(l, e);
      meus.push({ l, h, pts: alem ? [...x.pts, alem] : x.pts, fim: alem ? h.t2 : h.t1, ts: h.t0, segundo: false, u: e });
    });
    n0.set(l, meus); voos.push(...meus);
  }
  const usados = new Map<LinhaMontada, number>();
  for (const l of linhas) {
    const de1 = l.vemDe && (primeiras.find((x) => x.alvo.id === l.vemDe!.id && acertou(x)) ?? primeiras.find((x) => x.alvo.id === l.vemDe!.id));
    if (!l.vemDe) continue;
    const vem = de1 ? n0.get(de1)! : [], w = pt(l.saida), O = pt(l.vemDe.em), q0 = dali(O, w, l.vemDe.raio);
    l.tiros.forEach((h) => {
      const i = usados.get(de1!) ?? 0, antes = vem[Math.min(i, vem.length - 1)];
      if (de1) usados.set(de1, i + 1);
      const abre = rajada ? CURVAS[(antes?.h.n ?? 0) % CURVAS.length][2] : SO_UM[2], q3 = fimDaIda(h), l2 = dist(q0, q3), jeito = (k: number) => curva(q0, dali(q0, w, l2 * 0.35, abre * k), dali(q3, w, -l2 * 0.35, abre * k), q3, 24);
      const pts = [1, -1].map(jeito).find(livre) ?? jeito(0), alem = h.alem && pt(h.alem), ts = (antes?.h.t1 ?? 0) + 0.03;
      h.t0 = ts; h.t1 = ts + tam(pts) / 45; h.ida = [pm(q0), pm(q3)];
      if (alem) h.t2 = h.t1 + dist(q3, alem) / 45;
      voos.push({ l, h, pts: alem ? [...pts, alem] : pts, fim: alem ? h.t2 : h.t1, ts, segundo: true, u: w });
    });
  }
  const sai0 = primeiras.flatMap((l) => l.tiros.map((h) => h.t0)), frente = primeiras[0]?.saida ?? { x: 1, y: 0 };
  return {
    propria: true, quieto: rajada ? 0.3 : 0.19, limpo: Math.max(...voos.map((v) => v.fim)) + 0.35, eixo: frente, pontos: voos.flatMap((v) => v.pts.filter((_, i) => i % 8 === 0).map(pm)),
    quem: (s) => -(rajada ? 0.3 : 0.46) * sai0.reduce((n, t0) => n + mola(s - t0, 5.2, 15), 0),
    pulsos: (l) => l.tiros.map((h) => [h.t1, l.vemDe ? (rajada ? 0.45 : 0.7) : rajada ? 0.6 : 1]),
    cima: ({ g, s, t, ns }) => {
      const larg = larguraDoTiro(t);
      for (const v of voos) {
        const m = ns.find((x) => x.l === v.l)!, z = s - v.ts, larga = v.segundo ? larg * 0.9 : larg, an = Math.atan2(v.u[1], v.u[0]), sh = s - v.h.t1, p1 = fimDaIda(v.h), tt = v.segundo ? { ...t, rt: t.rt * 0.85 } : t;
        if (z < 0) continue;
        if (!v.segundo) boca(g, pt(v.h.ida[0]), Math.atan2(v.l.saida.y, v.l.saida.x), t, z);
        const x = z / (v.fim - v.ts);
        if (x < 1) rastro(g, v.pts, x, v.segundo ? 1.1 : 1.5, larga, (v.segundo ? 0.95 : 1) * (v.h.alem ? 1 - sv((x - 0.8) / 0.2) : 1)); else fio(g, v.pts, AMB, 0.45 * (1 - (s - v.fim) / 0.32), larg * 0.6);
        if (acertou(v.l)) pegou(g, p1, an, m, tt, sh); else if (v.l.fim === "desvia") resvala(g, p1, an, t, sh); else if (!passa(v.l)) chegou(g, m, p1, v.l.angulo, t, sh, true);
      }
    },
  };
};

// ── Deadlock ────────────────────────────────────────────────────────

/** Controle Deadlock: a Rajada sai sem coice e os disparos caem no mesmo ponto. O tiro é o da arma. */
export const deadlock: Montador = ({ de, linhas }) => {
  const A = pt(de.em), tiros = linhas.flatMap((l) => l.tiros.map((h) => ({ l, h }))), ra = de.raio;
  for (const { l, h } of tiros) {
    const voo = h.t1 - h.t0, some = h.t2 - h.t1, { ida, alem } = l.tiros[0];
    h.t0 = h.n * 0.07; h.t1 = h.t0 + voo; if (h.alem) h.t2 = h.t1 + some;
    h.ida = ida; h.alem = alem; if (h.graos) h.graos = [{ ida, alem }];
  }
  return {
    quieto: 0.17, quem: () => 0, pulsos: (l) => l.tiros.map((h) => [h.t1, 0.55]),
    // O coice vai para os compensadores: dois traços que saltam atrás de quem atira.
    cima: ({ g, s, t: { rt, w } }) => {
      for (const { l, h } of tiros) {
        const st = s - h.t0, fi = Math.atan2(l.saida.y, l.saida.x), a = 1 - st / 0.09;
        if (st < 0 || a <= 0) continue;
        g.lineCap = "round"; g.strokeStyle = `rgba(${GEL},${0.9 * a})`; g.lineWidth = 2.2 * w;
        for (const q of [-1, 1]) { const d = virado(fi + Math.PI + q * 0.55), r0 = ra + rt * (0.2 + 0.14 * sai(st / 0.05)); linha(g, dali(A, d, r0), dali(A, d, r0 + rt * 0.3)); }
      }
    },
  };
};

// ── Aftershock ──────────────────────────────────────────────────────

const ACENDE = 0.08, SEGUNDA = 0.085, ONDE = 0.34;
/** A segunda etapa acende no caminho e o projétil chega mais rápido. */
export const aftershock: Montador = ({ f, linhas }) => {
  const tiros = linhas.flatMap((l) => l.tiros.map((h) => ({ l, h }))), rajada = tiros.length > 1;
  if (linhas.some((l) => l.quina)) return null;
  for (const { h } of tiros) { h.t1 = h.t0 + ACENDE + SEGUNDA; if (h.alem) h.t2 = h.t1 + dist(fimDaIda(h), pt(h.alem)) / 120; delete h.graos; }
  return {
    propria: true, quieto: 0.13, limpo: Math.max(...tiros.map(({ h }) => h.t1)) + 0.6,
    quem: (s) => -0.46 * (rajada ? 0.7 : 1) * tiros.reduce((n, { h }) => n + mola(s - h.t0, 5.2, 15), 0),
    pulsos: (l) => l.tiros.map((h) => [h.t1, rajada ? 1 : 1.7]),
    baixo: undefined,
    cima: ({ g, s, t, ns }) => {
      const { rt, w } = t, larg = larguraDoTiro(t);
      for (const { l, h } of tiros) {
        const n = ns.find((x) => x.l === l)!, st = s - h.t0, p0 = pt(h.ida[0]), p1 = fimDaIda(h), fi = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), zz = s - h.t1, z = lim((st - ACENDE) / SEGUNDA, 0, 1), x = st < ACENDE ? ONDE * st / ACENDE : ONDE + (1 - ONDE) * Math.pow(Math.min(1, (st - ACENDE) / SEGUNDA), 1.9);
        if (st < 0) continue;
        boca(g, p0, fi, t, st);
        if (zz < 0) {
          risco(g, [p0, p1], x, 1 + 3.4 * z, larg * (1 + 0.9 * z), 1);
          if (z > 0) { const c = meio(p0, p1, x); g.lineCap = "round"; for (const q of [-1, 1]) { g.strokeStyle = `rgba(${GEL},${0.75 * z})`; g.lineWidth = 1.4 * w; linha(g, c, dali(c, virado(fi + Math.PI + q * 0.42), rt * (0.5 + 1.4 * z))); } }
        } else {
          const todo = caminhoDe(h, l.fim);
          risco(g, todo, h.alem ? Math.min(1, (dist(p0, p1) + zz * 120) / tam(todo)) : 1, INTEIRO, larg, 0.6 * (1 - zz / 0.2));
        }
        const zi = st - ACENDE, pi = meio(p0, p1, ONDE);
        if (zi >= 0 && zi < 0.17) {
          const a = 1 - zi / 0.17;
          clarao(g, pi, rt * (0.5 + 0.8 * sai(zi / 0.1)), [[0, `rgba(${BRA},${a})`], [0.4, `rgba(${AMB},${0.6 * a})`], [1, `rgba(${AMB},0)`]]);
          faiscas(g, pi, fi + Math.PI, t, zi, AMB, [[-0.35, 1.2, 1.8], [0, 1.7, 2.3], [0.35, 1.2, 1.8]], 0.17);
        }
        if (!passa(l) && zz >= 0 && zz < 0.32) anelDe(g, p1, rt * (0.5 + 1.5 * sai(zz / 0.32)), BRA, 0.8 * (1 - zz / 0.32), (3 - 2 * zz / 0.32) * w);
        if (acertou(l)) pegou(g, p1, fi, n, { ...t, rt: rt * 1.2 }, zz); else if (l.fim === "desvia") resvala(g, p1, fi, t, zz); else if (!passa(l)) chegou(g, n, p1, fi, t, zz, true);
        if (f.parte) destrocos(g, pt(f.parte), fi, t, s - (l.fim === "cobre" ? h.t1 : h.t0 + ACENDE + SEGUNDA * 0.75));
      }
    },
  };
};
/** A Wrecker parte a cobertura no caminho. */
function destrocos(g: Tela, P: Pt, fi: number, { rt, w }: Tamanhos, z: number) {
  if (z < 0 || z >= 0.55) return;
  for (let i = 0; i < 11; i++) {
    const an = fi + (acaso(i, 91) - 0.5) * 1.9, l = (2 + 3.5 * acaso(i, 93)) * U, [x, y] = dali(P, virado(an), rt * (0.3 + 2.6 * acaso(i, 92)) * sai(z / 0.45));
    g.save(); g.translate(x, y); g.rotate(an + z * 9 * (acaso(i, 94) - 0.5)); g.fillStyle = `rgba(${CIN},${1 - z / 0.55})`; g.fillRect(-l / 2, -l / 2, l, l); g.restore();
  }
  anelDe(g, P, rt * (0.4 + 1.3 * sai(z / 0.3)), BRA, 0.8 * (1 - z / 0.55), 2 * w);
}

// ── Blackbloom ──────────────────────────────────────────────────────

const ABRE = Math.PI / 8;
/** Um cone no chão, com a borda até onde as paredes deixam. */
export const noCone = (A: Pt, fi: number, R: number, ateAParede: (de: PM, ate: PM) => PM): Pt[] => [A, ...Array.from({ length: 13 }, (_, i) => pt(ateAParede(pm(A), pm(dali(A, virado(fi - ABRE + i * ABRE / 6), R)))))];
export const MEIO_CONE = ABRE;
/** Aberto: a carga se espalha num cone de 45° e pega quem estiver dentro. */
export const aberto: Montador = ({ f, de, linhas, rt, ateAParede }) => {
  const A = pt(de.em), fi = eixoDe(A, linhas), u = virado(fi), R = f.cone ?? 5, p0 = dali(A, u, de.raio + rt * 0.05), area = noCone(A, fi, R, ateAParede);
  for (const l of linhas) { const [h] = l.tiros; l.tiros = [h]; h.t0 = 0; h.ida = [pm(p0), ...h.ida.slice(-1)]; delete h.graos; chegaEm(h, 0.03 + Math.max(0, l.distancia - de.raio - l.alvo.raio) / 95); }
  // Cada grão para em quem encontra, na parede ou no fim do cone.
  const graos = Array.from({ length: 17 }, (_, i) => {
    const w = virado(fi + (i / 16 - 0.5) * 2 * ABRE * 0.92 + (acaso(i, 1) - 0.5) * 0.03), limite = ateAParede(pm(p0), pm(dali(p0, w, R - rt * 1.05)));
    let ate = dist(p0, pt(limite)), em: LinhaMontada | null = null;
    for (const l of linhas) {
      if (passa(l)) continue;
      const alvo = l.fim === "cobre" && l.cobertura ? pt(l.cobertura.ponto) : pt(l.alvo.em), r = l.fim === "cobre" ? 0.37 : l.alvo.raio, x = p0[0] - alvo[0], y = p0[1] - alvo[1], b = x * w[0] + y * w[1], d = b * b - (x * x + y * y - r * r), q = d > 0 ? -b - Math.sqrt(d) : 0;
      if (q > 0 && q < ate) { ate = q; em = l; }
    }
    return { p: dali(p0, w, ate), an: Math.atan2(w[1], w[0]), tt: 0.03 + ate / 95, atraso: acaso(i, 2) * 0.012, em };
  });
  return {
    propria: true, quieto: 0.12, eixo: pm(u), pontos: area.map(pm), limpo: 0.7,
    quem: (s) => -0.62 * mola(s, 5.2, 15), pulsos: (l) => [[l.tiros[0].t1, 1]],
    baixo: ({ g, s, t }) => {
      if (s < 0 || s >= 0.3) return;
      const a = 1 - s / 0.3;
      g.beginPath(); area.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = `rgba(${AMB},${0.13 * a})`; g.fill(); g.strokeStyle = `rgba(${AMB},${0.5 * a})`; g.lineWidth = t.w; g.stroke();
    },
    cima: ({ g, s, t, ns }) => {
      const larg = larguraDoTiro(t);
      for (const x of graos) {
        const st = s - x.atraso;
        if (st < 0) continue;
        if (st < x.tt) risco(g, [p0, x.p], st / x.tt, 0.9, larg * 0.8, 1); else risco(g, [p0, x.p], 1, INTEIRO, larg * 0.5, 0.4 * (1 - (st - x.tt) / 0.14));
        if (x.em) faiscas(g, x.p, x.an + Math.PI, { ...t, rt: t.rt * 0.6 }, st - x.tt, VER, [[-0.6, 0.5, 1.3], [0.5, 0.6, 1.4]], 0.18);
      }
      boca(g, p0, fi, { ...t, rt: t.rt * 1.5 }, s);
      for (const n of ns) { const { l } = n, [h] = l.tiros; if (acertou(l)) pegou(g, dali(n.B, pt(l.chegada), -n.raio), l.angulo, n, t, s - h.t1); else if (!passa(l)) chegou(g, n, fimDaIda(h), l.angulo, t, s - h.t1, true); }
    },
  };
};
/** Concentrado: a carga sai fechada contra um alvo só. */
export const concentrado: Montador = ({ linhas }) => {
  const [l] = linhas;
  if (linhas.length > 1 || l.quina) return null;
  const [h] = l.tiros;
  l.tiros = [h]; delete h.graos; chegaEm(h, 0.045);
  const t1 = h.t1, p0 = pt(h.ida[0]), p1 = fimDaIda(h), alem = h.alem && pt(h.alem), n = pt(l.lateral);
  return {
    propria: true, quieto: 0.05, limpo: 0.6, quem: (s) => -0.62 * mola(s, 5.2, 15), pulsos: () => [[t1, 1.5]],
    cima: ({ g, s, t, ns: [m] }) => {
      const larg = larguraDoTiro(t), { rt } = t, sh = s - t1;
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * rt * 0.05, st = s - acaso(i, 2) * 0.008, a = dali(p0, n, x * 0.3), b = dali(alem ?? p1, n, x * 1.6), dura = alem ? h.t2 : t1;
        if (st < 0) continue;
        if (st < dura) risco(g, [a, b], st / dura, 0.9, larg * 0.8, alem ? 1 - sv((st / dura - 0.7) / 0.3) : 1); else risco(g, [p0, b], 1, INTEIRO, larg * 0.5, 0.4 * (1 - (st - dura) / 0.14));
      }
      boca(g, p0, l.angulo, { ...t, rt: rt * 1.5 }, s);
      if (acertou(l)) { baque(g, p1, l.angulo, t, sh, 0.7); pegou(g, p1, l.angulo, m, t, sh); }
      else if (l.fim === "cobre") naCobertura(g, soma(p1, m.dcv), l.angulo, t, sh); else if (l.fim === "bloqueia") { escudo(g, m.Bm, m.raio, l.angulo, t, sh); rebate(g, p1, l.angulo, t, sh); } else if (l.fim === "desvia") resvala(g, p1, l.angulo, t, sh);
    },
  };
};
export type { Quadro };
