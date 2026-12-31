/**
 * O que as magias de Sináptica e de Cognitiva têm em comum (`FX.vert` das
 * pranchetas). As duas são discretas no livro: a Sináptica mexe na imagem, que
 * falha como sinal ruim, e a Cognitiva mexe no retrato do alvo.
 */

import { bolha, em, emVolta, faixa, type Folha, type Foto, type G, luz, luzNoRetrato, type Magia, mix, type Pessoa, type Pt, type Quadro, rnd, rumoDe, sai, soma, T2, unir } from "./base";
import { quebra } from "./cinetica";

export const SIN = { tur: "64,224,208", ceu: "120,196,255", claro: "214,246,255" } as const;
export const COG = { vio: "176,124,255", roxo: "96,52,176", claro: "232,214,255", fundo: "26,12,48" } as const;
/** O raio do token nas pranchetas (m). */
export const RT0 = 0.4835;

/** De `b` a `a`, pelo lado mais curto. */
export const dif = (a: number, b = 0): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ── A folha do token ────────────────────────────────────────────────

const novas = (cv: HTMLCanvasElement, fn: (g: G) => void): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = cv.width; c.height = cv.height;
  const g = c.getContext("2d")!;
  g.drawImage(cv, 0, 0); fn(g);
  return c;
};
const guardadas = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
function feita(f: Folha, chave: string, fn: (g: G) => void): Folha {
  let m = guardadas.get(f.cv);
  if (!m) guardadas.set(f.cv, m = new Map());
  let cv = m.get(chave);
  if (!cv) m.set(chave, cv = novas(f.cv, fn));
  return { cv, m: f.m };
}
/** A mesma folha numa cor só. */
export const tinge = (f: Folha, rgb: string): Folha => feita(f, rgb, (g) => { g.globalCompositeOperation = "source-in"; g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, f.cv.width, f.cv.height); });
/** A mesma folha sem cor nenhuma. */
export const semTom = (f: Folha): Folha => feita(f, "cinza", (g) => { g.globalCompositeOperation = "saturation"; g.fillStyle = "#808080"; g.fillRect(0, 0, f.cv.width, f.cv.height); g.globalCompositeOperation = "destination-in"; g.drawImage(f.cv, 0, 0); });
/** O retrato apagado: sem cor e escuro. A borda e a seta ficam. */
export const apagada = (f: Folha, RT: number): Folha => feita(f, "apagada", (g) => {
  const c = f.cv.width / 2, r = (c / f.m) * RT * 0.95;
  g.beginPath(); g.arc(c, c, r, 0, T2); g.clip();
  g.globalCompositeOperation = "saturation"; g.fillStyle = "#808080"; g.fillRect(0, 0, 2 * c, 2 * c);
  g.globalCompositeOperation = "source-over"; g.fillStyle = "rgba(13,20,27,.5)"; g.fillRect(0, 0, 2 * c, 2 * c);
});
/** Põe a folha no mapa. */
export function poe(g: G, f: Folha, [x, y]: Pt, { a = 1, e = 1, modo }: { a?: number; e?: number; modo?: GlobalCompositeOperation } = {}): void {
  if (a <= 0) return;
  g.save(); g.globalAlpha *= a;
  if (modo) g.globalCompositeOperation = modo;
  g.drawImage(f.cv, x - f.m * e, y - f.m * e, 2 * f.m * e, 2 * f.m * e);
  g.restore();
}
/** Sinal ruim: a folha em faixas, parte delas deslocada. `s` muda a cada falha. */
export function fatias(g: G, f: Folha, [x, y]: Pt, RT: number, px: number, forca: number, s: number, N: number, quanto: number): void {
  const L = f.cv.width, h = 2 * f.m / N, amp = RT * quanto * forca;
  for (let i = 0; i < N; i++) {
    const d = rnd(i * 7.3 + s * 13.1) < forca * 0.8 ? (rnd(i * 3.7 + s * 5.9) - 0.5) * 2 * amp : 0;
    g.drawImage(f.cv, 0, i * L / N, L, L / N, x - f.m + d, y - f.m + i * h, 2 * f.m, h + px * 0.5);
  }
}

// ── A imagem do mapa ────────────────────────────────────────────────

/** Um pedaço da foto redesenhado `dx` metros ao lado. */
export const pedaco = (g: G, ft: Foto, x: number, y: number, w: number, h: number, dx: number): void => g.drawImage(ft.cv, (x - ft.x) * ft.K, (y - ft.y) * ft.K, w * ft.K, h * ft.K, x + dx, y, w, h);
let cinzas: HTMLCanvasElement | null = null;
/** O chão sem cor num disco, `a` de 0 a 1. */
export function semCor(g: G, ft: Foto, [x, y]: Pt, r: number, a: number): void {
  if (a <= 0) return;
  const c = (cinzas ??= document.createElement("canvas")), l = Math.ceil(2 * r * ft.K);
  if (c.width < l || c.height < l) c.width = c.height = l;
  const q = c.getContext("2d")!;
  q.globalCompositeOperation = "copy"; q.drawImage(ft.cv, (x - r - ft.x) * ft.K, (y - r - ft.y) * ft.K, l, l, 0, 0, l, l);
  q.globalCompositeOperation = "saturation"; q.fillStyle = "#808080"; q.fillRect(0, 0, l, l);
  q.globalCompositeOperation = "source-over";
  g.save(); g.globalAlpha *= a; g.beginPath(); g.arc(x, y, r, 0, T2); g.clip(); g.drawImage(c, 0, 0, l, l, x - r, y - r, 2 * r, 2 * r); g.restore();
}

// ── Quem conjura ────────────────────────────────────────────────────

/** O brilho no olhar: um risco curto na altura dos olhos do retrato, com dois pontos. `olhos`: a altura, ou o ponto marcado no retrato, em raios. */
export const olhar = (g0: G, [x0, y]: Pt, RT: number, px: number, rgb: string, a: number, olhos: number | Pt = 0.16): void => {
  if (a <= 0) return;
  const [ox, dy] = typeof olhos === "number" ? [0, olhos] : olhos, x = x0 + RT * ox;
  soma(g0, (g) => {
    const w = RT * 0.62, yy = y - RT * dy, h = g.createLinearGradient(x - w, 0, x + w, 0), cor = luzNoRetrato(rgb);
    h.addColorStop(0, `rgba(${cor},0)`); h.addColorStop(0.5, `rgba(${cor},${0.85 * a})`); h.addColorStop(1, `rgba(${cor},0)`);
    g.fillStyle = h; g.fillRect(x - w, yy - px * 1.1, 2 * w, px * 2.2);
    for (const d of [-0.2, 0.2]) bolha(g, x + d * RT, yy, RT * 0.17, cor, 0.8 * a);
  });
};
/** O olhar de quem conjura, onde quer que ele esteja agora. */
export const olharDe = (S: Quadro, de: Pessoa | null, rgb: string, a: number, dy?: number): void => { if (de && a > 0) olhar(S.cima, S.corpo(de.id) ?? de.em, de.raio, S.px, rgb, a, de.olhos ?? dy); };
/** Sináptica: o olhar e a mão, virados para `para`. A magia vale em `TL`. */
export function sinapse(S: Quadro, de: Pessoa | null, para: Pt, TL: number): void {
  const u = faixa(S.t, TL - 0.75, TL - 0.15) * (1 - faixa(S.t, TL + 0.25, TL + 0.9));
  if (!de || u <= 0) return;
  const c = S.corpo(de.id) ?? de.em, [x, y] = em(c, rumoDe(c, para), de.raio * 1.3);
  olharDe(S, de, SIN.tur, 0.9 * u);
  soma(S.cima, (g) => { bolha(g, x, y, de.raio * 0.34, SIN.tur, 0.5 * u); bolha(g, x, y, de.raio * 0.14, SIN.claro, 0.8 * u); });
}
/** Tremor miúdo e seco, em metros. */
export const tremor = (t: number, amp: number, s = 0, passo = 30): Pt => { const q = Math.floor(t * passo); return [(rnd(q * 1.7 + s) - 0.5) * 2 * amp, (rnd(q * 2.9 + s + 40) - 0.5) * 2 * amp]; };

/** Quando a força se quebra em quem resistiu. */
export const RESISTE = 1.36;
/** A força se fecha em volta de quem resistiu e se quebra em `T`. */
export function resistiu(S: Quadro, alvo: Pessoa, T: number, claro: string): void {
  const { t, px, chao: g } = S, RT = alvo.raio, c = S.corpo(alvo.id) ?? alvo.em, u = faixa(t, T - 0.05, T + 0.22);
  if (u > 0 && u < 1) { g.strokeStyle = `rgba(${claro},${0.8 * Math.sin(u * Math.PI)})`; g.lineWidth = 1.6 * px; g.beginPath(); g.arc(c[0], c[1], mix(3.5 * RT, RT * 1.12, sai(u)), 0, T2); g.stroke(); }
  quebra(g, c, RT, px, faixa(t, T + 0.16, T + 0.55), 0, claro);
}
/** Ninguém foi pego: a força se fecha em volta do alvo e se quebra. */
export function resistida({ de, alvo, vertente }: { de: Pessoa | null; alvo: Pessoa; vertente: "sinaptica" | "cognitiva" }): Magia {
  const TL = 1.2, RT = alvo.raio, cor = vertente === "sinaptica" ? SIN : COG, forte = vertente === "sinaptica" ? SIN.tur : COG.vio;
  return {
    inicio: TL - 0.6, pronta: TL + 0.6, saida: 0, dura: TL + 0.7, quieto: TL + 0.24,
    caixa: (S) => unir(emVolta(S.corpo(alvo.id) ?? alvo.em, 4 * RT), emVolta((de && S.corpo(de.id)) ?? alvo.em, 1.2)),
    pinta(S) {
      olharDe(S, de, forte, 0.9 * faixa(S.t, TL - 0.6, TL - 0.1) * (1 - faixa(S.t, TL + 0.1, TL + 0.5)));
      resistiu(S, alvo, TL, cor.claro);
    },
  };
}
