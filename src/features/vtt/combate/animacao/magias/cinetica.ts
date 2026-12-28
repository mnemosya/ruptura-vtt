/** Estase (MG5A), Barreira Giratória (MG2A), Troca (MG6A) e Enterrada (MG7C): os números e as curvas das pranchetas. */

import { bolha, em, emVolta, entra, faixa, type G, type Gesto, girado, lente, lista, longe, luz, type Magia, mix, type Pessoa, type Pt, type Quadro, rnd, rumoDe, sai, soma, T2, unir, vai } from "./base";

const CAR = "224,69,95", CLA = "255,190,200";

/** Quem resistiu: a força se quebra em volta dele, sem levá-lo. */
export const quebra = (g: G, p: Pt, RT: number, px: number, v: number, n = 0, cor = CLA): void => {
  if (v <= 0 || v >= 1) return;
  g.lineCap = "round";
  for (let i = 0; i < 7; i++) { const a = i / 7 * T2 + n, r = RT * (1.2 + 1.0 * sai(v)); g.strokeStyle = `rgba(${cor},${0.8 * (1 - v)})`; g.lineWidth = 1.4 * px; g.beginPath(); g.arc(p[0], p[1], r, a, a + 0.35 * (1 - v)); g.stroke(); }
};

// ── Estase ──────────────────────────────────────────────────────────

const ESTASE_TL = 1.2;
const ARCOS = lista(13, (i) => ({ r: [0.76, 0.95, 1.14][i % 3], a: rnd(i * 3.1) * T2, l: 0.5 + 1.1 * rnd(i * 5.7) }));
/** O alvo sai do chão e o ar treme parado em volta. */
export function estase({ de, alvo, resistiu = false }: { de: Pessoa | null; alvo: Pessoa; resistiu?: boolean }): Magia {
  const TL = ESTASE_TL, RT = alvo.raio, ang = de ? rumoDe(de.em, alvo.em) : 0, cresce = RT / 0.4835;
  const PO = lista(30, (i) => { const a = rnd(i * 2.3) * T2, r = RT * 1.25 + 1.0 * rnd(i * 4.9); return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.8, vx: (rnd(i * 6.1) - 0.5) * 0.9, vy: (rnd(i * 8.3) - 0.5) * 0.7 }; });
  const preso = (t: number, TS: number) => (resistiu ? 0 : sai(faixa(t, TL, TL + 0.3)) * (1 - entra(faixa(t, TS, TS + 0.3))));
  const maos = (g: G, t: number, px: number, K: Pt, RK: number) => soma(g, () => { // a vibração carmesim da Cinética nas mãos
    const u = faixa(t, TL - 0.6, TL), f = 1 - faixa(t, TL, TL + 0.3);
    if (u <= 0 || f <= 0) return;
    const [x, y] = em(K, ang, RK * 1.2);
    bolha(g, x, y, RK * (0.5 + 0.4 * u), CAR, 0.6 * u * f); bolha(g, x, y, RK * 0.22, CLA, 0.9 * u * f);
    g.lineCap = "round";
    for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(${luz(CLA)},${0.6 * u * f * (1 - i * 0.25)})`; g.lineWidth = 1.2 * px; g.beginPath(); g.arc(x, y, RK * (0.45 + 0.2 * i) + 0.012 * Math.sin(t * 55 + i), ang - 0.9, ang + 0.9); g.stroke(); }
  });
  return {
    inicio: TL - 0.6, pronta: TL + 0.6, saida: 0.75, quieto: 3, ...(resistiu ? { dura: TL + 0.7 } : {}),
    caixa: (S) => unir(emVolta(S.corpo(alvo.id) ?? alvo.em, 2.5 * Math.max(1, cresce)), emVolta(de?.em ?? alvo.em, 1.2)),
    corpos: (S) => { const p = preso(S.t, S.fim); return new Map<string, Gesto>(p > 0 ? [[alvo.id, { alt: 0.6 * p }]] : []); },
    pinta(S) {
      const { t, px, chao: g, fim: TS } = S, p = preso(t, TS), c = S.corpo(alvo.id) ?? alvo.em, [x, y] = c;
      if (p > 0) { // o ar treme parado: ondas finas no chão em volta, que não andam
        const amp = 0.02 * p * (1 + 0.3 * Math.sin(t * 31)), R = 1.2 * cresce, ft = S.foto("chao", c, R + 0.1);
        if (ft) lente(g, ft, c, R, (z) => z + amp * Math.sin(z * 36 + 1.3) * Math.sin(Math.PI * faixa(z, RT * 0.8, R)), null, 22);
        bolha(g, x, y, 1.25 * cresce, CAR, 0.1 * p);
      }
      g.lineCap = "round";
      if (t > TL - 0.05 && t < TL + 0.22) { const u = faixa(t, TL - 0.05, TL + 0.22); g.strokeStyle = `rgba(${CLA},${0.8 * Math.sin(u * Math.PI)})`; g.lineWidth = 1.6 * px; g.beginPath(); g.arc(x, y, mix(1.7 * cresce, RT * 1.12, sai(u)), 0, T2); g.stroke(); } // a força se fecha sobre o alvo
      if (resistiu) quebra(g, c, RT, px, faixa(t, TL + 0.16, TL + 0.55));
      ARCOS.forEach((q, i) => { if (p <= 0) return; const r = q.r * cresce + 0.007 * Math.sin(t * 43 + i * 1.7); g.strokeStyle = `rgba(${i % 4 ? CAR : CLA},${p * (q.r < 0.8 ? 0.7 : q.r < 1 ? 0.5 : 0.32)})`; g.lineWidth = 1.2 * px; g.beginPath(); g.arc(x, y, r, q.a, q.a + q.l); g.stroke(); });
      if (!resistiu) PO.forEach((d, i) => { // a poeira que vinha solta para no ar
        const a = faixa(t, TL - 0.5, TL - 0.1) * (1 - faixa(t, TS + 0.1, TS + 0.7));
        if (a <= 0) return;
        const dt = t < TL ? t - TL : t > TS ? t - TS : 0, tr = dt ? 0 : 0.006 * Math.sin(t * 37 + i);
        g.fillStyle = `rgba(255,220,226,${0.75 * a})`; g.beginPath(); g.arc(x + d.x + d.vx * dt + tr, y + d.y + d.vy * dt + (t > TS ? 0.5 * dt * dt : 0), (i % 3 ? 1 : 1.5) * px, 0, T2); g.fill();
      });
      bolha(g, x + 0.15, y + 0.38, RT * 1.35, "2,7,11", 0.6 * p); // a sombra fica no chão
      if (de) maos(S.cima, t, px, de.em, de.raio);
    },
  };
}

// ── Barreira Giratória ──────────────────────────────────────────────

const GIRA_TL = 1.2;
/** O chão escorrega em volta de quem conjurou e a poeira é levada numa direção só. */
export function giratoria({ de, raio: R = 2, empurrados }: { de: Pessoa; raio?: number; empurrados: readonly { quem: Pessoa; ate: Pt }[] }): Magia {
  const TL = GIRA_TL, RT = de.raio, emp = (t: number) => sai(faixa(t, TL + 0.06, TL + 0.48)), k = R / 2;
  /** Onde ele para: onde está de verdade, se já saiu do lugar. */
  const parada = (S: Pick<Quadro, "lugar">, e: (typeof empurrados)[number]): Pt => { const l = S.lugar(e.quem.id); return l && longe(l, e.quem.em) > 0.3 ? l : e.ate; };
  const maos = (g: G, c: Pt, t: number, px: number) => soma(g, () => { // a vibração carmesim da Cinética antes de soltar
    const u = faixa(t, TL - 0.6, TL), f = 1 - faixa(t, TL, TL + 0.25);
    if (u <= 0 || f <= 0) return;
    bolha(g, c[0], c[1], RT * (1.3 + 0.5 * u), CAR, 0.3 * u * f);
    g.lineCap = "round";
    for (let i = 0; i < 3; i++) { const r = RT * (1.16 + 0.2 * i) + 0.015 * Math.sin(t * 50 + i * 2), a = t * 4 + i * 2.1; g.strokeStyle = `rgba(${luz(CLA)},${0.65 * u * f * (1 - i * 0.25)})`; g.lineWidth = 1.2 * px; g.beginPath(); g.arc(c[0], c[1], r, a, a + 1.2 + u * 2.6); g.stroke(); }
  });
  const empurrao = (g: G, V0: Pt, V1: Pt, rv: number, t: number, px: number) => soma(g, () => { // o tranco em quem estava dentro
    const u = faixa(t, TL + 0.06, TL + 0.6);
    if (u <= 0 || u >= 1) return;
    const a = 1 - u, D = longe(V0, V1), ang = D > 0.05 ? rumoDe(V0, V1) : rumoDe(de.em, V0), vx = V0[0] + D * emp(t);
    girado(g, V0, ang, () => {
      g.lineCap = "round";
      bolha(g, V0[0] + 0.45, V0[1], rv * 1.2, CLA, 0.75 * (1 - faixa(u, 0, 0.35)));
      if (D <= 0.05) return;
      for (let i = -1; i <= 1; i++) { const x = vx - rv * 1.15, y = V0[1] + i * 0.27; g.strokeStyle = `rgba(${luz(CLA)},${0.6 * a})`; g.lineWidth = 1.4 * px; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1.2 * a * (1 - Math.abs(i) * 0.35), y); g.stroke(); }
      if (u > 0.7) { const v = (u - 0.7) / 0.3; g.strokeStyle = `rgba(214,200,196,${0.5 * (1 - v)})`; g.lineWidth = 1.2 * px; g.beginPath(); g.arc(V0[0] + D, V0[1], rv * (1.05 + 0.5 * v), -0.9, 0.9); g.stroke(); }
    });
  });
  return {
    inicio: TL - 0.6, pronta: TL + 0.7, saida: 0.62, quieto: 3,
    caixa: (S) => unir(emVolta(S.corpo(de.id) ?? de.em, R + 0.3), ...empurrados.flatMap((e) => [emVolta(e.quem.em, 1.6), emVolta(e.ate, 1.6)])),
    corpos(S) {
      const m = new Map<string, Gesto>(), e = emp(S.t);
      if (S.t < TL + 0.7) for (const x of empurrados) {
        const V0 = x.quem.em, V1 = parada(S, x);
        m.set(x.quem.id, { base: V0, dx: (V1[0] - V0[0]) * e, dy: (V1[1] - V0[1]) * e, rot: e > 0 && e < 1 ? Math.sin(e * 10) * 0.3 * (1 - e) : 0, semPlacas: e > 0 && e < 0.98 && longe(V0, V1) > 0.3 });
      }
      return m;
    },
    pinta(S) {
      const { t, px, chao: g } = S, abre = sai(faixa(t, TL, TL + 0.35)), f = abre * (1 - faixa(t, S.fim, S.fim + 0.6)), c = S.corpo(de.id) ?? de.em, [x, y] = c, Ro = R * abre;
      if (f > 0) {
        // o chão escorrega: a faixa de fora é torcida para o lado em que a poeira corre
        const tw = f * (0.3 + 0.08 * Math.sin(t * 1.4)), ft = S.foto("chao", c, R + 0.1);
        if (ft) lente(g, ft, c, Ro, null, (z) => tw * Math.sin(Math.PI * faixa(z, Ro * 0.5, Ro)), 26);
        const h = g.createRadialGradient(x, y, Ro * 0.5, x, y, Ro); h.addColorStop(0, `rgba(${CAR},0)`); h.addColorStop(0.6, `rgba(${CAR},${0.07 * f})`); h.addColorStop(0.965, `rgba(${CAR},${0.19 * f})`); h.addColorStop(1, `rgba(${CAR},0)`);
        g.fillStyle = h; g.beginPath(); g.arc(x, y, Ro, 0, T2); g.fill();
        g.lineCap = "round";
        for (let i = 0; i < 84; i++) { // poeira: riscos curtos, todos no mesmo sentido, mais rápidos por fora
          const q = rnd(i * 1.9), r = (1.06 + 0.92 * q) * abre * k, w = 1.5 + 1.5 * q + 0.5 * rnd(i * 3.3), a = rnd(i * 7.7) * T2 + t * w, L = 0.14 + 0.3 * rnd(i * 5.1) + 0.12 * q, al = Math.sin(((t * 0.33 + rnd(i * 2.7)) % 1) * Math.PI), car = i % 4 === 0;
          g.strokeStyle = `rgba(${car ? CLA : "226,212,204"},${(car ? 0.6 : 0.42) * al * f})`; g.lineWidth = (car ? 1.5 : 1.1) * px; g.beginPath(); g.arc(x, y, r, a - L, a); g.stroke();
        }
        g.strokeStyle = `rgba(${CAR},${0.5 * f})`; g.lineWidth = 1.2 * px; g.beginPath(); g.arc(x, y, Ro, 0, T2); g.stroke();
      }
      for (const e of empurrados) empurrao(g, e.quem.em, parada(S, e), e.quem.raio, t, px);
      maos(S.cima, c, t, px);
    },
  };
}

// ── Troca ───────────────────────────────────────────────────────────

const TROCA_TL = 1.3, TROCA_DUR = 0.34;
/** Os dois viram riscos e se cruzam num clarão. Se alguém resistiu, tentam sair e ficam. */
export function troca({ de, a: um, b: dois, resistiu }: { de: Pessoa | null; a: Pessoa; b: Pessoa; resistiu: boolean }): Magia {
  const TL = TROCA_TL, dur = TROCA_DUR, A0 = um.em, B0 = dois.em, dx = B0[0] - A0[0], dy = B0[1] - A0[1], D = Math.hypot(dx, dy) || 1, nx = -dy / D, ny = dx / D, dir = Math.atan2(dy, dx);
  const pt = (s: number, l = 0): Pt => [A0[0] + dx * s + nx * l, A0[1] + dy * s + ny * l]; // ponto da linha entre os dois (0 a 1), l metros para o lado
  const olha = de ? rumoDe(de.em, pt(0.5)) : 0, RT = (um.raio + dois.raio) / 2;
  const maos = (g: G, t: number) => de && soma(g, () => {
    const u = faixa(t, TL - 0.7, TL), f = 1 - faixa(t, TL, TL + 0.3);
    if (u <= 0 || f <= 0) return;
    const [x, y] = em(de.em, olha, de.raio * 1.2);
    bolha(g, x, y, de.raio * (0.5 + 0.4 * u), CAR, 0.6 * u * f); bolha(g, x, y, de.raio * 0.22, CLA, 0.9 * u * f);
  });
  // as forças opostas que envolvem cada alvo: dois arcos que giram, um para cada lado
  const halo = (g: G, p: Pt, R: number, t: number, px: number, a: number, sent: number) => {
    if (a <= 0) return;
    soma(g, () => bolha(g, p[0], p[1], R * 1.8, CAR, 0.3 * a));
    g.lineCap = "round";
    for (let i = 0; i < 2; i++) { const b = sent * t * 5 + i * Math.PI + (sent > 0 ? 0 : 1); g.strokeStyle = `rgba(${i ? CAR : CLA},${0.85 * a})`; g.lineWidth = 1.5 * px; g.beginPath(); g.arc(p[0], p[1], R * (1.16 + 0.12 * i), b, b + 1.9); g.stroke(); }
  };
  const pouso = (g: G, p: Pt, R: number, px: number, v: number) => { if (v <= 0 || v >= 1) return; g.strokeStyle = `rgba(${CLA},${0.7 * (1 - v)})`; g.lineWidth = 1.4 * px; g.beginPath(); g.arc(p[0], p[1], R * (1.05 + 0.75 * sai(v)), 0, T2); g.stroke(); };
  const andou = (t: number) => (resistiu ? 0.06 * Math.sin(Math.PI * faixa(t, TL, TL + 0.36)) : vai(faixa(t, TL, TL + dur)));
  return {
    inicio: TL - 0.7, pronta: TL + dur + 0.4, saida: 0, dura: TL + dur + 0.75, quieto: 1.47,
    caixa: () => unir(emVolta(A0, 2), emVolta(B0, 2), emVolta(pt(0.5), 1.6), emVolta(de?.em ?? A0, 1.4)),
    corpos({ t }) {
      if (t >= TL + dur + 0.3) return new Map();
      const s = andou(t), k = resistiu ? 0 : Math.sin(Math.PI * s), lat = 0.3 * Math.sin(Math.PI * s);
      const gesto = (q: (s: number, l?: number) => Pt, sn: number): Gesto => {
        const o = q(0), p = q(s, sn * lat), fantasmas: NonNullable<Gesto["fantasmas"]> = [];
        if (k > 0.05) for (let j = 5; j >= 1; j--) { const sj = s - j * 0.045; if (sj <= 0) continue; const e = q(sj, sn * 0.3 * Math.sin(Math.PI * sj)); fantasmas.push({ dx: e[0] - o[0], dy: e[1] - o[1], alfa: 0.3 - j * 0.045 }); }
        return { base: o, dx: p[0] - o[0], dy: p[1] - o[1], ...(k ? { amassa: { angulo: dir, x: 1 + 0.5 * k, y: 1 - 0.18 * k } } : {}), fantasmas, semPlacas: k > 0.2 };
      };
      return new Map([[dois.id, gesto((s, l = 0) => pt(1 - s, l), -1)], [um.id, gesto(pt, 1)]]);
    },
    pinta(S) {
      const { t, px, chao: g } = S, s = andou(t), lat = 0.3 * Math.sin(Math.PI * s), pa = pt(s, lat), pb = pt(1 - s, -lat), conj = faixa(t, TL - 0.7, TL) * (1 - faixa(t, TL, TL + (resistiu ? 0.2 : 0.12)));
      if (conj > 0) { g.strokeStyle = `rgba(${CAR},${0.4 * conj})`; g.lineWidth = 1.2 * px; g.setLineDash([4 * px, 5 * px]); g.beginPath(); const m = 0.5 * faixa(t, TL - 0.7, TL - 0.1), a = pt(m), b = pt(1 - m); g.moveTo(A0[0], A0[1]); g.lineTo(a[0], a[1]); g.moveTo(B0[0], B0[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]); }
      soma(g, () => { // os riscos: cada um deixa um rastro que se apaga da cauda para a ponta
        const v = faixa(t, TL + dur, TL + dur + 0.4);
        if (resistiu || t < TL || v >= 1) return;
        g.lineCap = "round";
        for (const [sn, q] of [[1, true], [-1, false]] as const) {
          const cau = Math.max(v, s - 0.55), a = q ? pt(cau, sn * 0.3 * Math.sin(Math.PI * cau)) : pt(1 - cau, sn * 0.3 * Math.sin(Math.PI * cau)), b = q ? pa : pb, h = g.createLinearGradient(a[0], a[1], b[0], b[1]);
          h.addColorStop(0, `rgba(${luz(CAR)},0)`); h.addColorStop(1, `rgba(${luz(CAR)},${0.5 * (1 - v)})`); g.strokeStyle = h; g.lineWidth = RT * 1.15; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
          const l = g.createLinearGradient(a[0], a[1], b[0], b[1]); l.addColorStop(0, `rgba(${luz(CLA)},0)`); l.addColorStop(1, `rgba(${luz(CLA)},${0.7 * (1 - v)})`); g.strokeStyle = l; g.lineWidth = 1.5 * px; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        }
        const f = 1 - Math.abs(s - 0.5) / 0.24;
        if (f > 0) { const m = pt(0.5); bolha(g, m[0], m[1], 1.25, CAR, 0.7 * f); bolha(g, m[0], m[1], 0.6, "255,232,236", 0.9 * f); }
      });
      if (!resistiu) { pouso(g, B0, um.raio, px, faixa(t, TL + dur - 0.04, TL + dur + 0.32)); pouso(g, A0, dois.raio, px, faixa(t, TL + dur - 0.04, TL + dur + 0.32)); }
      halo(g, pa, um.raio, t, px, conj, 1); halo(g, pb, dois.raio, t, px, conj, -1);
      if (resistiu) [um, dois].forEach((x, n) => quebra(g, x.em, x.raio, px, faixa(t, TL + 0.16, TL + 0.55), n));
      maos(S.cima, t);
    },
  };
}

// ── Enterrada ───────────────────────────────────────────────────────

const TC = 0.5, TG = 1.1, TV = 1.5, TB = 1.72, TQ = 1.62, TF = 6.2; // conjura, agarra, lança, bate na parede, bate no chão, as marcas somem
/** Quando o golpe pega: contra a parede, contra o chão ou em quem resistiu. */
export const ENTERRADA = { parede: TB, chao: TQ, resistiu: TG + 0.26 } as const;
const RACHAS = lista(8, (i): Pt[] => { const L = 0.55 + 0.55 * rnd(i * 7.7), ps: Pt[] = [[0, 0]]; let x = 0, y = 0, b = Math.PI + (i / 7 - 0.5) * 2.7 + (rnd(i * 3.1) - 0.5) * 0.2; for (let j = 0; j < 4; j++) { b += (rnd(i * 9 + j * 2.3) - 0.5) * 0.9; x += Math.cos(b) * L / 4; y += Math.sin(b) * L / 4; ps.push([x, y]); } return ps; });
/** A força se fecha em volta do alvo, carrega e solta na batida: contra a parede, até `ate`, ou contra o chão, no mesmo lugar. */
export function enterrada({ de, alvo, ate, parede, resistiu }: { de: Pessoa | null; alvo: Pessoa; /** Onde ele para; `null` no chão. */ ate: Pt | null; /** Há mesmo uma parede ali. */ parede: boolean; resistiu: boolean }): Magia {
  const RT = alvo.raio, P0 = alvo.em, ang = de ? rumoDe(de.em, P0) : 0, mao = de && em(de.em, ang, de.raio * 1.25), voa = !resistiu && !!ate;
  const RACHAS_C = lista(11, (i): Pt[] => { const b0 = i / 11 * T2 + (rnd(i * 3.7) - 0.5) * 0.35, L = RT * 0.25 + 0.25 + 0.3 * rnd(i * 6.1); let x = Math.cos(b0) * RT * 0.8, y = Math.sin(b0) * RT * 0.8; const ps: Pt[] = [[x, y]]; for (let j = 0; j < 4; j++) { const b = b0 + (rnd(i * 9 + j * 2.3) - 0.5) * 1.1; x += Math.cos(b) * L / 4; y += Math.sin(b) * L / 4; ps.push([x, y]); } return ps; });
  // o brilho carmesim da Cinética na mão, com o ar vibrando em volta
  const maos = (g: G, t: number, px: number) => mao && soma(g, () => {
    const u = faixa(t, TC, TG), f = 1 - faixa(t, TB, TB + 0.3), R = de!.raio;
    if (u <= 0 || f <= 0) return;
    bolha(g, mao[0], mao[1], R * (0.35 + 0.4 * sai(u)), CAR, 0.6 * u * f); bolha(g, mao[0], mao[1], R * 0.22, CLA, 0.9 * u * f);
    g.lineWidth = 1.2 * px;
    for (let i = 0; i < 3; i++) { const v = (t * 2.4 + i / 3) % 1; g.strokeStyle = `rgba(${luz(CAR)},${0.55 * (1 - v) * u * f})`; g.beginPath(); g.arc(mao[0], mao[1], R * (0.3 + 0.8 * v), 0, T2); g.stroke(); }
  });
  const poeira = (g: G, x: number, y: number, u: number, n: number, dir: number, abre: number, alc: number, sem = 0, r0 = 0) => { if (u < 0 || u > 1.4) return; for (let i = 0; i < n; i++) { const v = u / (0.7 + 0.7 * rnd(sem + i * 2.1)); if (v >= 1) continue; const a = dir + (rnd(sem + i * 5.3) - 0.5) * abre, r = r0 + alc * (0.15 + 0.85 * rnd(sem + i * 3.7)) * sai(v); bolha(g, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.14 + 0.3 * v, "150,166,176", 0.3 * (1 - v)); } };
  const lascas = (g: G, o: Pt, u: number, n: number, dir: number, abre: number, r0: number, alc: number) => { for (let i = 0; i < n; i++) { const v = u / (0.35 + 0.4 * rnd(i * 2.7)); if (v < 0 || v >= 1) continue; const a = dir + (rnd(i * 6.1) - 0.5) * abre, r = r0 + (0.3 + 0.7 * rnd(i * 4.9)) * alc * sai(v); bolha(g, o[0] + Math.cos(a) * r, o[1] + Math.sin(a) * r, 0.035, "205,222,232", 1 - v); } };
  // rachaduras que crescem a partir do começo de cada linha
  const trinca = (g: G, px: number, rachas: readonly Pt[][], o: Pt, cres: number, a: number) => {
    g.save(); g.translate(o[0], o[1]); g.lineCap = "round"; g.lineJoin = "round";
    for (const [w, cor, d] of [[2.4, `rgba(3,9,14,${0.85 * a})`, 0], [1, `rgba(190,214,226,${0.32 * a})`, 1]] as const) { g.strokeStyle = cor; g.lineWidth = w * px; g.beginPath(); rachas.forEach((ps) => ps.forEach((p, i) => { const x = mix(ps[0][0], p[0], cres) + d * px, y = mix(ps[0][1], p[1], cres) - d * px; if (i) g.lineTo(x, y); else g.moveTo(x, y); })); g.stroke(); }
    g.restore();
  };
  const garra = (g: G, x: number, y: number, fecha: number, solta: number, gira: number, op = 1, esc = 1) => { // três arcos que apertam o token
    if (fecha <= 0 || solta >= 1) return;
    const r = (mix(RT * 2.3, RT * 1.17, sai(fecha)) + solta * RT * 1.1) * esc, a = Math.min(1, fecha * 3) * (1 - solta) * op, meio = 0.6 + 0.14 * (1 - fecha);
    g.save(); g.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const b = i * T2 / 3 + 0.5 + gira;
      for (const [w, cor] of [[0.2, `rgba(${CAR},${0.22 * a})`], [0.085, `rgba(${CAR},${0.95 * a})`], [0.024, `rgba(${CLA},${0.9 * a})`]] as const) { g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, b - meio, b + meio); g.stroke(); }
      for (const s of [-1, 1]) { const e = b + s * meio; g.strokeStyle = `rgba(${CAR},${0.95 * a})`; g.lineWidth = 0.07; g.beginPath(); g.moveTo(x + Math.cos(e) * r, y + Math.sin(e) * r); g.lineTo(x + Math.cos(e + s * 0.14) * (r - RT * 0.3), y + Math.sin(e + s * 0.14) * (r - RT * 0.3)); g.stroke(); } // as pontas viram para dentro
    }
    g.restore();
  };
  const fechou = (t: number) => faixa(t, TG, TG + (voa ? 0.26 : 0.2));
  /** Onde ele cai: onde está de verdade, se já saiu do lugar. */
  const P1de = (S: Pick<Quadro, "lugar">): Pt => { const l = S.lugar(alvo.id); return l && longe(l, P0) > 0.3 ? l : ate!; };
  // o lançamento contra a parede: acelera até ela e quica um pouco
  const voo = (t: number, D: number) => { const u = faixa(t, TV, TB); return { u, x: mix(0, D, u * u) - (t > TB ? 0.14 * Math.sin(Math.PI * faixa(t, TB, TB + 0.24)) : 0) }; };
  const alturaNoChao = (t: number) => sai(faixa(t, TG + 0.12, TG + 0.34)) * (1 - entra(faixa(t, TV, TQ)));

  function noChao(S: Quadro) { // os arcos apertam, erguem bem alto e empurram para baixo; soltam na batida
    const { t, px, chao: b, cima: g } = S, fecha = fechou(t), d = faixa(t, TV, TQ), alto = alturaNoChao(t), solta = faixa(t, TQ, TQ + 0.3), bate = t - TQ, cres = faixa(t, TQ, TQ + 0.1), am = cres * (1 - faixa(t, TF, TF + 0.5));
    if (am > 0) { trinca(b, px, RACHAS_C, P0, cres, am); b.strokeStyle = `rgba(3,9,14,${0.6 * am})`; b.lineWidth = 1.6 * px; b.lineCap = "round"; for (const q of [0.3, 2.2, 4.4]) { b.beginPath(); b.arc(P0[0], P0[1], RT * 1.13, q, q + 1.1); b.stroke(); } }
    maos(b, t, px);
    soma(b, () => { if (bate > 0 && bate < 0.2) bolha(b, P0[0], P0[1], RT * 2, CLA, 0.6 * (1 - bate / 0.2)); });
    if (d > 0 && bate < 0.15) { const a = 0.22 * (1 - faixa(t, TQ, TQ + 0.15)); garra(b, P0[0], P0[1], 1, 0, t * 2, a, 1.21); garra(b, P0[0], P0[1], 1, 0, t * 2, a, 1.1); } // de onde a garra veio, lá em cima
    garra(g, P0[0], P0[1], fecha, solta, t * 2, 1, 1 + 0.21 * alto);
    soma(g, () => lascas(g, P0, bate, 12, 0, T2, RT * 0.9, 0.5));
    poeira(g, P0[0], P0[1], bate, 14, 0, T2, 0.5, 0, RT * 0.85);
  }
  function naParede(S: Quadro) {
    const { t, px, chao: b, cima: g } = S, P1 = P1de(S), D = longe(P0, P1), gi = rumoDe(P0, P1), x1 = P0[0] + D, BAT: Pt = [x1 + RT * 0.95, P0[1]], v = voo(t, D), fecha = fechou(t), solta = faixa(t, TB, TB + 0.3), cres = faixa(t, TB, TB + 0.1), am = cres * (1 - faixa(t, TF, TF + 0.5));
    girado(b, P0, gi, () => {
      if (am <= 0) return;
      trinca(b, px, RACHAS, BAT, cres, am);
      if (parede) { b.strokeStyle = `rgba(3,9,14,${0.9 * am})`; b.lineWidth = 2 * px; b.lineCap = "round"; b.beginPath(); [-0.3, -0.12, 0.1, 0.28].forEach((d, i) => { b.moveTo(BAT[0] - 0.04, BAT[1] + d); b.lineTo(BAT[0] + 0.12, BAT[1] + d + (i % 2 ? 0.05 : -0.04)); }); b.stroke(); }
    });
    maos(b, t, px);
    girado(b, P0, gi, () => { if (v.u > 0 && v.u < 1) for (let j = 2; j >= 1; j--) { const q = Math.max(0, v.u - j * 0.13); garra(b, P0[0] + D * q * q, P0[1], 1, 0, t * 2, 0.22); } });
    girado(g, P0, gi, () => {
      garra(g, P0[0] + v.x, P0[1], fecha, solta, t * 2);
      soma(g, () => { const u = t - TB; if (u > 0 && u < 0.22) { bolha(g, BAT[0], BAT[1], RT * 1.7, CLA, 0.7 * (1 - u / 0.22)); bolha(g, BAT[0], BAT[1], RT * 2.2, CAR, 0.3 * (1 - u / 0.22)); } lascas(g, BAT, u, 12, Math.PI, 2.4, 0, 1.3); });
      poeira(g, BAT[0], BAT[1], t - TB, 12, Math.PI, 2.5, 1.25); poeira(g, x1, P0[1], t - TB - 0.2, 7, Math.PI, 6.3, 0.8, 40);
    });
  }
  return {
    inicio: TC, pronta: TB + 1, saida: 0, dura: resistiu ? TG + 0.8 : TF + 0.5, quieto: resistiu ? TG + 0.2 : 1.76,
    caixa: (S) => unir(emVolta(P0, 2.4), ...(voa ? [emVolta(ate!, 2.4), emVolta(S.corpo(alvo.id) ?? ate!, 2.4)] : []), ...(mao ? [emVolta(mao, 0.8)] : [])),
    parada: ({ t }) => t > TB + 1.8 && t < TF,
    corpos(S) {
      const { t } = S, m = new Map<string, Gesto>(), fecha = fechou(t);
      if (resistiu) { const s = faixa(t, TG + 0.26, TG + 0.5); if (fecha > 0 && s < 1) m.set(alvo.id, { esc: 1 - 0.07 * sai(fecha) * (1 - s) }); }
      else if (voa && t < TB + 0.35) {
        const P1 = P1de(S), D = longe(P0, P1), gi = rumoDe(P0, P1), v = voo(t, D), cai = entra(faixa(t, TB, TB + 0.2)), solta = faixa(t, TB, TB + 0.3);
        m.set(alvo.id, { base: P0, dx: Math.cos(gi) * v.x, dy: Math.sin(gi) * v.x, alt: 0.5 * sai(fecha) * (1 - cai), esc: 1 - 0.07 * sai(fecha) * (1 - solta), semPlacas: v.u > 0 && v.u < 1 });
      } else if (!voa && t < TQ + 0.35) {
        const alto = alturaNoChao(t), solta = faixa(t, TQ, TQ + 0.3);
        m.set(alvo.id, { alt: alto + (t > TQ ? 0.1 * Math.sin(Math.PI * faixa(t, TQ, TQ + 0.22)) : 0), esc: (1 - 0.07 * sai(fecha) * (1 - solta)) * (1 + 0.1 * alto) });
      }
      return m;
    },
    pinta(S) {
      if (voa) return naParede(S);
      if (!resistiu) return noChao(S);
      const { t, px, chao: b, cima: g } = S;
      maos(b, t, px);
      garra(g, P0[0], P0[1], fechou(t), faixa(t, TG + 0.26, TG + 0.56), t * 2);
      quebra(g, P0, RT, px, faixa(t, TG + 0.26, TG + 0.65));
    },
  };
}
