/** As manobras das manoplas Knockout, da prancheta ATI-Knockout. */

import { leque } from "../estouros";
import { duasManoplas, manopla } from "../figuras";
import { lim, mola, sai, sv, vai } from "../motor";
import { AMB, anelDe, baque, BRA, chegou, curva, dali, faiscas, GEL, linha, meio, noCaminho, pegou, type Pt, QUE, rachas, rastro, risco, soma, T2, type Tamanhos, type Tela, virado } from "../pincel";
import { acertou, chegaPor, dist, eixoDe, type Montador, pm, pt, some, tam } from "./base";
import { escurece, pouso, sombra } from "./marcas";
import { MEIO_CONE, noCone } from "./tiros";

/** O braço que estica: trilho escuro, miolo claro e as emendas dos segmentos. */
function braco(g: Tela, a: Pt, b: Pt, { rt, w }: Tamanhos) {
  const L = dist(a, b);
  if (L < 3 * w) return;
  const u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  g.lineCap = "butt"; g.strokeStyle = "#0d141b"; g.lineWidth = rt * 0.32; linha(g, a, b); g.strokeStyle = "#8fa1ae"; g.lineWidth = rt * 0.18; linha(g, a, b);
  g.strokeStyle = "#0d141b"; g.lineWidth = 1.4 * w;
  for (let d = rt * 0.5; d < L; d += rt * 0.6) linha(g, dali(b, u, -d, -rt * 0.12), dali(b, u, -d, rt * 0.12));
}
const encosta = (l: { fim: string }) => l.fim !== "erra" && l.fim !== "esquiva";

/** Punho Projetado: arma o braço, a manopla dispara até 4 m, bate, empurra e volta a travar. */
export const punho: Montador = ({ de, linhas, rt }) => {
  const [l] = linhas, b = l.bote;
  if (linhas.length > 1 || !b) return null;
  const A = pt(de.em), u: Pt = pt(b.rumo), fi = b.angulo, t1 = 0.07, seg = 0.06, volta = 0.17, fim = t1 + seg + volta, pega = pt(b.pega), c1 = dali(pega, u, encosta(l) ? -rt * 0.38 : 0);
  l.tiros[0].t1 = t1; b.tc = t1;
  return {
    propria: true, inicio: -0.2, quieto: 0.1, assenta: fim + 0.3, limpo: fim + 0.3, eixo: pm(u), pulsos: () => [[t1, 1.7]],
    quem: (s) => (s < 0 ? -0.32 * sv((s + 0.2) / 0.14) : 0.4 * vai(s, 0.05, t1 + seg, 0.22) - 0.32 * Math.exp(-40 * s)) - 0.12 * mola(s - fim, 5, 14),
    cima: ({ g, s, t, ns: [n], des, ra }) => {
      const ant = sv((s + 0.2) / 0.14), Ax = soma(A, des), c0 = dali(Ax, u, ra - rt * 0.05), d = acertou(l) ? [n.Bm[0] - n.B[0], n.Bm[1] - n.B[1]] : [0, 0];
      const x = s < 0 ? 0 : s < t1 ? Math.pow(s / t1, 1.35) : s < t1 + seg ? 1 : 1 - sv((s - t1 - seg) / volta), fx = s < t1 ? 0 : s < t1 + seg ? 1 : Math.max(0, 1 - (s - t1 - seg) / 0.05);
      const f = soma(meio(c0, c1, x), [d[0] * fx, d[1] * fx]);
      if (s >= 0 && s < t1 + 0.1) risco(g, [c0, c1], x, 2.6, rt * 0.17, s < t1 ? 1 : 1 - (s - t1) / 0.1);
      // O braço sai de baixo do corpo: por cima dele, só o que passa do contorno.
      if (x > 0.01) braco(g, dali(Ax, u, ra), dali(f, u, -rt * 0.3), t);
      manopla(g, f, fi, t, some(s, -0.22, fim + 0.12), 1, s < 0 ? ant : Math.max(0, 1 - s / 0.06));
      if (s >= 0 && s < 0.16) { anelDe(g, c0, rt * (0.3 + 0.9 * sai(s / 0.16)), AMB, 0.8 * (1 - s / 0.16), 2.6 * t.w); faiscas(g, c0, fi + Math.PI, t, s, AMB, [[-0.7, 1, 2.2], [0, 1.3, 2.6], [0.7, 1, 2.2]], 0.14); }
      if (acertou(l)) { baque(g, pega, fi, t, s - t1, 1.15); pegou(g, pega, fi, n, t, s - t1); } else if (encosta(l)) chegou(g, n, pega, fi, t, s - t1, false);
      const zt = s - fim;
      if (zt >= 0 && zt < 0.2) anelDe(g, c0, rt * (0.25 + 0.5 * sai(zt / 0.2)), GEL, 0.9 * (1 - zt / 0.2), 1.8 * t.w);
    },
  };
};

const GRAU = Math.PI / 180, VARRIDA = 0.2, RECOLHE = 0.16;
/** Varredura Extensível: o braço esticado varre até duas criaturas. */
export const varredura: Montador = ({ de, linhas, rt }) => {
  const A = pt(de.em), eixo = Math.atan2(linhas.reduce((n, l) => n + l.chegada.y, 0), linhas.reduce((n, l) => n + l.chegada.x, 0)), ang = linhas.map((l) => { const a = l.angulo - eixo; return eixo + Math.atan2(Math.sin(a), Math.cos(a)); });
  const R = linhas.reduce((n, l) => n + l.distancia, 0) / linhas.length, th0 = Math.min(...ang) - 51 * GRAU, th1 = Math.max(...ang) + 38 * GRAU, onde = (x: number) => th0 + (th1 - th0) * sv(x / VARRIDA);
  const tb = ang.map((a, i) => { let lo = 0, hi = VARRIDA; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (onde(m) < a - (linhas[i].alvo.raio + rt * 0.3) / R) lo = m; else hi = m; } return hi; });
  linhas.forEach((l, i) => {
    const a = ang[i], w: Pt = [-Math.sin(a) * 0.85 + Math.cos(a) * 0.5, Math.cos(a) * 0.85 + Math.sin(a) * 0.5], [h] = l.tiros;
    h.t0 = 0; h.t1 = tb[i];
    const m = Math.hypot(w[0], w[1]);
    // Cada alvo é levado no sentido da varredura.
    chegaPor(l, [w[0] / m, w[1] / m]);
  });
  const fim = VARRIDA + RECOLHE;
  return {
    propria: true, inicio: -0.2, quieto: 0.15, limpo: fim + 0.3, assenta: fim + 0.1, quem: () => 0, eixo: { x: Math.cos(eixo), y: Math.sin(eixo) }, pulsos: (l) => [[l.tiros[0].t1, 1.5]], pontos: [th0, eixo, th1].map((a) => pm(dali(A, virado(a), R))),
    cima: ({ g, s, t, ns, ra }) => {
      const th = s < 0 ? th0 : onde(s), ext = s < 0 ? sai((s + 0.2) / 0.16) : s < VARRIDA ? 1 : 1 - sv((s - VARRIDA) / RECOLHE), dentro = ra - rt * 0.05, f = dali(A, virado(th), dentro + (R - dentro) * ext);
      if (s >= 0 && s < fim) {
        const a = s < VARRIDA ? 1 : 1 - (s - VARRIDA) / 0.16, N = 26, ras = Math.min(th - th0, 1.25);
        g.lineCap = "butt";
        for (let j = 0; j < N; j++) {
          const q0 = th - ras * (1 - j / N), q1 = th - ras * (1 - (j + 1) / N), al = Math.pow((j + 1) / N, 1.7) * a;
          g.strokeStyle = `rgba(${AMB},${0.3 * al})`; g.lineWidth = rt * 0.62; g.beginPath(); g.arc(A[0], A[1], R, q0, q1 + 0.01); g.stroke();
          g.strokeStyle = `rgba(${QUE},${0.9 * al})`; g.lineWidth = rt * 0.2; g.beginPath(); g.arc(A[0], A[1], R, q0, q1 + 0.01); g.stroke();
        }
      }
      if (ext > 0.02) braco(g, dali(A, virado(th), ra), dali(f, virado(th), -rt * 0.3), t);
      manopla(g, f, th + Math.PI / 2 * (s < 0 ? 0 : s < VARRIDA ? sv(s / 0.05) : 1 - sv((s - VARRIDA) / 0.08)), t, some(s, -0.22, fim + 0.1));
      ns.forEach((n) => {
        const { l } = n, w = pt(l.chegada), z = s - l.tiros[0].t1, p = dali(n.B, w, -n.raio);
        if (acertou(l)) { baque(g, p, l.angulo, t, z, 1); pegou(g, p, l.angulo, n, t, z); } else if (encosta(l)) chegou(g, n, l.fim === "cobre" && l.cobertura ? pt(l.cobertura.ponto) : p, l.angulo, t, z, false);
      });
    },
  };
};

const NO_AR = 0.46;
/** Uppercut Propulsado: o pistão dispara no impacto, o alvo sai do chão e volta Caído. */
export const uppercut: Montador = ({ de, linhas, rt }) => {
  const [l] = linhas;
  if (!acertou(l) || l.parado) return null;
  const tc = 0.07, A = pt(de.em), B = pt(l.alvo.em), u = pt(l.chegada), n = pt(l.lateral), fi = l.angulo, rb = l.alvo.raio, cai = !!l.fica;
  l.tiros[0].t1 = tc;
  const altura = (z: number) => (z > 0 && z < NO_AR ? Math.sin(Math.PI * z / NO_AR) : 0);
  return {
    propria: true, inicio: -0.24, quieto: 0.27, assenta: 3.05, limpo: 3.05, ficaEm: tc + NO_AR,
    quem: (s) => (s < 0 ? -0.3 * sv((s + 0.24) / 0.18) : 0.5 * vai(s, 0.06, tc + 0.14, 0.25) - 0.3 * Math.exp(-40 * s)), pulsos: () => [[tc, 0]],
    alvo: (p, _, s) => {
      const z = s - tc, h = altura(z);
      if (z < 0) return;
      p.dx += u[0] * rt * 0.4 * h; p.dy += u[1] * rt * 0.4 * h - rt * 0.2 * h; p.esc = 1 + 0.3 * h; p.semPlacas = h > 0.05;
      p.tinta = Math.max(0, 0.5 * (1 - z / 0.2)); p.anel = Math.max(0, 1 - z / 0.35); p.tom = "ruim";
    },
    baixo: ({ g, s, t, ns: [m] }) => {
      const z = s - tc, h = altura(z), B1 = m.B;
      if (z > 0 && z < 0.3) anelDe(g, B1, rb + rt * (0.1 + sai(z / 0.3)), BRA, 0.7 * (1 - z / 0.3), (3.4 - 2.4 * z / 0.3) * t.w);
      pouso(g, B1, rb, t, z - NO_AR);
      sombra(g, dali(B1, u, rt * 0.4 * h), rb, h);
    },
    cima: (q) => {
      const { g, s, t, ns: [m] } = q, z = s - tc, ant = sv((s + 0.24) / 0.18), Ax = soma(A, q.des);
      // O gancho arma de um lado, entra por baixo, pega o alvo e segue para o outro lado.
      const pk = dali(Ax, u, -rt * 0.1, rt * 0.95), p1 = dali(B, u, -(rb - rt * 0.4)), p2 = dali(B, u, -(rb - rt * 0.55), -rt * 1.45), md = dali(meio(pk, p1, 0.5), n, rt * 0.7), m2 = dali(p1, u, rt * 0.35, -rt * 0.6);
      const ida = curva(pk, md, md, p1, 14), gancho = [...ida, ...curva(p1, m2, m2, p2, 8).slice(1)], f1 = tam(ida) / tam(gancho), x = s < 0 ? 0 : s < tc ? Math.pow(s / tc, 1.5) : 1, y2 = z > 0 ? sai(z / 0.1) : 0, w = f1 * x + (1 - f1) * y2, f = noCaminho(gancho, w).p;
      if (cai && z >= NO_AR) { const c = q.corpo(m); if (c) escurece(g, c, rb, lim((z - NO_AR) / 0.08, 0, 1) * (1 - sv((s - 2.75) / 0.3))); }
      if (s >= 0 && s < tc + 0.22) rastro(g, gancho, w, rt * 2.6, rt * 0.15, z < 0.1 ? 1 : 1 - (z - 0.1) / 0.12);
      const forca = s < 0 ? ant : z < 0 ? 1 : 0;
      manopla(g, f, s < tc ? fi + 0.9 * (1 - x) : fi - 1.25 * y2, t, some(s, -0.26, tc + 0.13), 1 + 0.38 * y2, z < 0 ? forca : Math.max(0, 1 - z / 0.1), forca);
      faiscas(g, p1, fi + Math.PI, t, z, GEL, [[-0.45, 1.4, 2.6], [0.45, 1.4, 2.6]], 0.16);
      baque(g, p1, fi, t, z, 1.3); pegou(g, dali(B, u, -rb), fi, m, t, z);
    },
  };
};

/** Punho-Aríete: o soco encosta e o pistão dispara uma lança de força que atravessa o alvo. */
export const ariete: Montador = ({ de, linhas, rt, ateAParede }) => {
  const [l] = linhas;
  if (!acertou(l)) return null;
  const tc = 0.05, tp = tc + 0.055, A = pt(de.em), B = pt(l.alvo.em), u = pt(l.chegada), n = pt(l.lateral), fi = l.angulo, rb = l.alvo.raio, longe = ateAParede(l.alvo.em, pm(dali(B, u, rb + rt * 0.1 + 1.5)));
  l.tiros[0].t1 = tc;
  return {
    propria: true, inicio: -0.28, quieto: 0.135, limpo: tp + 0.65, pontos: [longe], pulsos: () => [[tc, 0.45], [tp, 2.3]],
    quem: (s) => (s < 0 ? -0.38 * sv((s + 0.28) / 0.2) : 0.6 * vai(s, 0.045, tp + 0.1, 0.26) - 0.38 * Math.exp(-45 * s)),
    cima: ({ g, s, t, ns: [m], des: dele }) => {
      const zl = s - tp, ant = sv((s + 0.28) / 0.2), Ax = soma(A, dele), des: Pt = [m.Bm[0] - B[0], m.Bm[1] - B[1]], pk = dali(Ax, u, rt * 0.1, rt * 0.95), ps = dali(B, u, -(rb + rt * 0.3)), x = s < 0 ? 0 : s < tc ? Math.pow(s / tc, 1.4) : 1, vol = zl > 0.14 ? sv((zl - 0.14) / 0.22) : 0, pc = dali(B, u, -rb), pcd = soma(pc, des);
      let f = meio(pk, ps, x);
      if (s >= tc) f = soma(f, des);
      if (vol > 0) f = meio(f, pk, vol);
      if (s >= 0 && s < tc + 0.1) risco(g, [pk, ps], x, rt * 2.2, rt * 0.15, s < tc ? 1 : 1 - (s - tc) / 0.1);
      if (zl >= 0 && zl < 0.3) {
        const a = 1 - zl / 0.3, e = dali(B, u, Math.min(rb + rt * 0.1 + 1.5 * sai(zl / 0.06), dist(B, pt(longe)))), w = rt * 0.3 * (1 - 0.5 * zl / 0.3), q = g.createLinearGradient(pcd[0], pcd[1], e[0], e[1]);
        q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.5, `rgba(${QUE},${0.8 * a})`); q.addColorStop(1, `rgba(${AMB},0)`);
        g.fillStyle = q; g.beginPath(); [dali(pcd, n, w), e, dali(pcd, n, -w)].forEach(([X, Y], i) => (i ? g.lineTo(X, Y) : g.moveTo(X, Y))); g.closePath(); g.fill();
        faiscas(g, soma(dali(B, u, rb), des), fi, t, zl, QUE, [[-0.7, 0.9, 2.2], [-0.25, 1.4, 2.6], [0.25, 1.4, 2.6], [0.7, 0.9, 2.2]], 0.2);
      }
      const forca = s < 0 ? ant : zl < 0 ? 1 : 0;
      manopla(g, f, fi, t, some(s, -0.3, tp + 0.46), 1, zl < 0 ? forca : Math.max(0, 1 - zl / 0.1), forca);
      baque(g, pc, fi, t, s - tc, 0.6); baque(g, pcd, fi, t, zl, 1.35); pegou(g, pc, fi, m, t, s - tc);
    },
  };
};

const E = 1.2;
/** Martelo Duplo: as duas manoplas travam uma na outra, sobem e descem juntas em cima do alvo. */
export const martelo: Montador = ({ de, linhas, rt }) => {
  const [l] = linhas;
  if (!acertou(l)) return null;
  const tc = 0.065, A = pt(de.em), B = pt(l.alvo.em), u = pt(l.chegada), fi = l.angulo, rb = l.alvo.raio;
  l.tiros[0].t1 = tc;
  return {
    propria: true, inicio: -0.44, quieto: 0.105, limpo: tc + 2, folga: 1, pulsos: () => [[tc, 1.5]],
    quem: (s) => (s < 0 ? -0.3 * sv((s + 0.22) / 0.2) : 0.55 * vai(s, 0.055, tc + 0.16, 0.26) - 0.3 * Math.exp(-40 * s)),
    alvo: (p, _, s) => { if (s > tc) p.esc = 1 - 0.15 * Math.exp(-8 * (s - tc)); },
    baixo: ({ g, s, t, ns: [n] }) => {
      const z = s - tc;
      if (l.parado || z < 0) return;
      if (!l.critico?.empurra) rachas(g, n.B, [0, 1, 2, 3, 4, 5, 6].map((i) => fi + 0.35 + i * T2 / 7), rb + rt * 0.2, rb + rt * 1.5, t, sai(z / 0.1), 1 - sv((z - 1.5) / 0.5), 2);
      if (z < 0.42) anelDe(g, n.B, rb + rt * (0.15 + 2.1 * sai(z / 0.42)), BRA, 0.7 * (1 - z / 0.42), (5 - 4 * z / 0.42) * t.w);
    },
    cima: ({ g, s, t, ns: [n], des: dele }) => {
      const z = s - tc, jun = sv((s + 0.42) / 0.14), sob = s < 0 ? sv((s + 0.22) / 0.2) : 0, alt = s < 0 ? sob : s < tc ? 1 - Math.pow(s / tc, 1.7) : 0, vol = z > 0.2 ? sv((z - 0.2) / 0.24) : 0, Ax = soma(A, dele), p0 = dali(Ax, u, rt * 0.8), pr = dali(Ax, u, -rt * 0.05), p1 = dali(B, u, -(rb - rt * 0.5));
      let f = s < 0 ? meio(p0, pr, sob) : s < tc ? meio(pr, p1, Math.pow(s / tc, 1.7)) : soma(p1, [n.Bm[0] - B[0], n.Bm[1] - B[1]]);
      if (vol > 0) f = meio(f, p0, vol);
      duasManoplas(g, f, fi, t, some(s, -0.44, tc + 0.52), E * (1 + 0.26 * alt), s < 0 ? 1 - jun : vol);
      travaram(g, f, fi, t, s + 0.28);
      baque(g, dali(B, u, -(rb - rt * 0.6)), fi, t, z, 1.6); pegou(g, dali(B, u, -rb), fi, n, t, z);
    },
  };
};
export function travaram(g: Tela, f: Pt, fi: number, t: Tamanhos, zt: number) {
  if (zt < 0 || zt >= 0.2) return;
  anelDe(g, f, t.rt * (0.4 + 0.8 * sai(zt / 0.2)), GEL, 0.9 * (1 - zt / 0.2), 2 * t.w);
  faiscas(g, f, fi + Math.PI / 2, t, zt, GEL, [[0, 1.1, 2.2], [Math.PI, 1.1, 2.2]], 0.14);
}

const ONDA = 0.26, SALTA = 0.38;
/** Impacto Sísmico: as duas manoplas batem no chão e a onda corre o cone, levantando quem ela pega. */
export const sismico: Montador = ({ f, de, linhas, rt, ateAParede }) => {
  const tc = 0.065, R = f.cone ?? 3, A = pt(de.em), fi = eixoDe(A, linhas), u = virado(fi), area = noCone(A, fi, R, ateAParede), quando = (l: { distancia: number; alvo: { raio: number } }) => tc + ONDA * Math.min(1, Math.max(0, l.distancia - l.alvo.raio) / R), altura = (z: number) => (z > 0 && z < SALTA ? 0.6 * Math.sin(Math.PI * z / SALTA) : 0);
  for (const l of linhas) { const [h] = l.tiros; h.t0 = 0; h.t1 = quando(l); }
  return {
    propria: true, inicio: -0.44, quieto: 0.3, assenta: 3.05, limpo: 3.05, folga: 1, pontos: area.map(pm), eixo: pm(u), ficaEm: (l) => quando(l) + SALTA, pulsos: (l) => [[quando(l), 0]],
    quem: (s) => (s < 0 ? -0.25 * sv((s + 0.22) / 0.2) : 0.3 * vai(s, 0.055, tc + 0.3, 0.26) - 0.25 * Math.exp(-40 * s)),
    alvo: (p, l, s) => {
      const z = s - quando(l), h = altura(z), w = pt(l.chegada);
      if (z < 0 || !acertou(l)) return;
      p.dx += w[0] * rt * 0.3 * h; p.dy += w[1] * rt * 0.3 * h - rt * 0.2 * h; p.esc = 1 + 0.3 * h; p.semPlacas = h > 0.05;
      p.tinta = Math.max(0, 0.5 * (1 - z / 0.2)); p.anel = Math.max(0, 1 - z / 0.35); p.tom = "ruim";
    },
    baixo: ({ g, s, t, ns }) => {
      const z = s - tc, pg = dali(A, u, rt * 1.3);
      if (z >= 0 && z < 0.6) leque(g, area, AMB, 1 - z / 0.6, t.w);
      g.save(); g.beginPath(); area.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
      if (z >= 0) rachas(g, pg, [-0.8, -0.4, 0, 0.4, 0.8].map((q) => fi + q * MEIO_CONE), rt * 0.3, R - rt * 1.5, t, lim(z / ONDA, 0, 1), 1 - sv((z - 1.5) / 0.5), 5);
      [0, 0.05, 0.1].forEach((d, j) => {
        const x = (z - d) / ONDA, a = (1 - 0.25 * j) * (x < 1 ? 1 : 1 - (x - 1) / 0.6);
        if (x <= 0 || x > 1.6) return;
        g.lineCap = "round"; g.strokeStyle = `rgba(${GEL},${0.85 * a})`; g.lineWidth = (4 - j) * (1 - 0.4 * Math.min(1, x)) * t.w; g.beginPath(); g.arc(A[0], A[1], Math.max(rt * 1.3, R * Math.min(1, x)), fi - MEIO_CONE, fi + MEIO_CONE); g.stroke();
      });
      g.restore();
      for (const n of ns) if (acertou(n.l) && !n.l.parado) { const zi = s - quando(n.l), h = altura(zi); pouso(g, n.B, n.raio, t, zi - SALTA); sombra(g, dali(n.B, pt(n.l.chegada), rt * 0.3 * h), n.raio, h); }
    },
    cima: (q) => {
      const { g, s, t, ns } = q, z = s - tc, jun = sv((s + 0.42) / 0.14), sob = s < 0 ? sv((s + 0.22) / 0.2) : 0, alt = s < 0 ? sob : s < tc ? 1 - Math.pow(s / tc, 1.7) : 0, vol = z > 0.34 ? sv((z - 0.34) / 0.24) : 0;
      const Ax = soma(A, q.des), p0 = dali(Ax, u, rt * 0.8), pr = dali(Ax, u, -rt * 0.05), pg = dali(A, u, rt * 1.3), no = s < 0 ? meio(p0, pr, sob) : s < tc ? meio(pr, pg, Math.pow(s / tc, 1.7)) : pg, m = vol > 0 ? meio(no, p0, vol) : no;
      for (const n of ns) {
        const zi = s - quando(n.l), c = q.corpo(n);
        if (n.l.fica && c && zi >= SALTA) escurece(g, c, n.raio, lim((zi - SALTA) / 0.08, 0, 1) * (1 - sv((s - 2.75) / 0.3)));
        if (!acertou(n.l)) chegou(g, n, dali(n.B, pt(n.l.chegada), -(n.raio + rt * 0.3)), n.l.angulo, t, zi, false);
      }
      duasManoplas(g, m, fi, t, some(s, -0.44, tc + 0.66), E * (1 + 0.26 * alt), s < 0 ? 1 - jun : vol);
      travaram(g, m, fi, t, s + 0.28);
      if (z >= 0) baque(g, pg, fi, t, z, 1.6);
    },
  };
};
