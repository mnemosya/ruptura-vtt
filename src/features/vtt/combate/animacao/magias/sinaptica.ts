/** Ruído (MS1A), Isolar (MS3C), Pacote (MS4A), Último Ciclo (MS6B) e Enlace (MS7C): os números e as curvas das pranchetas. */

import { bolha, emVolta, faixa, type G, type Gesto, lente, lim, linha, longe, luz, luzNaBorda, type Magia, mix, type Pessoa, type Pt, type Quadro, rnd, rumoDe, sai, soma, T2, unir, vai } from "./base";
import { apagada, fatias, olharDe, pedaco, poe, RT0, SIN, sinapse, tinge } from "./vertentes";

// ── Ruído ───────────────────────────────────────────────────────────

let GRAO: HTMLCanvasElement | null = null;
/** Um azulejo de estática, sempre o mesmo, que muda de lugar a cada passo. */
const grao = (): HTMLCanvasElement => {
  if (GRAO) return GRAO;
  const n = 128, c = document.createElement("canvas");
  c.width = c.height = n;
  const l = c.getContext("2d")!, im = l.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = rnd(i * 1.37 + 5) - 0.5; im.data.set([v > 0 ? 235 : 4, v > 0 ? 235 : 4, v > 0 ? 235 : 4, Math.pow(Math.abs(v) * 2, 1.6) * 255], i * 4); }
  l.putImageData(im, 0, 0);
  return (GRAO = c);
};
/** A imagem da área em faixas que escorregam, com grão. `pol`: o que as paredes deixam dela. */
export function ruidoso({ de, centro: C, raio: R, pol }: { de: Pessoa | null; centro: Pt; raio: number; pol: readonly Pt[] | null }): Magia {
  const TL = 1.2, vivo = ({ t, fim }: Pick<Quadro, "t" | "fim">) => faixa(t, TL, TL + 0.15) * (1 - faixa(t, fim, fim + 0.9));
  // Forte ao chegar, depois baixo, com um soluço a cada 1,25 s.
  const forca = (S: Quadro) => { const { t } = S, ini = 1 - faixa(t, TL + 0.3, TL + 0.9), ph = (t * 0.8 + 0.35) % 1, pico = ph < 0.16 ? 1 : ph < 0.26 ? 1 - (ph - 0.16) / 0.1 : 0; return vivo(S) * (0.3 + 0.7 * Math.max(ini, pico)); };
  const borda = (g: G, r: number) => { g.beginPath(); if (pol && r >= R) { linha(g, pol); g.closePath(); } else g.arc(C[0], C[1], r, 0, T2); };
  return {
    inicio: TL - 0.75, pronta: TL + 0.9, saida: 0.9, quieto: 4.6, redesenha: true,
    caixa: () => unir(emVolta(C, R + 0.2), emVolta(de?.em ?? C, 1.2)),
    pinta(S) {
      const { t, cima: g, px } = S, f = forca(S), rr = R * sai(faixa(t, TL, TL + 0.45)), v = vivo(S);
      if (rr > 0.05 && f > 0) {
        const ft = S.foto("cima", C, rr + 1.7), q = Math.floor(t * 14), q2 = Math.floor(t * 2.5), x0 = C[0] - rr - 0.9, w = 2 * rr + 1.8, alto = C[1] - rr;
        g.save();
        if (pol) { borda(g, R); g.clip(); }
        g.beginPath(); g.arc(C[0], C[1], rr, 0, T2); g.clip();
        if (ft) for (let y = alto, i = 0; y < C[1] + rr; i++) {
          const h = Math.min(0.07 + 0.46 * Math.pow(rnd(i * 3.1 + q2 * 17.3), 2), C[1] + rr - y), forte = rnd(i * 5.7 + q * 9.1) < 0.06 + 0.34 * f;
          const dx = forte ? (rnd(i * 1.3 + q * 4.9) - 0.5) * 2 * (0.1 + 0.55 * f) : (rnd(i * 2.3 + q * 6.1) - 0.5) * 0.07 * f;
          pedaco(g, ft, x0, y, w, h + px, dx);
          if (forte) { g.globalCompositeOperation = "screen"; g.globalAlpha = 0.3; pedaco(g, ft, x0, y, w, h + px, dx + (dx > 0 ? 0.13 : -0.13)); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; }
          y += h;
        }
        // A barra que desce pela imagem, como sinal fora de sincronia.
        g.fillStyle = `rgba(${SIN.claro},${0.05 + 0.05 * f})`; g.fillRect(x0, alto + ((t * 0.9) % 1) * 2 * rr, w, 0.32);
        g.fillStyle = `rgba(${SIN.tur},.03)`; g.fillRect(x0, alto, w, 2 * rr);
        const pt = g.createPattern(grao(), "repeat"), e = 1.5 * px;
        if (pt) { pt.setTransform(new DOMMatrix([e, 0, 0, e, rnd(q * 3.3) * 4, rnd(q * 7.7) * 4])); g.globalAlpha = 0.1 + 0.2 * f; g.fillStyle = pt; g.fillRect(x0, alto, w, 2 * rr); }
        g.restore();
      }
      if (v > 0) { g.save(); borda(g, R); g.strokeStyle = `rgba(92,200,255,${0.42 * v})`; g.lineWidth = 1.8 * px; g.setLineDash([4 * px, 5 * px]); g.stroke(); g.restore(); }
      sinapse(S, de, C, TL);
    },
  };
}

// ── Isolar ──────────────────────────────────────────────────────────

/** Quando a bolha fecha. */
export const FECHA = 1.3;
/** Uma bolha justa dobra o chão na beira do alvo. `fontes`: os aparelhos de onde vem sinal. */
export function isolar({ de, alvo, fontes }: { de: Pessoa | null; alvo: Pessoa; fontes: readonly Pt[] }): Magia {
  const TL = FECHA, RT = alvo.raio, RB = 0.86 * RT / RT0;
  /** Três frentes de onda curtas da fonte ao alvo, uma vez a cada 1,6 s. Devolve de onde vem e quanto acabou de bater. */
  const sinais = (S: Quadro, D: Pt, para: number): [number, number][] => {
    const { t, cima: g } = S;
    g.save(); g.lineCap = "round"; g.lineWidth = 1.2 * S.px;
    const bat = fontes.map((f, n): [number, number] => {
      const ph = (t + n * 0.8) % 1.6, th = rumoDe(f, D), L = longe(f, D) - para, u = ph / 0.5;
      if (ph < 0.5) for (let k = 0; k < 3; k++) { const d = 0.32 + u * (L - 0.32) - k * 0.15; if (d < 0.34) continue; g.strokeStyle = `rgba(${SIN.tur},${0.75 * (1 - k * 0.3)})`; g.beginPath(); g.arc(f[0], f[1], d, th - 0.17, th + 0.17); g.stroke(); }
      return [rumoDe(D, f), faixa(ph, 0.42, 0.5) * (1 - faixa(ph, 0.5, 0.86))];
    });
    g.restore();
    return bat;
  };
  return {
    inicio: TL - 0.75, pronta: TL + 1.3, saida: 0.6, quieto: 3.72,
    caixa: (S) => unir(emVolta(S.corpo(alvo.id) ?? alvo.em, RB + 0.6), emVolta((de && S.corpo(de.id)) ?? alvo.em, 1.2), ...fontes.map((f) => emVolta(f, 0.5))),
    parada: ({ t }) => t >= TL + 1.3 && !fontes.length,
    pinta(S) {
      const { t, fim, px, cima: g } = S, abre = sai(faixa(t, TL, TL + 0.55)), u = abre * (1 - vai(faixa(t, fim, fim + 0.6))), iso = t >= TL + 0.3 && t < fim + 0.3, D = S.corpo(alvo.id) ?? alvo.em, [x, y] = D;
      if (u > 0) {
        const r = RB * (0.35 + 0.65 * abre), nasce = 1 - faixa(t, TL + 0.3, TL + 1.3), ft = S.foto("chao", D, r + 0.1);
        // A beira dobra o que está atrás: perto da borda a imagem é puxada para dentro. O alvo fica por cima.
        if (ft) lente(S.chao, ft, D, r, (z) => z * (1 - (0.2 + 0.1 * nasce) * u * Math.pow(z / r, 5)), null, 12);
        const h = g.createRadialGradient(x, y, r * 0.62, x, y, r);
        h.addColorStop(0, `rgba(${SIN.tur},0)`); h.addColorStop(0.8, `rgba(${SIN.tur},${(0.07 + 0.16 * nasce) * u})`); h.addColorStop(1, `rgba(${SIN.ceu},${(0.2 + 0.3 * nasce) * u})`);
        g.fillStyle = h; g.beginPath(); g.arc(x, y, r, 0, T2); g.fill();
        g.lineWidth = 1.1 * px; g.strokeStyle = `rgba(${SIN.claro},${(0.4 + 0.45 * nasce) * u})`; g.beginPath(); g.arc(x, y, r, 0, T2); g.stroke();
        g.lineCap = "round"; g.lineWidth = 2 * px; g.strokeStyle = `rgba(255,255,255,${0.6 * u})`; g.beginPath(); g.arc(x, y, r * 0.86, 3.55, 4.25); g.stroke();
        g.lineWidth = 1.2 * px; g.strokeStyle = `rgba(255,255,255,${0.3 * u})`; g.beginPath(); g.arc(x, y, r * 0.9, 0.5, 0.85); g.stroke();
      }
      const bat = sinais(S, D, iso ? RB + 0.03 : RT * 1.08), r = RB * (0.35 + 0.65 * abre);
      soma(g, () => {
        g.lineCap = "round"; g.lineWidth = 2.2 * px;
        for (const [a, f] of bat) {
          if (f <= 0) continue;
          if (!iso) { bolha(g, x + Math.cos(a) * RT, y + Math.sin(a) * RT, RT * 0.5, SIN.tur, 0.7 * f); continue; }
          // O sinal escorrega pela película para os dois lados e some.
          g.strokeStyle = `rgba(${SIN.claro},${0.9 * f})`;
          for (const d of [-1, 1]) { const a0 = a + d * (0.1 + 1.5 * (1 - f)); g.beginPath(); g.arc(x, y, r, Math.min(a0, a0 + d * 0.5), Math.max(a0, a0 + d * 0.5)); g.stroke(); }
        }
      });
      sinapse(S, de, D, TL);
    },
  };
}

// ── Pacote ──────────────────────────────────────────────────────────

/** Quando o processamento trava. */
export const TRAVA = 1.9;
const RECUA = [0, 15, 6, 21, 9, 0, 17];
/** O retrato trava, repete um quadro de antes e anda aos trancos. */
export function pacote({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TR = 1.5, E0 = TRAVA, E1 = 4, vale = (t: number) => t >= E0 && t < E1;
  const quadro = (t: number) => { const f0 = faixa(t, E0, E0 + 0.1) * (1 - faixa(t, E1 - 0.2, E1)), w = (t - E0) * 3.1, q = Math.floor(w), trava = w - q < 0.58, s = trava ? q * 10 : Math.floor(t * 18); return { f0, trava, s, giro: -RECUA[(trava ? q : s) % 7] * f0 * Math.PI / 180 }; };
  return {
    inicio: TR, pronta: E1 + 0.25, saida: 0, dura: E1 + 0.25, quieto: 2.5,
    caixa: (S) => unir(emVolta(S.corpo(alvo.id) ?? alvo.em, 1.6 * alvo.raio / RT0), emVolta((de && S.corpo(de.id)) ?? alvo.em, 1.2)),
    corpos: (S) => { const f = S.folha(alvo.id, vale(S.t) ? quadro(S.t).giro : 0, true); return new Map<string, Gesto>(f && vale(S.t) ? [[alvo.id, { alfa: 0, alfaDaBarra: 0 }]] : []); },
    pinta(S) {
      const { t, cima: g } = S, c = S.corpo(alvo.id) ?? alvo.em;
      olharDe(S, de, SIN.tur, faixa(t, TR, TR + 0.18) * (1 - faixa(t, E1 - 0.15, E1 + 0.25)));
      if (!vale(t)) return;
      const { f0, trava, s, giro } = quadro(t), f = S.folha(alvo.id, giro, true);
      if (!f) return;
      poe(g, tinge(f, luz(SIN.tur)), [c[0] + (rnd(s * 1.3) - 0.5) * 0.34 * f0, c[1]], { a: 0.5 * f0, modo: "lighter" });
      fatias(g, f, c, alvo.raio, S.px, (trava ? 0.5 : 0.95) * f0, s, 11, 0.62);
    },
  };
}

// ── Último Ciclo ────────────────────────────────────────────────────

/** Do fim da última ação até a imagem acabar de se desmontar. */
export const DESMONTA = 0.8;
/** A imagem é refeita linha por linha, age, e as linhas escorregam para os lados. */
export function ultimoCiclo({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const UR = 1.55, U0 = 1.95, U1 = 3.1, RT = alvo.raio, N = 26;
  const esta = ({ t, fim }: Pick<Quadro, "t" | "fim">) => t < fim + DESMONTA + 0.3;
  return {
    inicio: UR, pronta: U1, saida: DESMONTA + 0.3, quieto: 3.78,
    caixa: (S) => unir(emVolta(S.corpo(alvo.id) ?? alvo.em, 1.7 * RT / RT0), emVolta((de && S.corpo(de.id)) ?? alvo.em, 1.2)),
    corpos: (S) => { const f = S.folha(alvo.id, 0, true, true), some = 1 - faixa(S.t, UR, UR + 0.3) + faixa(S.t, S.fim + DESMONTA, S.fim + DESMONTA + 0.3); return new Map<string, Gesto>(f && esta(S) && some <= 0 ? [[alvo.id, { alfa: 0, alfaDaBarra: 0 }]] : []); },
    pinta(S) {
      const { t, fim: F0, px, cima: l } = S, F1 = F0 + DESMONTA, m = S.corpo(alvo.id) ?? alvo.em;
      olharDe(S, de, SIN.tur, faixa(t, UR, UR + 0.18) * (1 - faixa(t, F0, F0 + 0.3)));
      const ace = S.folha(alvo.id, 0, true, true);
      if (!ace || !esta(S)) return;
      poe(l, apagada(ace, RT), m, { a: faixa(t, UR, UR + 0.3) * (1 - faixa(t, F1, F1 + 0.3)) });
      if (t < U0 || t >= F1) return;
      const L = ace.cv.width, h = 2 * ace.m / N, r0 = Math.floor(N * (ace.m - RT * 1.08) / (2 * ace.m)), r1 = Math.ceil(N * (ace.m + RT * 1.48) / (2 * ace.m));
      const faixaDe = (i: number, dx: number, a: number) => { if (a <= 0) return; l.globalAlpha = a; l.drawImage(ace.cv, 0, i * L / N, L, L / N, m[0] - ace.m + dx, m[1] - ace.m + i * h, 2 * ace.m, h + px * 0.5); };
      const risco = (i: number, a: number) => soma(l, () => { const y = m[1] - ace.m + i * h; l.globalAlpha = a; l.fillStyle = `rgb(${SIN.claro})`; l.fillRect(m[0] - RT * 1.1, y - px, RT * 2.2, 2 * px); bolha(l, m[0], y, RT * 1.1, SIN.tur, 0.5); });
      l.save();
      if (t < U1 && t < F0) { // refeita de cima para baixo
        const lin = r0 + faixa(t, U0, U1 - 0.1) * (r1 - r0), q = Math.floor(t * 22);
        for (let i = r0; i < lin; i++) { const novo = lin - i; faixaDe(i, novo < 5 ? (rnd(i * 3.3 + q * 1.7) - 0.5) * 0.32 * (1 - novo / 5) : 0, 1); }
        l.restore();
        if (lin < r1) risco(lin, 0.9);
      } else if (t < F0) {
        for (let i = r0; i < r1; i++) faixaDe(i, 0, 1);
        l.restore(); risco(mix(r0, r1, (t * 1.6) % 1), 0.28);
      } else {
        const u = faixa(t, F0, F1);
        for (let i = r0; i < r1; i++) { const ui = lim(u * 1.7 - (r1 - i) / (r1 - r0) * 0.7, 0, 1); faixaDe(i, (i % 2 ? 1 : -1) * ui * ui * 0.75, 1 - ui); }
        l.restore();
      }
    },
  };
}

// ── Enlace ──────────────────────────────────────────────────────────

/** A borda do token acende e solta um anel curto. */
const pisca = (S: Quadro, q: Pessoa, t0: number, forca: number): void => {
  const u = faixa(S.t, t0, t0 + 0.5), p = S.corpo(q.id);
  if (!p || u <= 0 || u >= 1) return;
  soma(S.cima, (g) => {
    g.strokeStyle = luzNaBorda(SIN.tur, 0.95 * (1 - u) * forca); g.lineWidth = 2.6 * S.px; g.beginPath(); g.arc(p[0], p[1], q.raio, 0, T2); g.stroke();
    g.strokeStyle = `rgba(${luz(SIN.ceu)},${0.5 * (1 - u) * forca})`; g.lineWidth = 1.2 * S.px; g.beginPath(); g.arc(p[0], p[1], q.raio * (1.05 + 0.4 * sai(u)), 0, T2); g.stroke();
  });
};
const deTodos = (S: Pick<Quadro, "corpo">, gente: readonly Pessoa[]) => gente.map((q) => emVolta(S.corpo(q.id) ?? q.em, 1.2 * Math.max(1, q.raio / RT0)));
/** Quando a malha se fecha. */
export const MALHA = 1.15;
/** A borda de cada participante pisca uma vez; depois só os marcadores ficam. */
export function enlace({ de, gente }: { de: Pessoa | null; gente: readonly Pessoa[] }): Magia {
  return {
    inicio: 0.5, pronta: 2, saida: 0, dura: 2, quieto: 1.3,
    caixa: (S) => unir(...deTodos(S, de ? [de, ...gente] : gente)),
    pinta(S) { gente.forEach((q) => pisca(S, q, MALHA, 0.8)); olharDe(S, de, SIN.tur, faixa(S.t, 0.5, 1.05) * (1 - faixa(S.t, 1.3, 2)) * 0.95); },
  };
}
/** Quatro cantos no que foi visto. Se era alguém e ele saiu dali, a silhueta fica. */
export function marcador({ quem, gente, em: P, alvo, giro }: { quem: string; gente: readonly Pessoa[]; em: Pt; alvo: Pessoa | null; /** Para onde ele olhava, em radianos. */ giro: number }): Magia {
  const TM = 2.45, lado = alvo ? 1.32 * alvo.raio / RT0 : 0.98;
  const andou = (S: Quadro) => { if (!alvo) return 0; const c = S.corpo(alvo.id); return c ? vai(faixa(longe(c, P), 0.2, 1.2)) : 1; };
  return {
    inicio: TM, pronta: TM + 0.7, saida: 0.45, quieto: 4.75,
    caixa: (S) => unir(emVolta(P, 1.4 * Math.max(1, lado / 1.32)), ...deTodos(S, gente)),
    pinta(S) {
      const { t, cima: g, px } = S, a = andou(S), fim = 1 - faixa(t, S.fim, S.fim + 0.45), n = faixa(t, TM, TM + 0.24), al = a * fim, f = alvo && S.folha(alvo.id, S.corpo(alvo.id) ? giro - S.rumo(alvo.id) : 0);
      if (f && al > 0) { poe(S.chao, f, P, { a: 0.3 * al }); poe(S.chao, tinge(f, luz(SIN.tur)), P, { a: 0.14 * al, modo: "lighter" }); }
      if (n > 0 && fim > 0) {
        const m = lado / 2 * (1 + 0.55 * (1 - sai(n))), c = lado * 0.26;
        g.strokeStyle = `rgba(${SIN.tur},${(0.95 - 0.3 * a) * fim * n})`; g.lineWidth = 1.7 * px; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(P[0] + i * m, P[1] + j * (m - c)); g.lineTo(P[0] + i * m, P[1] + j * m); g.lineTo(P[0] + i * (m - c), P[1] + j * m); }
        g.stroke();
      }
      gente.forEach((q) => pisca(S, q, TM + (q.id === quem ? 0 : 0.12), q.id === quem ? 0.7 : 1));
    },
  };
}
