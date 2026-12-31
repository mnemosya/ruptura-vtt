/**
 * As magias Cognitivas de nível 3 ou mais: Grito Psíquico (MC1A), Assombrar
 * (MC3B), Gaiola de Pesadelos (MC4B), Marionete e Comando (MC5A), Manada
 * (MC7E), Nublar (MC8A) e Véu (MC9A). Números e curvas das pranchetas.
 */

import { bolha, type Caixa, em, emVolta, entra, faixa, type G, type Gesto, lim, longe, type Magia, mix, type Pessoa, type Pt, type Quadro, rnd, ruido, rumoDe, sai, T2, unir, vai } from "./base";
import { ALTO, arco, dosDois, pancada } from "./cognitiva";
import { COG, dif, olhar, olharDe, poe, resistiu, RT0, semTom, tinge, tremor } from "./vertentes";

/** Quem recebeu a magia, e se ela pegou nele. */
export interface Pego { quem: Pessoa; pega: boolean }
/** Avisos: a magia acabou só para esta pessoa, ou algo bateu nela. */
export const FIM_DE = "fim:", BATE_EM = "bate:", ENTRA = "entra:", SAI = "sai:", SUSTO = "susto:";

const aVista = (S: Pick<Quadro, "corpo">, q: Pessoa): boolean => S.corpo(q.id) !== null;
const onde = (S: Pick<Quadro, "corpo">, q: Pessoa): Pt => S.corpo(q.id) ?? q.em;
const fimDe = (S: Pick<Quadro, "fim" | "avisos">, id: string): number => Math.min(S.fim, S.avisos.get(FIM_DE + id) ?? Infinity);
const deTodos = (S: Pick<Quadro, "corpo">, gente: readonly Pessoa[], r = 1.6): Caixa => unir(...gente.map((q) => emVolta(onde(S, q), r * Math.max(1, q.raio / RT0))));
const com = (de: Pessoa | null, l: readonly Pessoa[]): Pessoa[] => (de ? [de, ...l] : [...l]);
/** O brilho no olhar de alguém, no lugar marcado no retrato. */
const olhos = (S: Quadro, q: Pessoa, c: Pt, a: number, dy?: number): void => olhar(S.cima, c, q.raio, S.px, COG.vio, a, q.olhos ?? dy);
/** O violeta sobe nos olhos de quem conjura e estala em `TH`. */
const estala = (S: Quadro, de: Pessoa | null, TC: number, TH: number): void => olharDe(S, de, COG.vio, lim(0.7 * sai(faixa(S.t, TC, TH - 0.1)) * (1 - faixa(S.t, TH + 0.3, TH + 1)) + 0.5 * faixa(S.t, TH - 0.04, TH) * (1 - faixa(S.t, TH, TH + 0.35)), 0, 1), 0.1);

// ── Grito Psíquico ──────────────────────────────────────────────────

/** Quando o grito irrompe. */
export const GRITA = 1.5;
/** Nada voa no ar: os retratos tremem, se desdobram e perdem a cor no mesmo instante. Quem resistiu sente menos. */
export function grito({ de, alvos }: { de: Pessoa | null; alvos: readonly Pego[] }): Magia {
  const TC = 0.7, TH = GRITA, dir = (i: number): Pt => { const a = rnd(i * 5.1 + 2) * T2; return [Math.cos(a), Math.sin(a)]; };
  const cor = (h: number) => faixa(h, 0, 0.05) * (1 - vai(faixa(h, 0.75, 2)));
  return {
    inicio: TC, pronta: TH + 2, saida: 0, dura: TH + 2, quieto: 1.72,
    caixa: (S) => deTodos(S, com(de, alvos.map((a) => a.quem))),
    corpos(S) {
      const h = S.t - TH;
      return new Map<string, Gesto>(h < 0 || h > 2 ? [] : alvos.map(({ quem, pega }, i) => {
        const k = (pega ? 1 : 0.45) * quem.raio / RT0, d = dir(i), j = 0.12 * Math.exp(-h * 6) * Math.cos(h * 44), tr = tremor(S.t, 0.024 * (1 - faixa(h, 0, 0.5)), i * 9, 40);
        return [quem.id, { dx: (d[0] * j + tr[0]) * k, dy: (d[1] * j + tr[1]) * k, cinza: pega ? cor(h) : 0, setaCinza: true }];
      }));
    },
    pinta(S) {
      const { t, cima: g } = S, h = t - TH;
      estala(S, de, TC, TH);
      if (h < 0 || h > 2) return;
      alvos.forEach(({ quem, pega }, i) => {
        if (!aVista(S, quem)) return;
        const RT = quem.raio, [X, Y] = onde(S, quem), d = dir(i), p: Pt = [-d[1], d[0]], u = (1 - sai(faixa(h, 0, 0.8))) * (pega ? 1 : 0.45), sep = RT * 0.46 * u * (0.78 + 0.22 * Math.cos(h * 34)), f = S.folha(quem.id);
        if (f && u > 0.01) { // o retrato se desdobra em dois e volta a ser um
          const fc = pega && cor(h) > 0.5 ? semTom(f) : f, em2 = (k: number): Pt => [X + p[0] * sep * k, Y + p[1] * sep * k];
          for (const s of [1, -1]) poe(g, fc, em2(s), { a: 0.5 * u });
          poe(g, tinge(f, COG.vio), em2(1.75), { a: 0.3 * u, modo: "screen" }); poe(g, tinge(f, COG.roxo), em2(-1.75), { a: 0.3 * u, modo: "screen" });
        }
        olhos(S, quem, [X, Y], faixa(h, 0, 0.04) * (1 - faixa(h, 0.3, 0.9)) * (pega ? 1 : 0.5));
      });
    },
  };
}

// ── Assombrar ───────────────────────────────────────────────────────

/** Quando a ameaça se instala. */
export const ASSOMBRA = 1.2;
/** A que distância a sombra para em cada rodada (m). */
const PARA = [1.5, 1.02, 0.42];
/** Só a sombra borrada do que `fn` desenha: o desenho em si fica fora da tela. */
function soSombra(g: G, K: number, borra: number, a: number, fn: (g: G) => void): void {
  const m = g.getTransform(), FORA = 20000;
  g.save(); g.setTransform(m.a, m.b, m.c, m.d, m.e - FORA, m.f);
  g.shadowColor = `rgba(5,2,14,${a})`; g.shadowBlur = borra * K; g.shadowOffsetX = FORA; g.shadowOffsetY = 0;
  fn(g); g.restore();
}
/** A sombra comprida de alguém em pé: a cabeça chega a `hd` metros do centro do alvo, os pés somem ao longe. */
function vulto(g: G, hd: number): void {
  const h = g.createLinearGradient(hd, 0, hd + 3.1, 0);
  h.addColorStop(0, "rgba(0,0,0,1)"); h.addColorStop(0.45, "rgba(0,0,0,.8)"); h.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = h;
  g.beginPath(); g.arc(hd + 0.18, 0, 0.18, 0, T2); g.fill();
  g.beginPath(); g.moveTo(hd + 0.3, -0.09); g.quadraticCurveTo(hd + 0.36, -0.31, hd + 0.54, -0.32); g.lineTo(hd + 1.5, -0.2); g.lineTo(hd + 3.1, -0.14); g.lineTo(hd + 3.1, 0.14); g.lineTo(hd + 1.5, 0.2); g.lineTo(hd + 0.54, 0.32); g.quadraticCurveTo(hd + 0.36, 0.31, hd + 0.3, 0.09); g.closePath(); g.fill();
}
/** Cada direção escolhida: `susto:` + a rodada da sombra (0 a 2) + o ângulo em radianos. */
export const chaveDoSusto = (passo: number, rumo: number): string => `${SUSTO}${passo}:${rumo.toFixed(4)}`;
const sustos = (S: Pick<Quadro, "t" | "avisos">) => [...S.avisos].flatMap(([k, em]) => { if (!k.startsWith(SUSTO)) return []; const [, n, a] = k.split(":"); const q = S.t - em; return q > -0.2 && q < 2 ? [{ q, a: Number(a), d: PARA[Number(n)] ?? PARA[2] }] : []; });
/** Não há figura: só a sombra de alguém que não está lá, mais perto a cada rodada. */
export function assombrar({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TC = 0.5, TH = ASSOMBRA, RT = alvo.raio, some = (q: number) => sai(faixa(q, 0, 0.35)) * (1 - faixa(q, 1, 1.42));
  return {
    inicio: TC, pronta: TH + 1, saida: 0.3, quieto: 1.32,
    caixa: (S) => unir(dosDois(S, alvo, de), ...(sustos(S).length ? [emVolta(onde(S, alvo), 6.5)] : [])),
    parada: (S) => S.t >= TH + 1 && !sustos(S).length,
    corpos(S) {
      const h = S.t - TH, tr: Pt = h >= 0 ? tremor(S.t, 0.018 * (1 - faixa(h, 0, 0.4)), 2, 40) : [0, 0];
      let dx = tr[0], dy = tr[1], vira = 0;
      for (const { q, a } of sustos(S)) { const b = sai(faixa(q, 0.06, 0.28)) * (1 - vai(faixa(q, 0.6, 1.2))); dx -= Math.cos(a) * 0.07 * b; dy -= Math.sin(a) * 0.07 * b; vira += dif(a, S.rumo(alvo.id)) * vai(faixa(q, 0.8, 1.15)) * (1 - vai(faixa(q, 1.42, 1.95))); }
      return new Map<string, Gesto>([[alvo.id, { dx, dy, vira }]]);
    },
    pinta(S) {
      const { t, chao, cima, K } = S, c = onde(S, alvo), l = sustos(S), h = t - TH;
      olharDe(S, de, COG.vio, lim(0.7 * sai(faixa(t, TC, TH - 0.1)) * (1 - faixa(t, TH + 0.2, TH + 0.7)) + l.reduce((n, { q }) => n + 0.6 * faixa(q, -0.2, 0) * (1 - faixa(q, 0.1, 0.6)), 0), 0, 1), 0.1);
      for (const { q, a: ang, d } of l) {
        const a = some(q);
        if (a <= 0) continue;
        const hd = d + 2.1 * (1 - sai(faixa(q, 0, 0.55))) + 2.6 * entra(faixa(q, 0.95, 1.42)), est = sai(faixa(q, 0.15, 0.6)) * (1 - faixa(q, 0.95, 1.3)), [x, y] = em(c, ang, 2.1);
        bolha(chao, x, y, 2.5, COG.fundo, 0.5 * a); // o chão escurece do lado de onde ela vem
        chao.save(); chao.translate(c[0], c[1]); chao.rotate(ang);
        soSombra(chao, K, 0.1, 0.62 * a, (g) => { g.fillStyle = "#000"; g.beginPath(); g.ellipse(0.42 * est, 0, RT * 0.86 + 0.42 * est, RT * 0.8, 0, 0, T2); g.fill(); }); // a sombra do próprio token se estica para ela
        soSombra(chao, K, 0.07, 0.8 * a, (g) => vulto(g, hd));
        chao.restore();
        if (hd > RT * 1.1) continue; // quando chega, cai por cima do retrato
        cima.save(); cima.beginPath(); cima.arc(c[0], c[1], RT * 1.04, 0, T2); cima.clip(); cima.translate(c[0], c[1]); cima.rotate(ang);
        soSombra(cima, K, 0.05, 0.62 * a, (g) => vulto(g, hd)); cima.restore();
      }
      olhos(S, alvo, c, faixa(h, 0, 0.05) * (1 - faixa(h, 0.3, 0.9)) * 0.8);
    },
  };
}

// ── Gaiola de Pesadelos ─────────────────────────────────────────────

/** Quando a cena some para o alvo. */
export const APAGA = 1.3;
const ESC = "10,5,24";
/** O buraco de beira viva, quase redondo, que abre de dentro para fora. */
function buraco(g: G, [x, y]: Pt, r: number, t: number, a: number): void {
  for (let j = 0; j < 4; j++) {
    const e = 1 - j * 0.045;
    g.beginPath();
    for (let i = 0; i <= 56; i++) { const th = i / 56 * T2, c = Math.cos(th), s = Math.sin(th), q = r * e * (1 + 0.09 * (ruido(3 + c * 1.6 + t * 0.16, 7 + s * 1.6) - 0.5) * 2 + 0.035 * (ruido(20 + c * 5 - t * 0.22, 9 + s * 5) - 0.5) * 2); if (i) g.lineTo(x + c * q, y + s * q); else g.moveTo(x + c * q, y + s * q); }
    g.closePath(); g.fillStyle = `rgba(${ESC},${a * (j < 3 ? 0.5 : 0.97)})`; g.fill();
  }
}
/** Em volta do alvo o chão apaga; ele, parado, é a única coisa nítida. */
export function gaiola({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TL = APAGA, e = alvo.raio / RT0, RV = 1.45 * e, pega = ({ t, fim }: Pick<Quadro, "t" | "fim">) => sai(faixa(t, TL, TL + 1.1)) * (1 - vai(faixa(t, fim, fim + 0.7)));
  return {
    inicio: 0.55, pronta: TL + 1.1, saida: 0.7, quieto: 4.4,
    caixa: (S) => unir(emVolta(onde(S, alvo), RV * 1.9), emVolta((de && S.corpo(de.id)) ?? alvo.em, 1.2)),
    pinta(S) {
      const { t, chao: g } = S, d = pega(S), b = onde(S, alvo);
      if (d > 0) {
        bolha(g, b[0], b[1], RV * (1.1 + 0.75 * d), ESC, 0.55 * d);
        buraco(g, b, mix(alvo.raio * 1.2, RV, d), t, Math.min(1, d * 1.6));
        bolha(g, b[0], b[1], alvo.raio * 2.2, COG.roxo, 0.34 * d);
      }
      olharDe(S, de, COG.vio, faixa(t, 0.55, 1) * (1 - 0.62 * faixa(t, TL + 0.2, TL + 0.9)) * (1 - faixa(t, S.fim, S.fim + 0.5)) * (0.85 + 0.15 * Math.sin(t * 5)));
      olhos(S, alvo, b, 0.75 * d * (0.8 + 0.2 * Math.sin(t * 3.1)));
    },
  };
}

// ── Marionete e Comando ─────────────────────────────────────────────

/** Quando a vontade de quem conjura entra. */
export const TOMA = 1.25;
const pulso = (t: number): number => 0.8 + 0.2 * Math.sin(t * 4.2);
/** O anel e a seta do token, repintados de violeta. */
function violeta(S: Quadro, q: Pessoa, c: Pt, a: number, giro: number): void {
  if (a <= 0) return;
  const g = S.cima, u = q.raio / 19.6;
  g.save(); g.globalAlpha *= a; g.strokeStyle = `rgb(${COG.vio})`; g.lineWidth = 2 * u; g.beginPath(); g.arc(c[0], c[1], q.raio, 0, T2); g.stroke();
  g.translate(c[0], c[1]); g.scale(u, u); g.rotate(giro); g.beginPath(); g.moveTo(30.6, 0); g.lineTo(24.6, 4.2); g.lineTo(24.6, -4.2); g.closePath(); g.fillStyle = `rgb(${COG.vio})`; g.fill(); g.strokeStyle = "#0b141c"; g.lineWidth = 1; g.stroke(); g.restore();
}
/** A borda e o olhar do alvo tomam o violeta; ao ser tomado, ele repete o giro de quem conjura e volta a olhar para onde olhava. */
export function marionete({ de, alvo }: { de: Pessoa | null; alvo: Pessoa }): Magia {
  const TL = TOMA, toma = ({ t, fim }: Pick<Quadro, "t" | "fim">) => sai(faixa(t, TL, TL + 0.65)) * (1 - vai(faixa(t, fim, fim + 0.5)));
  const vira = (S: Quadro) => (de && S.corpo(de.id) ? dif(S.rumo(de.id), S.rumo(alvo.id)) * vai(faixa(S.t, TL + 0.1, TL + 0.7)) * (1 - vai(faixa(S.t, TL + 1.5, TL + 2.1))) : 0);
  return {
    inicio: 0.55, pronta: TL + 2.1, saida: 0.5, quieto: 4.9,
    caixa: (S) => dosDois(S, alvo, de),
    corpos: (S) => new Map<string, Gesto>([[alvo.id, { vira: vira(S) }]]),
    pinta(S) {
      const { t, fim } = S, d = toma(S), c = onde(S, alvo);
      olharDe(S, de, COG.vio, faixa(t, 0.55, 1) * (1 - 0.3 * faixa(t, TL + 0.3, TL + 1)) * (1 - faixa(t, fim, fim + 0.5)) * pulso(t));
      violeta(S, alvo, c, d, S.rumo(alvo.id) + vira(S));
      olhos(S, alvo, c, d * pulso(t));
    },
  };
}
/** A ordem crava nas mentes; o olhar fica aceso até cada um cumprir a sua. */
export function comando({ de, alvos }: { de: Pessoa | null; alvos: readonly Pego[] }): Magia {
  const TL = TOMA, clarao = (t: number) => faixa(t, TL, TL + 0.07) * (1 - faixa(t, TL + 0.12, TL + 0.6)), pegos = alvos.filter((a) => a.pega);
  return {
    inicio: 0.55, pronta: TL + 0.9, saida: 0.4, ...(pegos.length ? {} : { dura: TL + 0.9 }), quieto: 1.4,
    caixa: (S) => deTodos(S, com(de, alvos.map((a) => a.quem))),
    corpos: ({ t }) => new Map<string, Gesto>(clarao(t) > 0 ? pegos.map(({ quem }, i) => { const [dx, dy] = tremor(t, 0.028 * clarao(t) * quem.raio / RT0, i * 9); return [quem.id, { dx, dy }]; }) : []),
    pinta(S) {
      const { t } = S;
      olharDe(S, de, COG.vio, faixa(t, 0.55, 1) * (1 - faixa(t, TL + 0.2, TL + 0.9)) * pulso(t));
      for (const { quem, pega } of alvos) {
        if (!aVista(S, quem)) continue;
        if (!pega) { resistiu(S, quem, TL, COG.claro); continue; }
        const f = fimDe(S, quem.id), marca = faixa(t, TL, TL + 0.1) * (1 - faixa(t, f, f + 0.4));
        olhos(S, quem, onde(S, quem), marca * 0.7 * pulso(t) + clarao(t) * 0.6);
      }
    },
  };
}

// ── Manada ──────────────────────────────────────────────────────────

/** Quando o impulso toma os alvos. */
export const IMPULSO_TOMA = 1.4;
/** Sombra comprida no chão, larga em `a` e fina em `b`. */
function sombra(S: Quadro, a: Pt, b: Pt, alfa: number, la: number, lb: number): void {
  if (alfa <= 0 || longe(a, b) < 0.05) return;
  const g = S.chao, dir = rumoDe(a, b), nx = -Math.sin(dir), ny = Math.cos(dir), h = g.createLinearGradient(a[0], a[1], b[0], b[1]);
  h.addColorStop(0, `rgba(22,8,44,${0.78 * alfa})`); h.addColorStop(0.75, `rgba(34,14,70,${0.6 * alfa})`); h.addColorStop(1, "rgba(34,14,70,0)");
  g.save(); g.fillStyle = h; g.shadowColor = `rgba(22,8,44,${0.6 * alfa})`; g.shadowBlur = 7 * S.K / 44;
  g.beginPath(); g.moveTo(a[0] + nx * la, a[1] + ny * la); g.lineTo(b[0] + nx * lb, b[1] + ny * lb); g.lineTo(b[0] - nx * lb, b[1] - ny * lb); g.lineTo(a[0] - nx * la, a[1] - ny * la); g.closePath(); g.fill(); g.restore();
}
const entre = (a: Pt, b: Pt, u: number): Pt => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
const TRANCO = 0.7;
/** Na Atração a sombra de cada alvo se estica até a fonte; no Medo, a sombra da fonte cresce até cada alvo. */
export function manada({ de, fonte, alvos, medo }: { de: Pessoa | null; fonte: Pessoa | null; alvos: readonly Pego[]; medo: boolean }): Magia {
  const TL = IMPULSO_TOMA, liga = (S: Pick<Quadro, "t" | "fim" | "avisos">, id: string) => { const f = fimDe(S, id); return sai(faixa(S.t, TL, TL + 0.6)) * (1 - vai(faixa(S.t, f, f + 0.7))); };
  /** Foi contra o impulso: o tranco no retrato. */
  const tranco = (S: Pick<Quadro, "t" | "avisos">, id: string) => { const u = (S.t - (S.avisos.get(BATE_EM + id) ?? Infinity)) / TRANCO; return u > 0 && u < 1 ? 1 - u : 0; };
  const pegos = alvos.filter((a) => a.pega);
  return {
    inicio: 0.6, pronta: TL + 1.6, saida: 0.7, ...(pegos.length ? {} : { dura: TL + 0.8 }), quieto: 3.2,
    caixa: (S) => deTodos(S, com(de, [...(fonte ? [fonte] : []), ...alvos.map((a) => a.quem)])),
    corpos: (S) => new Map<string, Gesto>(pegos.flatMap(({ quem }): [string, Gesto][] => { const k = tranco(S, quem.id); if (!k) return []; const [dx, dy] = tremor(S.t, 0.06 * k * quem.raio / RT0, 3); return [[quem.id, { dx, dy, cinza: 0.8 * k }]]; })),
    pinta(S) {
      const { t } = S, F = fonte && S.corpo(fonte.id);
      if (F) pegos.forEach(({ quem }, i) => {
        if (!aVista(S, quem)) return;
        const p = onde(S, quem), L = liga(S, quem.id), r = quem.raio;
        if (medo) { const al = sai(faixa(t, TL + 0.2 + i * 0.15, TL + 1.3 + i * 0.15)); sombra(S, F, entre(F, entre(F, p, 0.68), al), L, fonte.raio * 0.8, 0.22 * r / RT0); }
        else { const al = sai(faixa(t, TL + 0.2 + i * 0.15, TL + 1.2 + i * 0.15)); sombra(S, p, entre(p, F, al * lim(1 - fonte.raio * 1.1 / Math.max(0.01, longe(p, F)), 0, 1)), L, r * 0.95, 0.12 * r / RT0); }
      });
      olharDe(S, de, COG.vio, faixa(t, 0.6, 1) * (1 - faixa(t, TL + 0.3, TL + 1)));
      for (const { quem, pega } of alvos) {
        if (!aVista(S, quem)) continue;
        if (!pega) { resistiu(S, quem, TL, COG.claro); continue; }
        const p = onde(S, quem), k = tranco(S, quem.id), f = k > 0 ? S.folha(quem.id) : null, e = quem.raio / RT0, dx = tremor(t, 0.06 * k * e, 3)[0];
        if (f) poe(S.chao, tinge(f, COG.vio), [p[0] - dx * 4 + 0.1 * k * e, p[1]], { a: 0.55 * k }); // o violeta escapa por trás do retrato
        olhos(S, quem, p, liga(S, quem.id) * (0.35 + 0.65 * k));
      }
    },
  };
}

// ── Véu ─────────────────────────────────────────────────────────────

/** Quando o arco termina de abrir. */
export const VELA = 1.4;
const toques = (d: number): number => Math.sin(Math.PI * faixa(d, 0, 0.17)) + Math.sin(Math.PI * faixa(d, 0.27, 0.44));
/** Um arco fino no alto do token, que só aparece ao conjurar e quando algo bate: aí os outros protegidos piscam. */
export function veu({ de, alvos }: { de: Pessoa | null; alvos: readonly Pessoa[] }): Magia {
  const TL = VELA, bateu = (S: Pick<Quadro, "t" | "avisos">) => alvos.flatMap((q) => { const em = S.avisos.get(BATE_EM + q.id); return em !== undefined && S.t - em < 2 ? [{ id: q.id, d: S.t - em }] : []; });
  return {
    inicio: 0.5, pronta: TL + 1.4, saida: 0, quieto: 1.42,
    caixa: (S) => deTodos(S, com(de, alvos)),
    parada: (S) => S.t >= TL + 1.4 && !bateu(S).length,
    corpos: (S) => new Map<string, Gesto>(bateu(S).flatMap(({ id, d }): [string, Gesto][] => (d >= 0 && d < 0.5 ? [[id, { dy: 0.04 * pancada(d) }]] : []))),
    pinta(S) {
      const { t, cima: g } = S, golpes = bateu(S);
      olharDe(S, de, COG.vio, faixa(t, 0.5, 0.9) * (1 - faixa(t, TL + 0.2, TL + 0.9)));
      alvos.forEach((q, i) => {
        if (S.avisos.has(FIM_DE + q.id) || !aVista(S, q)) return;
        const c = onde(S, q), ab = sai(faixa(t, TL - 0.4 + i * 0.14, TL + i * 0.14)), fica = 1 - faixa(t, TL + 0.6, TL + 1.4);
        arco(g, S, c, q.raio, ALTO, 1.05 * ab, ab * fica, 0.25 * fica);
        for (const { id, d } of golpes) {
          if (id === q.id) { const f = pancada(d); arco(g, S, c, q.raio, ALTO, 1.05, Math.min(1, f * 1.5), f); continue; }
          const b = toques(d - 0.26 - (i ? 0.1 : 0));
          arco(g, S, c, q.raio, ALTO, 1.05, 0.8 * b, 0.3 * b);
        }
      });
    },
  };
}

// ── Nublar ──────────────────────────────────────────────────────────

/** Quando a aura chega aos 3 m. */
export const NUBLA = 1.3;
/** Os protegidos perdem a cor e viram um contorno quase transparente, igual para todos. Quem ataca volta de uma vez. */
export function nublar({ de, raio, protegidos, pegos }: { de: Pessoa | null; raio: number; protegidos: readonly Pessoa[]; /** Quem testou, na hora de conjurar. */ pegos: readonly Pego[] }): Magia {
  const TL = NUBLA, quanto = (S: Pick<Quadro, "t" | "fim" | "avisos">, id: string, i: number) => {
    const s = S.avisos.get(SAI + id), e = S.avisos.get(ENTRA + id), volta = 1 - faixa(S.t, S.fim, S.fim + 0.5);
    if (e !== undefined && (s === undefined || e >= s)) return faixa(S.t, e, e + 0.5) * volta;
    return faixa(S.t, TL + i * 0.14, TL + i * 0.14 + 0.5) * volta * (s === undefined ? 1 : 1 - faixa(S.t, s, s + 0.12));
  };
  const lista = (S: Pick<Quadro, "t" | "fim" | "avisos" | "gente">) => { const fora = [...S.avisos.keys()].flatMap((k) => (k.startsWith(ENTRA) ? [k.slice(ENTRA.length)] : [])), ids = new Set(protegidos.map((q) => q.id)); return [...protegidos, ...S.gente().filter((q) => fora.includes(q.id) && !ids.has(q.id))].map((q, i) => ({ q, u: quanto(S, q.id, i) })).filter((x) => x.u > 0); };
  return {
    inicio: 0.5, pronta: TL + 1.3, saida: 0.5, quieto: 3,
    caixa: (S) => unir(...(de ? [emVolta(onde(S, de), raio + 1)] : []), ...[...protegidos, ...lista(S).map(({ q }) => q), ...pegos.map((p) => p.quem)].map((q) => emVolta(onde(S, q), 1.6))),
    corpos: (S) => new Map<string, Gesto>(lista(S).map(({ q, u }) => [q.id, { alfa: mix(1, 0.3, u), alfaDaBarra: mix(1, 0.3, u), cinza: u, setaCinza: true }])),
    pinta(S) {
      const { t, fim, px, chao, cima } = S, c = de && S.corpo(de.id), ab = sai(faixa(t, TL - 0.55, TL)), acaba = 1 - faixa(t, fim, fim + 0.5), calma = faixa(t, TL + 0.2, TL + 1.2);
      if (c && ab > 0 && acaba > 0) {
        chao.save(); chao.strokeStyle = `rgba(92,200,255,${mix(0.8, 0.3, calma) * ab * acaba})`; chao.lineWidth = 1.8 * px; chao.setLineDash(calma > 0.5 ? [5 * px, 6 * px] : []);
        chao.beginPath(); chao.arc(c[0], c[1], raio * ab, 0, T2); chao.stroke(); chao.restore();
      }
      for (const { q, u } of lista(S)) { if (!aVista(S, q)) continue; const p = onde(S, q); cima.strokeStyle = `rgba(216,208,236,${0.6 * u})`; cima.lineWidth = 1.2 * px; cima.beginPath(); cima.arc(p[0], p[1], q.raio, 0, T2); cima.stroke(); }
      olharDe(S, de, COG.vio, faixa(t, 0.5, 0.9) * (1 - faixa(t, TL + 0.2, TL + 0.9)));
      for (const { quem, pega } of pegos) { if (!aVista(S, quem)) continue; if (pega) olhos(S, quem, onde(S, quem), faixa(t, TL + 0.1, TL + 0.3) * (1 - faixa(t, TL + 0.7, TL + 1.3))); else resistiu(S, quem, TL + 0.1, COG.claro); }
    },
  };
}
