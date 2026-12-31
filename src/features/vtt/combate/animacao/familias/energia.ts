/** Feixe Concentrado, Disruptor, Varredura Voltaica e Neurochoque, da prancheta ATJ-Energia. */

import { arco, ELE, falha, formiga, onda, U, VIO } from "../estouros";
import { acaso, mola, sv } from "../motor";
import { AMB, anelDe, BRA, chegou, clarao, dali, faiscas, linha, meio, noCaminho, pegou, type Pt, QUE, resvala } from "../pincel";
import { acertou, caminhoDe, chegaEm, dist, type Montador, pm, pt, tam } from "./base";

const encosta = (l: { fim: string }) => l.fim !== "erra" && l.fim !== "esquiva" && l.fim !== "desvia";

/** As lentes fecham o foco e o feixe atravessa o alvo. */
export const feixe: Montador = ({ de, linhas, rt, ateAParede }) => {
  const [l] = linhas;
  if (linhas.length > 1 || l.quina) return null;
  const [h] = l.tiros, u = pt(l.chegada), A = pt(de.em), ate = acertou(l) ? ateAParede(l.alvo.em, pm(dali(pt(l.alvo.em), u, 1.7))) : h.alem ?? h.ida[h.ida.length - 1];
  chegaEm(h, 0.02);
  return {
    propria: true, inicio: -0.36, quieto: 0.05, limpo: 0.6, pontos: [ate], quem: (s) => -0.42 * mola(s, 3.2, 10), pulsos: () => [[h.t1, 1.3]],
    cima: ({ g, s, t, ns: [n], des, ra }) => {
      const m = dali([A[0] + des[0], A[1] + des[1]], pt(l.saida), ra + rt * 0.05), e = pt(ate), pc = pt(h.ida[h.ida.length - 1]), { w } = t;
      if (s < 0) { const x = sv((s + 0.36) / 0.34); for (let i = 0; i < 3; i++) { const f = x * 1.5 - i * 0.25; if (f > 0 && f < 1) anelDe(g, m, rt * (1.2 * (1 - f) + 0.1), QUE, f, 1.6 * w); } if (x > 0.02) clarao(g, m, rt * 0.5 * x, [[0, `rgba(${BRA},1)`], [0.45, `rgba(${AMB},.6)`], [1, `rgba(${AMB},0)`]]); }
      if (s >= 0 && s < 0.36) {
        const a = 1 - s / 0.36;
        g.lineCap = "butt";
        for (const [cor, op, larg] of [[AMB, 0.4 * a, 6 + 16 * a], [BRA, a, 1.5 + 5 * a]] as const) { const q = g.createLinearGradient(m[0], m[1], e[0], e[1]); q.addColorStop(0, `rgba(${cor},${op})`); q.addColorStop(0.7, `rgba(${cor},${op})`); q.addColorStop(1, `rgba(${cor},${encosta(l) && !acertou(l) ? op : 0})`); g.strokeStyle = q; g.lineWidth = larg * w; linha(g, m, e); }
      }
      if (acertou(l)) { faiscas(g, dali(n.B, u, n.raio), l.angulo, t, s - h.t1, QUE, [[-0.35, 1.2, 2.4], [0, 1.7, 2.6], [0.35, 1.2, 2.4]], 0.24); pegou(g, pc, l.angulo, n, t, s - h.t1); }
      else if (encosta(l)) chegou(g, n, pc, l.angulo, t, s - h.t1, true); else if (l.fim === "desvia") resvala(g, pc, l.angulo, t, s - h.t1);
    },
  };
};

/** Um pulso eletromagnético estreito; no alvo, o que é eletrônico falha. */
export const disruptor: Montador = ({ linhas }) => {
  const [l] = linhas;
  if (linhas.length > 1) return null;
  const [h] = l.tiros;
  chegaEm(h, 0.09);
  const todo = caminhoDe(h, l.fim), L = tam(todo), ate = h.alem ? h.t2 : h.t1;
  return {
    propria: true, quieto: 0.14, limpo: 0.95, quem: (s) => -0.14 * mola(s, 3.2, 10), pulsos: () => [[h.t1, 0.5]],
    cima: (q) => {
      const { g, s, t, ns: [n] } = q, { rt, w } = t, pc = pt(h.ida[h.ida.length - 1]), z = s - h.t1;
      if (s >= 0 && s < ate + 0.16) { g.lineCap = "butt"; g.strokeStyle = `rgba(${VIO},${0.5 * (s < ate ? 1 : 1 - (s - ate) / 0.16)})`; g.lineWidth = w; const f = noCaminho(todo, Math.min(1, s / ate)); if (f.reto > 0) { linha(g, todo[0], todo[1]); linha(g, todo[1], f.p); } else linha(g, todo[0], f.p); }
      for (const d of [0, 0.018, 0.036]) {
        const x = (s - d) / ate;
        if (x <= 0 || x > 1 || !L) continue;
        const { p, u } = noCaminho(todo, x);
        g.strokeStyle = `rgba(${ELE},${0.95 * (h.alem ? 1 - sv((x - 0.7) / 0.3) : 1)})`; g.lineWidth = 2 * w; g.beginPath(); g.ellipse(p[0], p[1], rt * 0.1, rt * (0.28 + 0.2 * Math.min(1, x)), Math.atan2(u[1], u[0]), 0, Math.PI * 2); g.stroke();
      }
      if (acertou(l)) { const c = q.corpo(n); onda(g, n.B, rt * 1.9, z, 0.3, VIO, 3 * w); if (c && !l.parado) falha(g, c, n.raio, s, z, 0.8); pegou(g, pc, l.angulo, n, t, z); }
      else if (encosta(l)) chegou(g, n, pc, l.angulo, t, z, true); else if (l.fim === "desvia") resvala(g, pc, l.angulo, t, z);
    },
  };
};

const ENTRE_ARCOS = 0.085;
/** Varredura Voltaica: os arcos da Rajada saltam de um alvo para o outro, sem repetir o mesmo enquanto houver outro. */
export function ordemDosArcos(quantos: readonly number[]): number[] {
  const faltam = [...quantos], ordem: number[] = [];
  while (faltam.some((n) => n > 0)) {
    const livres = faltam.map((n, i) => ({ n, i })).filter((x) => x.n > 0 && (x.i !== ordem[ordem.length - 1] || faltam.every((m, j) => j === x.i || m === 0)));
    // Quem tem mais a receber vem primeiro; no empate, o da frente.
    const { i } = livres.sort((a, b) => b.n - a.n || a.i - b.i)[0];
    ordem.push(i); faltam[i]--;
  }
  return ordem;
}
export const voltaica: Montador = ({ linhas }) => {
  const ordem = ordemDosArcos(linhas.map((l) => l.tiros.length)), vez = linhas.map(() => 0), arcos = ordem.map((i, j) => { const l = linhas[i], h = l.tiros[vez[i]++]; h.t0 = j * ENTRE_ARCOS; chegaEm(h, h.t0 + 0.03); return { l, h, j }; });
  for (const l of linhas) l.tiros.sort((a, b) => a.t0 - b.t0);
  const u = linhas[0].cano;
  return {
    propria: true, quieto: 0.2, limpo: arcos.length * ENTRE_ARCOS + 0.6, eixo: u, quem: (s) => -0.14 * arcos.reduce((n, { h }) => n + mola(s - h.t0, 5, 14), 0), pulsos: (l) => l.tiros.map((h) => [h.t1, 0.6]),
    cima: (q) => {
      const { g, s, t, ns, des } = q, m0 = pt(arcos[0].h.ida[0]), m: Pt = [m0[0] + des[0], m0[1] + des[1]];
      for (const { l, h, j } of arcos) {
        const z = s - h.t0, n = ns.find((x) => x.l === l)!, pc = pt(h.ida[h.ida.length - 1]), c = q.corpo(n);
        if (z < 0) continue;
        if (z < 0.12) { const ps = [m, ...caminhoDe(h, l.fim).slice(1)]; ps.slice(1).forEach((p, i) => arco(g, ps[i], p, s, ELE, 1 - z / 0.12, 2.2 * t.w, j + 2, 16 * U)); }
        if (acertou(l)) { if (c && !l.parado) formiga(g, c, n.raio, s, s - h.t1, 0.45, ELE, t.w); pegou(g, pc, l.angulo, n, t, s - h.t1); }
        else if (encosta(l)) chegou(g, n, pc, l.angulo, t, s - h.t1, true); else if (l.fim === "desvia") resvala(g, pc, l.angulo, t, s - h.t1);
      }
    },
  };
};

/** Neurochoque: o arco fica no corpo e o alvo treme. */
export const neurochoque: Montador = ({ linhas }) => {
  const [l] = linhas;
  if (linhas.length > 1 || !acertou(l) || l.quina) return null;
  const [h] = l.tiros;
  chegaEm(h, 0.03);
  return {
    propria: true, quieto: 0.15, limpo: 1.6, assenta: 1.55, quem: (s) => -0.14 * mola(s, 3.2, 10), pulsos: () => [[h.t1, 0.4]],
    alvo: (p, _, s) => { const e = s > h.t1 && s < 1.5 ? 1 - sv((s - 1) / 0.5) : 0, q = Math.floor(s / 0.04); p.dx += (acaso(q, 1) - 0.5) * 3 * U * e; p.dy += (acaso(q, 2) - 0.5) * 3 * U * e; },
    cima: (q) => {
      const { g, s, t, ns: [n], des } = q, m0 = pt(h.ida[0]), pc = pt(h.ida[h.ida.length - 1]), c = q.corpo(n);
      if (s >= 0 && s < 0.2 && dist(m0, pc) > 0.01) arco(g, meio([m0[0] + des[0], m0[1] + des[1]], pc, 0), pc, s, ELE, 1 - s / 0.2, 1.6 * t.w, 3, 12 * U);
      if (c && !l.parado) formiga(g, c, n.raio, s, s - h.t1, 1.5, ELE, t.w);
      pegou(g, pc, l.angulo, n, t, s - h.t1);
    },
  };
};
