/**
 * O desenho do ataque na tela de cima: o tiro e o golpe comuns, das pranchetas
 * ATD-Juntos e ATE-Defesas. As armas com cena própria estão em
 * `tracoDasArmas`. Quem mexe os tokens e mostra a etiqueta é o
 * `pintorDoCombate`.
 */

import type { PM } from "../area";
import { noCaminhoDe } from "./cenas";
import { corridoAte } from "./relogio";
import { choque } from "./figuras";
import { type CenaMontada, lim, type LinhaMontada, posesDaCena, sai, sv, VARRE } from "./motor";
import { AMB, boca, chegou, escudo, faiscas, impacto, INTEIRO, larguraDoTiro, naCobertura, type NaTela, type Pt, QUE, resvala, risco, soma, type Tamanhos, type Tela, T2, VER, type Vista } from "./pincel";
import { ALCANCE, ehDoArsenal } from "./estouros";
import { pintarArma, pintarDisparoNoChao, pintarNoChao, pintarRajadaNoChao } from "./tracoDasArmas";
import { ardeNoChao, pintarCriticos, pintarCriticosNoChao } from "./tracoDosCriticos";

export type { Vista } from "./pincel";

/** O golpe: um arco que varre a frente de quem ataca e deixa o corte no alvo. */
function corte(g: Tela, A: Pt, { l, B, Bm, raio, dcv }: NaTela, t: Tamanhos, s: number) {
  if (s < 0 || !l.arco) return;
  const { arco, angulo: fi } = l, { rt, k } = t, R = arco.raio * k, AB = arco.abertura, { tc } = arco, th0 = fi - AB, para = arco.para && s > tc, ths = th0 + 2 * AB * sv(tc / VARRE);
  // Parado no caminho, o arco recua um pouco e some.
  const th = para ? ths - 0.2 * sai((s - tc) / 0.09) : th0 + 2 * AB * sv(s / VARRE), fim = para ? 1 - sai((s - tc) / 0.15) : s > VARRE ? 1 - sai((s - VARRE) / 0.17) : 1;
  if (fim > 0) {
    const N = 28, ras = !para && s > VARRE ? 2 * AB : 1.3;
    g.lineCap = "butt";
    for (let j = 0; j < N; j++) {
      const q0 = Math.max(th0, th - ras * (1 - j / N)), q1 = th - ras * (1 - (j + 1) / N);
      if (q1 <= th0) continue;
      const w = Math.pow(Math.sin(Math.PI * lim(((q0 + q1) / 2 - th0) / (2 * AB), 0, 1)), 0.7), al = Math.pow((j + 1) / N, 1.6) * fim;
      g.strokeStyle = `rgba(${AMB},${0.28 * al})`; g.lineWidth = rt * 0.5 * w + 1; g.beginPath(); g.arc(A[0], A[1], R, q0, q1 + 0.012); g.stroke();
      g.strokeStyle = `rgba(${QUE},${al})`; g.lineWidth = rt * 0.24 * w * (0.45 + 0.55 * fim) + 0.6; g.beginPath(); g.arc(A[0], A[1], R, q0, q1 + 0.012); g.stroke();
    }
  }
  const p: Pt = [A[0] + Math.cos(ths) * R, A[1] + Math.sin(ths) * R], sc = s - tc;
  if (l.fim === "apara") return choque(g, p, fi, t, sc, l.apara);
  if (l.fim === "bloqueia") { escudo(g, Bm, raio, fi + arco.escudo, t, sc); return resvala(g, p, fi, t, sc); }
  if (l.fim === "cobre") return naCobertura(g, soma(p, dcv), fi, t, sc);
  const o = 1 - sv((sc - 0.08) / 0.45);
  if (l.fim !== "acerta" || sc < 0 || o <= 0) return;
  // O corte anda com o alvo.
  g.save(); g.translate(Bm[0] - B[0], Bm[1] - B[1]); g.beginPath(); g.arc(B[0], B[1], raio * 0.95, 0, T2); g.clip(); g.lineCap = "butt";
  g.strokeStyle = `rgba(${VER},${o})`; g.lineWidth = rt * 0.12; g.beginPath(); g.arc(A[0], A[1], R, fi - AB, fi + AB); g.stroke();
  g.strokeStyle = `rgba(255,255,255,${o * (1 - sv(sc / 0.22))})`; g.lineWidth = rt * 0.05; g.beginPath(); g.arc(A[0], A[1], R, fi - AB, fi + AB); g.stroke(); g.restore();
  faiscas(g, [A[0] + Math.cos(fi) * R, A[1] + Math.sin(fi) * R], fi + Math.PI / 2, t, sc, VER, [[-0.55, 0.6, 1.6], [0.08, 0.85, 1.8], [0.6, 0.5, 1.5]], 0.24);
}

/** Um disparo: o clarão, o tiro no ar e o que acontece onde ele chega. */
function tiro(g: Tela, n: NaTela, h: LinhaMontada["tiros"][number], t: Tamanhos, v: Vista, s: number) {
  const { l } = n, { k } = t, fi = l.angulo, st = s - h.t0, sh = s - h.t1, larg = larguraDoTiro(t), ida = h.ida.map(v.P), p1 = ida[ida.length - 1];
  if (st < 0) return;
  boca(g, ida[0], Math.atan2(l.saida.y, l.saida.x), t, st);
  if (h.alem) {
    // Não pegou: passa raspando e some mais adiante. Sem quina, o caminho é uma reta só.
    const x = st / (h.t2 - h.t0), fim = v.P(h.alem), todo = l.fim === "desvia" ? [...ida, fim] : [...ida.slice(0, -1), fim];
    if (x < 1) risco(g, todo, x, k * 1.5, larg, 1 - sv((x - 0.7) / 0.3));
    if (sh >= 0) risco(g, todo, Math.min(x, 1), INTEIRO, larg * 0.6, 0.42 * (1 - sh / 0.16));
    if (l.fim === "desvia") resvala(g, p1, fi, t, sh);
    return;
  }
  if (sh < 0) risco(g, ida, st / (h.t1 - h.t0), k * 1.5, larg, 1); else risco(g, ida, 1, INTEIRO, larg * 0.6, 0.5 * (1 - sh / 0.16));
  chegou(g, n, p1, fi, t, sh, true);
}

/** Quem olha não pode saber de onde veio: o golpe só estoura no alvo, para todos os lados. */
function semOrigem(g: Tela, { l, B }: NaTela, t: Tamanhos, s: number) {
  if (l.fim !== "acerta" || l.parado) return;
  for (const { t1 } of l.tiros) {
    const sh = s - t1;
    if (sh < 0) continue;
    impacto(g, B, t, sh);
    faiscas(g, B, 0, t, sh, VER, [[0.3, 1.3, 1.6], [1.4, 1.15, 1.5], [2.5, 1.35, 1.8], [3.5, 1.1, 1.5], [4.6, 1.3, 1.8], [5.6, 1.2, 1.5]], 0.24);
  }
}

function naTela(m: CenaMontada, s: number, v: Vista) {
  const { corpos, objetos } = posesDaCena(m, s), { k, dpr } = v, t: Tamanhos = { rt: m.rt * k, k, w: Math.max(0.7, k / 64), b: (dpr / 2) * (k / 64) };
  const fora = (id: string | undefined): Pt => { const p = id === undefined ? undefined : corpos.get(id); return p ? [p.dx * k, p.dy * k] : [0, 0]; };
  const alvos = m.linhas.map((l): NaTela => {
    const B = v.P(l.alvo.em), o = l.cobertura?.objeto ? objetos.get(l.cobertura.objeto) : undefined;
    return { l, B, Bm: soma(B, fora(l.parado ? undefined : l.alvo.id)), raio: l.alvo.raio * k, dcv: o ? [o.x * k, o.y * k] : [0, 0] };
  });
  return { t, alvos, fora };
}

/** Desenha a cena no instante `s`; antes de começar, nada. `corrido`: o relógio da cena, com as paradas. */
export function pintarCena(g: Tela, m: CenaMontada, s: number, v: Vista, corrido = corridoAte(s, m.paradas, m.inicio)) {
  const n = naTela(m, s, v);
  golpear(g, m, s, v, n);
  pintarCriticos(g, m, s, corrido, n.t, v, n.alvos);
}
/** A cena da família, em metros. */
function daFamilia(g: Tela, m: CenaMontada, s: number, v: Vista, onde: "cima" | "baixo") {
  const { de } = m.cena, pintar = m.familia?.[onde];
  if (!de || !pintar) return;
  const w = { k: 1, dpr: v.dpr, P: (p: PM): Pt => [p.x, p.y] }, { t, alvos, fora } = naTela(m, s, w), [x, y] = v.P({ x: 0, y: 0 });
  g.save(); g.translate(x, y); g.scale(v.k, v.k);
  pintar({
    g, s, ns: alvos, t: { ...t, w: Math.max(0.7, v.k / 64) / v.k, b: (v.dpr / 2) * (v.k / 64) }, A: w.P(de.em), des: fora(de.id), ra: de.raio,
    corpo: (n) => { if (!v.corpo || n.l.parado) return n.Bm; const p = v.corpo(n.l); return p ? w.P(p) : null; },
  });
  g.restore();
}
function golpear(g: Tela, m: CenaMontada, s: number, v: Vista, x: ReturnType<typeof naTela>) {
  if (!m.familia?.propria) pelaArma(g, m, s, v, x);
  daFamilia(g, m, s, v, "cima");
}
function pelaArma(g: Tela, m: CenaMontada, s: number, v: Vista, { t, alvos, fora }: ReturnType<typeof naTela>) {
  const { arma, cena: { de } } = m;
  if (de && arma && arma !== "corte") return pintarArma(g, m, s, t, v, alvos, { A: v.P(de.em), des: fora(de.id), raio: de.raio * v.k });
  for (const n of alvos) {
    if (!de) semOrigem(g, n, t, s);
    else if (n.l.arco) corte(g, v.P(de.em), n, t, s - n.l.tiros[0].t0);
    else for (const h of n.l.tiros) tiro(g, n, h, t, v, s);
  }
}
/** A marreta racha o chão em volta de quem ela pegou, a menos que o jogue para longe: vai na tela de baixo. */
const racha = (l: LinhaMontada) => l.fim === "acerta" && !l.parado && !l.critico?.empurra;
export const deixaNoChao = (m: CenaMontada): boolean => (m.arma === "marreta" && m.linhas.some(racha)) || m.arma === "ignea" || m.arma === "gelida" || m.arma === "jato" || m.arma === "flecha_explosiva" || !!m.familia?.baixo || ardeNoChao(m);
export function pintarChao(g: Tela, m: CenaMontada, s: number, v: Vista) {
  if (!deixaNoChao(m)) return;
  const { t, alvos } = naTela(m, s, v);
  daFamilia(g, m, s, v, "baixo");
  if (m.arma === "marreta") pintarNoChao(g, s, t, alvos.filter((n) => racha(n.l)));
  pintarRajadaNoChao(g, m, s, v, alvos);
  pintarDisparoNoChao(g, m, s, v, alvos);
  pintarCriticosNoChao(g, m, s, t, v, alvos);
}

/** O retângulo da tela que a cena pode tocar, com a folga das faíscas ou da fumaça e do estojo. */
export function caixaDaCena(m: CenaMontada, v: Vista): { x: number; y: number; l: number; a: number } {
  const folga = ((m.arma ? 3.4 : 2.2) * m.rt + (m.familia?.folga ?? 0)) * v.k + 12, xs: number[] = [], ys: number[] = [];
  const cabe = (p: Parameters<Vista["P"]>[0], raio = 0) => { const [x, y] = v.P(p), r = raio * v.k + folga; xs.push(x - r, x + r); ys.push(y - r, y + r); };
  const vaiAte = ehDoArsenal(m.arma) ? ALCANCE[m.arma] : undefined;
  if (m.cena.de) cabe(m.cena.de.em, Math.max(m.cena.de.raio, vaiAte?.de ?? 0));
  for (const p of m.familia?.pontos ?? []) cabe(p);
  for (const l of m.linhas) {
    cabe(l.alvo.em, Math.max(l.alvo.raio, vaiAte?.alvo ?? 0));
    if (l.critico) {
      const { empurra, cai, agulha } = l.critico, longe = 1.6 * Math.max(m.rt, l.alvo.raio), aqui = v.corpo?.(l);
      cabe(l.alvo.em, longe); cabe(agulha);
      for (const p of [empurra, cai, aqui]) if (p) cabe(p, longe);
    }
    // O arco dá a volta em quem ataca, e o que ficou cravado vai aonde o alvo for.
    if (l.arco && m.cena.de) cabe(m.cena.de.em, l.arco.raio);
    const agora = (m.familia || noCaminhoDe(m.arma)?.crava || noCaminhoDe(m.arma)?.sobra) && !l.parado ? v.corpo?.(l) : null;
    if (agora) cabe(agora, l.alvo.raio);
    // O raio entorta mais quanto mais longe vai, e as placas de gelo se abrem em volta dos pés.
    const solto = m.arma === "eletrica" ? 0.22 * l.distancia : 0;
    if (m.arma === "gelida") cabe(l.alvo.em, 2 * l.alvo.raio);
    for (const h of l.tiros) for (const c of [h, ...(h.graos ?? [])]) for (const p of c.alem ? [...c.ida, c.alem] : c.ida) cabe(p, solto);
  }
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, l: Math.max(...xs) - x, a: Math.max(...ys) - y };
}
