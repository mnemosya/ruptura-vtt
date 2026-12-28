/** As armas de cristalídeo, da prancheta ATL-Cristalideo. */

import { arco, chama, ELE, formiga, LAR, leque, nuvem, U, VIO, VRD } from "../estouros";
import { ACO_ESCURO, flecha } from "../figuras";
import { acaso, lim, mola, sai, sv, vai, VARRE } from "../motor";
import { anelDe, chegou, clarao, dali, GEL, linha, meio, noCaminho, pegou, type Pt, QUE, resvala, ROS, T2, VER, virado } from "../pincel";
import { acertou, caminhoDe, chegaEm, desloca, dist, eixoDe, type Montador, pm, pt } from "./base";
import { veias } from "./marcas";
import { MEIO_CONE, noCone } from "./tiros";

const encosta = (l: { fim: string }) => l.fim !== "erra" && l.fim !== "esquiva" && l.fim !== "desvia";

/** Víbora: a estocada deixa o veneno correndo no alvo. */
export const vibora: Montador = ({ linhas }) => {
  const [l] = linhas, tc = l.tiros[0].t1;
  return !acertou(l) || l.parado ? null : { limpo: tc + 2.1, quieto: 0.85, cima: (q) => { const [n] = q.ns, c = q.corpo(n); if (c) veias(q.g, c, n.raio, l.angulo, q.t, q.s - tc, VRD, 3, 2, 1.6); } };
};

/** Espectro: o projétil se forma na câmara e se desfaz depois do impacto. */
export const espectro: Montador = ({ de, linhas, rt }) => {
  const [l] = linhas;
  if (linhas.length > 1) return null;
  const [h] = l.tiros, A = pt(de.em);
  l.tiros = [h]; delete h.graos; chegaEm(h, 0.06);
  const todo = caminhoDe(h, l.fim), ate = h.alem ? h.t2 : h.t1;
  return {
    propria: true, inicio: -0.4, quieto: 0.04, limpo: 0.95, quem: (s) => -0.2 * mola(s, 3.2, 10), pulsos: () => [[h.t1, 0.7]],
    cima: ({ g, s, t, ns: [n], des, ra }) => {
      const { w } = t, m = dali([A[0] + des[0], A[1] + des[1]], pt(l.saida), ra + rt * 0.05), pc = pt(h.ida[h.ida.length - 1]);
      if (s < 0) {
        const x = sv((s + 0.4) / 0.38);
        for (let i = 0; i < 9; i++) { const p = dali(m, virado(acaso(i, 1) * T2), rt * 1.3 * (1 - x) * (0.4 + 0.6 * acaso(i, 2))); g.fillStyle = `rgba(${VIO},${0.9 * x})`; g.beginPath(); g.arc(p[0], p[1], 1.6 * w, 0, T2); g.fill(); }
        if (x > 0.02) clarao(g, m, rt * 0.45 * x, [[0, `rgba(${GEL},1)`], [0.45, `rgba(${VIO},.6)`], [1, `rgba(${VIO},0)`]]);
      }
      if (s >= 0 && s < ate) { const x = s / ate, a = noCaminho(todo, x).p, b = noCaminho(todo, Math.max(0, x - 0.18)).p, o = h.alem ? 1 - sv((x - 0.6) / 0.4) : 1; g.lineCap = "round"; g.strokeStyle = `rgba(${VIO},${0.45 * o})`; g.lineWidth = 7 * w; linha(g, b, a); g.strokeStyle = `rgba(${GEL},${0.95 * o})`; g.lineWidth = 2.4 * w; linha(g, b, a); }
      nuvem(g, h.alem ? pt(h.alem) : pc, rt * 0.9, s - ate, 0.25, VIO, 6, 3, 0.4);
      if (acertou(l)) pegou(g, pc, l.angulo, n, t, s - h.t1); else if (encosta(l)) chegou(g, n, pc, l.angulo, t, s - h.t1, true); else if (l.fim === "desvia") resvala(g, pc, l.angulo, t, s - h.t1);
    },
  };
};

/** Fio Flamejante: a lâmina acesa corta e deixa fogo. */
export const brasa: Montador = ({ linhas }) => {
  const [l] = linhas, a = l.arco;
  if (!a) return null;
  const { tc } = a, cheio = acertou(l) && !l.parado;
  return {
    inicio: -0.4, limpo: cheio ? tc + 1 : 0.5, quieto: 0.12, folga: 0.2, pulsos: () => [[l.tiros[0].t1, 1.1]],
    cima: (q) => {
      const { g, s, t, A, ns: [n] } = q, { rt } = t, th0 = l.angulo - a.abertura, em = (th: number) => dali(A, virado(th), a.raio), ate = a.para ? sv(tc / VARRE) : 1;
      chama(g, em(th0), rt * 0.4, s, s < 0 ? sv((s + 0.4) / 0.15) : 1 - sv(s / 0.1), 1);
      if (s >= 0 && s < 0.5) for (let i = 0; i < 7; i++) chama(g, em(th0 + 2 * a.abertura * Math.min(ate, sv(s / VARRE)) * (i / 6)), rt * 0.28, s + i, 0.8 * (1 - sv((s - 0.1) / 0.4)), i);
      const c = cheio ? q.corpo(n) : null;
      if (c && s > tc) chama(g, dali(c, pt(l.chegada), -n.raio * 0.4), rt * 0.45, s, Math.min(1, (s - tc) / 0.08) * (1 - sv((s - 0.5) / 0.5)), 3);
    },
  };
};

const CORRE = 0.16;
/** Corte de Labareda: um arco de fogo num cone de 3 m; a lâmina se apaga. */
export const labareda: Montador = ({ f, de, linhas, rt, ateAParede }) => {
  const A = pt(de.em), fi = eixoDe(A, linhas), R = f.cone ?? 3, area = noCone(A, fi, R, ateAParede);
  for (const l of linhas) { const [h] = l.tiros; h.t0 = 0; h.t1 = CORRE * Math.max(0, l.distancia - l.alvo.raio) / R; }
  return {
    propria: true, quieto: 0.2, limpo: Math.max(...linhas.map((l) => l.tiros[0].t1)) + 0.95, pontos: area.map(pm), eixo: pm(virado(fi)), quem: (s) => 0.5 * vai(s, 0.06, 0.12, 0.25), pulsos: (l) => [[l.tiros[0].t1, 0.8]],
    baixo: ({ g, s, t }) => { if (s >= 0 && s < 0.9) leque(g, area, LAR, 1 - s / 0.9, t.w); },
    cima: (q) => {
      const { g, s, t, ns } = q;
      g.save(); g.beginPath(); area.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.lineWidth = rt; g.clip();
      [0, 0.035, 0.07].forEach((d, j) => {
        const x = (s - d) / CORRE, a = (1 - 0.25 * j) * (x < 1 ? 1 : 1 - (x - 1) / 0.5);
        if (x <= 0 || x > 1.5) return;
        g.lineCap = "round"; g.strokeStyle = `rgba(${j ? LAR : QUE},${a})`; g.lineWidth = (rt * 0.5 - j * 4 * U) * (1 - 0.3 * Math.min(1, x)); g.beginPath(); g.arc(A[0], A[1], Math.max(rt * 1.2, R * Math.min(1, x)), fi - MEIO_CONE * 0.95, fi + MEIO_CONE * 0.95); g.stroke();
      });
      g.restore();
      ns.forEach((n, i) => {
        const { l } = n, t1 = l.tiros[0].t1, c = q.corpo(n), z = s - t1;
        if (acertou(l) && c && z > 0 && !l.parado) chama(g, [c[0], c[1] + 4 * U], rt * 0.5, s + i, Math.min(1, z / 0.08) * (1 - sv((z - 0.4) / 0.5)), i);
        if (!acertou(l) && encosta(l)) chegou(g, n, l.fim === "cobre" && l.cobertura ? pt(l.cobertura.ponto) : dali(n.B, pt(l.chegada), -(n.raio + rt * 0.5)), l.angulo, t, z, false);
      });
    },
  };
};

const COLHE = 0.3;
/** Colheita: a vitalidade sai do alvo, entra na arma e acende uma das três cargas. */
export const voragem: Montador = ({ f, linhas, rt }) => {
  const [l] = linhas, n1 = f.cargas ?? 0, colheu = acertou(l) && n1 > 0;
  if (!l.arco || !colheu) return null;
  return {
    limpo: 3, quieto: 0.55, folga: 0.4, pulsos: () => [[l.tiros[0].t1, 1.1]],
    cima: (q) => {
      const { g, s, t, A, ra, ns: [n] } = q, { w } = t, u = pt(l.chegada), h = dali(A, u, ra - rt * 0.1), B = q.corpo(n) ?? n.B, z = s - COLHE;
      if (z >= 0 && z < 0.5) {
        const x = sv(z / 0.5);
        for (let i = 4; i > 0; i--) { const p = meio(B, h, Math.max(0, x - i * 0.05)); g.fillStyle = `rgba(${VER},${0.5 - i * 0.1})`; g.beginPath(); g.arc(p[0], p[1], (3.2 - i * 0.5) * w, 0, T2); g.fill(); }
        clarao(g, meio(B, h, x), rt * 0.45, [[0, `rgba(${ROS},1)`], [0.45, `rgba(${VER},.6)`], [1, `rgba(${VER},0)`]]);
      }
      const a = Math.min(1, (s - (l.tiros[0].t1 - 0.5)) / 0.1) * (1 - sv((s - 2.7) / 0.3));
      [0, 1, 2].forEach((i) => {
        const p: Pt = [A[0] + (i - 1) * 13 * w, A[1] - ra - rt * 0.55], nova = i === n1 - 1;
        g.strokeStyle = `rgba(${VER},${a})`; g.lineWidth = 1.5 * w; g.beginPath(); g.arc(p[0], p[1], 4 * w, 0, T2); g.stroke();
        if (i < n1 - 1 || (nova && s > 0.8)) { g.fillStyle = `rgba(${VER},${a})`; g.fill(); }
        if (nova && s > 0.8 && s < 1.1) anelDe(g, p, (4 + 9 * sai((s - 0.8) / 0.3)) * w, VER, 1 - (s - 0.8) / 0.3, 1.5 * w);
      });
    },
  };
};

/** Fulminante: a ponta eletrizada. A segunda descarga é da Condução Contínua. */
export const fulminante: Montador = ({ linhas, rt }) => {
  const [l] = linhas, b = l.bote;
  if (!b) return null;
  return {
    cabo: ACO_ESCURO,
    cima: (q) => {
      const { g, s, t, ns: [n] } = q, tc = l.tiros[0].t1, u = pt(b.rumo), [px, py] = pt(b.ate), x = s < 0 ? 0.25 * sv((s + 0.2) / 0.16) : s < tc ? 0.25 + 0.75 * s / tc : s < 0.2 ? 1 : 1 - 0.75 * sv((s - 0.2) / 0.25), h0 = dali([q.A[0] + q.des[0], q.A[1] + q.des[1]], u, q.ra - rt * 0.4), tip = dali(meio(h0, [px, py], x), u, rt * 0.38), a = lim((s + 0.3) / 0.06, 0, 1) * (1 - sv((s - 0.5) / 0.15));
      arco(g, dali(tip, u, 0, 5 * U), dali(tip, u, 0, -5 * U), s, ELE, 0.9 * a, 1.2 * t.w, 4, 5 * U);
      const c = acertou(l) && !l.parado ? q.corpo(n) : null;
      if (c) formiga(g, c, n.raio, s, s - tc, 0.35, ELE, t.w);
    },
  };
};

const MARCADOS = 2.5;
/** Pulso Batedor: a flecha chega e o pulso mostra quantos estão por perto e mais ou menos onde. Os contornos, só para quem pode saber. */
export const vigilia: Montador = ({ f, linhas }) => {
  const [l] = linhas, [h] = l.tiros, P = h.alem && l.fim !== "desvia" ? pt(h.alem) : pt(l.alvo.em), t1 = h.alem ? h.t2 : h.t1, onde = f.pontos ?? [], raio = 5.2;
  if (!f.pulso) return null;
  return {
    limpo: t1 + 3, quieto: 0.6, folga: 0.5, pontos: [...onde, ...[0, 1, 2, 3].map((i) => pm(dali(P, virado(i * Math.PI / 2), raio)))],
    cima: ({ g, s, t }) => {
      for (const d of [0, 0.28]) { const z = s - t1 - d; if (z >= 0 && z <= 1.1) anelDe(g, P, raio * sai(z / 1.1), VIO, 0.8 * (1 - z / 1.1), 2 * t.w); }
      for (const p of onde.map(pt)) {
        const z = s - t1 - 0.1 * dist(p, P), a = Math.min(1, z / 0.12) * (1 - sv((s - MARCADOS) / 0.4));
        if (z < 0) continue;
        g.fillStyle = `rgba(${VIO},${0.14 * a})`; g.beginPath(); g.arc(p[0], p[1], t.rt, 0, T2); g.fill();
        g.save(); g.setLineDash([5 * U, 5 * U]); g.lineDashOffset = -s * 14 * U; anelDe(g, p, t.rt, VIO, a, 1.8 * t.w); g.restore();
        if (z < 0.4) anelDe(g, p, t.rt * (1 + 0.7 * sai(z / 0.4)), VIO, 1 - z / 0.4, 1.5 * t.w);
      }
    },
  };
};

/** Disparo Velado e Vestígio Desfeito: o virote não se vê no caminho; cravado, aparece e se desfaz. */
export const sombra: Montador = ({ f, linhas, rt }) => {
  const [l] = linhas;
  if (linhas.length > 1) return null;
  const [h] = l.tiros;
  chegaEm(h, 0.07);
  const todo = caminhoDe(h, l.fim), t1 = h.t1;
  return {
    propria: true, quieto: 0.12, limpo: t1 + 0.8, quem: (s) => (f.velado ? 0 : -0.1 * mola(s, 3.2, 10)), pulsos: () => [[t1, 1]],
    cima: (q) => {
      const { g, s, t, ns: [n] } = q, { w } = t, pc = pt(h.ida[h.ida.length - 1]), z = s - t1, u = pt(l.chegada);
      if (s >= 0 && s < t1 && !h.alem && !f.velado) { const c = noCaminho(todo, s / t1); for (const x of [-1, 1]) { g.strokeStyle = "rgba(226,246,255,.16)"; g.lineWidth = w; linha(g, dali(c.p, c.u, -22 * U, 4 * U * x), dali(c.p, c.u, 0, 2 * U * x)); } }
      const d = acertou(l) ? desloca(q, n) : l.fim === "cobre" ? n.dcv : null;
      if (d && z >= 0 && z < 0.8) {
        const p: Pt = [pc[0] + d[0], pc[1] + d[1]];
        flecha(g, p, l.angulo, t, 1 - sv((z - 0.12) / 0.25), true);
        for (let i = 0; i < 10; i++) { const x = (z - 0.12 - i * 0.012) / 0.5; if (x <= 0 || x > 1) continue; const [a, b] = dali(p, u, -rt * (0.2 + 0.9 * acaso(i, 1)), (acaso(i, 2) - 0.5) * 14 * U * x); g.fillStyle = `rgba(20,30,38,${0.8 * (1 - x)})`; g.beginPath(); g.arc(a, b - 12 * U * x, 1.8 * w, 0, T2); g.fill(); }
      }
      if (acertou(l)) pegou(g, pc, l.angulo, n, t, z); else if (encosta(l)) chegou(g, n, pc, l.angulo, t, z, false); else if (l.fim === "desvia") resvala(g, pc, l.angulo, t, z);
    },
  };
};

/** Ferida Persistente: o corte deixa uma fissura que fica aberta e pulsa. */
export const ruina: Montador = ({ linhas, rt }) => {
  const [l] = linhas, a = l.arco, tc = l.tiros[0].t1;
  if (!a || !acertou(l) || l.parado) return null;
  return {
    limpo: 3, quieto: 0.5, pulsos: () => [[tc, 1.1]],
    cima: (q) => {
      const { g, s, A, ns: [n] } = q, z = s - tc, d = desloca(q, n);
      if (z < 0 || !d) return;
      const o = Math.min(1, z / 0.08) * (1 - sv((s - 2.6) / 0.4)), pulsa = 0.65 + 0.35 * Math.sin(s * 9);
      g.save(); g.translate(d[0], d[1]); g.beginPath(); g.arc(n.B[0], n.B[1], n.raio * 0.95, 0, T2); g.clip(); g.lineCap = "butt";
      g.beginPath(); g.arc(A[0], A[1], a.raio, l.angulo - a.abertura, l.angulo + a.abertura);
      for (const [cor, larg] of [[`rgba(${VIO},${0.4 * o * pulsa})`, 0.34], [`rgba(20,8,34,${o})`, 0.13], [`rgba(${VIO},${o * pulsa})`, 0.05]] as const) { g.strokeStyle = cor; g.lineWidth = rt * larg; g.stroke(); }
      g.restore();
    },
  };
};
