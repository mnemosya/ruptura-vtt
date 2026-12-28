/** Esporos (MG4E, Pó fino): os números e as curvas da prancheta. */

import { bolha, campo, type Campo, corta, em, emVolta, faixa, type G, lista, type Magia, mix, type Pessoa, type Pt, type Quadro, type Reta, rnd, rumoDe, ruido, sai, soma, T2, unir, vai } from "./base";

const PO = "232,242,196", PO2 = "196,222,150", NEV = "168,198,128", CLARO = "224,246,204", VERDE = "46,196,128", LADO = 256, REF = 88; // azulejo de 256 px vale 2,9 m
const TL = 1.1;
// três profundidades: longe (muitos, miúdos, apagados), meio, perto (poucos, grandes, fora de foco)
const CAM = [
  { n: 760, r: [0.55, 0.95], a: [0.35, 0.7], v: [0.022, -0.009], f: false },
  { n: 320, r: [0.8, 1.5], a: [0.6, 1], v: [-0.016, 0.013], f: false },
  { n: 13, r: [4, 8], a: [0.1, 0.2], v: [0.03, 0.02], f: true },
] as const;
const papel = (l: number, a = l) => Object.assign(document.createElement("canvas"), { width: l, height: a });
let AZ: HTMLCanvasElement[] | null = null;
const azulejos = () => (AZ ??= CAM.map((c, k) => {
  const cv = papel(LADO), g = cv.getContext("2d")!;
  for (let i = 0; i < c.n; i++) {
    const s = k * 1000 + i, r = mix(c.r[0], c.r[1], rnd(s * 1.3) ** 2), x = r + 1 + rnd(s * 2.7) * (LADO - 2 * r - 2), y = r + 1 + rnd(s * 4.1) * (LADO - 2 * r - 2), a = mix(c.a[0], c.a[1], rnd(s * 5.9));
    if (c.f) { const h = g.createRadialGradient(x, y, 0, x, y, r); h.addColorStop(0, `rgba(${PO},${a})`); h.addColorStop(1, `rgba(${PO},0)`); g.fillStyle = h; }
    else g.fillStyle = `rgba(${rnd(s * 7.7) < 0.3 ? PO2 : PO},${a})`;
    g.beginPath(); g.arc(x, y, r, 0, T2); g.fill();
  }
  return cv;
}));
let BRILHO: HTMLCanvasElement | null = null;
/** Um borrão pronto, desenhado como imagem: mais leve que um degradê por grão. */
const brilho = () => { if (!BRILHO) { BRILHO = papel(64); bolha(BRILHO.getContext("2d")!, 32, 32, 32, "250,255,226"); } return BRILHO; };

/** O limite da regra: até onde a nuvem chega andando `R` metros, sem atravessar parede. */
function bordaDe(f: Campo, R: number): [Pt, Pt][] {
  const L = f.L, v = (i: number, j: number) => Math.min(f.d[j * L + i], R + 0.6), P = (i: number, j: number): Pt => [f.c[0] + (i - f.n) * f.passo, f.c[1] + (j - f.n) * f.passo], out: [Pt, Pt][] = [];
  for (let j = 0; j < L - 1; j++) for (let i = 0; i < L - 1; i++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], d = q.map(([a, b]) => v(a, b)), ps: Pt[] = [];
    for (let e = 0; e < 4; e++) { const a = d[e], n = (e + 1) % 4, b = d[n]; if ((a < R) !== (b < R)) { const u = (R - a) / (b - a), pa = P(q[e][0], q[e][1]), pb = P(q[n][0], q[n][1]); ps.push([mix(pa[0], pb[0], u), mix(pa[1], pb[1], u)]); } }
    if (ps.length >= 2) out.push([ps[0], ps[1]]);
    if (ps.length === 4) out.push([ps[2], ps[3]]);
  }
  return out;
}

/** Milhares de grãozinhos suspensos, quase parados, como poeira num feixe de luz, dentro de uma névoa leve. */
export function esporos({ de, centro: C, raio: R = 4, ofuscados, paredes }: { de: Pessoa | null; centro: Pt; raio?: number; ofuscados: readonly Pessoa[]; paredes: readonly Reta[] }): Magia {
  const f = campo(C, R, paredes), BORDA = bordaDe(f, R), mao: Pt = de ? em(de.em, rumoDe(de.em, C), de.raio * 1.25) : C, x0 = C[0] - R - 0.9, y0 = C[1] - R - 0.9, lado = 2 * R + 1.8;
  /** Da mão até o lugar, em volta das paredes. */
  const rota = (i: number, x: number, y: number) => {
    let p: Pt[] = [mao, [x, y]];
    if (corta(mao, [x, y], paredes)) {
      const meio: Pt = [C[0] + (rnd(i * 7.7) - 0.5) * 1.8, C[1] + (rnd(i * 9.1) - 0.5) * 1.5], jc = corta(C, meio, paredes) || corta(mao, meio, paredes) ? C : meio, volta = f.volta(x, y);
      p = [mao, jc];
      for (let a = 0, de = jc; a < volta.length - 1;) { let b = volta.length - 1; while (b > a + 1 && corta(de, volta[b], paredes)) b--; p.push(volta[b]); de = volta[b]; a = b; }
    }
    const c = [0];
    for (let j = 1; j < p.length; j++) c.push(c[j - 1] + Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]));
    return (u: number): Pt => { const d = u * c[c.length - 1]; let j = 1; while (j < c.length - 1 && c[j] < d) j++; const w = (d - c[j - 1]) / (c[j] - c[j - 1] || 1); return [mix(p[j - 1][0], p[j][0], w), mix(p[j - 1][1], p[j][1], w)]; };
  };
  // os grãos soltos: saem da mão, param num lugar, erram miúdo e piscam quando viram para a luz
  const SOL: { i: number; x: number; y: number; vai: (u: number) => Pt; ts: number; du: number; w: number; ph: number; r: number }[] = [];
  for (let i = 0; SOL.length < 170 && i < 4000; i++) { const x = C[0] + (rnd(i * 1.9) * 2 - 1) * R, y = C[1] + (rnd(i * 3.3) * 2 - 1) * R; if (f.em(x, y) > R - 0.25) continue; SOL.push({ i, x, y, vai: rota(i, x, y), ts: TL - 0.25 + 0.5 * rnd(i * 5.1), du: 0.55 + 0.5 * rnd(i * 6.7), w: 0.5 + 1.1 * rnd(i * 8.3), ph: rnd(i * 9.9) * T2, r: 0.7 + 0.7 * rnd(i * 2.3) }); }
  // a poeira que assenta em quem está dentro: mais em cima, nos olhos; o meio (as letras) fica livre
  const ASSENTA = ofuscados.map(({ raio: RT }, n) => lista(90, (i) => { const s = n * 500 + i, a = rnd(s * 1.7) * T2, d = Math.sqrt(rnd(s * 3.1)) * RT * 0.93; return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8 - RT * 0.16, t: rnd(s * 5.3), r: 0.5 + 0.6 * rnd(s * 7.1), c: rnd(s * 2.9) < 0.3 }; }).filter((q) => Math.hypot(q.x, q.y) < RT * 0.95 && !(Math.abs(q.x) < RT * 0.42 && Math.abs(q.y) < RT * 0.27)));

  // a forma da área: uma folha do tamanho do campo, esticada no palco. Só se refaz enquanto a nuvem cresce.
  let VEU: HTMLCanvasElement | null = null, VEU2: HTMLCanvasElement | null = null, chave = "", FOLHA: HTMLCanvasElement | null = null;
  const veu = (g: G, rr: number, mole: number) => {
    const L = f.L, ch = rr.toFixed(3);
    VEU ??= papel(L); VEU2 ??= papel(L * 4);
    if (ch !== chave) {
      chave = ch;
      const m = VEU.getContext("2d")!, im = m.createImageData(L, L), m2 = VEU2.getContext("2d")!;
      for (let i = 0; i < L * L; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = 255 * (1 - vai((f.d[i] - (rr - mole)) / mole)); }
      m.putImageData(im, 0, 0); m2.clearRect(0, 0, L * 4, L * 4); m2.imageSmoothingEnabled = true; m2.imageSmoothingQuality = "high"; m2.drawImage(VEU, 0, 0, L * 4, L * 4);
    }
    g.save(); g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.drawImage(VEU2, C[0] - (f.n + 0.5) * f.passo, C[1] - (f.n + 0.5) * f.passo, L * f.passo, L * f.passo); g.restore();
  };
  const nuvem = (S: Quadro, rr: number, vivo: number, cai: number) => {
    const { t, cima: g } = S, az = azulejos(), e = Math.min(S.K, 176), s = e / REF, m = LADO / REF, N = Math.ceil(lado * e);
    if (!FOLHA || FOLHA.width !== N) FOLHA = papel(N);
    const l = FOLHA.getContext("2d")!;
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = "source-over"; l.globalAlpha = 1; l.clearRect(0, 0, N, N); l.setTransform(e, 0, 0, e, -x0 * e, -y0 * e);
    l.fillStyle = `rgba(${NEV},.17)`; l.fillRect(x0, y0, lado, lado); // a névoa leve
    l.save(); l.imageSmoothingEnabled = Math.abs(s - 1) > 0.01;
    CAM.forEach((c, k) => { // cada profundidade deriva para um lado, bem devagar, com um tremor miúdo; no fim, desce
      const dx = c.v[0] * t + 0.035 * Math.sin(t * 0.9 + k * 2.1), dy = c.v[1] * t + 0.03 * Math.sin(t * 0.7 + k) + cai * (0.3 + 0.25 * k), volta = (d: number, o: number) => ((((d - o) % m) + m) % m - m) * e;
      l.setTransform(s, 0, 0, s, volta(dx, x0), volta(dy, y0)); l.globalAlpha = k === 2 ? 1 : 0.8 + 0.2 * Math.sin(t * 1.3 + k * 1.7); l.fillStyle = l.createPattern(az[k], "repeat")!; l.fillRect(0, 0, (lado + m) * REF, (lado + m) * REF);
    });
    l.restore();
    l.globalCompositeOperation = "destination-in"; veu(l, rr, 0.9); // só onde a nuvem chega
    g.save(); g.globalAlpha = vivo; g.drawImage(FOLHA, x0, y0, N / e, N / e); g.restore();
  };
  return {
    inicio: TL - 0.6, pronta: 1.9, saida: 1.5, quieto: 3.2,
    caixa: () => unir(emVolta(C, R + 0.9), emVolta(mao, 0.8), ...ofuscados.map((p) => emVolta(p.em, 1))),
    pinta(S) {
      const { t, px, chao, cima: g, fim: TF } = S, rr = R * sai(faixa(t, TL, TL + 0.8)), dis = faixa(t, TF, TF + 1.3), of = faixa(t, 1.55, 1.9) * (1 - faixa(t, TF + 1.1, TF + 1.5)), vivo = t > TL ? 1 - dis : 0, cai = vai(dis);
      const a = faixa(t, TL, TL + 0.3) * (1 - dis);
      if (a > 0) { chao.strokeStyle = `rgba(92,200,255,${0.6 * a})`; chao.lineWidth = 1.6 * px; chao.lineCap = "round"; chao.beginPath(); BORDA.forEach(([p, q]) => { chao.moveTo(p[0], p[1]); chao.lineTo(q[0], q[1]); }); chao.stroke(); }
      if (vivo > 0 && rr > 0.1) nuvem(S, rr, vivo, cai);
      if (t > TL - 0.3 && dis < 1) { // os soltos
        g.save();
        for (const q of SOL) {
          const u = faixa(t, q.ts, q.ts + q.du);
          if (u <= 0) continue;
          const e = sai(u), p = q.vai(e), am = 0.16 * e, x = p[0] + (ruido(q.i * 7.3, t * 0.13) - 0.5) * 2 * am, y = p[1] + (ruido(q.i * 7.3 + 50, t * 0.13) - 0.5) * 2 * am + cai * 0.4, pis = Math.pow(Math.max(0, Math.sin(t * q.w + q.ph)), 10), al = (1 - dis) * mix(0.55, 1, e), r = q.r * px;
          g.globalAlpha = al * (0.6 + 0.4 * pis); g.fillStyle = `rgb(${PO})`; g.beginPath(); g.arc(x, y, r, 0, T2); g.fill();
          if (pis > 0.15) { g.globalAlpha = 0.5 * pis * al; g.drawImage(brilho(), x - r * 5, y - r * 5, r * 10, r * 10); }
        }
        g.restore();
      }
      if (of > 0) ofuscados.forEach((quem, n) => { // o pó assentado nos olhos de quem está dentro
        const p = S.corpo(quem.id);
        if (!p) return;
        bolha(g, p[0], p[1] - quem.raio * 0.22, quem.raio * 0.8, NEV, 0.22 * of);
        g.save();
        for (const q of ASSENTA[n]) { const al = faixa(of, q.t * 0.7, q.t * 0.7 + 0.3); if (al <= 0) continue; g.globalAlpha = al * 0.85; g.fillStyle = `rgb(${q.c ? PO2 : PO})`; g.beginPath(); g.arc(p[0] + q.x, p[1] + q.y, q.r * px, 0, T2); g.fill(); }
        g.restore();
      });
      const u = faixa(t, TL - 0.6, TL), fo = 1 - faixa(t, TL + 0.1, TL + 0.5);
      if (de && u > 0 && fo > 0) soma(g, () => { bolha(g, mao[0], mao[1], de.raio * (0.3 + 0.45 * sai(u)), VERDE, 0.7 * u * fo); bolha(g, mao[0], mao[1], de.raio * 0.22, CLARO, 0.9 * u * fo); });
    },
  };
}
