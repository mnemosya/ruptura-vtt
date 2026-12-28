/**
 * O desenho de cada arma, das pranchetas ATP-ArmasDeFogo, ATN-CorpoACorpo e
 * ATF-Armas. O caminho, os tempos e o corpo de cada um vêm do motor; aqui só
 * se pinta o instante `s`.
 */

import { type Fogo, fogoDe, MORDE, naMaoDe, type NoCaminho, noCaminhoDe } from "./cenas";
import { choque, estojo, flecha, haste, lamina, machado, martelo, motosserra } from "./figuras";
import { acaso, type CenaMontada, deQuemAtaca, type Disparo, lim, mordida, sai, sv } from "./motor";
import { disparoNoAr, disparoNoChao, ehDoArsenal, FLECHAS_ESPECIAIS, type TiroDoArsenal } from "./estouros";
import { ELEMENTOS, rajadaNoAr, rajadaNoChao, type TiroElemental } from "./magias/rajadas";
import {
  AMB, AZU, baque, boca, BRA, chegou, CIN, clarao, curva, dali, desvio, escudo, faiscas, fio, GEL, INTEIRO, larguraDoTiro, linha, meio, naCobertura, type NaTela, noCaminho, nuvem, pegou, type Pt, QUE, rachas,
  rastro, rebate, resvala, risco, SAN, soma, type Tamanhos, type Tela, T2, virado, type Vista,
} from "./pincel";

/** Quem ataca, na tela: onde está, quanto o corpo saiu do lugar e o raio dele. */
export interface DeQuem { A: Pt; des: Pt; raio: number }
type Tiro = { h: Disparo; n: NaTela };
const naOrdem = (alvos: readonly NaTela[]): Tiro[] => alvos.flatMap((n) => n.l.tiros.map((h) => ({ h, n }))).sort((a, b) => a.h.n - b.h.n);
/** O caminho todo: até o alvo ou, se passou dele, até sumir. Sem desvio, quem passa vai numa reta só. */
const inteiro = (ida: readonly Pt[], alem: Pt | null, desvia: boolean): readonly Pt[] => (!alem ? ida : desvia ? [...ida, alem] : [...ida.slice(0, -1), alem]);
const angulo = (u: Pt) => Math.atan2(u[1], u[0]);

// ── Armas de fogo ───────────────────────────────────────────────────

function fogo(g: Tela, f: Fogo, s: number, t: Tamanhos, v: Vista, alvos: readonly NaTela[], { A, des, raio: ra }: DeQuem) {
  const { rt, k, w } = t, larg = larguraDoTiro(t) * f.largura, comp = k * f.risco;
  for (const { h, n } of naOrdem(alvos)) {
    const { l, B, raio } = n, { fim, angulo: fi } = l, z = s - h.t0, sh = s - h.t1, voo = h.t1 - h.t0, graos = h.graos ?? [h], ultimo = graos.length - 1, cano = soma(v.P(h.ida[0]), des), u: Pt = [l.cano.x, l.cano.y];
    if (fim === "bloqueia") escudo(g, n.Bm, raio, fi, t, sh);
    if (z < 0) continue;
    graos.forEach((c, i) => {
      const ida = [cano, ...c.ida.slice(1).map(v.P)], p1 = ida[ida.length - 1], st = ultimo ? z - acaso(i, 2) * 0.008 : z;
      if (st < 0) return;
      const passou = c.alem !== null, todo = inteiro(ida, c.alem && v.P(c.alem), fim === "desvia"), x = passou ? st / (h.t2 - h.t0) : st / voo;
      if (x < 1) risco(g, todo, x, comp, larg, passou ? 1 - sv((x - 0.7) / 0.3) : 1);
      if (st >= voo && st < voo + 0.14) risco(g, todo, Math.min(x, 1), INTEIRO, larg * 0.5, 0.4 * (1 - (st - voo) / 0.14));
      // Da carga de chumbo, só o primeiro e o último grão marcam onde pegou.
      if (i && i < ultimo) return;
      if (fim === "acerta") pegou(g, p1, fi, n, t, sh);
      else if (fim === "cobre") naCobertura(g, soma(p1, n.dcv), fi, t, sh);
      else if (fim === "bloqueia") rebate(g, p1, fi, t, sh);
      else if (fim === "desvia") resvala(g, p1, fi, t, sh);
    });
    boca(g, cano, angulo(u), { ...t, rt: rt * f.boca }, z);
    if (f.estojo !== null) estojo(g, A, u, ra, t, z - f.estojo, h.n);
    if (fim !== "acerta") continue;
    if (f.fura) faiscas(g, dali(B, virado(fi), raio), fi, t, sh, QUE, [[-0.3, 0.9, 2], [0, 1.3, 2.2], [0.3, 0.9, 2]], 0.2);
    if (ultimo) baque(g, dali(B, virado(fi), -raio), fi, t, sh, 0.8);
  }
  const [n] = alvos, [h] = n.l.tiros, u: Pt = [n.l.cano.x, n.l.cano.y], cano = soma(v.P(h.ida[0]), des);
  if (f.fumo) nuvem(g, dali(cano, u, rt * 0.4), rt * f.fumo, s - h.t0 - 0.03, 0.45, CIN, 6, 2, 0.3);
  if (!f.mira) return;
  // Antes, a mira no alvo; no disparo, três anéis de ar abrem no caminho.
  const [parada, ...resto] = h.ida.map(v.P), fimDela = n.l.fim === "cobre" ? resto[resto.length - 1] : dali(n.B, virado(n.l.angulo), -n.raio), ate = [...resto.slice(0, -1), fimDela], q = s - h.t0;
  if (q < 0) {
    const a = sv((q + 0.42) / 0.2);
    g.lineCap = "butt"; g.strokeStyle = `rgba(${SAN},${0.55 * a})`; g.lineWidth = w;
    ate.forEach((p, i) => linha(g, i ? ate[i - 1] : parada, p));
    g.fillStyle = `rgba(${SAN},${a})`; g.beginPath(); g.arc(fimDela[0], fimDela[1], 2.4 * w, 0, T2); g.fill();
  }
  for (let i = 1; i <= 3; i++) {
    const z = q - (h.t1 - h.t0) * i / 4, e = z / 0.3;
    if (z < 0 || z > 0.3) continue;
    const { p, u: r } = noCaminho([cano, ...ate], i / 4);
    g.strokeStyle = `rgba(${BRA},${0.7 * (1 - e)})`; g.lineWidth = 1.6 * w; g.beginPath(); g.ellipse(p[0], p[1], rt * 0.12 * (1 + 2 * e), rt * (0.25 + 0.9 * sai(e)), angulo(r), 0, T2); g.stroke();
  }
}

// ── Feixe, descarga e o que voa ─────────────────────────────────────

/** A linha inteira aparece de uma vez, branca de quente, e afina. */
function feixe(g: Tela, ps: readonly Pt[], t: Tamanhos, st: number) {
  const a = 1 - st / 0.17, larg = larguraDoTiro(t);
  if (a <= 0) return;
  fio(g, ps, "255,150,70", 0.32 * a, larg * (2.5 + 5 * a));
  fio(g, ps, AMB, 0.75 * a, larg * (1 + 1.6 * a));
  fio(g, ps, BRA, a, larg * (0.3 + 0.9 * a));
  clarao(g, ps[0], t.rt * (0.34 + 0.2 * a), [[0, `rgba(${BRA},${a})`], [0.5, `rgba(${AMB},${0.5 * a})`], [1, `rgba(${AMB},0)`]]);
}
/** Um arco elétrico que treme: muda de desenho a cada 30 ms. */
function descarga(g: Tela, ps: readonly Pt[], t: Tamanhos, st: number) {
  const a = 1 - st / 0.19, { k, w } = t, larg = larguraDoTiro(t), q = Math.floor(st / 0.03), N = 11;
  if (a <= 0) return;
  const pts = Array.from({ length: N + 1 }, (_, i) => { const x = i / N, { p, u } = noCaminho(ps, x); return dali(p, u, 0, (acaso(i, q) - 0.5) * 2 * k * 0.2 * Math.sin(Math.PI * x)); });
  g.save(); g.shadowColor = `rgba(${AZU},.9)`; g.shadowBlur = 12 * a * t.b; fio(g, pts, AZU, 0.8 * a, larg * 2.2); g.restore();
  fio(g, pts, BRA, a, larg * 0.8);
  // Um ramo curto que escapa no meio do caminho.
  const j = 3 + Math.floor(acaso(7, q) * 5), { u } = noCaminho(ps, j / N), d = virado(angulo(u) + (acaso(9, q) > 0.5 ? 1 : -1) * (0.7 + acaso(3, q) * 0.5)), L = k * (0.28 + 0.3 * acaso(5, q));
  fio(g, [pts[j], dali(dali(pts[j], d, L * 0.55), u, 0, 3 * w), dali(pts[j], d, L)], GEL, 0.8 * a, larg * 0.7);
}

/** A faca, a machadinha ou a flecha: no ar, cravada ou batendo no escudo. */
function objeto(g: Tela, arma: "faca" | "machadinha" | "flecha", voo: NoCaminho, { h, n }: Tiro, t: Tamanhos, v: Vista, s: number, especial = false) {
  const { l } = n, { rt, k } = t, st = s - h.t0, sh = s - h.t1, x = st / (h.t1 - h.t0), larg = larguraDoTiro(t), ida = h.ida.map(v.P), gira = arma !== "flecha";
  // A machadinha entra um pouco no alvo.
  if (arma === "machadinha" && l.fim === "acerta") ida[ida.length - 1] = dali(ida[ida.length - 1], virado(l.angulo), rt * 0.1);
  const p1 = ida[ida.length - 1], volta = (fi: number) => (arma === "machadinha" ? fi + (x - 1) * T2 * 2 : arma === "faca" ? fi + st * 62 : fi);
  const por = (p: Pt, fi: number, o: number, cravada: boolean) => { if (arma === "flecha") flecha(g, p, fi, t, o, cravada); else (arma === "faca" ? lamina : machado)(g, p, fi, t, o); };
  if (h.alem || sh < 0) {
    const todo = inteiro(ida, h.alem && v.P(h.alem), l.fim === "desvia"), y = st / ((h.alem ? h.t2 : h.t1) - h.t0), o = h.alem ? 1 - sv((y - 0.7) / 0.3) : 1;
    if (y >= 1) return;
    const { p, u, reto } = noCaminho(todo, y);
    if (arma === "machadinha") risco(g, todo, y, rt * 2, rt * 0.12, 0.7 * o);
    else if (especial) risco(g, todo, y, rt * 3, rt * 0.1, o);
    else {
      const c = noCaminho(todo, Math.max(reto, y - (gira ? 0.1 : 0.16))).p, r = g.createLinearGradient(c[0], c[1], p[0], p[1]);
      r.addColorStop(0, `rgba(${GEL},0)`); r.addColorStop(1, `rgba(${GEL},${0.34 * o})`);
      g.lineCap = "round"; g.strokeStyle = r; g.lineWidth = larg * (gira ? 2.4 : 1.1); linha(g, c, p);
    }
    return por(p, volta(angulo(u)), o, false);
  }
  if (arma === "machadinha" && sh < 0.1) risco(g, ida, 1, rt * 2, rt * 0.12, 0.7 * (1 - sh / 0.1));
  if (especial && sh < 0.12) risco(g, ida, 1, rt * 3, rt * 0.1, 1 - sh / 0.12);
  if (l.fim === "bloqueia") return por(dali(p1, desvio(l.angulo), k * 1.35 * sai(sh / 0.3)), l.angulo + (gira ? st * 62 : sh * 25), 1 - sv((sh - 0.08) / 0.22), false);
  const o = voo.crava ? 1 - sv((st - voo.crava + 0.3) / 0.3) : 1 - sv((sh - 0.25) / 0.4);
  if (l.fim === "cobre") return por(soma(p1, n.dcv), l.angulo, o, true);
  // Cravada no alvo, vai com ele: no empurrão, no próximo golpe e se ele andar.
  const agora = l.parado || !v.corpo ? null : v.corpo(l), onde: Pt | null = agora ? [(agora.x - l.alvo.em.x) * k, (agora.y - l.alvo.em.y) * k] : v.corpo && !l.parado ? null : [n.Bm[0] - n.B[0], n.Bm[1] - n.B[1]];
  if (onde) por(soma(p1, onde), l.angulo, o, true);
}

/** As magias da prancheta pintam em metros. */
const emMetros = (g: Tela, v: Vista, fn: () => void) => { const [x, y] = v.P({ x: 0, y: 0 }); g.save(); g.translate(x, y); g.scale(v.k, v.k); fn(); g.restore(); };
/** Um pixel da tela, em metros, como nas pranchetas de magia. */
const pixel = (v: Vista) => 1 / v.k;
const tiroElemental = (de: { em: { x: number; y: number }; raio: number }, h: Disparo, { l }: NaTela, v: Vista): TiroElemental => { const c = v.corpo?.(l) ?? l.alvo.em; return { l, h, de: [de.em.x, de.em.y], raioDe: de.raio, alvo: [c.x, c.y] }; };
const tiroDoArsenal = (h: Disparo, { l }: NaTela, v: Vista, s: number): TiroDoArsenal => {
  const c = (!l.parado && v.corpo?.(l)) || l.alvo.em;
  return { ida: h.ida.map((p): Pt => [p.x, p.y]), alem: h.alem && [h.alem.x, h.alem.y], st: s - h.t0, sh: s - h.t1, voo: h.t1 - h.t0, angulo: l.angulo, pegou: l.fim === "acerta", alvo: [c.x, c.y], raio: l.alvo.raio, ponto: pixel(v) };
};
/** O que os disparos do Arsenal deixam no chão. */
export function pintarDisparoNoChao(g: Tela, m: CenaMontada, s: number, v: Vista, alvos: readonly NaTela[]) {
  const { arma } = m;
  if (ehDoArsenal(arma)) emMetros(g, v, () => { for (const { h, n } of naOrdem(alvos)) if (s >= h.t0) disparoNoChao(g, arma, tiroDoArsenal(h, n, v, s)); });
}
/** O que a Rajada Elemental deixa no chão, debaixo dos tokens. */
export function pintarRajadaNoChao(g: Tela, m: CenaMontada, s: number, v: Vista, alvos: readonly NaTela[]) {
  const el = ELEMENTOS.find((e) => e === m.arma), de = m.cena.de;
  if (el && de) emMetros(g, v, () => { for (const { h, n } of naOrdem(alvos)) if (s >= h.t0) rajadaNoChao(g, el, tiroElemental(de, h, n, v), s, pixel(v)); });
}

function noAr(g: Tela, m: CenaMontada, voo: NoCaminho, s: number, t: Tamanhos, v: Vista, alvos: readonly NaTela[]) {
  const { arma } = m;
  for (const { h, n } of naOrdem(alvos)) {
    const { fim, angulo: fi } = n.l, st = s - h.t0, sh = s - h.t1, ida = h.ida.map(v.P), p1 = ida[ida.length - 1];
    if (st >= 0) {
      const todo = inteiro(ida, h.alem && v.P(h.alem), fim === "desvia");
      if (arma === "feixe") feixe(g, todo, t, st);
      else if (arma === "descarga") descarga(g, todo, t, st);
      else if (arma === "faca" || arma === "machadinha" || arma === "flecha") objeto(g, arma, voo, { h, n }, t, v, s);
      else if (ehDoArsenal(arma)) {
        if (FLECHAS_ESPECIAIS.includes(arma)) objeto(g, "flecha", voo, { h, n }, t, v, s, true);
        emMetros(g, v, () => disparoNoAr(g, arma, tiroDoArsenal(h, n, v, s)));
      }
    }
    const el = ELEMENTOS.find((e) => e === arma);
    if (el && m.cena.de && s < h.t0 + (fim === "acerta" ? voo.sobra! : 0.7)) {
      const x = tiroElemental(m.cena.de, h, n, v);
      emMetros(g, v, () => rajadaNoAr(g, el, x, s, pixel(v)));
    }
    if (!h.alem && voo.parado && fim === "acerta") continue;
    if (!h.alem) chegou(g, n, p1, fi, t, sh, arma === "feixe");
    else if (fim === "desvia") resvala(g, p1, fi, t, sh);
  }
}

// ── Com a arma na mão ───────────────────────────────────────────────

/** Aparece em `t0` e some a partir de `t1`. */
const some = (q: number, t0: number, t1: number) => lim((q - t0) / 0.06, 0, 1) * (1 - sv((q - t1) / 0.15));

function golpe(g: Tela, m: CenaMontada, n: NaTela, s: number, t: Tamanhos, v: Vista, { A, des, raio: ra }: DeQuem) {
  const { l, B, Bm } = n, { bote, fim, tiros: [h] } = l, mao = naMaoDe(m.arma);
  if (!bote || !mao) return;
  const { rt, k, w } = t, { tc, para, angulo: fi } = bote, q = s - h.t0, z = q - tc, cheio = fim === "acerta", u: Pt = [bote.rumo.x, bote.rumo.y], O = soma(A, des), pega = v.P(bote.pega), ate = v.P(bote.ate);
  /** Quanto falta, na direção do golpe, de um ponto até onde a arma vai. */
  const falta = (p: Pt) => (ate[0] - p[0]) * u[0] + (ate[1] - p[1]) * u[1];
  // Segurada antes do alvo, a arma sai de mais atrás, para no golpe e volta com quem ataca.
  const noGolpe = rt * deQuemAtaca(m, l, h.t1), parou = para && z > 0, recuo = parou ? rt * deQuemAtaca(m, l, s) - noGolpe : 0, punho = ra + rt * (mao.punho - 1);
  const h0 = dali(O, u, para || fim === "erra" ? Math.min(punho, (parou ? falta(A) - noGolpe : falta(O)) - rt * 0.6) : punho);
  const aparece = (t0: number, t1: number) => (para ? lim((q - t0) / 0.06, 0, 1) * (1 - sv((z - 0.08) / 0.17)) : some(q, t0, t1)), indo = q >= 0 && z < 0.1, luz = z < 0 ? 1 : 1 - z / 0.1;
  if (m.arma === "soco") {
    if (indo) risco(g, [dali(h0, u, 0, rt * 0.5), ate], Math.min(1, q / tc), rt * 1.2, rt * 0.13, luz);
    if (cheio) baque(g, pega, fi, t, z, 0.55);
  }
  if (m.arma === "estocada") {
    const x = q < 0 ? 0 : z < 0 ? q / tc : para || q < 0.14 ? 1 : 1 - sv((q - 0.14) / 0.15);
    if (indo) risco(g, [h0, pega], Math.min(1, q / tc), rt * 1.4, rt * 0.08, luz);
    lamina(g, dali(meio(h0, ate, x), u, recuo), fi, t, aparece(-0.2, 0.34));
  }
  if (m.arma === "haste") {
    const x = q < 0 ? 0.25 * sv((q + 0.2) / 0.16) : z < 0 ? 0.25 + 0.75 * q / tc : para || q < 0.2 ? 1 : 1 - 0.75 * sv((q - 0.2) / 0.25), ponta = dali(h0, u, Math.max(4 * w, falta(h0)) * x + recuo);
    if (indo) risco(g, [h0, ponta], 1, rt * 1.6, rt * 0.08, luz);
    haste(g, h0, ponta, t, aparece(-0.3, cheio ? 0.6 : 0.5), m.familia?.cabo);
  }
  if (m.arma === "marreta" && l.critico?.empurra) {
    // O golpe que joga longe não sobe a cabeça da marreta nem fica nela: bate, volta, e o corpo desliza.
    const frente = dali(O, u, ra), sobe = q < 0 ? sv((q + 0.3) / 0.26) : 0;
    martelo(g, q < 0 ? frente : z < 0 ? meio(frente, ate, Math.pow(q / tc, 1.7)) : meio(ate, frente, sv((z - 0.2) / 0.24)), fi, t, aparece(-0.32, tc + 0.5), 1 + 0.3 * sobe);
  } else if (m.arma === "marreta") {
    const sobe = q < 0 ? sv((q + 0.3) / 0.26) : 0, desce = Math.pow(lim(q / tc, 0, 1), 1.7), alto = q < 0 ? sobe : 1 - desce, volta = !para && z > 0.2 ? sv((z - 0.2) / 0.24) : 0;
    const frente = dali(O, u, ra), atras = dali(O, u, ra - rt * 0.9), la = cheio ? soma(ate, [Bm[0] - B[0], Bm[1] - B[1]]) : dali(ate, u, recuo);
    martelo(g, q < 0 ? meio(frente, atras, sobe) : z < 0 ? meio(atras, ate, desce) : meio(la, frente, volta), fi, t, aparece(-0.32, tc + 0.5), 1 + 0.3 * alto);
    if (cheio) baque(g, dali(pega, u, rt * 0.6), fi, t, z, 1.25);
  }
  if (m.arma === "nunchaku") {
    // Gira dos dois lados e solta a chicotada.
    if (q < 0) for (const d of [-1, 1]) {
      const a = sv((q + 0.44) / 0.1), c = dali(h0, u, 0, rt * 0.55 * d), an = q * 34 * d, luz = Math.sin(q * 17) * d > 0 ? 1 : 0.25;
      g.lineCap = "round"; g.lineWidth = 2.2 * w;
      for (let j = 0; j < 10 && a > 0; j++) {
        const q0 = an - d * j * 0.22, q1 = an - d * (j + 1) * 0.22;
        g.strokeStyle = `rgba(${QUE},${a * (1 - j / 10) * luz})`; g.beginPath(); g.arc(c[0], c[1], rt * 0.5, Math.min(q0, q1), Math.max(q0, q1)); g.stroke();
      }
    }
    if (q >= 0 && z < 0.12) { const p = dali(h0, u, 0, rt * 0.9); rastro(g, curva(p, dali(p, u, rt * 0.7), dali(ate, u, 0, rt * 0.6), ate, 12), Math.min(1, q / tc), rt * 1.8, rt * 0.12, z < 0 ? 1 : 1 - z / 0.12); }
    if (cheio) baque(g, pega, fi, t, z, 0.7);
  }
  const morde = mordida(m, l, s);
  if (m.arma === "motosserra") {
    // Não é um golpe só: morde, treme e solta faísca enquanto encosta. Quando não pega, a lâmina chega com a mão.
    const segura = cheio || fim === "esquiva" ? h0 : dali(h0, u, rt * 0.6 * lim(q / tc, 0, 1));
    motosserra(g, morde ? soma(segura, [morde.treme.x * k / 2, morde.treme.y * k / 2]) : segura, fi, t, aparece(-0.3, cheio ? tc + MORDE + 0.2 : 0.3), q);
    if (morde) for (let i = 0; i < 6; i++) { const y = z + i * 0.05, sem = Math.floor(y / 0.3) * 7 + i; faiscas(g, dali(pega, u, rt * 0.2), fi + Math.PI + (acaso(sem, 4) - 0.5) * 2.4, t, y % 0.3, AMB, [[0, 0.9 + 0.8 * acaso(sem, 5), 1.8]], 0.3); }
  }
  if (fim === "apara") choque(g, pega, fi, t, z, l.apara, m.arma !== "nunchaku");
  else if (fim !== "erra" && fim !== "esquiva") chegou(g, morde ? { ...n, B: soma(B, [morde.treme.x * k, morde.treme.y * k]) } : n, pega, fi, t, z, false);
}

/** A cena de uma arma por cima dos tokens. */
export function pintarArma(g: Tela, m: CenaMontada, s: number, t: Tamanhos, v: Vista, alvos: readonly NaTela[], quem: DeQuem) {
  const f = fogoDe(m.arma), voo = noCaminhoDe(m.arma);
  if (f) fogo(g, f, s, t, v, alvos, quem);
  else if (voo) noAr(g, m, voo, s, t, v, alvos);
  else for (const n of alvos) golpe(g, m, n, s, t, v, quem);
}
/** As rachaduras da marreta, debaixo dos tokens. */
export function pintarNoChao(g: Tela, s: number, t: Tamanhos, alvos: readonly NaTela[]) {
  for (const { l, B, raio } of alvos) {
    const z = s - l.tiros[0].t1;
    if (l.fim === "acerta" && !l.parado && z >= 0) rachas(g, B, [0, 1, 2, 3, 4].map((i) => l.angulo + 0.5 + i * T2 / 5), raio + t.rt * 0.2, raio + t.rt, t, sai(z / 0.1), 1 - sv((z - 1.5) / 0.5), 6);
  }
}
