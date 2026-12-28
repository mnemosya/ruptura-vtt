/** Crioforma (MG9C, Glacial) e Campo de Saturação (MG10D, Cúpula): os números e as curvas das pranchetas. */

import { bolha, caminho, em, emVolta, entra, faixa, type Foto, type G, lim, linha, lista, longe, type Magia, mix, type Pessoa, type Pt, type Quadro, type Reta, rnd, ruido, rumoDe, sai, soma, T2, unir, vai } from "./base";

const TL = 1.1, LARANJA = "255,150,60";

// ── Crioforma ───────────────────────────────────────────────────────

export type FormaDoGelo = "bloco" | "coluna" | "degraus" | "rampa" | "superficie";
type Cor = readonly number[];
const ret = (w: number, h: number, c: number): Pt[] => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
const reg = (n: number, r: number, a0: number): Pt[] => lista(n, (i) => em([0, 0], a0 + i / n * T2, r));
const meio = (ps: readonly Pt[]): Pt => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
// Vista de cima levemente de lado, igual em todas as formas: a face de cima fica sobre a área que o gelo ocupa
// e as laterais descem na tela conforme a altura (OFC por metro). É a geometria que separa bloco, coluna, rampa, degraus e superfície.
const OFC = [0.08, 0.2], TOPO0: Cor = [208, 245, 255], TOPO1: Cor = [122, 208, 248], TOPO2: Cor = [78, 170, 232], LAT0: Cor = [56, 146, 236], LAT1: Cor = [10, 46, 124];
const mixc = (a: Cor, b: Cor, u: number): Cor => a.map((v, i) => Math.round(mix(v, b[i], u))), rgb = (c: Cor, k = 1) => c.map((v) => Math.round(v * k)).join();
interface Molde { w: number; h: number; alt: number; semente: number; red?: number; sobe?: true; n?: number; nx?: number; ny?: number; parede?: true; I?: Pt }
const MOLDES: Record<FormaDoGelo, Molde> = {
  bloco: { w: 2, h: 0.9, alt: 1, semente: 0 }, coluna: { w: 1, h: 1, alt: 2, red: 0.56, semente: 1 }, rampa: { w: 2, h: 1, alt: 1, sobe: true, semente: 2 },
  degraus: { w: 2, h: 1, alt: 1, n: 4, nx: 4, parede: true, I: [0.3, 0.5], semente: 3 }, superficie: { w: 2, h: 2, alt: 0.17, nx: 4, ny: 4, semente: 4 },
};
interface Parte { ps: Pt[]; hs: number[]; c0: Cor; c1: Cor }
interface Caco { p: Pt[]; m: Pt }

/** As faces laterais viradas para baixo e para a direita; `hs` é a altura em cada ponto do contorno. */
function laterais(g: G, ps: readonly Pt[], hs: readonly number[], px: number, al: number): void {
  const N = ps.length;
  let area = 0;
  for (let i = 0; i < N; i++) { const p = ps[i], q = ps[(i + 1) % N]; area += p[0] * q[1] - q[0] * p[1]; }
  const sg = area > 0 ? 1 : -1;
  for (let i = 0; i < N; i++) {
    const p = ps[i], q = ps[(i + 1) % N], hp = hs[i], hq = hs[(i + 1) % N];
    if (hp + hq <= 0.002) continue;
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = sg * dy / L, ny = -sg * dx / L;
    if (nx * OFC[0] + ny * OFC[1] <= 0.001) continue;
    const p2: Pt = [p[0] + OFC[0] * hp, p[1] + OFC[1] * hp], q2: Pt = [q[0] + OFC[0] * hq, q[1] + OFC[1] * hq], k = 0.7 + 0.3 * lim(ny, 0, 1); // a face virada para baixo é a mais clara
    const gr = g.createLinearGradient(0, Math.min(p[1], q[1]), 0, Math.max(p2[1], q2[1]) + 0.001); gr.addColorStop(0, `rgba(${rgb(LAT0, k)},${al})`); gr.addColorStop(1, `rgba(${rgb(LAT1, k)},${al})`);
    caminho(g, [p, q, q2, p2]); g.fillStyle = gr; g.fill(); g.strokeStyle = gr; g.lineWidth = px * 0.6; g.stroke();
    g.strokeStyle = `rgba(160,224,255,${0.6 * al})`; g.lineWidth = px; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p2[0], p2[1]); g.moveTo(q[0], q[1]); g.lineTo(q2[0], q2[1]); g.stroke(); // as arestas em pé
  }
}

/** Gelo azul, sólido e luminoso: sobe do chão num clarão frio e se parte em blocos que derretem. */
export function crioforma({ de, forma, centro: C, giro, comprimento }: { de: Pessoa | null; forma: FormaDoGelo; centro: Pt; /** Para que lado a forma corre; nos degraus, a parede fica à esquerda de quem sobe. */ giro: number; /** Do bloco que coube entre duas paredes. */ comprimento?: number }): Magia {
  const M = MOLDES[forma], F = { ...M, w: forma === "bloco" && comprimento ? comprimento : M.w }, sem = F.semente, alt = F.alt, cs = Math.cos(giro), sn = Math.sin(giro);
  /** Do molde para o mapa, em volta do centro. */
  const R = ([x, y]: Pt): Pt => [x * cs - y * sn, x * sn + y * cs];
  const h = (p: Pt) => (F.sobe ? alt * lim(p[0] / F.w + 0.5, 0, 1) : F.n ? alt * (Math.min(F.n - 1, Math.max(0, Math.floor((p[0] / F.w + 0.5) * F.n))) + 1) / F.n : alt);
  const Rx = F.w / 2 + 0.5, Ry = F.h / 2 + 0.5, I: Pt = F.I ?? [F.w * 0.12, -F.h / 2], menor = Math.min(F.w, F.h), maior = Math.max(F.w, F.h), Iv = R(I);
  const partes: Parte[] = F.n
    ? lista(F.n, (i) => { const l = F.w / F.n!, x = -F.w / 2 + i * l, u = (i + 1) / F.n!, c = mixc(TOPO2, TOPO0, u); return { ps: ([[x, -F.h / 2], [x + l, -F.h / 2], [x + l, F.h / 2], [x, F.h / 2]] as Pt[]).map(R), hs: lista(4, () => alt * u), c0: c, c1: c.map((v) => Math.round(v * 0.94)) }; })
    : [(() => { const ps = F.red ? ret(1, 1, 0.27) : forma === "superficie" ? ret(2, 2, 0.18) : F.sobe ? ret(2, 1, 0.07) : ret(F.w, 0.9, 0.14); return { ps: ps.map(R), hs: ps.map(h), c0: F.sobe ? TOPO2 : TOPO0, c1: F.sobe ? TOPO0 : TOPO1 }; })()];
  const nx = F.nx ?? 5, ny = F.ny ?? 2, P = (i: number, j: number): Pt => [(-0.5 + i / nx + (i && i < nx ? (rnd(sem * 9 + i * 3.1 + j * 7.7) - 0.5) * 0.09 : 0)) * F.w, (-0.5 + j / ny + (j && j < ny ? (rnd(sem * 5 + i * 4.3 + j) - 0.5) * 0.22 : 0)) * F.h];
  const cacos: Caco[] = (F.red ? ret(1, 1, 0.27).map((p, i, a): Pt[] => [[0, 0], p, a[(i + 1) % a.length]]) : lista(nx * ny, (k): Pt[] => { const i = Math.floor(k / ny), j = k % ny; return [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; })).map((p) => ({ p, m: meio(p) }));
  const e0 = F.red ? 0.8 : 1, VEIAS = (F.n ? [] : [[[-0.36, -0.24], [-0.14, 0.02], [0, -0.1], [0.27, 0.2]], [[0.12, -0.4], [0.2, -0.14], [0.4, -0.04]], [[-0.3, 0.36], [-0.18, 0.14], [-0.06, 0.2]]]).map((l) => l.map(([x, y]) => R([x * F.w * e0, y * F.h * e0])));
  const GEADA = lista(90, (i) => { const a = rnd(i * 2.3 + 5) * T2, d = Math.pow(rnd(i * 4.9 + 1), 0.6); return [Math.cos(a) * d * Rx, Math.sin(a) * d * Ry, 0.012 + 0.022 * rnd(i * 7.7), d] as const; });
  /** Tudo em volta do centro da forma. */
  const local = (g: G, fn: () => void) => { g.save(); g.translate(C[0], C[1]); fn(); g.restore(); };
  // gelo encostado numa parede: nada aparece do outro lado dela
  const lado = (g: G) => { if (F.parede) { caminho(g, ([[-6, -F.h / 2], [6, -F.h / 2], [6, 8 - F.h / 2], [-6, 8 - F.h / 2]] as Pt[]).map(R)); g.clip(); } };

  function gelo(g: G, px: number, t: number, sobe: number, a: number, dano: number) {
    local(g, () => {
      g.lineJoin = "round"; g.lineCap = "round";
      for (const p of partes) { caminho(g, p.ps.map((q, i): Pt => { const k = p.hs[i] * sobe, e = Math.min(1, k); return [q[0] + OFC[0] * k + 0.06 * e, q[1] + OFC[1] * k + 0.05 * e]; })); g.fillStyle = `rgba(1,6,14,${0.36 * a})`; g.fill(); } // sombra de contato
      for (const p of partes) laterais(g, p.ps, p.hs.map((k) => k * sobe), px, a);
      const [de0, ate0] = (F.sobe ? [[-F.w / 2, 0], [F.w / 2, 0]] : [[-F.w / 2, -F.h / 2], [F.w / 2, F.h / 2]]).map((p) => R(p as unknown as Pt));
      for (const p of partes) { const gr = g.createLinearGradient(de0[0], de0[1], ate0[0], ate0[1]); gr.addColorStop(0, `rgba(${rgb(p.c0)},${a})`); gr.addColorStop(1, `rgba(${rgb(p.c1)},${a})`); caminho(g, p.ps); g.fillStyle = gr; g.fill(); }
      g.save(); g.beginPath(); for (const p of partes) { linha(g, p.ps); g.closePath(); } g.clip();
      if (partes.length === 1) { const b = R([F.w * 0.14, F.h * 0.16]), c = R([-F.w * 0.28, -F.h * 0.24]); bolha(g, b[0], b[1], menor * 0.6, "26,122,212", (F.sobe ? 0.2 : 0.36) * a); bolha(g, c[0], c[1], menor * 0.5, "255,255,255", (F.sobe ? 0.14 : 0.28) * a); } // o fundo azul do gelo e a luz no canto
      if (VEIAS.length) { g.beginPath(); VEIAS.forEach((l) => linha(g, l)); g.strokeStyle = `rgba(255,255,255,${0.2 * a})`; g.lineWidth = 3.4 * px; g.stroke(); g.strokeStyle = `rgba(255,255,255,${0.8 * a})`; g.lineWidth = 1.1 * px; g.stroke(); }
      const ph = ((t - 2.7 + 10) % 2.5) / 0.8; // um reflexo varre a face de cima de tempos em tempos
      if (ph < 1 && sobe >= 1) { const e = F.w / 2 + 0.3 + 0.25 * F.h, x = mix(-e, e, ph); g.save(); g.rotate(giro); g.transform(1, 0, -0.5, 1, 0, 0); const b = g.createLinearGradient(x - 0.22, 0, x + 0.22, 0); b.addColorStop(0, "rgba(255,255,255,0)"); b.addColorStop(0.5, `rgba(255,255,255,${0.8 * a})`); b.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = b; g.fillRect(x - 0.22, -F.h, 0.44, F.h * 2); g.restore(); }
      if (dano > 0) { // linhas brancas de fratura partem do ponto atingido
        const b0 = I[1] > 0 ? -Math.PI / 2 : Math.PI / 2, tr: Pt[][] = [];
        for (let j = 0; j < 5; j++) { let b = b0 + (j - 2) * 0.52 + (rnd(j * 3.3) - 0.5) * 0.3, x = I[0], y = I[1]; const Lj = (0.34 + 0.4 * rnd(j * 5.1)) * Math.max(0.7, menor) * dano, l: Pt[] = [[x, y]]; for (let k = 0; k < 4; k++) { b += (rnd(j * 7 + k * 2.9) - 0.5) * 0.7; x += Math.cos(b) * Lj / 4; y += Math.sin(b) * Lj / 4; l.push([x, y]); if (k === 1) tr.push([[x, y], [x + Math.cos(b + 0.9) * Lj * 0.24, y + Math.sin(b + 0.9) * Lj * 0.24]]); } tr.push(l); }
        g.beginPath(); tr.forEach((l) => linha(g, l.map(R))); g.strokeStyle = "rgba(255,255,255,.3)"; g.lineWidth = 4 * px; g.stroke(); g.strokeStyle = "rgba(255,255,255,.98)"; g.lineWidth = 1.4 * px; g.stroke();
      }
      g.restore();
      for (const p of partes) { caminho(g, p.ps); g.strokeStyle = `rgba(255,255,255,${0.96 * a})`; g.lineWidth = 1.5 * px; g.stroke(); } // filete branco nas arestas de cima
    });
  }
  // a 0 PD: blocos angulosos que escorregam, giram e derretem; q vai de 0 a 1 em 1,6 s
  const pedacos = (q: number) => cacos.map((k, i) => {
    const u = sai(lim(q / (0.16 + 0.1 * rnd(i * 3.1 + 1)), 0, 1)), m = lim((q - 0.17 - 0.12 * rnd(i * 4.7)) / 0.32, 0, 1), an = Math.atan2(k.m[1] - I[1] * 0.3, k.m[0] - I[0] * 0.3) + (rnd(i * 5.7) - 0.5) * 0.8, dy = F.parede ? Math.abs(Math.sin(an)) * 0.8 + 0.2 : Math.sin(an);
    const d = (0.2 + 0.5 * rnd(i * 2.3)) * u, ro = (rnd(i * 9.1) - 0.5) * 1.8 * u, e = 1 - 0.72 * entra(m), c = Math.cos(ro), s = Math.sin(ro), ox = k.m[0] + Math.cos(an) * d, oy = k.m[1] + dy * d;
    return { i, m, o: R([ox, oy]), r0: Math.max(...k.p.map((p) => longe(p, k.m))), h: h(k.m) * 0.6 * (1 - 0.85 * m), ps: k.p.map((p) => { const x = (p[0] - k.m[0]) * e, y = (p[1] - k.m[1]) * e; return R([ox + x * c - y * s, oy + x * s + y * c]); }) };
  });
  type Pedaco = ReturnType<typeof pedacos>[number];
  const pocas = (g: G, px: number, L: Pedaco[], q: number) => { // o que derrete deixa manchas molhadas, que somem
    const fim = 1 - faixa(q, 0.7, 1);
    local(g, () => { for (const k of L) { // água no piso: escurece pouco, pega um reflexo azul e um fio de brilho
      const al = Math.min(1, k.m * 2.4) * fim, [ox, oy] = k.o;
      if (al <= 0) continue;
      const r = k.r0 * (0.42 + 0.4 * k.m), ro = rnd(k.i * 6.3) * 3, x2 = ox + Math.cos(ro + 1) * r * 0.45, y2 = oy + Math.sin(ro + 1) * r * 0.45;
      g.beginPath(); g.ellipse(ox, oy, r, r * 0.7, ro, 0, T2); g.ellipse(x2, y2, r * 0.62, r * 0.5, ro + 0.8, 0, T2); g.fillStyle = `rgba(4,20,38,${0.42 * al})`; g.fill(); g.fillStyle = `rgba(96,176,230,${0.14 * al})`; g.fill();
      g.strokeStyle = `rgba(170,224,255,${0.6 * al})`; g.lineWidth = 1.2 * px; g.beginPath(); g.ellipse(ox, oy, r * 0.72, r * 0.46, ro, 3.6, 5); g.stroke();
    } });
  };
  const partidos = (g: G, px: number, L: Pedaco[]) => local(g, () => { g.lineJoin = "round"; L.slice().sort((a, b) => a.o[1] - b.o[1]).forEach((k) => { const al = 1 - faixa(k.m, 0.72, 1); if (al <= 0) return; laterais(g, k.ps, k.ps.map(() => k.h), px, al); caminho(g, k.ps); g.fillStyle = `rgba(${rgb(k.i % 2 ? TOPO0 : TOPO1)},${al})`; g.fill(); g.strokeStyle = `rgba(255,255,255,${0.95 * al})`; g.lineWidth = 1.2 * px; g.stroke(); }); });
  const geada = (g: G, cres: number, a: number) => { // a geada no chão: um disco macio e salpicado
    if (cres <= 0 || a <= 0) return;
    local(g, () => {
      lado(g); g.rotate(giro);
      g.save(); g.scale(1, Ry / Rx); bolha(g, 0, 0, Rx * cres * 1.2, "170,224,255", 0.2 * a); bolha(g, 0, 0, Rx * cres * 0.8, "214,242,255", 0.12 * a); g.restore();
      g.fillStyle = `rgba(234,249,255,${0.62 * a})`; g.beginPath(); for (const [x, y, r, d] of GEADA) if (d <= cres) { g.moveTo(x + r, y); g.arc(x, y, r, 0, T2); } g.fill();
    });
  };
  const fiapos = (g: G, t: number) => { // a névoa fria é puxada para o ponto
    const u = faixa(t, TL - 0.02, TL + 0.5);
    if (u <= 0 || u >= 1) return;
    local(g, () => {
      lado(g); g.lineCap = "round";
      for (let i = 0; i < 26; i++) {
        const v = lim(u * 1.7 - rnd(i * 4.3) * 0.7, 0, 1);
        if (v <= 0 || v >= 1) continue;
        const a0 = rnd(i * 2.1) * T2, r0 = 1.5 + 0.9 * rnd(i * 6.7), r = mix(r0, 0.2, v * v), len = 0.3 + 0.5 * v, Q = (rr: number, aa: number): Pt => [Math.cos(aa) * rr, Math.sin(aa) * rr * 0.85], p0 = Q(r + len, a0 - 0.24), p1 = Q(r + len * 0.5, a0 - 0.07), p2 = Q(r, a0);
        g.strokeStyle = `rgba(214,240,255,${Math.sin(v * Math.PI) * 0.5})`; g.lineWidth = 0.045 + 0.05 * (1 - v); g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); g.stroke();
      }
    });
  };
  const bruma = (g: G, t: number) => { // sobra névoa baixa em volta, que se desfaz devagar
    const u = faixa(t, TL + 0.45, TL + 3.3), al = Math.min(1, u * 9) * (1 - u);
    if (u <= 0 || u >= 1) return;
    local(g, () => { lado(g); for (let i = 0; i < 10; i++) { const a = i / 10 * T2 + rnd(i * 3.7), e = 0.85 + 0.5 * u, p = R([Math.cos(a) * Rx * 0.78 * e, Math.sin(a) * Ry * 0.78 * e]); bolha(g, p[0], p[1] + 0.08, 0.42 + 0.3 * u + 0.12 * rnd(i * 5.3), "204,236,255", 0.2 * al); } });
  };
  const maos = (g: G, t: number) => { // o brilho laranja da Energética nas mãos
    const u = faixa(t, TL - 0.6, TL), f = 1 - faixa(t, TL, TL + 0.3);
    if (!de || u <= 0 || f <= 0) return;
    const RT = de.raio, [x, y] = em(de.em, rumoDe(de.em, C), RT * 1.2);
    soma(g, () => { bolha(g, x, y, RT * (0.3 + 0.5 * sai(u)) * (1.4 - 0.4 * f), LARANJA, 0.7 * u * f); bolha(g, x, y, RT * 0.26 * (0.4 + 0.6 * u), "255,240,214", 0.95 * u * f); });
  };
  return {
    inicio: TL - 0.6, pronta: TL + 3.3, saida: 1.6, quieto: 3.2,
    caixa: () => unir(emVolta(C, 2.8), emVolta(de?.em ?? C, 1.2)),
    pinta({ t, px, chao, cima, fim: TQ, golpes }) {
      const a = faixa(t, TL + 0.28, TL + 0.4), sobe = sai(faixa(t, TL + 0.3, TL + 0.8)), q = faixa(t, TQ, TQ + 1.6), vivo = t < TQ, L = vivo ? null : pedacos(q);
      geada(chao, sai(faixa(t, TL + 0.1, TL + 0.6)), 1 - faixa(t, TQ + 0.5, TQ + 1.5));
      if (L) pocas(chao, px, L, q);
      if (vivo && a > 0) soma(chao, () => bolha(chao, C[0] + 0.04, C[1] + 0.1 * alt, maior * 0.62 + 0.45, "50,160,255", (0.24 + 0.04 * Math.sin(t * 2.2)) * a)); // halo frio
      if (L) partidos(chao, px, L); else if (a > 0) gelo(chao, px, t, sobe, a, golpes.length ? faixa(t, golpes[0], golpes[0] + 0.15) : 0);
      bruma(cima, t); fiapos(cima, t);
      // O clarão e o golpe acendem o próprio gelo: somam na mesma tela dele.
      soma(chao, () => {
        const u = faixa(t, TL + 0.3, TL + 0.8);
        if (u > 0 && u < 1) { bolha(chao, C[0], C[1], maior * (0.5 + 0.6 * sai(u)), "70,170,255", 0.7 * (1 - u)); bolha(chao, C[0], C[1], menor * 0.5, "230,248,255", 0.5 * (1 - u)); } // o clarão azul
        for (const g of golpes) { const v = faixa(t, g, g + 0.22); if (v > 0 && v < 1) bolha(chao, C[0] + Iv[0], C[1] + Iv[1], 0.25 + 0.5 * sai(v), "255,255,255", 0.8 * (1 - v)); }
        const p = faixa(t, TQ, TQ + 0.7);
        if (p > 0 && p < 1) for (let i = 0; i < 22; i++) { const b = rnd(i * 3.7) * T2, r = 0.2 + (0.5 + 0.9 * rnd(i * 2.1)) * sai(p); bolha(chao, C[0] + Math.cos(b) * r * (F.w > 1 ? 1.3 : 1), C[1] + Math.sin(b) * r, 0.05 + 0.05 * rnd(i), "150,214,255", 0.8 * (1 - p)); }
      });
      maos(cima, t);
    },
  };
}

/** Degraus: a parede mais perto do lugar, até 1,2 m; eles encostam nela. */
export function encostar(c: Pt, paredes: readonly Reta[]): { centro: Pt; giro: number } | null {
  let melhor: { d: number; p: Pt; giro: number } | null = null;
  for (const [x1, y1, x2, y2] of paredes) {
    const vx = x2 - x1, vy = y2 - y1, n = vx * vx + vy * vy;
    if (n < 0.25) continue;
    const k = lim(((c[0] - x1) * vx + (c[1] - y1) * vy) / n, 0, 1), p: Pt = [x1 + vx * k, y1 + vy * k], d = longe(c, p);
    if (d > 1.2 || (melhor && d >= melhor.d)) continue;
    let giro = Math.atan2(vy, vx);
    // o lado do gelo é o de cá da parede
    if (-(c[0] - p[0]) * Math.sin(giro) + (c[1] - p[1]) * Math.cos(giro) < 0) giro += Math.PI;
    melhor = { d, p, giro };
  }
  return melhor && { centro: em(melhor.p, melhor.giro + Math.PI / 2, MOLDES.degraus.h / 2), giro: melhor.giro };
}

// ── Campo de Saturação ──────────────────────────────────────────────

const ARC: readonly Cor[] = [[250, 128, 230], [173, 128, 255], [128, 158, 255], [107, 235, 255]]; // rosa, violeta, azul, ciano: o arcano, com as cores da tempestade e do nevoeiro
const arco = (v: number): Cor => { const h = (((v % 1) + 1) % 1) * 4, i = Math.floor(h) % 4, u = vai(h - Math.floor(h)), p = ARC[i], q = ARC[(i + 1) % 4]; return [mix(p[0], q[0], u), mix(p[1], q[1], u), mix(p[2], q[2], u)]; };
const tinta = (c: Cor, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
/** Uma película arcana fecha a área: em Alta ela incha e entorta o que está na beira; em Baixa afina e puxa para dentro. */
export function saturacao({ de, centro: C, raio: R = 8, alta }: { de: Pessoa | null; centro: Pt; raio?: number; alta: boolean }): Magia {
  const mao = de && em(de.em, rumoDe(de.em, C), de.raio * 1.3), RT = de?.raio ?? 0.4835, FW = alta ? 2.6 : 1.5, N = 128;
  let folha: HTMLCanvasElement | null = null, pontos: ImageData | null = null;
  /** A película, ponto a ponto, numa folha pequena esticada sobre o campo. */
  const pelicula = (t: number) => {
    folha ??= Object.assign(document.createElement("canvas"), { width: N, height: N });
    const l = folha.getContext("2d")!, d = (pontos ??= l.createImageData(N, N)).data;
    for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
      const x = ((i + 0.5) / N * 2 - 1) * R, y = ((j + 0.5) / N * 2 - 1) * R, r = Math.hypot(x, y), e = lim((r - (R - FW)) / FW, 0, 1);
      if (e <= 0) { d[o + 3] = 0; continue; }
      const n = ruido(x * 0.3 + t * (alta ? 0.09 : 0.015), y * 0.3 - t * (alta ? 0.07 : 0.012)), c = arco(r * 0.33 + n * 0.9 - t * (alta ? 0.05 : 0.008)), k = alta ? 1 : 0.3, cz = (c[0] + c[1] + c[2]) / 3;
      d[o] = mix(cz, c[0], k); d[o + 1] = mix(cz, c[1], k); d[o + 2] = mix(cz, c[2], k); d[o + 3] = 255 * Math.pow(e, alta ? 1.5 : 2.2) * (alta ? 0.8 : 0.36);
    }
    l.putImageData(pontos, 0, 0);
    return folha;
  };
  const maos = (g: G, t: number) => mao && soma(g, () => { // o brilho laranja nas mãos e a faísca que vai até o centro do campo
    const u = faixa(t, TL - 0.6, TL), f = 1 - faixa(t, TL, TL + 0.3);
    if (u > 0 && f > 0) { bolha(g, mao[0], mao[1], RT * (0.3 + 0.5 * sai(u)), LARANJA, 0.7 * u * f); bolha(g, mao[0], mao[1], RT * 0.24, "255,246,226", 0.95 * u * f); }
    const v = faixa(t, TL - 0.22, TL + 0.03); if (v > 0 && v < 1) for (let i = 0; i < 8; i++) { const w = lim(v * 1.25 - i * 0.03, 0, 1); bolha(g, mix(mao[0], C[0], sai(w)), mix(mao[1], C[1], sai(w)), 0.1 - i * 0.008, i ? "255,204,128" : "255,246,226", 0.9 - i * 0.09); }
    const b = faixa(t, TL, TL + 0.4); if (b > 0 && b < 1) bolha(g, C[0], C[1], 0.3 + 1.2 * sai(b), "255,204,128", 0.6 * (1 - b));
  });
  /** Um anel do mapa como está atrás desta tela, encolhido ou esticado a partir do centro. */
  const anelDaFoto = (g: G, pat: CanvasPattern, ft: Foto, z0: number, z1: number, s: number) => {
    pat.setTransform(new DOMMatrix([s / ft.K, 0, 0, s / ft.K, s * ft.x + C[0] * (1 - s), s * ft.y + C[1] * (1 - s)]));
    g.fillStyle = pat; g.beginPath(); g.arc(C[0], C[1], z1, 0, T2); g.arc(C[0], C[1], Math.max(0, z0), 0, T2, true); g.fill();
  };
  return {
    redesenha: true,
    inicio: TL - 0.6, pronta: TL + 1.1, saida: 1, quieto: 3.2,
    caixa: () => unir(emVolta(C, R + 0.7), emVolta(mao ?? C, 0.8)),
    pinta(S: Quadro) {
      const { t, px, cima: g, fim: TF } = S, rr = R * sai(faixa(t, TL, TL + 1)), a = t > TL ? 1 - faixa(t, TF, TF + 1) : 0;
      if (a > 0 && rr > 0.3) {
        const abre = faixa(t, TL, TL + 1), fora = abre < 1 ? 0.55 : 0.12, dentro = Math.max(0, rr * (1 - FW / R) - 0.1), ft = S.foto("cima", C, rr + fora + 0.05), pat = ft && g.createPattern(ft.cv, "no-repeat");
        // a beira dobra o que está atrás dela, como vidro grosso
        const larg = Math.min(rr * 0.6, alta ? 1.3 : 1), amp = (alta ? 0.34 * (1 + 0.1 * Math.sin(t * 9)) : -0.26) * a * larg / (alta ? 1.3 : 1), n = 10;
        if (ft && pat) {
          g.save(); g.imageSmoothingEnabled = true;
          anelDaFoto(g, pat, ft, dentro, rr + fora, 1); // o mapa como está: as cores somam sobre ele, e não sobre o vazio
          for (let j = 0; j < n; j++) { const z1 = rr - larg * j / n, z0 = rr - larg * (j + 1) / n, zm = (z0 + z1) / 2, am = Math.max(0.05, zm - amp * Math.sin(Math.PI * (zm - (rr - larg)) / larg)); anelDaFoto(g, pat, ft, z0 - 0.5 * px, z1 + 0.5 * px, zm / am); }
          g.restore();
        }
        g.save(); g.beginPath(); g.arc(C[0], C[1], rr, 0, T2); g.clip();
        if (!alta) { const q = g.createRadialGradient(C[0], C[1], 0, C[0], C[1], rr); q.addColorStop(0, `rgba(3,7,12,${0.3 * a})`); q.addColorStop(0.82, `rgba(3,7,12,${0.24 * a})`); q.addColorStop(1, `rgba(3,7,12,${0.42 * a})`); g.fillStyle = q; g.fillRect(C[0] - R - 1, C[1] - R - 1, 2 * R + 2, 2 * R + 2); }
        // a película: as cores do arcano escorrem pela beira, como em bolha de sabão
        g.beginPath(); g.arc(C[0], C[1], rr, 0, T2); g.arc(C[0], C[1], dentro, 0, T2, true); g.clip();
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "low"; g.globalCompositeOperation = "screen"; g.globalAlpha = a; g.drawImage(pelicula(t), C[0] - rr, C[1] - rr, 2 * rr, 2 * rr);
        g.restore();
        if (abre > 0 && abre < 1) { // a frente que se abre
          const c: Cor = alta ? [226, 190, 255] : [214, 222, 234], w = 1.1, r0 = Math.max(0, rr - w / 2), q = g.createRadialGradient(C[0], C[1], r0, C[0], C[1], rr + w / 2);
          q.addColorStop(0, tinta(c, 0)); q.addColorStop(0.5, tinta(c, 0.6 * (1 - abre))); q.addColorStop(1, tinta(c, 0));
          g.save(); g.globalCompositeOperation = "screen"; g.fillStyle = q; g.beginPath(); g.arc(C[0], C[1], rr + w / 2, 0, T2); g.arc(C[0], C[1], r0, 0, T2, true); g.fill(); g.restore();
        }
        // a linha da beira e o brilho da luz, que vem do alto à esquerda
        g.save();
        if (alta) { g.globalCompositeOperation = "screen"; g.lineCap = "butt"; for (const [w, al] of [[0.26, 0.16], [Math.max(0.045, 2.2 * px), 0.95]]) { g.lineWidth = w; for (let i = 0; i < 72; i++) { g.strokeStyle = tinta(arco(i / 72 * 2 + t * 0.06), al * a); g.beginPath(); g.arc(C[0], C[1], rr, i / 72 * T2, (i + 1.15) / 72 * T2); g.stroke(); } } }
        else { g.strokeStyle = `rgba(206,214,228,${0.55 * a})`; g.lineWidth = Math.max(0.04, 1.6 * px); g.beginPath(); g.arc(C[0], C[1], rr, 0, T2); g.stroke(); }
        g.globalCompositeOperation = "screen"; g.lineCap = "round";
        g.strokeStyle = `rgba(255,255,255,${(alta ? 0.7 : 0.34) * a})`; g.lineWidth = 0.1; g.beginPath(); g.arc(C[0], C[1], Math.max(0.1, rr - 0.16), Math.PI * 1.25 - 0.34, Math.PI * 1.25 + 0.34); g.stroke();
        g.strokeStyle = `rgba(255,255,255,${(alta ? 0.26 : 0.12) * a})`; g.lineWidth = 0.06; g.beginPath(); g.arc(C[0], C[1], Math.max(0.1, rr - 0.5), Math.PI * 0.25 - 0.24, Math.PI * 0.25 + 0.24); g.stroke();
        if (alta) { // quem está Saturado ganha um aro furta-cor
          g.lineWidth = Math.max(0.04, 1.8 * px);
          S.gente().forEach((p, i) => { const l = S.corpo(p.id) ?? p.em; if (longe(l, C) >= rr - p.raio * 0.5) return; const ph = t * 0.8 + i * 1.7; for (let s = 0; s < 3; s++) { g.strokeStyle = tinta(arco(t * 0.1 + i * 0.2 + s / 3), 0.8 * a); g.beginPath(); g.arc(l[0], l[1], p.raio * 1.34, ph + s * T2 / 3, ph + s * T2 / 3 + T2 / 3 * 0.72); g.stroke(); } });
        }
        g.restore();
      }
      maos(g, t);
    },
  };
}
