/**
 * O Arsenal que age no mapa, com o relógio das pranchetas ATM-Explosivos,
 * ATG-Frio, ATJ-Energia e ATK-Flechas: 0 é quando se usa. O que estoura ou
 * abre some sozinho; a mina, a carga, o filamento, o gelo e o fogo ficam até o
 * efeito sair da trilha.
 */

import { acaso, mola, RT, sai, sv, vai } from "../motor";
import { AMB, AZU, CIN, GEL, linha, type Pt as Ponto, QUE, rachas, T2, VER } from "../pincel";
import { ACO_ESCURO, flecha, haste } from "../figuras";
import {
  anel, arco, borda, BRANCO, brilhos, carga, chama, dentro, ELE, enche, espalha, falha, fecho, filamento, formiga, GAS, granada, LAR, leque, medidas, mina, nuvem, onda, raios, U, VIO, VRD,
} from "../estouros";
import { ateParede, type Caixa, em, emVolta, faixa, type Gesto, longe, type Magia, type Pessoa, type Pt, type Quadro, type Reta, rumoDe, unir } from "./base";

const p2 = (p: Pt): Ponto => [p[0], p[1]];
/** O círculo até onde as paredes deixam. */
export const redondo = (c: Pt, R: number, paredes: readonly Reta[], n = 72): Ponto[] => Array.from({ length: n }, (_, i) => { const a = i * T2 / n; return p2(em(c, a, ateParede(c, a, R, paredes))); });
/** O tranco de quem foi pego em `t`: recua e volta, cora e o aro acende. */
function tranco(s: number, t: number, dir: number, forca: number): Gesto | null {
  const z = s - t;
  if (z < 0 || z > 0.65) return null;
  const d = RT * 0.82 * forca * mola(z, 3.1, 9.5);
  return { dx: Math.cos(dir) * d, dy: Math.sin(dir) * d, esc: 1 - 0.05 * Math.exp(-16 * z), tinta: Math.max(0, 0.45 * (1 - z / 0.17)), anel: Math.max(0, 1 - z / 0.3), tom: "ruim" };
}
/** Quem atira leva o coice. */
const coice = (s: number, dir: number, forca: number): Gesto => { const d = -RT * forca * mola(s, 3.2, 10); return { dx: Math.cos(dir) * d, dy: Math.sin(dir) * d }; };
const caixaDe = (ps: readonly Pt[], folga: number): Caixa => unir(...ps.map((p) => emVolta(p, folga)));

// ── Explosivos ──────────────────────────────────────────────────────

type Tipo = "explosiva" | "criogenica" | "acido" | "choque" | "fumaca" | "luz" | "irritante" | "pem" | "carga" | "mina";
interface Receita {
  /** A cor do clarão e a da borda. */ c0: string; c1: string;
  /** Quanto o tranco empurra. */ forca?: number;
  nuvem?: { cor: string; fica: number; n: number; op: number };
  luz?: number; semLuz?: true;
}
const RECEITAS: Record<Tipo, Receita> = {
  explosiva: { c0: LAR, c1: LAR, forca: 1.2 },
  criogenica: { c0: GEL, c1: AZU, nuvem: { cor: GEL, fica: 1, n: 16, op: 0.34 } },
  acido: { c0: VRD, c1: VRD, nuvem: { cor: VRD, fica: 0.9, n: 16, op: 0.3 } },
  choque: { c0: ELE, c1: ELE },
  fumaca: { c0: CIN, c1: CIN, nuvem: { cor: CIN, fica: 2.2, n: 46, op: 0.62 }, semLuz: true },
  luz: { c0: QUE, c1: QUE, luz: 1.7 },
  irritante: { c0: GAS, c1: GAS, nuvem: { cor: GAS, fica: 1.5, n: 16, op: 0.34 }, semLuz: true },
  pem: { c0: VIO, c1: VIO, semLuz: true },
  carga: { c0: LAR, c1: LAR, forca: 1.4 },
  mina: { c0: LAR, c1: LAR, forca: 1.3 },
};
export const TIPO_DO_EXPLOSIVO: Readonly<Record<string, Tipo>> = {
  explosivos_granada_explosiva: "explosiva", explosivos_granada_criogenica: "criogenica", explosivos_granada_de_acido: "acido", explosivos_granada_de_choque: "choque", explosivos_granada_de_fumaca: "fumaca",
  explosivos_granada_de_luz: "luz", explosivos_granada_irritante: "irritante", explosivos_granada_pem: "pem", explosao_carga: "carga", explosao_mina: "mina",
};
/** Quando estoura: a granada voa, a carga e a mina já estão lá. */
const estouraEm = (tipo: Tipo): number => (tipo === "carga" ? 0.12 : tipo === "mina" ? 0.08 : 0.42);
export const PEGA_NO_ESTOURO = (magia: string): number => estouraEm(TIPO_DO_EXPLOSIVO[magia]) + 0.03;

/** `leva`: sofreu alguma coisa. Quem escapou inteiro não se mexe. */
export function estouro({ tipo, de, centro, raio: R, alvos, paredes }: { tipo: Tipo; de: Pessoa | null; centro: Pt; raio: number; alvos: readonly { quem: Pessoa; leva: boolean }[]; paredes: readonly Reta[] }): Magia {
  const r = RECEITAS[tipo], t1 = estouraEm(tipo), P = p2(centro), area = redondo(centro, R, paredes), joga = tipo !== "carga" && tipo !== "mina", fogo = tipo === "explosiva" || !joga;
  return {
    inicio: joga ? -0.07 : 0, pronta: t1 + 2.75, saida: 0, dura: t1 + Math.max(2.35, (r.nuvem?.fica ?? 0) + 0.55), quieto: t1 + (r.nuvem ? 0.6 : 0.16),
    caixa: () => unir(emVolta(centro, R * Math.max(1.15, r.luz ?? 1) + 0.3), ...(de ? [emVolta(de.em, 1.2)] : [])),
    corpos({ t }) {
      const m = new Map<string, Gesto>();
      if (de && joga) { const a = rumoDe(de.em, centro), d = RT * 0.34 * vai(t + 0.07, 0.07, 0.1, 0.22); m.set(de.id, { dx: Math.cos(a) * d, dy: Math.sin(a) * d }); }
      for (const { quem, leva } of alvos) { const g = leva ? tranco(t, t1 + 0.03, longe(centro, quem.em) > 0.05 ? rumoDe(centro, quem.em) : 0, r.forca ?? 0) : null; if (g) m.set(quem.id, g); }
      return m;
    },
    pinta(S) {
      const { t: s, chao: b, cima: g } = S, med = medidas(S.px), { w } = med, z = s - t1, corpos = alvos.filter((x) => x.leva).map(({ quem }) => ({ c: p2(S.corpo(quem.id) ?? quem.em), raio: quem.raio }));
      if (tipo === "mina" && z < 0) { b.save(); b.setLineDash([4 * w, 6 * w]); fecho(b, area); b.strokeStyle = `rgba(${LAR},.45)`; b.lineWidth = 1.2 * w; b.stroke(); b.restore(); mina(b, P, s, 90, w); }
      if (tipo === "carga" && z < 0) carga(b, P, s, 90, w);
      borda(b, area, z, 2.2, r.c1, w);
      if (z >= 0) dentro(b, area, () => {
        if (fogo) rachas(b, P, Array.from({ length: 7 }, (_, i) => i * T2 / 7 + 0.3), R * 0.12, R * 0.62, med, sai(z / 0.1), 1 - sv((z - 1.5) / 0.5), tipo === "explosiva" ? 4 : tipo === "carga" ? 7 : 9);
        if (tipo === "criogenica") { const a = Math.min(1, z / 0.3) * (1 - sv((z - 1.9) / 0.4)); fecho(b, area); b.fillStyle = `rgba(${GEL},${0.2 * a})`; b.fill(); brilhos(b, P, R, s, a, 34, 1, w); }
        if (tipo === "acido") {
          const a = Math.min(1, z / 0.2) * (1 - sv((z - 1.9) / 0.4));
          for (let i = 0; i < 24; i++) { const an = acaso(i, 1) * T2, q = em(P, an, R * 0.95 * Math.sqrt(acaso(i, 2)) * sai(z / 0.25)), m = (3 + 9 * acaso(i, 3)) * U; b.fillStyle = `rgba(${VRD},${0.4 * a})`; b.beginPath(); b.ellipse(q[0], q[1], m, m * 0.7, an, 0, T2); b.fill(); }
        }
      });
      if (joga && de) granada(g, p2(S.corpo(de.id) ?? de.em), P, s / t1, r.c1, w);
      if (tipo === "carga" && de && s >= 0 && s < 0.3) { const c = S.corpo(de.id) ?? de.em; anel(g, [c[0], c[1] - RT * 0.2], RT * (0.3 + sai(s / 0.3)), VER, 1 - s / 0.3, 1.6 * w); } // o sinal do detonador
      if (z < 0) return;
      // O clarão da Granada de Luz passa da área; o resto para na parede.
      if (r.luz) enche(g, P, R * r.luz, z, 0.7, BRANCO, r.c0);
      dentro(g, redondoCom(area, P, 1.03), () => {
        if (!r.luz && !r.semLuz) enche(g, P, R, z, 0.4, BRANCO, r.c0);
        onda(g, P, R, z, 0.4, r.semLuz ? r.c1 : BRANCO, 4 * w);
        if (tipo === "pem") for (const d of [0.12, 0.24]) onda(g, P, R, z - d, 0.45, ELE, 3 * w);
        if (tipo === "choque" && z < 0.35) for (let i = 0; i < 9; i++) arco(g, P, p2(em(P, i * T2 / 9 + 0.2, R * 0.97)), s, ELE, 1 - z / 0.35, 1.8 * w, i + 2, 18 * U);
        if (fogo) espalha(g, P, R * 0.5, z, LAR, raios(10, 1, 2.6, 2), 0.35, w);
        if (tipo === "luz") espalha(g, P, R * 0.6, z, QUE, raios(12, 1, 2.2, 5), 0.5, w);
      });
      if (r.nuvem) dentro(g, redondoCom(area, P, 1.12), () => nuvem(g, P, R, z, r.nuvem!.fica, r.nuvem!.cor, r.nuvem!.n, 3, r.nuvem!.op));
      if (tipo === "choque") for (const x of corpos) formiga(g, x.c, x.raio, s, z, 1, ELE, w);
      if (tipo === "pem") for (const x of corpos) falha(g, x.c, x.raio, s, z - 0.1, 1.6);
    },
  };
}
/** A mesma área com uma folga, para o traço da onda não sair cortado. */
const redondoCom = (area: readonly Ponto[], c: Ponto, k: number): Ponto[] => area.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]);

/** A mina e a carga instaladas, com a luz que pisca. `oculta`: só quem instalou e o narrador a veem. */
export function instalado({ tipo, centro, raio: R, paredes, oculta }: { tipo: "carga" | "mina"; centro: Pt; raio: number; paredes: readonly Reta[]; oculta: boolean }): Magia {
  const P = p2(centro), area = redondo(centro, R, paredes);
  return {
    inicio: 0, pronta: 0.3, saida: 0.12, quieto: 1, caixa: () => emVolta(centro, R + 0.2),
    pinta(S) {
      const b = S.chao, { w } = medidas(S.px), a = faixa(S.t, 0, 0.25) * (1 - faixa(S.t, S.fim, S.fim + 0.12)) * (oculta ? 0.6 : 1);
      b.globalAlpha = a;
      if (tipo === "carga") return carga(b, P, S.t, 14, w);
      b.save(); b.setLineDash([4 * w, 6 * w]); fecho(b, area); b.strokeStyle = `rgba(${LAR},.45)`; b.lineWidth = 1.2 * w; b.stroke(); b.restore();
      mina(b, P, S.t, 12, w);
    },
  };
}

// ── Cones ───────────────────────────────────────────────────────────

export const PEGA_NO_CLARAO = 0.04;
/** `area`: o cone já cortado pelas paredes, a partir de quem atira. */
export function claraoDifuso({ de, centro, rumo: fi, alcance: R, area, alvos }: { de: Pessoa | null; centro: Pt; rumo: number; alcance: number; area: readonly Pt[]; alvos: readonly { quem: Pessoa; leva: boolean }[] }): Magia {
  const A = p2(centro), pol = area.map(p2);
  return {
    inicio: 0, pronta: 0.9, saida: 0, dura: 0.9, quieto: 0.2, caixa: () => caixaDe([...area, ...alvos.map((x) => x.quem.em)], 1.1),
    corpos({ t }) {
      const m = new Map<string, Gesto>(de ? [[de.id, coice(t, fi, 0.1)]] : []);
      for (const { quem, leva } of alvos) { const g = leva ? tranco(t, PEGA_NO_CLARAO, 0, 0) : null; if (g) m.set(quem.id, g); }
      return m;
    },
    pinta(S) {
      const { t: s, chao: b, cima: g } = S, { w } = medidas(S.px);
      if (s < 0) return;
      if (s < 0.7) leque(b, pol, QUE, 1 - s / 0.7, w);
      const a = 1 - sv(s / 0.5);
      if (a > 0) { const q = g.createRadialGradient(A[0], A[1], 0, A[0], A[1], R); q.addColorStop(0, `rgba(${BRANCO},${a})`); q.addColorStop(0.6, `rgba(${QUE},${0.55 * a})`); q.addColorStop(1, `rgba(${QUE},0)`); fecho(g, pol); g.fillStyle = q; g.fill(); }
      for (const { quem, leva } of alvos) if (leva) enche(g, p2(S.corpo(quem.id) ?? quem.em), RT * 1.9, s - PEGA_NO_CLARAO, 0.5, BRANCO, QUE);
    },
  };
}
/** Quando a frente da onda chega a quem está a `d` metros. */
export const PEGA_NA_ONDA = (d: number): number => 0.02 + d / 70;
/** `ate`: onde a pessoa parou, se foi empurrada. */
export function ondaAmpla({ de, centro, rumo: fi, alcance: L, area, alvos }: { de: Pessoa | null; centro: Pt; rumo: number; alcance: number; area: readonly Pt[]; alvos: readonly { quem: Pessoa; leva: boolean; ate: Pt | null }[] }): Magia {
  const A = p2(centro), AB = Math.PI / 8, pol = area.map(p2), desliza = (t: number, x: (typeof alvos)[number]) => sai(faixa(t, PEGA_NA_ONDA(longe(centro, x.quem.em)), PEGA_NA_ONDA(longe(centro, x.quem.em)) + 0.2 * Math.sqrt(x.ate ? Math.max(1, longe(x.quem.em, x.ate)) : 1)));
  return {
    inicio: 0, pronta: 0.9, saida: 0, dura: 0.9, quieto: 0.25, caixa: () => caixaDe([...area, ...alvos.flatMap((x) => [x.quem.em, x.ate ?? x.quem.em])], 1),
    corpos({ t }) {
      const m = new Map<string, Gesto>(de ? [[de.id, coice(t, fi, 0.24)]] : []);
      for (const x of alvos) {
        const pega = PEGA_NA_ONDA(longe(centro, x.quem.em)), g = x.leva ? tranco(t, pega, fi, x.ate ? 0 : 1.52) : null;
        if (!x.ate) { if (g) m.set(x.quem.id, g); continue; }
        const e = desliza(t, x);
        m.set(x.quem.id, { ...g, base: x.quem.em, dx: (x.ate[0] - x.quem.em[0]) * e, dy: (x.ate[1] - x.quem.em[1]) * e });
      }
      return m;
    },
    pinta(S) {
      const { t: s, cima: g } = S, a = 1 - sv((s - 0.06) / 0.2);
      if (s < 0 || a <= 0) return;
      dentro(g, redondoCom(pol, A, 1.03), () => [0, 0.035, 0.07].forEach((d, i) => {
        if (s < d) return;
        g.lineCap = "round"; g.strokeStyle = `rgba(${GEL},${(0.7 - 0.18 * i) * a})`; g.lineWidth = 0.036 * (2 - 0.5 * i); g.beginPath(); g.arc(A[0], A[1], Math.max(2 * U, L * sai((s - d) / 0.11)), fi - AB, fi + AB); g.stroke();
      }));
    },
  };
}

// ── O que o disparo deixa ───────────────────────────────────────────

const fora = (S: Pick<Quadro, "t" | "fim">, dura: number): number => 1 - sv((S.t - S.fim) / dura);
/** Campo Congelado: o cone brilha enquanto dura. */
export function campoCongelado({ centro, rumo: fi, alcance: R, area }: { centro: Pt; rumo: number; alcance: number; area: readonly Pt[] }): Magia {
  const A = p2(centro), pol = area.map(p2);
  return {
    inicio: 0, pronta: 0.5, saida: 0.4, quieto: 1, caixa: () => caixaDe(area, 0.5),
    pinta(S) {
      const { t: s, chao: b, cima: g } = S, a = Math.min(1, s / 0.3) * fora(S, 0.4), { w } = medidas(S.px), AB = Math.PI / 8;
      if (s < 0) return;
      leque(b, pol, GEL, 1.6 * a, w);
      dentro(b, pol, () => brilhos(b, A, R, s, a, 26, 1, w, fi, AB));
      if (s < 0.5) dentro(g, pol, () => { for (let i = 0; i < 22; i++) { // o sopro
        const x = (s - acaso(i, 5) * 0.1) / 0.22;
        if (x <= 0 || x > 1.6) continue;
        const c = em(A, fi + (acaso(i, 6) - 0.5) * 2 * AB * 0.9, RT + (R - RT) * Math.min(1, x) * (0.5 + 0.5 * acaso(i, 7)));
        g.fillStyle = `rgba(${GEL},${x < 1 ? 0.5 : 0.5 * (1 - (x - 1) / 0.6)})`; g.beginPath(); g.arc(c[0], c[1], RT * (0.18 + 0.3 * Math.min(1, x)), 0, T2); g.fill();
      } });
    },
  };
}
/** Mar de Fogo: 1 m em volta de quem foi alvejado, até a beira da célula. */
export const BEIRA = 0.5;
export function marDeFogo({ centro, raio, paredes }: { centro: Pt; raio: number; paredes: readonly Reta[] }): Magia {
  const area = redondo(centro, raio + BEIRA, paredes), t1 = 0.1;
  const focos = Array.from({ length: 9 }, (_, i): Ponto => [centro[0] + (i % 3 - 1) * raio + (acaso(i, 1) - 0.5) * 10 * U, centro[1] + (Math.floor(i / 3) - 1) * raio + ((acaso(i, 2) - 0.5) * 10 + 6) * U])
    .map((p, i) => ({ p, i })).filter(({ p, i }) => i !== 4 && ateParede(centro, rumoDe(centro, p), longe(centro, p), paredes) >= longe(centro, p) - 1e-6);
  return {
    inicio: 0, pronta: 0.5, saida: 0.4, quieto: 1, caixa: () => emVolta(centro, raio + 1),
    pinta(S) {
      const { t: s, chao: b } = S, a = s < t1 ? 0 : Math.min(1, (s - t1) / 0.2) * fora(S, 0.4), { w } = medidas(S.px);
      if (a <= 0) return;
      fecho(b, area); b.fillStyle = `rgba(${LAR},${0.16 * a})`; b.fill(); b.strokeStyle = `rgba(${LAR},${0.6 * a})`; b.lineWidth = w; b.lineJoin = "round"; b.stroke();
      for (const { p, i } of focos) chama(b, p, RT * 0.42, s, a, i);
    },
  };
}
/** O filamento do arpão, de quem atirou até quem foi pego ou até o ponto. Acompanha os dois. */
export function arpao({ de, alvo, ponto }: { de: Pessoa; alvo: Pessoa | null; ponto: Pt | null }): Magia {
  const fim = (S: Pick<Quadro, "corpo">): Pt => (alvo ? S.corpo(alvo.id) ?? alvo.em : ponto!), t1 = 0.02 + longe(de.em, alvo?.em ?? ponto!) / 60;
  return {
    inicio: 0, pronta: t1 + 0.1, saida: 0.3, quieto: 1, caixa: (S) => unir(emVolta(S.corpo(de.id) ?? de.em, 1), emVolta(fim(S), 1.2)),
    parada: ({ t }) => t > t1 + 0.1,
    pinta(S) {
      const { t: s, cima: g } = S, { w } = medidas(S.px), A = S.corpo(de.id) ?? de.em, B = fim(S), fi = rumoDe(A, B), D = longe(A, B), a = fora(S, 0.3), m = em(A, fi, de.raio * 1.05), b = alvo ? em(B, fi + Math.PI, alvo.raio) : B;
      if (s < 0 || D < 0.1) return;
      const x = Math.min(1, s / t1), p: Pt = [m[0] + (b[0] - m[0]) * x, m[1] + (b[1] - m[1]) * x];
      filamento(g, p2(m), p2(p), 0, a, w); flecha(g, p2(p), fi, { ...medidas(S.px) }, a, x >= 1);
    },
  };
}
export const PEGA_NO_PUXAR = 0.1;
/** O filamento estica e o alvo vem 2 m. Se resistiu, só estica. */
export function puxar({ de, alvo, ate }: { de: Pessoa; alvo: Pessoa; ate: Pt | null }): Magia {
  return {
    inicio: 0, pronta: 0.6, saida: 0, dura: 0.6, quieto: 0.2, caixa: () => unir(emVolta(de.em, 1.2), emVolta(alvo.em, 1.2), ...(ate ? [emVolta(ate, 1.2)] : [])),
    corpos({ t }) {
      const m = new Map<string, Gesto>(), e = sv(t / 0.4), u = rumoDe(alvo.em, de.em), f = 0.12 * mola(t, 3, 9);
      m.set(de.id, { dx: Math.cos(u) * RT * 0.2 * Math.sin(Math.PI * faixa(t, 0, 0.4)), dy: Math.sin(u) * RT * 0.2 * Math.sin(Math.PI * faixa(t, 0, 0.4)) });
      m.set(alvo.id, ate ? { base: alvo.em, dx: (ate[0] - alvo.em[0]) * e, dy: (ate[1] - alvo.em[1]) * e } : { dx: Math.cos(u) * f, dy: Math.sin(u) * f });
      return m;
    },
    pinta(S) {
      const { t: s, cima: g } = S, A = S.corpo(de.id) ?? de.em, B = S.corpo(alvo.id) ?? alvo.em, fi = rumoDe(A, B), a = Math.min(1, s / 0.05) * (1 - faixa(s, 0.4, 0.55));
      if (s >= 0 && longe(A, B) > 0.2) filamento(g, p2(em(A, fi, de.raio * 1.05)), p2(em(B, fi + Math.PI, alvo.raio)), 1, a, medidas(S.px).w);
    },
  };
}
export const PEGA_NA_CONDUCAO = 0.2;
/** Condução Contínua (ATL-Cristalideo): com a lança ainda encostada, a carga corre a haste e prende o alvo. Se resistiu, ela só estala na ponta. */
export function conducao({ de, alvo, resistiu }: { de: Pessoa; alvo: Pessoa; resistiu: boolean }): Magia {
  const td = PEGA_NA_CONDUCAO, fi = rumoDe(de.em, alvo.em);
  return {
    inicio: 0, pronta: 1.3, saida: 0, dura: 1.3, quieto: td + 0.1, caixa: () => unir(emVolta(de.em, 1.2), emVolta(alvo.em, 1.2)),
    corpos: ({ t }) => new Map<string, Gesto>([[de.id, { dx: Math.cos(fi) * RT * 0.5 * vai(t, 0.15, 0.75, 0.25), dy: Math.sin(fi) * RT * 0.5 * vai(t, 0.15, 0.75, 0.25) }],
      [alvo.id, resistiu || t < td ? {} : { tinta: 0.5 * Math.max(0, 1 - (t - td) / 0.3), anel: Math.max(0, 1 - (t - td) / 0.35), tom: "ruim" as const }]]),
    pinta(S) {
      const { t: s, cima: g } = S, A = S.corpo(de.id) ?? de.em, B = S.corpo(alvo.id) ?? alvo.em, m = medidas(S.px), z = s - td, x = s < 0.15 ? 0.25 + 0.75 * sv(s / 0.15) : 1 - 0.75 * sv((s - 0.95) / 0.25);
      if (s < 0 || s > 1.25) return;
      const L = Math.max(0.1, longe(A, B) - RT * 1.2 - RT * 0.2), h0 = p2(em(A, fi, RT * 0.6)), tip = p2(em(h0, fi, L * x));
      haste(g, h0, tip, m, 1 - faixa(s, 1.1, 1.25), ACO_ESCURO);
      arco(g, p2(em(tip, fi + Math.PI / 2, 5 * U)), p2(em(tip, fi - Math.PI / 2, 5 * U)), s, ELE, 0.9 * (1 - faixa(s, 1, 1.2)), 1.2 * m.w, 4, 5 * U);
      if (z < 0) return;
      if (z < 0.4) arco(g, h0, tip, s, ELE, 1 - z / 0.4, 2.4 * m.w, 6, 12 * U);
      if (z < 0.3) { const r = RT * 1.4, luz = g.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], r); luz.addColorStop(0, `rgba(255,255,255,${1 - z / 0.3})`); luz.addColorStop(0.45, `rgba(${ELE},${0.6 * (1 - z / 0.3)})`); luz.addColorStop(1, `rgba(${ELE},0)`); g.fillStyle = luz; g.beginPath(); g.arc(tip[0], tip[1], r, 0, T2); g.fill(); }
      if (!resistiu) formiga(g, p2(B), alvo.raio, s, z, 1, ELE, m.w);
    },
  };
}
/** A flecha atravessa e crava na parede: a linha prende a pessoa a ela. */
export function fixacao({ de, alvo, parede: W }: { de: Pessoa | null; alvo: Pessoa; parede: Pt }): Magia {
  const t1 = 0.02 + (de ? longe(de.em, alvo.em) : 4) / 60;
  return {
    inicio: 0, pronta: t1 + 0.3, saida: 0.3, quieto: 1, caixa: (S) => unir(emVolta(S.corpo(alvo.id) ?? alvo.em, 1), emVolta(W, 1)),
    parada: ({ t }) => t > t1 + 0.3,
    pinta(S) {
      const { t: s, cima: g } = S, { w } = medidas(S.px), a = fora(S, 0.3);
      if (s < t1) return;
      const M = S.corpo(alvo.id) ?? alvo.em, fi = rumoDe(M, W), x = Math.min(1, (s - t1) / 0.03), m = em(M, fi, Math.min(alvo.raio, longe(M, W) * 0.8)), p: Ponto = [m[0] + (W[0] - m[0]) * x, m[1] + (W[1] - m[1]) * x];
      g.lineCap = "round"; g.strokeStyle = `rgba(4,10,14,${0.7 * a})`; g.lineWidth = 3.4 * w; linha(g, p2(m), p); g.strokeStyle = `rgba(${GEL},${0.9 * a})`; g.lineWidth = 1.4 * w; linha(g, p2(m), p);
      flecha(g, p, fi, medidas(S.px), a, x >= 1);
      espalha(g, p2(W), RT, s - t1 - 0.03, GEL, [[fi + Math.PI - 0.6, 0.7, 1.6], [fi + Math.PI, 0.9, 1.8], [fi + Math.PI + 0.6, 0.7, 1.6]], 0.2, w);
    },
  };
}
/** Quem estava perto do impacto e não escapou: só o corpo reage, porque o estouro já se viu. */
export function atingidoPorPerto({ alvo, de, cor }: { alvo: Pessoa; de: Pt | null; cor: "fogo" | "veneno" }): Magia {
  return {
    inicio: 0, pronta: 0.65, saida: 0, dura: 0.65, quieto: 0.1, caixa: () => emVolta(alvo.em, 1.4),
    corpos: ({ t }) => { const g = tranco(t, 0.02, de && longe(de, alvo.em) > 0.05 ? rumoDe(de, alvo.em) : 0, cor === "fogo" ? 1 : 0); return new Map(g ? [[alvo.id, g]] : []); },
    pinta(S) { enche(S.cima, p2(S.corpo(alvo.id) ?? alvo.em), RT * 1.4, S.t - 0.02, 0.35, cor === "fogo" ? QUE : BRANCO, cor === "fogo" ? AMB : VRD); },
  };
}
