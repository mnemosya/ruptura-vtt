/** Ataque Fantasma (MC2A), Hesitação (MC6B), Túnel Atencional (MC7C) e Muralha Mental (MC9A): os números e as curvas das pranchetas. */

import { bolha, type Caixa, em, emVolta, faixa, type G, type Gesto, linha, lista, lim, luz, type Magia, mix, type Pessoa, type Pt, type Quadro, rnd, rumoDe, sai, soma, T2, unir, vai } from "./base";
import { COG, dif, olhar, olharDe, poe, semCor, tinge, tremor } from "./vertentes";

export const dosDois = (S: Pick<Quadro, "corpo">, alvo: Pessoa, de: Pessoa | null, r = 1.6): Caixa => unir(emVolta(S.corpo(alvo.id) ?? alvo.em, r * Math.max(1, alvo.raio / 0.48)), emVolta((de && S.corpo(de.id)) ?? de?.em ?? alvo.em, 1.2));

// ── Ataque Fantasma ─────────────────────────────────────────────────

/** Quando o talho atravessa o retrato. */
export const TALHO = 1.5;
/** A direção do corte e o quanto ele passa fora do centro, em raios. */
const TA = -0.66, AX: Pt = [Math.cos(TA), Math.sin(TA)], NX: Pt = [-AX[1], AX[0]], DES = -0.08;
/** O golpe só existe no token do alvo: nada sai de quem conjura e nada marca o chão. */
export function fantasma({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TC = 0.7, TH = TALHO, RT = alvo.raio;
  const recuo = (h: number): Pt => { const rec = 0.1 * Math.exp(-h * 6.5) * Math.cos(h * 40), tr = tremor(h + TH, 0.016 * (1 - faixa(h, 0, 0.45)), 5, 40); return [NX[0] * rec + tr[0], NX[1] * rec + tr[1]]; };
  return {
    inicio: TC, pronta: TH + 2.4, saida: 0, dura: TH + 2.4, quieto: 1.82,
    caixa: (S) => dosDois(S, alvo, de),
    corpos(S) {
      const h = S.t - TH, f = S.folha(alvo.id);
      if (h < 0 || h > 2.4) return new Map();
      const [dx, dy] = recuo(h);
      return new Map<string, Gesto>([[alvo.id, { dx, dy, ...(f ? { alfa: 0 } : {}) }]]);
    },
    pinta(S) {
      const { t, cima: g } = S, h = t - TH;
      olharDe(S, de, COG.vio, lim(0.7 * sai(faixa(t, TC, TH - 0.1)) * (1 - faixa(t, TH + 0.3, TH + 1)) + 0.5 * faixa(t, TH - 0.04, TH) * (1 - faixa(t, TH, TH + 0.35)), 0, 1), 0.1);
      if (h < 0 || h > 2.4) return;
      const [X, Y] = S.corpo(alvo.id) ?? alvo.em, x = X + NX[0] * RT * DES, y = Y + NX[1] * RT * DES, f = S.folha(alvo.id), L = 3 * RT;
      const ab = sai(faixa(h, 0.05, 0.16)) * (1 - vai(faixa(h, 0.6, 1.5))), s = RT * 0.34 * ab, w = RT * 0.075 * ab;
      if (f) { // na fenda aparece o fundo roxo; as metades escorregam e se afastam
        g.fillStyle = `rgb(${COG.fundo})`; g.beginPath(); g.arc(X, Y, RT * 1.02, 0, T2); g.fill();
        for (const sn of [1, -1]) {
          g.save(); g.translate((AX[0] * s + NX[0] * w) * sn, (AX[1] * s + NX[1] * w) * sn);
          g.beginPath(); linha(g, [[x - AX[0] * L, y - AX[1] * L], [x + AX[0] * L, y + AX[1] * L], [x + AX[0] * L + NX[0] * L * sn, y + AX[1] * L + NX[1] * L * sn], [x - AX[0] * L + NX[0] * L * sn, y - AX[1] * L + NX[1] * L * sn]]); g.closePath(); g.clip();
          poe(g, f, [X, Y]); g.restore();
        }
      }
      const cz = faixa(h, 0, 0.09), acesa = 1 - faixa(h, 0.12, 1.1);
      if (acesa > 0) { // a lâmina cruza só o token, e a costura fica acesa um instante
        g.save(); g.beginPath(); g.arc(X, Y, RT * 1.1, 0, T2); g.clip(); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
        const a0 = -1.25 * RT, a1 = mix(a0, 1.25 * RT, sai(cz)), tra = (wd: number, cor: string) => { g.strokeStyle = cor; g.lineWidth = wd * S.px; g.beginPath(); g.moveTo(x + AX[0] * a0, y + AX[1] * a0); g.lineTo(x + AX[0] * a1, y + AX[1] * a1); g.stroke(); };
        tra(7, `rgba(${COG.roxo},${0.5 * acesa})`); tra(3, `rgba(${COG.vio},${0.75 * acesa})`); tra(1.1, `rgba(${COG.claro},${acesa})`);
        if (cz < 1) bolha(g, x + AX[0] * a1, y + AX[1] * a1, RT * 0.32, COG.claro, 0.9);
        g.restore();
      }
      if (f) poe(g, tinge(f, COG.vio), [X - NX[0] * 0.05, Y - NX[1] * 0.05], { a: 0.3 * faixa(h, 0.02, 0.1) * (1 - faixa(h, 0.2, 0.8)), modo: "screen" });
      olhar(g, [X + AX[0] * s + NX[0] * w, Y + AX[1] * s + NX[1] * w], RT, S.px, COG.vio, faixa(h, 0, 0.05) * (1 - faixa(h, 0.3, 0.9)) * 0.85, alvo.olhos);
    },
  };
}

// ── Hesitação ───────────────────────────────────────────────────────

/** Quando a dúvida bate. */
export const DUVIDA = 1.15;
/** A mira oscila sem ritmo certo e o retrato alterna entre nítido e mole. */
export function hesitacao({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TR = DUVIDA, FB = 2.75, RT = alvo.raio;
  const pesa = (t: number) => faixa(t, TR, TR + 0.12) * (1 - faixa(t, 2.4, 2.7));
  const vira = (t: number) => (pesa(t) * (26 * Math.sin(t * 9.5) * (0.55 + 0.45 * Math.sin(t * 3.7 + 1)) + 9 * Math.sin(t * 23)) + 7 * (1 - faixa(t, FB, FB + 0.6)) * faixa(t, 2.5, FB)) * Math.PI / 180;
  const mole = (t: number) => pesa(t) * (0.5 + 0.5 * Math.sin(t * 13.5 + 1.2));
  return {
    inicio: TR - 0.12, pronta: FB + 0.6, saida: 0, dura: FB + 0.6, quieto: 1.78,
    caixa: (S) => dosDois(S, alvo, de),
    corpos: ({ t }) => new Map<string, Gesto>([[alvo.id, { vira: vira(t), esc: 1 + 0.035 * mole(t) }]]),
    pinta(S) {
      const { t, cima: g } = S, d = pesa(t), m = mole(t), c = S.corpo(alvo.id) ?? alvo.em, f = S.folha(alvo.id, d > 0 ? vira(t) : 0);
      olharDe(S, de, COG.vio, faixa(t, TR - 0.12, TR + 0.05) * (1 - faixa(t, TR + 0.35, TR + 1.2)));
      if (f && m > 0) for (let i = 0; i < 5; i++) { const a = i / 5 * T2 + t * 2; poe(g, f, em(c, a, 0.075 * m), { a: 0.24 * m, e: 1 + 0.05 * m }); }
      olhar(g, c, RT, S.px, COG.vio, d * 0.8, alvo.olhos);
    },
  };
}

// ── Túnel Atencional ────────────────────────────────────────────────

/** Quando a atenção termina de se fechar. */
export const TUNEL = 1.4;
/** Quem atacou o alvo volta a ser visto: `volta:` e quem foi. */
export const VOLTA = "volta:";
/** O que o alvo deixou de ver esmaece; só o foco segue inteiro. Sem token no foco, ninguém segue. */
export function tunel({ de, alvo, foco }: { de: Pessoa | null; alvo: Pessoa; foco: string | null }): Magia {
  const liga = ({ t, fim }: Pick<Quadro, "t" | "fim">) => sai(faixa(t, 1.4, 2)) * (1 - sai(faixa(t, fim, fim + 0.5)));
  const some = (S: Pick<Quadro, "t" | "fim" | "avisos" | "gente">): { q: Pessoa; u: number }[] => {
    const u = liga(S);
    return u <= 0 ? [] : S.gente().flatMap((q) => { if (q.id === alvo.id || q.id === foco || q.id === de?.id) return []; const v = S.avisos.get(VOLTA + q.id), k = u * (v === undefined ? 1 : 1 - sai(faixa(S.t, v, v + 0.2))); return k > 0 ? [{ q, u: k }] : []; });
  };
  return {
    inicio: 0.8, pronta: 2, saida: 0.5, quieto: 3.9,
    caixa: (S) => emVolta(S.corpo(alvo.id) ?? alvo.em, 60),
    corpos(S) {
      const m = new Map<string, Gesto>(some(S).map(({ q, u }) => [q.id, { alfa: mix(1, 0.3, u), alfaDaBarra: mix(1, 0.3, u), cinza: u }])), F = foco && S.corpo(foco), c = S.corpo(alvo.id), u = liga(S);
      if (F && c && u > 0) m.set(alvo.id, { vira: dif(rumoDe(c, F), S.rumo(alvo.id)) * u });
      return m;
    },
    pinta(S) {
      const { t, px, chao, cima } = S;
      olharDe(S, de, COG.vio, Math.sin(faixa(t, 0.8, 1.9) * Math.PI));
      for (const { q, u } of some(S)) {
        const c = S.corpo(q.id) ?? q.em, ft = S.foto("chao", c, q.raio * 1.1);
        if (ft) semCor(chao, ft, c, q.raio * 1.02, u);
        cima.strokeStyle = `rgba(190,200,214,${0.5 * u})`; cima.lineWidth = px; cima.beginPath(); cima.arc(c[0], c[1], q.raio, 0, T2); cima.stroke();
      }
      const c = S.corpo(alvo.id);
      if (c) olhar(cima, c, alvo.raio, px, COG.vio, 0.9 * liga(S), alvo.olhos);
    },
  };
}

// ── Muralha Mental ──────────────────────────────────────────────────

export const ALTO = -Math.PI / 2;
/** Um arco em volta do token. `ab`: meia abertura; `f`: a força do clarão. */
export function arco(g0: G, S: Quadro, p: Pt, RT: number, dir: number, ab: number, a: number, f = 0, r = 1.24): void {
  if (a <= 0 || ab <= 0) return;
  const rr = RT * (r + 0.05 * f), vio = luz(COG.vio);
  soma(g0, (g) => {
    g.lineCap = "round"; g.shadowColor = `rgba(${COG.vio},${Math.min(1, 0.9 * a)})`; g.shadowBlur = (3 + 7 * f) * S.K / 44;
    g.strokeStyle = `rgba(${vio},${Math.min(1, a * (0.75 + 0.25 * f))})`; g.lineWidth = (1.4 + 1.1 * f) * S.px; g.beginPath(); g.arc(p[0], p[1], rr, dir - ab, dir + ab); g.stroke();
    if (f > 0.05) { g.shadowBlur = 0; g.strokeStyle = `rgba(${COG.claro},${Math.min(1, a * f)})`; g.lineWidth = 0.9 * S.px; g.beginPath(); g.arc(p[0], p[1], rr, dir - ab * 0.8, dir + ab * 0.8); g.stroke(); }
  });
}
/** O arco no alto acende ao conjurar e some: enquanto espera, nada se vê. */
export function muralha({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TL = 1.4;
  return {
    inicio: 0.5, pronta: TL + 1.4, saida: 0, quieto: TL,
    caixa: (S) => dosDois(S, alvo, de),
    parada: ({ t }) => t >= TL + 1.4,
    pinta(S) {
      const { t, cima: g } = S, ab = sai(faixa(t, TL - 0.4, TL)), fica = 1 - faixa(t, TL + 0.6, TL + 1.4), c = S.corpo(alvo.id) ?? alvo.em;
      olharDe(S, de, COG.vio, faixa(t, 0.5, 0.9) * (1 - faixa(t, TL + 0.2, TL + 0.9)));
      arco(g, S, c, alvo.raio, ALTO, 1.25 * ab, ab * fica, 0.25 * fica); arco(g, S, c, alvo.raio, ALTO, 1.25 * ab, 0.6 * ab * fica, 0, 1.36);
    },
  };
}
/** Sobe seco e cai devagar. */
export const pancada = (d: number): number => (d < 0 ? 0 : d < 0.06 ? d / 0.06 : Math.exp(-(d - 0.06) * 3));
/** Usada: o arco acende do lado de quem invadiu, trinca em seis pedaços e se desfaz. */
export function muralhaUsada({ de, alvo }: { /** De quem é a magia que ela segura. */ de: Pessoa | null; alvo: Pessoa }): Magia {
  const TG = 3.3, TQ = 4.5, RT = alvo.raio;
  const lado = (S: Pick<Quadro, "corpo">) => (de ? rumoDe(S.corpo(alvo.id) ?? alvo.em, S.corpo(de.id) ?? de.em) : ALTO);
  return {
    inicio: TG - 0.4, pronta: 6.7, saida: 0, dura: 6.7, quieto: 3.42,
    caixa: (S) => dosDois(S, alvo, de),
    corpos(S) {
      const { t } = S, dir = lado(S), rec = de ? 0.04 * pancada(t - TG) * (t - TG < 0.5 ? 1 : 0) : 0;
      return new Map<string, Gesto>([[alvo.id, { dx: -Math.cos(dir) * rec, dy: -Math.sin(dir) * rec, vira: de ? dif(dir, S.rumo(alvo.id)) * sai(faixa(t, TG, TG + 0.3)) * (1 - faixa(t, 6.2, 6.7)) : 0 }]]);
    },
    pinta(S) {
      const { t, cima: g } = S, c = S.corpo(alvo.id) ?? alvo.em, dir = lado(S), d = t - TG;
      olharDe(S, de, COG.vio, faixa(t, TG - 0.4, TG - 0.05) * (1 - faixa(t, TG + 0.35, TG + 1)));
      if (d < 0) return;
      if (t < TQ) { const f = Math.max(pancada(d), 0.45); arco(g, S, c, RT, dir, 1.15, Math.min(1, f * 1.5), f); arco(g, S, c, RT, dir, 1.15, 0.6, 0, 1.36); return; }
      const q = sai(faixa(t, TQ + 0.12, TQ + 1.1)), folga = 0.045 * faixa(t, TQ, TQ + 0.12), N = 6;
      if (q < 1) lista(N, (i) => {
        const a0 = dir - 1.15 + i * 2.3 / N, a1 = a0 + 2.3 / N, meio = (a0 + a1) / 2, des = (0.12 + 0.2 * rnd(i * 3.3)) * q, cai = 0.22 * q * q * (0.5 + rnd(i * 5.1)), p: Pt = [c[0] + Math.cos(meio) * des, c[1] + Math.sin(meio) * des + cai], gira = meio + (rnd(i * 7.7) - 0.5) * 0.5 * q;
        arco(g, S, p, RT, gira, (a1 - a0) / 2 - folga, (1 - q) * 0.95, 0.45 * (1 - q)); arco(g, S, p, RT, gira, (a1 - a0) / 2 - folga, (1 - q) * 0.5, 0, 1.36);
      });
    },
  };
}
