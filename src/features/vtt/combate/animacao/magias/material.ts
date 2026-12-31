/** Barreira (MG8A) e Estilhaçar (MG3A): os números e as curvas das pranchetas. */

import { ateParede, bolha, caminho, em, emVolta, entra, faixa, type G, lim, linha, lista, longe, luz, type Magia, mix, type Pessoa, type Pt, type Quadro, type Reta, rnd, rumoDe, sai, soma, T2, unir } from "./base";

const OURO = "232,184,96", CLARO = "255,222,150";
/** O brilho dourado da Material na mão, com um quadrado de linhas girando. */
const naMao = (g: G, [x, y]: Pt, RT: number, t: number, px: number, u: number, f: number): void => {
  if (u <= 0 || f <= 0) return;
  soma(g, () => {
    bolha(g, x, y, RT * (0.3 + 0.45 * sai(u)), OURO, 0.55 * u * f); bolha(g, x, y, RT * 0.2, CLARO, 0.9 * u * f);
    g.strokeStyle = `rgba(${luz(CLARO)},${0.8 * u * f})`; g.lineWidth = 1.1 * px; g.beginPath(); linha(g, lista(5, (i) => em([x, y], t * 2.5 + i * T2 / 4, RT * (0.32 + 0.28 * u)))); g.stroke();
  });
};

// ── Barreira ────────────────────────────────────────────────────────

const ESP = 0.2; // meia espessura, como a mesa desenha
const PEDRA = [172, 192, 203], PISO = [58, 86, 102], ENTULHO = [78, 100, 113];
const TC = 0.5, TE = 1.1; // conjura, ergue
/** Do fim ao entulho sumir: desaba e fica um instante no chão. */
const ENTULHO_S = 1.2;
const mis = (a: readonly number[], b: readonly number[], u: number) => a.map((v, i) => mix(v, b[i], u));
const cor = (a: readonly number[], b: readonly number[], u: number) => `rgb(${mis(a, b, u).map(Math.round).join()})`;
interface Modulo { i: number; c: Pt; ro: number; meio: number; n: Pt; lado: number }
interface Placa { at: number; dn: number; gi: number; alt: number; cor: string; a: number; junta: boolean; borda: string | null; racha: number }
export type FormaDaBarreira = { a: Pt; b: Pt } | { centro: Pt; raio: number };
/** Linhas douradas traçam a planta e a matéria do chão sobe inteira. */
export function barreira({ de, forma }: { de: Pessoa | null; forma: FormaDaBarreira }): Magia {
  const domo = "centro" in forma, meioDe: Pt = domo ? forma.centro : [(forma.a[0] + forma.b[0]) / 2, (forma.a[1] + forma.b[1]) / 2], RD = domo ? forma.raio : 0, L = domo ? 0 : longe(forma.a, forma.b);
  // na parede, o eixo do desenho corre por ela e "fora" é o lado longe de quem conjurou
  let eixo = domo ? 0 : rumoDe(forma.a, forma.b);
  if (!domo && de && (de.em[0] - meioDe[0]) * Math.sin(eixo) - (de.em[1] - meioDe[1]) * Math.cos(eixo) > 0) eixo += Math.PI;
  const gira = eixo - Math.PI / 2, fora: Pt = [Math.cos(gira), Math.sin(gira)], N = domo ? Math.max(12, Math.round(10 * RD)) : Math.max(2, Math.round(L / 0.5)), mod = L / N;
  const mods: Modulo[] = lista(N, (i) => {
    if (domo) { const a = (i + 0.5) / N * T2; return { i, c: em(meioDe, a, RD), ro: a + Math.PI / 2, meio: RD * Math.PI / N * 1.04, n: [Math.cos(a), Math.sin(a)], lado: 1 }; }
    return { i, c: em(meioDe, eixo, -L / 2 + mod * (i + 0.5)), ro: eixo, meio: mod / 2, n: fora, lado: i % 2 ? 1 : -1 };
  });
  /** No desenho, com a parede em pé em x = 0. */
  const local = (g: G, fn: () => void) => { g.save(); g.translate(meioDe[0], meioDe[1]); if (!domo) g.rotate(gira); fn(); g.restore(); };
  const mao = de && em(de.em, longe(de.em, meioDe) > 0.3 ? rumoDe(de.em, meioDe) : 0, de.raio * 1.25), RT = de?.raio ?? 0.44, claro = fora[0] + fora[1] >= -1e-6 ? -1 : 1;

  function placa(g: G, px: number, m: Modulo, o: Placa, sombra: boolean) {
    const x = m.c[0] + m.n[0] * o.dn, y = m.c[1] + m.n[1] * o.dn;
    if (o.a <= 0 || o.at <= 0) return;
    if (sombra) { if (o.alt > 0) { g.save(); g.translate(x + 0.26 * o.alt, y + 0.32 * o.alt); g.rotate(m.ro + o.gi); g.fillStyle = `rgba(2,7,11,${0.4 * o.a})`; g.fillRect(-m.meio, -o.at, 2 * m.meio, 2 * o.at); g.restore(); } return; }
    const me = m.meio * (o.junta ? 1.03 : 1);
    g.save(); g.translate(x, y); g.rotate(m.ro + o.gi); g.globalAlpha = o.a; g.fillStyle = o.cor; g.fillRect(-me, -o.at, 2 * me, 2 * o.at);
    if (o.borda) { g.strokeStyle = o.borda; g.lineWidth = px; g.lineJoin = "round"; g.strokeRect(-m.meio, -o.at, 2 * m.meio, 2 * o.at); }
    if (o.racha) { g.strokeStyle = `rgba(6,16,26,${0.9 * o.racha})`; g.lineWidth = 1.5 * px; g.lineCap = "round"; g.beginPath(); linha(g, [[m.meio, -o.at], [m.meio - 0.06, -o.at * 0.3], [m.meio + 0.03, o.at * 0.25], [m.meio - 0.04, o.at]]); g.stroke(); }
    g.restore();
  }
  function planta({ chao: g, px, t, fim }: Quadro) { // a planta no chão: contorno, eixo, marcas de metro em metro e a cota
    const d = faixa(t, TE, TE + 0.45), a = d * (1 - 0.75 * faixa(t, TE + 0.5, TE + 1.2)) * (1 - faixa(t, fim, fim + 0.3)), u = sai(d), Y0 = -L / 2, Y1 = L / 2;
    if (a <= 0) return;
    const tra = () => {
      if (domo) {
        for (const r of [RD - ESP, RD + ESP]) { g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + T2 * u); g.stroke(); }
        g.beginPath();
        for (let i = 0; i < 12 && i / 12 <= u; i++) { const b = i / 12 * T2 - Math.PI / 2; g.moveTo(Math.cos(b) * (RD - 0.45), Math.sin(b) * (RD - 0.45)); g.lineTo(Math.cos(b) * (RD + 0.45), Math.sin(b) * (RD + 0.45)); }
        g.moveTo(RT * 1.5, 0); g.lineTo(mix(RT * 1.5, RD - ESP, u), 0); g.stroke(); // o raio
      } else {
        const per = 2 * (2 * ESP + L), n = Math.max(1, Math.round(L)); g.setLineDash([per * u, per]); g.strokeRect(-ESP, Y0, 2 * ESP, L); g.setLineDash([]);
        g.beginPath(); g.moveTo(0, Y0); g.lineTo(0, mix(Y0, Y1, u)); for (let i = 0; i <= n && i / n <= u; i++) { g.moveTo(-0.5, Y0 + i * L / n); g.lineTo(0.5, Y0 + i * L / n); }
        g.moveTo(-0.72, Y0 + 0.04); g.lineTo(-0.72, mix(Y0 + 0.04, Y1 - 0.04, u)); g.moveTo(-0.82, Y0 + 0.04); g.lineTo(-0.62, Y0 + 0.04); if (d >= 1) { g.moveTo(-0.82, Y1 - 0.04); g.lineTo(-0.62, Y1 - 0.04); } g.stroke();
      }
    };
    local(g, () => { g.lineCap = "round"; g.globalCompositeOperation = "lighter"; g.strokeStyle = `rgba(${luz(OURO)},${0.3 * a})`; g.lineWidth = 5 * px; tra(); g.strokeStyle = `rgba(${luz(CLARO)},${0.95 * a})`; g.lineWidth = 1.4 * px; tra(); });
  }
  const tampa = (g: G, px: number, a: number) => { // o domo visto de cima: dá para ver quem está dentro
    if (a <= 0) return;
    local(g, () => {
      g.fillStyle = `rgba(190,214,226,${0.13 * a})`; g.beginPath(); g.arc(0, 0, RD - ESP, 0, T2); g.fill();
      g.strokeStyle = `rgba(214,232,240,${0.2 * a})`; g.lineWidth = px; for (const f of [0.45, 0.75]) { g.beginPath(); g.arc(0, 0, (RD - ESP) * f, 0, T2); g.stroke(); }
      g.strokeStyle = `rgba(255,255,255,${0.4 * a})`; g.lineWidth = 1.6 * px; g.lineCap = "round"; g.beginPath(); g.arc(0, 0, (RD - ESP) * 0.88, 3.5, 4.4); g.stroke();
    });
  };
  const poeira = (g: G, u: number, n: number, alc: number, sem: number) => { if (u < 0 || u > 1.5) return; for (let i = 0; i < n; i++) { const v = u / (0.8 + 0.7 * rnd(sem + i * 2.1)); if (v >= 1) continue; const m = mods[Math.floor(rnd(sem + i * 4.7) * N)], r = alc * (0.2 + 0.8 * rnd(sem + i * 3.7)) * sai(v) * (rnd(sem + i * 5.3) < 0.5 ? -1 : 1); bolha(g, m.c[0] + m.n[0] * r, m.c[1] + m.n[1] * r, 0.16 + 0.3 * v, "150,166,176", 0.26 * (1 - v)); } };
  return {
    inicio: TC, pronta: TE + 1.8, saida: ENTULHO_S + 0.5, quieto: 3.2,
    caixa: () => unir(emVolta(meioDe, (domo ? RD : L / 2) + 1.4), ...(mao ? [emVolta(mao, 0.8)] : [])),
    parada: ({ t, fim, golpes }) => t > TE + 1.8 && t < fim && golpes.every((q) => t < q || t > q + 1.5),
    pinta(S) {
      const { t, px, chao: g, cima, fim: cai, golpes } = S, some = 1 - faixa(t, cai + ENTULHO_S, cai + ENTULHO_S + 0.5);
      const esp = sai(faixa(t, TE + 0.35, TE + 1)), h = sai(faixa(t, TE + 0.45, TE + 1.15));
      planta(S);
      if (esp > 0) {
        const placas = mods.map((m): Placa => {
          const q = faixa(t, cai + m.i * 0.5 / N, cai + 0.45 + m.i * 0.5 / N), e = sai(q), fere = golpes[[1, 0, 2].indexOf(m.i % 3)];
          return { at: ESP * esp * (1 + 0.35 * e), dn: m.lado * (0.18 + 0.4 * rnd(m.i * 3.3)) * e, gi: (rnd(m.i * 5.1) - 0.5) * 1.5 * e, alt: h * (1 - entra(q)), cor: cor(mis(PISO, PEDRA, h), ENTULHO, e), a: some, junta: q <= 0, borda: q > 0 ? `rgba(6,16,26,${0.8 * e})` : null, racha: q <= 0 && fere !== undefined ? faixa(t, fere, fere + 0.1) : 0 };
        });
        for (const sombra of [true, false]) placas.forEach((o, i) => placa(g, px, mods[i], o, sombra));
      }
      if (esp > 0 && t < cai) local(g, () => { // o contorno do bloco inteiro e a luz na aresta
        const e = ESP * esp; g.lineJoin = "round"; g.strokeStyle = "rgba(6,16,26,.9)"; g.lineWidth = 1.2 * px;
        if (domo) { for (const r of [RD - e, RD + e]) { g.beginPath(); g.arc(0, 0, r, 0, T2); g.stroke(); } g.strokeStyle = `rgba(236,246,250,${0.85 * h})`; g.lineWidth = 1.3 * px; g.beginPath(); g.arc(0, 0, RD + e - 1.6 * px, 2.9, 4.9); g.stroke(); }
        else { const x = claro * (e - 1.6 * px); g.strokeRect(-e, -L / 2, 2 * e, L); g.strokeStyle = `rgba(236,246,250,${0.85 * h})`; g.lineWidth = 1.3 * px; g.beginPath(); g.moveTo(x, -L / 2 + 0.04); g.lineTo(x, L / 2 - 0.04); g.stroke(); }
      });
      if (domo) tampa(cima, px, h * (1 - faixa(t, cai, cai + 0.3)));
      if (mao) naMao(cima, mao, RT, t, px, faixa(t, TC, TE), 1 - faixa(t, TE + 0.9, TE + 1.2));
      poeira(cima, t - TE - 0.4, Math.ceil(10 * N / (domo ? 20 : 8)), 0.7, 3); for (const q of golpes) poeira(cima, t - q, 5, 0.6, 20); poeira(cima, t - cai, Math.ceil(16 * N / (domo ? 20 : 8)), 1.1, 50);
      soma(cima, () => { for (const q of golpes) { const u = t - q; if (u < 0 || u > 0.2) continue; const p = domo ? em(meioDe, 0, RD + ESP) : em(em(meioDe, eixo, -0.075 * L), gira, ESP); bolha(cima, p[0], p[1], RT * 1.5, "255,240,224", 0.7 * (1 - u / 0.2)); } });
    },
  };
}

// ── Estilhaçar ──────────────────────────────────────────────────────

const DISPARA = 1.4, FICA = 6.2, CONJURA = 0.7;
/** Quando os fragmentos chegam a quem está a `d` metros do objeto. */
export const chegaOCaco = (d: number): number => DISPARA + Math.max(0.05, 0.17 * d / 3.946);
const CORES = ["#c48a5c", "#a86f47", "#d9a877"];
/** Um objeto racha e os pedaços voam girando, num cone. Quem está no caminho os segura. */
export function estilhacar({ de, fonte, rumo: DIR, alcance = 6, meio: MEIO = Math.PI / 8, alvos, paredes }: { de: Pessoa | null; fonte: Pt; rumo: number; alcance?: number; /** Meia abertura. */ meio?: number; alvos: readonly { quem: Pessoa; pega: boolean }[]; paredes: readonly Reta[] }): Magia {
  const LADO = 0.4, TS = DISPARA, TF = FICA, RT = 0.4835, ang = de ? rumoDe(de.em, fonte) : 0, mao = de && em(de.em, ang, de.raio * 1.25), pega = alvos.filter((a) => a.pega).map((a) => a.quem);
  // até onde um fragmento vai nessa direção: para em quem estiver no caminho, ou na parede
  const barra = (a: number, d: number) => {
    for (const p of pega) { const vx = p.em[0] - fonte[0], vy = p.em[1] - fonte[1], al = vx * Math.cos(a) + vy * Math.sin(a), pe = Math.abs(vy * Math.cos(a) - vx * Math.sin(a)); if (pe < p.raio * 0.92 && al > 0) d = Math.min(d, al - Math.sqrt(p.raio * p.raio - pe * pe) + 0.05); }
    return Math.max(LADO, ateParede(fonte, a, d, paredes));
  };
  const TRINCAS = lista(6, (i): Pt[] => { let x = (rnd(i * 2.3) - 0.5) * 0.12, y = (rnd(i * 3.9) - 0.5) * 0.12, b = i / 6 * T2 + rnd(i * 5.1) * 0.6; const ps: Pt[] = [[x, y]]; for (let j = 0; j < 3; j++) { b += (rnd(i * 7 + j * 1.9) - 0.5) * 1.1; x = lim(x + Math.cos(b) * 0.17, -LADO, LADO); y = lim(y + Math.sin(b) * 0.17, -LADO, LADO); ps.push([x, y]); } return ps; });
  const CACOS = lista(30, (i) => { const a = DIR + (rnd(i * 1.3) - 0.5) * 2 * MEIO * 0.92, tam = 0.07 + 0.08 * rnd(i * 7.1), n = 3 + Math.floor(rnd(i * 8.3) * 2); return { a, d: barra(a, (2.2 + 3.6 * rnd(i * 2.9)) * alcance / 6), dur: 0.3 + 0.25 * rnd(i * 4.3), gi: (rnd(i * 5.9) - 0.5) * 16, cor: CORES[i % 3], p: lista(n, (j): Pt => em([0, 0], j / n * T2 + rnd(i * 3 + j) * 0.5, tam * (0.55 + 0.65 * rnd(i * 9 + j * 2.1)))) }; });
  const trincas = (g: G, rgb: string, a: number, w: number) => { if (a <= 0) return; g.save(); g.translate(fonte[0], fonte[1]); g.strokeStyle = `rgba(${rgb},${a})`; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); TRINCAS.forEach((ps) => linha(g, ps)); g.stroke(); g.restore(); };
  const cacos = (g: G, t: number, px: number, voando: boolean) => {
    const some = 1 - faixa(t, TF, TF + 0.5);
    CACOS.forEach((c, i) => {
      const u = (t - TS - 0.04 * rnd(i * 6.7)) / c.dur;
      if (u < 0 || (u < 1) !== voando) return;
      const v = Math.min(1, u), r = LADO + (c.d - LADO) * sai(v), [x, y] = em(fonte, c.a, r), q = 1 - v;
      if (voando) { const [x0, y0] = em(fonte, c.a, r - 0.5 * q * q - 0.05); g.strokeStyle = `rgba(${CLARO},${0.55 * q})`; g.lineWidth = 1.3 * px; g.lineCap = "round"; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); }
      g.save(); g.translate(x, y); g.rotate(c.gi * sai(v) + i); g.globalAlpha = (voando ? 1 : 0.88) * some; caminho(g, c.p); g.fillStyle = c.cor; g.fill(); g.strokeStyle = voando ? `rgba(${CLARO},.95)` : "rgba(40,24,14,.8)"; g.lineWidth = px; g.lineJoin = "round"; g.stroke(); g.restore();
    });
  };
  // quem é atingido: um clarão do lado de onde vieram os fragmentos e riscos de corte
  const golpe = (g: G, p: Pessoa, t: number, px: number, sem: number) => {
    const u = t - chegaOCaco(longe(fonte, p.em)), R = p.raio;
    if (u < 0 || u > 0.6) return;
    soma(g, () => {
      g.translate(p.em[0], p.em[1]); g.rotate(rumoDe(p.em, fonte));
      if (u < 0.22) bolha(g, R * 0.5, 0, R * 1.3, CLARO, 0.7 * (1 - u / 0.22));
      g.lineCap = "round"; g.lineWidth = 1.6 * px; g.strokeStyle = `rgba(255,236,224,${1 - u / 0.6})`; g.beginPath();
      for (let i = 0; i < 3; i++) { const y = (i - 1) * R * 0.5 + (rnd(sem + i) - 0.5) * 0.1, x = R * (0.75 - 0.25 * i); g.moveTo(x + 0.14, y - 0.05); g.lineTo(x - 0.34, y + 0.07); }
      g.stroke();
    });
  };
  return {
    inicio: CONJURA, pronta: TS + 1, saida: 0, dura: TF + 0.5, quieto: 1.5,
    caixa: () => unir(emVolta(fonte, alcance + 0.5), ...(mao ? [emVolta(mao, 0.8)] : [])),
    parada: ({ t }) => t > TS + 1 && t < TF,
    pinta({ t, px, chao: g, cima }) {
      const dano = faixa(t, TS, TS + 0.08) * (1 - faixa(t, TF, TF + 0.5));
      cacos(g, t, px, false);
      trincas(g, OURO, faixa(t, CONJURA + 0.2, TS - 0.05) * (1 - faixa(t, TS, TS + 0.5)), 1.5 * px); trincas(g, "30,16,8", 0.85 * dano, 1.6 * px);
      if (dano > 0) { g.save(); g.translate(fonte[0], fonte[1]); g.rotate(DIR - Math.PI); g.fillStyle = `rgba(13,28,38,${0.9 * dano})`; caminho(g, [[-LADO - 0.02, -0.26], [-LADO + 0.2, -0.1], [-LADO + 0.11, 0.08], [-LADO + 0.24, 0.3], [-LADO - 0.02, 0.34]]); g.fill(); g.restore(); } // o pedaço que saiu
      if (mao) naMao(cima, mao, de!.raio, t, px, faixa(t, CONJURA, TS), 1 - faixa(t, TS, TS + 0.25));
      cacos(cima, t, px, true);
      soma(cima, () => {
        const u = t - TS, [bx, by] = em(fonte, DIR, LADO);
        if (u > 0 && u < 0.25) bolha(cima, bx, by, RT * 1.5, CLARO, 0.7 * (1 - u / 0.25));
        for (let i = 0; i < 16; i++) { const v = u / (0.25 + 0.3 * rnd(i * 3.1)); if (v < 0 || v >= 1) continue; const [x, y] = em(fonte, DIR + (rnd(i * 5.7) - 0.5) * 2 * MEIO, LADO + (0.5 + 2 * rnd(i * 2.3)) * sai(v)); bolha(cima, x, y, 0.04, CLARO, 1 - v); }
      });
      pega.forEach((p, i) => golpe(cima, p, t, px, i + 1));
    },
  };
}
