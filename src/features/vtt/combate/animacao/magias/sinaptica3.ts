/**
 * As magias Sinápticas de nível 3 ou mais: Blackout (MS2C), Usurpação (MS4A),
 * Laplace (MS5C) e Redline (MS6B). Números e curvas das pranchetas.
 */

import { bolha, em, emVolta, faixa, type G, type Gesto, lim, longe, luz, type Magia, mix, type Pessoa, type Pt, type Quadro, rnd, rumoDe, sai, soma, T2, unir, vai } from "./base";
import { dif, fatias, olharDe, pedaco, poe, RT0, SIN, sinapse, tinge, tremor } from "./vertentes";

const onde = (S: Pick<Quadro, "corpo">, q: Pessoa): Pt => S.corpo(q.id) ?? q.em;

// ── Blackout ────────────────────────────────────────────────────────

/** Quando a bolha de silêncio começa a abrir. */
export const SILENCIA = 1.2;
let grao: HTMLCanvasElement | null = null;
/** Estática de tevê, 128 × 128. */
function chuvisco(): HTMLCanvasElement {
  if (grao) return grao;
  const n = 128, c = document.createElement("canvas");
  c.width = c.height = n;
  const l = c.getContext("2d")!, im = l.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = rnd(i * 1.37 + 5) - 0.5; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v > 0 ? 235 : 4; im.data[i * 4 + 3] = Math.pow(Math.abs(v) * 2, 1.6) * 255; }
  l.putImageData(im, 0, 0);
  return (grao = c);
}
/** O interior fica fosco, a beira é uma faixa de imagem quebrada e os sinais dos aparelhos morrem ao nascer. */
export function blackout({ de, centro: C, raio: R, aparelhos }: { de: Pessoa | null; centro: Pt; raio: number; aparelhos: readonly Pt[] }): Magia {
  const TL = SILENCIA, TA = 0.9;
  const abre = (t: number) => R * sai(faixa(t, TL, TL + TA)), vivo = ({ t, fim }: Pick<Quadro, "t" | "fim">) => faixa(t, TL, TL + 0.1) * (1 - faixa(t, fim, fim + 0.9));
  const coroa = (g: G, r1: number, r2: number) => { g.beginPath(); g.arc(C[0], C[1], r2, 0, T2); if (r1 > 0) g.arc(C[0], C[1], r1, 0, T2, true); };
  /** A beira muda 13 vezes por segundo: entre uma e outra, a mesma imagem. */
  const beira = (S: Quadro, rr: number, on: number, q: number) => {
    const { t, px, chao: g } = S, w = 0.5 + 0.55 * (1 - faixa(t, TL + TA, TL + TA + 0.5)), r1 = Math.max(0, rr - w), r2 = rr + w, h = 0.24, ft = S.foto("chao", C, r2 + 0.9);
    if (!ft) return;
    const pt = g.createPattern(chuvisco(), "repeat")!, e = 1.5 * px, vx0 = ft.x, vy0 = ft.y, vx1 = ft.x + ft.cv.width / ft.K, vy1 = ft.y + ft.cv.height / ft.K;
    pt.setTransform(new DOMMatrix([e, 0, 0, e, rnd(q * 3.3) * 4, rnd(q * 7.7) * 4]));
    g.save(); coroa(g, r1, r2); g.clip();
    for (let i = Math.floor((C[1] - r2) / h); i * h < C[1] + r2; i++) {
      const y = i * h, dy = y + h / 2 - C[1], xo = Math.sqrt(Math.max(0, r2 * r2 - dy * dy)), xi = Math.sqrt(Math.max(0, r1 * r1 - dy * dy));
      if (xo <= 0 || y > vy1 || y + h < vy0) continue;
      (xi > 0 ? [[C[0] - xo, C[0] - xi], [C[0] + xi, C[0] + xo]] : [[C[0] - xo, C[0] + xo]]).forEach(([x1, x2], k) => {
        if (x2 < vx0 || x1 > vx1) return;
        const s = i * 2 + k, forte = rnd(s * 5.7 + q * 9.1) < 0.42, dx = (rnd(s * 1.3 + q * 4.9) - 0.5) * 2 * (forte ? 0.62 : 0.1) * on;
        g.globalAlpha = on; pedaco(g, ft, x1 - 0.8, y, x2 - x1 + 1.6, h + px, dx);
        if (rnd(s * 2.9 + q * 3.1) < 0.1) { g.fillStyle = `rgba(4,10,16,${0.6 * on})`; g.fillRect(x1 - 0.2, y, x2 - x1 + 0.4, h); }
        g.globalAlpha = 0.34 * on; g.fillStyle = pt; g.fillRect(x1 - 0.2, y, x2 - x1 + 0.4, h + px);
      });
    }
    g.globalAlpha = 1; g.fillStyle = `rgba(${SIN.tur},${0.05 * on})`; g.fillRect(C[0] - r2, C[1] - r2, 2 * r2, 2 * r2);
    g.restore();
  };
  /** Frentes de onda finas que saem de cada aparelho. */
  const sinais = (S: Quadro, rr: number, on: number) => {
    const g = S.cima;
    g.save(); g.lineWidth = 1.1 * S.px;
    aparelhos.forEach((a, i) => {
      const d = longe(a, C), dentro = on > 0.5 && d < rr, ph = ((S.t + i * 0.43) / 1.6) % 1;
      for (let k = 0; k < 2; k++) {
        const u = ph - k * 0.09;
        if (u <= 0 || u >= 0.55) continue;
        const w = u / 0.55;
        if (dentro && w > 0.2) continue;
        const r = dentro ? 0.3 + 0.45 * w / 0.2 : 0.3 + 2.3 * sai(w), al = dentro ? 0.5 * (1 - w / 0.2) : 0.46 * (1 - w);
        g.strokeStyle = `rgba(${SIN.tur},${al})`;
        const corta = !dentro && on > 0 && d - r < rr;
        if (corta) { g.save(); g.beginPath(); g.rect(a[0] - 3, a[1] - 3, 6, 6); g.arc(C[0], C[1], rr, 0, T2, true); g.clip(); }
        g.beginPath(); g.arc(a[0], a[1], r, 0, T2); g.stroke();
        if (corta) g.restore();
      }
    });
    g.restore();
  };
  const naBeira = (S: Pick<Quadro, "t" | "fim" | "gente" | "corpo">) => { const rr = abre(S.t), on = vivo(S); return on <= 0 ? [] : S.gente().flatMap((q) => { const c = q.maquina ? S.corpo(q.id) : null, f = c ? on * (1 - faixa(Math.abs(longe(c, C) - rr), 0.5, 1.5)) : 0; return c && f > 0 ? [{ q, c, f }] : []; }); };
  return {
    inicio: TL - 0.75, pronta: TL + TA + 0.5, saida: 0.9, quieto: 4.24,
    caixa: (S) => unir(emVolta(C, R + 1.2), emVolta((de && S.corpo(de.id)) ?? C, 1.2), ...aparelhos.map((a) => emVolta(a, 2.7))),
    corpos: (S) => new Map<string, Gesto>(naBeira(S).flatMap(({ q }): [string, Gesto][] => (S.folha(q.id, 0, true) ? [[q.id, { alfa: 0, alfaDaBarra: 0 }]] : []))),
    pinta(S) {
      const { t, chao, cima } = S, rr = abre(t), on = vivo(S), q = Math.floor(t * 13);
      if (rr > 0.05 && on > 0) {
        chao.fillStyle = `rgba(30,39,46,${0.5 * on})`; chao.beginPath(); chao.arc(C[0], C[1], rr, 0, T2); chao.fill();
        beira(S, rr, on, q);
      }
      for (const { q: m, c, f: fm } of naBeira(S)) { // quem atravessa a beira falha ao cruzar
        const f = S.folha(m.id, 0, true);
        if (!f) continue;
        poe(cima, tinge(f, luz(SIN.tur)), [c[0] + 0.14 * fm, c[1]], { a: 0.5 * fm, modo: "lighter" }); fatias(cima, f, c, m.raio, S.px, 0.35 + 0.6 * fm, q, 11, 1.1);
      }
      sinais(S, rr, on);
      sinapse(S, de, C, TL);
    },
  };
}

// ── Usurpação ───────────────────────────────────────────────────────

/** Quando a instrução se fragmenta, e quando ela volta apontando para outro alvo. */
export const FRAGMENTA = 1.9;
const TROCA_O_ALVO = 3.1;
/** O retrato da máquina se desfaz em blocos, que voltam apontando para o novo alvo. */
export function usurpacao({ de, alvo, novo }: { de: Pessoa | null; alvo: Pessoa; novo: Pessoa | null }): Magia {
  const TR = 1.5, E0 = FRAGMENTA, E1 = 4, vale = (t: number) => t >= E0 && t < E1;
  const giro = (S: Quadro) => (S.t < TROCA_O_ALVO || !novo ? 0 : dif(rumoDe(onde(S, alvo), onde(S, novo)), S.rumo(alvo.id)));
  return {
    inicio: TR, pronta: E1 + 0.25, saida: 0, dura: E1 + 0.25, quieto: 3.55,
    caixa: (S) => unir(emVolta(onde(S, alvo), 2 * alvo.raio / RT0), emVolta((de && S.corpo(de.id)) ?? alvo.em, 1.2)),
    corpos: (S) => new Map<string, Gesto>([[alvo.id, vale(S.t) && S.folha(alvo.id, giro(S), true) ? { alfa: 0, alfaDaBarra: 0 } : { vira: S.t >= E1 ? giro(S) : 0 }]]),
    pinta(S) {
      const { t, cima: g } = S, c = onde(S, alvo), fo = vale(t) ? S.folha(alvo.id, giro(S), true) : null;
      olharDe(S, de, SIN.tur, faixa(t, TR, TR + 0.18) * (1 - faixa(t, E1 - 0.15, E1 + 0.25)));
      if (!fo) return;
      const d = sai(faixa(t, E0, E0 + 0.45)) * (1 - vai(faixa(t, E1 - 0.6, E1))), tu = tinge(fo, luz(SIN.tur)), N = 6, l = fo.cv.width / N, h = 2 * fo.m / N, s = Math.floor(t * 7), e = 0.52 * d * alvo.raio / RT0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const k = i * N + j, x = c[0] - fo.m + i * h + (rnd(k * 3.1 + s * 7.7) - 0.5) * e, y = c[1] - fo.m + j * h + (rnd(k * 5.3 + s * 3.3) - 0.5) * e;
        g.drawImage(fo.cv, i * l, j * l, l, l, x, y, h + S.px * 0.5, h + S.px * 0.5);
        if (rnd(k * 9.7 + s) < 0.3 * d) { g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha *= 0.6 * d; g.drawImage(tu.cv, i * l, j * l, l, l, x, y, h, h); g.restore(); }
      }
    },
  };
}

// ── Laplace ─────────────────────────────────────────────────────────

/** Quando o eco se separa do retrato. */
export const PREVE = 1.2;
/** Avisos: agiu antes da ação de outro; ou um resultado foi evitado, de um ponto a outro. */
export const ANTECIPA = "antecipa:", EVITA = "evita:";
export const chaveDoEvitado = (id: string, quem: string, de: Pt, ate: Pt): string => `${EVITA}${id}:${quem}:${[...de, ...ate].map((v) => v.toFixed(2)).join()}`;
/** Só em quem conjura: o eco do próprio retrato, um instante à frente do que ele faz. */
export function laplace({ de }: { de: Pessoa }): Magia {
  const RT = de.raio, on = ({ t, fim }: Pick<Quadro, "t" | "fim">) => faixa(t, 0.9, 1.4) * (1 - faixa(t, fim, fim + 0.5));
  const daqui = (S: Pick<Quadro, "t" | "avisos">) => {
    let ant = 0;
    const evitados: { q: number; quem: string; a: Pt; b: Pt }[] = [];
    for (const [k, em] of S.avisos) {
      const q = S.t - em;
      if (q < 0 || q > 1.1) continue;
      if (k.startsWith(ANTECIPA)) ant = Math.max(ant, faixa(q, 0, 0.3) * (1 - faixa(q, 0.6, 1)));
      if (k.startsWith(EVITA)) { const [, , quem, p] = k.split(":"), v = p.split(",").map(Number); evitados.push({ q, quem, a: [v[0], v[1]], b: [v[2], v[3]] }); }
    }
    return { ant, evitados };
  };
  return {
    inicio: 0.5, pronta: 1.9, saida: 0.5, quieto: 2.2,
    caixa: (S) => { const c = onde(S, de), { evitados } = daqui(S); return unir(emVolta(c, 2.2 * RT / RT0), ...evitados.flatMap(({ a, b }) => [emVolta(a, 1.4), emVolta(b, 1.4)]), ...S.gente().filter((q) => q.id === de.id).map((q) => emVolta(q.em, 1.2))); },
    pinta(S) {
      const { t, px, chao: g, cima } = S, c = onde(S, de), vale = on(S), f = S.folha(de.id), { ant, evitados } = daqui(S), dir = S.rumo(de.id);
      const para = S.gente().find((q) => q.id === de.id)?.em ?? c, falta = longe(para, c);
      const eco = (p: Pt, a: number) => { if (!f || a <= 0) return; poe(g, f, p, { a: 0.34 * a }); poe(g, tinge(f, luz(SIN.tur)), p, { a: 0.3 * a, modo: "lighter" }); };
      // Andando, o eco já está no destino e o token o alcança.
      if (falta > 0.3) eco(para, vale * lim(falta / 0.6, 0, 1));
      else eco(em(c, dir, (0.1 + 0.035 * Math.sin(t * 2.2) + 0.3 * ant) * RT / RT0), vale * (0.75 + 0.25 * ant));
      olharDe(S, de, SIN.tur, Math.max(faixa(t, 0.5, 1.05) * (1 - faixa(t, 1.2, 1.9)) * 0.95, vale * (0.45 + 0.1 * Math.sin(t * 5) + 0.4 * ant)));
      for (const { q, quem, a, b } of evitados) { // o resultado que não vai valer, só em turquesa
        const fa = faixa(q, 0, 0.2) * (1 - faixa(q, 0.65, 0.95)), tr = tremor(t, 0.03 * faixa(q, 0.5, 0.9), 3, 20), F = S.folha(quem), m = S.corpo(quem);
        if (fa <= 0) continue;
        cima.save(); cima.strokeStyle = `rgba(${SIN.tur},${0.6 * fa})`; cima.lineWidth = 1.4 * px; cima.setLineDash([5 * px, 4 * px]); cima.beginPath(); cima.moveTo(a[0], a[1]); cima.lineTo(b[0] + tr[0], b[1] + tr[1]); cima.stroke(); cima.restore();
        soma(cima, (l) => bolha(l, b[0], b[1], 0.22, SIN.tur, 0.5 * fa));
        if (F && m) { cima.save(); cima.globalAlpha *= 0.16 * fa; fatias(cima, tinge(F, SIN.tur), m, RT, px, 0.25 + 0.5 * faixa(q, 0.5, 0.9), Math.floor(t * 20), 9, 0.5); cima.restore(); }
      }
    },
  };
}

// ── Redline ─────────────────────────────────────────────────────────

/** Quando a máquina passa do limite. */
export const LIMITE = 1.3;
/** A máquina deixa cópias do próprio retrato por onde passa e pisca um quadro à frente dela mesma. */
export function redline({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TC = 0.7, R0 = LIMITE, RT = alvo.raio, on = ({ t, fim }: Pick<Quadro, "t" | "fim">) => faixa(t, R0, R0 + 0.3) * (1 - faixa(t, fim, fim + 0.2)), quebrada = ({ t, fim }: Pick<Quadro, "t" | "fim">) => faixa(t, fim, fim + 0.06) * (1 - faixa(t, fim + 0.06, fim + 0.45));
  /** Por onde ela acabou de passar: uma cópia a cada quase meio metro. */
  let rastro: { t: number; p: Pt }[] = [], antes: Pt | null = null;
  return {
    inicio: TC, pronta: R0 + 0.5, saida: 0.5, quieto: 2.02,
    caixa: (S) => unir(emVolta(onde(S, alvo), 1.7 * RT / RT0), emVolta((de && S.corpo(de.id)) ?? alvo.em, 1.2), ...rastro.map((r) => emVolta(r.p, 1.2 * RT / RT0))),
    corpos: (S) => new Map<string, Gesto>(quebrada(S) > 0 && S.folha(alvo.id, 0, true) ? [[alvo.id, { alfa: 0, alfaDaBarra: 0 }]] : []),
    pinta(S) {
      const { t, px, chao, cima } = S, m = onde(S, alvo), vale = on(S), f = S.folha(alvo.id), est = quebrada(S);
      olharDe(S, de, SIN.tur, faixa(t, TC, TC + 0.18) * (1 - faixa(t, R0 + 0.3, R0 + 0.8)));
      rastro = rastro.filter((r) => t >= r.t && t - r.t < 0.75);
      if (vale > 0 && antes && longe(antes, m) > 0.45 && longe(antes, m) < 6) { rastro.push({ t, p: antes }); antes = m; } else if (!antes || longe(antes, m) >= 6) antes = m;
      if (f) for (const r of rastro) { const a = 1 - (t - r.t) / 0.75; poe(chao, f, r.p, { a: 0.5 * a }); poe(chao, tinge(f, luz(SIN.ceu)), r.p, { a: 0.3 * a, modo: "lighter" }); }
      if (est > 0) { const fo = S.folha(alvo.id, 0, true); if (fo) fatias(cima, fo, m, RT, px, est, Math.floor(t * 20), 11, 0.55); return; }
      if (f && vale > 0 && Math.floor(t * 13) % 2) { const p = em(m, S.rumo(alvo.id), 0.13 * RT / RT0); poe(cima, f, p, { a: 0.3 * vale }); poe(cima, tinge(f, luz(SIN.ceu)), p, { a: 0.22 * vale, modo: "lighter" }); }
    },
  };
}
