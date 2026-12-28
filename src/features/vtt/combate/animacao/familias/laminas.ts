/** Flatline (Sintonia, Ressonância, Cadência e Colapso) e Revenant (Retorno Vetorial e a chamada). */

import { lamina, machado } from "../figuras";
import { acaso, mola, sai, sv, vai, VARRE } from "../motor";
import { anelDe, chegou, CIN, dali, faiscas, GEL, linha, meio, noCaminho, pegou, type Pt, resvala, risco, T2, type Tamanhos, type Tela, virado } from "../pincel";
import { U } from "../estouros";
import { acertou, caminhoDe, chegaPor, desloca, dist, type Montador, pm, pt, type Quadro } from "./base";
import { veias } from "./marcas";

/** Os dois anéis que vibram em volta de quem está sintonizado. */
export function aneis(g: Tela, [x, y]: Pt, raio: number, { rt, w }: Tamanhos, s: number, as: number, res: number) {
  if (as <= 0) return;
  [0.27, 0.42].forEach((d, i) => {
    g.strokeStyle = `rgba(${GEL},${Math.min(1, 0.5 - 0.18 * i + 0.5 * res) * as})`; g.lineWidth = (1.2 + 1.4 * res) * w; g.beginPath();
    for (let j = 0; j <= 120; j++) { const an = j / 120 * T2, r = raio + rt * (d + (0.016 + 0.05 * res) * Math.sin(an * 18 + s * (i ? -40 : 48))); if (j) g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); else g.moveTo(x + Math.cos(an) * r, y + Math.sin(an) * r); }
    g.closePath(); g.stroke();
  });
}

/** Quanto os anéis ficam depois do golpe. */
const FICAM = 2.6;
export const sintonia: Montador = ({ f, linhas }) => {
  const [l] = linhas, tc = l.tiros[0].t1, em = l.bote ? 0.8 : 1, vibra = acertou(l) && !l.parado && !!(f.ressoa || f.sintoniza);
  return {
    limpo: vibra ? FICAM + 0.45 : 0, quieto: 0.11,
    pulsos: () => [[tc, f.ressoa ? 1.25 : em]],
    baixo: vibra ? (q) => {
      const [n] = q.ns, c = q.corpo(n), z = q.s - tc, res = f.ressoa && z > 0 ? Math.exp(-4.5 * z) : 0;
      if (!c) return;
      const as = (f.ressoa ? 1 : z > 0 ? Math.min(1, z / 0.2) : 0) * (1 - sv((q.s - FICAM) / 0.45));
      aneis(q.g, c, n.raio, q.t, q.s, as, res);
      if (f.ressoa && z > 0 && z < 0.45) anelDe(q.g, c, n.raio + q.t.rt * (0.45 + 1.3 * sai(z / 0.45)), GEL, 0.8 * (1 - z / 0.45), (2.4 - 1.6 * z / 0.45) * q.t.w);
    } : undefined,
    cima: ({ g, s, t, ns: [n], A }) => {
      const { l } = n, { rt, w } = t, arco = l.arco;
      // O fio que vibra dos dois lados do arco.
      if (arco && s > 0 && !(arco.para && s > arco.tc)) {
        const AB = arco.abertura, fi = l.angulo, th = fi - AB + 2 * AB * sv(s / VARRE), a = s > VARRE ? 1 - sai((s - VARRE) / 0.17) : 1;
        if (a > 0) for (const q of [-1, 1]) { g.lineCap = "round"; g.strokeStyle = `rgba(${GEL},${0.8 * a})`; g.lineWidth = 1.2 * w; g.beginPath(); g.arc(A[0], A[1], arco.raio + q * rt * (0.15 + 0.04 * Math.sin(s * 420 + q)), Math.max(fi - AB, th - 0.9), th); g.stroke(); }
      }
      const z = s - tc;
      if (!f.racha || !acertou(l) || l.parado || z < 0 || z > 1.4) return;
      // Colapso Harmônico: a proteção racha e solta lascas.
      const a = 1 - sv((z - 0.7) / 0.5);
      veias(g, n.Bm, n.raio, l.angulo, t, z, "13,20,27", 3, 5, 0.9);
      if (z < 1.2) for (let i = 0; i < 6; i++) {
        const an = l.angulo + Math.PI + (i - 2.5) * 0.5, [x, y] = dali(n.B, virado(an), n.raio + rt * (0.05 + 1.1 * sai(z / 0.5) * (0.6 + 0.4 * acaso(i, 1))));
        g.save(); g.translate(x, y); g.rotate(an + z * 5 * (i % 2 ? 1 : -1)); g.scale(U, U); g.fillStyle = `rgba(${CIN},${a})`; g.strokeStyle = `rgba(13,20,27,${a})`; g.lineWidth = 1;
        g.beginPath(); g.moveTo(-5, -2); g.lineTo(4, -3); g.lineTo(6, 2); g.lineTo(-3, 3); g.closePath(); g.fill(); g.stroke(); g.restore();
      }
    },
  };
};

/** O vínculo: um fio tracejado entre a mão e a arma. */
const vinculo = (g: Tela, a: Pt, b: Pt, w: number, op: number, larg = 1.3) => { g.save(); g.setLineDash([3 * w, 5 * w]); g.lineCap = "butt"; g.strokeStyle = `rgba(${GEL},${op})`; g.lineWidth = larg * w; linha(g, a, b); g.restore(); };
const apanha = (g: Tela, h: Pt, { rt, w }: Tamanhos, z: number, abre: number) => { if (z >= 0 && z < 0.22) anelDe(g, h, rt * (0.18 + abre * sai(z / 0.22)), GEL, 0.9 * (1 - z / 0.22), 1.6 * w); };

/** A lâmina arremessada volta para a mão, acertando ou não. */
export const revenant: Montador = ({ f, linhas, rt }) => {
  const [l] = linhas, [h] = l.tiros, u = pt(l.chegada), bate = !h.alem;
  if (acertou(l)) h.ida[h.ida.length - 1] = pm(dali(pt(l.alvo.em), u, -(l.alvo.raio - rt * (f.machado ? 0.1 : 0.05))));
  const todo = caminhoDe(h, l.fim), h0 = todo[0], p1 = todo[todo.length - 1], L = dist(h0, p1);
  if (f.machado && bate) h.t1 = 0.2;
  const t1 = bate ? h.t1 : h.t2, t2 = t1 + (acertou(l) || l.fim === "cobre" ? (f.machado ? 0.3 : 0.24) : 0.04), t3 = t2 + (f.machado ? 0.2 : L / 26);
  return {
    propria: true, inicio: -0.07, assenta: t3 + 0.35, limpo: t3 + 0.25, quieto: f.machado ? 0.3 : 0.3,
    quem: (s) => 0.34 * vai(s + 0.07, 0.07, 0.1, 0.22) - (f.machado ? 0.14 : 0.1) * mola(s - t3, 5, 14),
    pulsos: () => [[h.t1, f.machado ? 1.1 : 1]],
    cima: (q) => {
      const { g, s, t, ns: [n] } = q, fi = l.angulo;
      if (s >= 0 && s < t3) {
        const x = s < t1 ? s / t1 : s < t2 ? 1 : 1 - Math.pow((s - t2) / (t3 - t2), 1.6), presa = s >= t1 && s < t2, d = presa && acertou(l) ? desloca(q, n) ?? [0, 0] : presa && l.fim === "cobre" ? n.dcv : [0, 0];
        const c = s < t2 ? noCaminho(todo, x).p : meio(h0, p1, x), p: Pt = [c[0] + d[0], c[1] + d[1]];
        vinculo(g, h0, p, t.w, 0.55 * Math.min(1, f.machado ? 1 : s / 0.05));
        if (f.machado) machado(g, p, s < t1 ? fi + (x - 1) * T2 * 2 : s < t2 ? fi : fi + (s - t2) * 60, t, 1);
        else lamina(g, p, s < t1 ? fi + s * 62 : s < t2 ? fi : fi + Math.PI - (s - t2) * 62, t, 1);
      }
      if (bate) chegou(g, n, pt(h.ida[h.ida.length - 1]), fi, t, s - h.t1, false); else if (l.fim === "desvia") resvala(g, pt(h.ida[h.ida.length - 1]), fi, t, s - h.t1);
      if (acertou(l)) faiscas(g, p1, fi + Math.PI, { ...t, rt: t.rt * 0.7 }, s - t2, GEL, [[-0.5, 0.5, 1.4], [0.4, 0.6, 1.5]], 0.16);
      apanha(g, h0, t, s - t3, 0.45);
    },
  };
};

const VEM = 0.3;
/** Chamadas com a Reação, as armas voltam juntas, em linha reta, e ferem quem está no caminho. */
export const chamada: Montador = ({ f, de, linhas, rt }) => {
  const [l] = linhas, A = pt(de.em), B = pt(l.alvo.em), u: Pt = [-l.chegada.x, -l.chegada.y], h0 = dali(A, pt(l.chegada), de.raio + rt * 0.05), ps = (f.pontos ?? []).map(pt);
  if (!ps.length) return null;
  // Quando a primeira delas encosta em quem está no caminho.
  const chega = Math.min(...ps.map((p) => { const L = dist(p, h0) || 1, w: Pt = [(h0[0] - p[0]) / L, (h0[1] - p[1]) / L], d = (B[0] - p[0]) * w[0] + (B[1] - p[1]) * w[1] - l.alvo.raio; return VEM * Math.pow(Math.max(0.1, Math.min(1, d / L)), 1 / 1.5); }));
  const [h] = l.tiros;
  h.t0 = 0; h.t1 = chega; h.t2 = 0; h.alem = null;
  chegaPor(l, u);
  const pega = dali(B, u, -(l.alvo.raio + (acertou(l) || l.fim === "erra" || l.fim === "esquiva" ? 0 : rt * 0.5)));
  h.ida = [pm(ps[0]), pm(pega)];
  return {
    propria: true, inicio: -0.25, assenta: VEM + 0.35, limpo: VEM + 0.25, quieto: 0.12, pontos: ps.map(pm),
    quem: (s) => -0.1 * mola(s - VEM, 5, 14), eixo: pm([-u[0], -u[1]]),
    pulsos: () => [[chega, 0.9]],
    cima: ({ g, s, t, ns: [n] }: Quadro) => {
      const x = s < 0 ? 0 : Math.min(1, Math.pow(s / VEM, 1.5));
      if (s < VEM + 0.02) ps.forEach((p, i) => {
        const q = meio(p, h0, x);
        vinculo(g, h0, q, t.w, s < 0 ? 0.3 : 0.6, 1.2);
        if (s >= 0) risco(g, [p, h0], x, t.rt * 2.2, t.rt * 0.09, 1);
        (f.machado && !i ? machado : lamina)(g, q, Math.atan2(h0[1] - p[1], h0[0] - p[0]) + (s < 0 ? 2.2 + i : s * 50), t, 1);
      });
      apanha(g, h0, t, s - VEM, 0.5);
      if (acertou(l)) pegou(g, pega, l.angulo, n, t, s - chega); else if (l.fim !== "erra" && l.fim !== "esquiva") chegou(g, n, pega, l.angulo, t, s - chega, false);
    },
  };
};
