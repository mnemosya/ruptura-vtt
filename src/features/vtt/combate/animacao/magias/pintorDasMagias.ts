/**
 * Põe as magias no mapa: uma tela por baixo dos tokens e outra por cima deles,
 * ambas atrás das telas dos ataques. Não tem relógio próprio: quem pede cada
 * quadro é o `pintorDoCombate`, que também veste os corpos.
 */

import type { CameraDaTela } from "../../../mapa/clima/useTelaNoMapa";
import { criarFotografo, type Fotografo, type PoseNaFoto } from "../fotoDoMapa";
import type { CenaMontada, Pose } from "../motor";
import { bolha, type Caixa, type Foto, type Gesto, type Magia, type Onde, type Pessoa, type Pt, type Quadro, unir } from "./base";
import { criarEsferas, type Orbita } from "./esferas";

export interface NaTelaDasMagias {
  camera: CameraDaTela; dpr: number;
  /** Segundos. */ agora: number;
  /** Um metro em medidas do mapa. */ M: number;
  calmo: boolean;
  /** Os corpos, já com o que os ataques fazem deles: as magias somam aqui. */ poses: Map<string, Pose>;
  /** Onde o token está desenhado, em metros, sem as poses. */ centro: (id: string) => Pt | null;
  /** Do ponto de onde a pose conta para onde o token está. */ aqui: (id: string, p: Pose) => Pose;
  /** Todos à vista. */ gente: () => readonly Pessoa[];
  /** Para onde o token olha, em radianos. */ rumo: (id: string) => number;
  /** Tira do traço de cima as barras e os nomes. */ recortar: (g: CanvasRenderingContext2D, onde: Caixa) => void;
  /** Os ataques com esferas que estão no ar. */ esferas: readonly { m: CenaMontada; s: number }[];
}
interface Viva { id: string; m: Magia; ini: number; fim: number; golpes: number[]; avisos: Map<string, number>; /** Congelada, para conferir ao lado da prancheta. */ em?: number }

/** Uma magia que não dura some; a que dura espera o fim dela e sai. */
const acabou = (v: Viva, t: number) => t > (v.m.dura ?? Infinity) || t > v.fim + v.m.saida;
export const somar = (a: Pose | undefined, b: Pose): Pose => !a ? b : {
  ...a, dx: a.dx + b.dx, dy: a.dy + b.dy, esc: a.esc * b.esc, tinta: Math.max(a.tinta, b.tinta), anel: Math.max(a.anel, b.anel), tom: a.anel >= b.anel ? a.tom : b.tom,
  rot: (a.rot ?? 0) + (b.rot ?? 0), alt: Math.max(a.alt ?? 0, b.alt ?? 0), semPlacas: a.semPlacas || b.semPlacas, base: a.base ?? b.base, amassa: a.amassa ?? b.amassa, fantasmas: a.fantasmas?.length ? a.fantasmas : b.fantasmas,
  alfa: Math.min(a.alfa ?? 1, b.alfa ?? 1), alfaDaBarra: Math.min(a.alfaDaBarra ?? 1, b.alfaDaBarra ?? 1), cinza: Math.max(a.cinza ?? 0, b.cinza ?? 0), setaCinza: a.setaCinza || b.setaCinza, vira: (a.vira ?? 0) + (b.vira ?? 0),
};
const poseDe = (x: Gesto): Pose => ({ dx: x.dx ?? 0, dy: x.dy ?? 0, esc: x.esc ?? 1, tinta: x.tinta ?? 0, anel: x.anel ?? 0, tom: x.tom ?? "bom", rot: x.rot, alt: x.alt, semPlacas: x.semPlacas, base: x.base && { x: x.base[0], y: x.base[1] }, amassa: x.amassa, fantasmas: x.fantasmas, alfa: x.alfa, alfaDaBarra: x.alfaDaBarra, cinza: x.cinza, setaCinza: x.setaCinza, vira: x.vira });

export function criarPintorDasMagias(cima: HTMLCanvasElement, embaixo: () => HTMLCanvasElement | null, svg: SVGSVGElement, aoMudar: () => void) {
  const vivas = new Map<string, Viva>(), esferas = criarEsferas(), gc = cima.getContext("2d")!, vidro = document.createElement("canvas"), gv = vidro.getContext("2d")!;
  let fotografo: Fotografo | null = null, antes = 0, sujaCima: Caixa | null = null, sujaChao: Caixa | null = null, mexe = false;
  let ultima: { chave: string } | null = null;

  const instante = (v: Viva, agora: number, calmo: boolean) => v.em ?? (calmo ? (v.fim < agora - v.ini + v.m.inicio ? Infinity : v.m.quieto) : agora - v.ini + v.m.inicio);
  const fotografar = () => (fotografo ??= criarFotografo(svg, () => { ultima = null; aoMudar(); }));
  const folhaDe = ({ camera, dpr, M }: NaTelaDasMagias): Quadro["folha"] => (id, giro = 0, barra = false, aceso = false) => { const f = fotografar().folha(id, camera.k * dpr, giro, barra, aceso); return f && { cv: f.cv, m: f.m / M }; };
  /** As telas só ocupam memória enquanto há o que mostrar. */
  function guardar() {
    for (const t of [cima, vidro, embaixo()]) if (t?.width) t.width = t.height = 0;
    for (const t of [cima, embaixo()]) if (t?.parentElement) t.parentElement.style.display = "none";
    fotografo?.guardar(); sujaCima = sujaChao = null; ultima = null;
  }

  /** Antes de pintar: soma nos corpos o que as magias fazem deles. */
  function mover(T: NaTelaDasMagias) {
    const { agora, calmo } = T, dt = antes ? agora - antes : 0.016;
    antes = agora;
    const corpo = (id: string): Pt | null => { const c = T.centro(id), p = T.poses.get(id); return c && [c[0] + (p?.dx ?? 0), c[1] + (p?.dy ?? 0)]; };
    for (const [id, v] of vivas) if (v.em === undefined && acabou(v, agora - v.ini + v.m.inicio)) vivas.delete(id);
    for (const v of vivas.values()) {
      const t = instante(v, agora, calmo);
      if (!v.m.corpos || !Number.isFinite(t) || (calmo && v.em === undefined && v.m.dura !== undefined)) continue;
      const S = { t, fim: v.fim, golpes: v.golpes, avisos: v.avisos, corpo, lugar: T.centro, gente: T.gente, rumo: T.rumo, folha: folhaDe(T) } as unknown as Quadro;
      v.m.corpos(S).forEach((x, id) => { if (T.centro(id)) T.poses.set(id, somar(T.poses.get(id), T.aqui(id, poseDe(x)))); });
    }
    esferas.andar(agora, dt, calmo, corpo, T.esferas);
  }

  function pintar(T: NaTelaDasMagias): Caixa | null {
    const { camera: { x: X, y: Y, k: z, largura, altura }, dpr, M, agora, calmo, poses } = T, k = M * z, K = k * dpr, L = Math.round(largura * dpr), A = Math.round(altura * dpr), baixo = embaixo(), gb = baixo?.getContext("2d") ?? null;
    const corpo = (id: string): Pt | null => { const c = T.centro(id), p = poses.get(id); return c && [c[0] + (p?.dx ?? 0), c[1] + (p?.dy ?? 0)]; };
    const tela: Caixa = { x0: -X / k, y0: -Y / k, x1: (largura - X) / k, y1: (altura - Y) / k };
    const cabe = (c: Caixa) => c.x0 < tela.x1 && c.x1 > tela.x0 && c.y0 < tela.y1 && c.y1 > tela.y0;
    const lista = [...vivas.values()].flatMap((v) => { const t = instante(v, agora, calmo); return Number.isFinite(t) ? [{ v, t, caixa: v.m.caixa({ corpo, t, fim: v.fim, avisos: v.avisos, gente: T.gente }) }] : []; }), daVolta = esferas.caixa(T.esferas);
    mexe = !esferas.vazia() && !calmo;
    for (const { v, t } of lista) if (v.em === undefined && !(calmo ? v.m.dura === undefined && v.fim === Infinity : v.m.parada?.({ t, fim: v.fim, golpes: v.golpes, avisos: v.avisos }) && v.m.dura === undefined && v.fim === Infinity)) mexe = true;
    const alturas = [...poses].filter(([, p]) => (p.alt ?? 0) > 0);
    if (!lista.length && !daVolta && !alturas.length) { if (cima.width) guardar(); return null; }
    if (!gb || !baixo) return null;
    for (const t of [cima, baixo, vidro]) if (t.width !== L || t.height !== A) { t.width = L; t.height = A; if (t === cima) sujaCima = null; else if (t === baixo) sujaChao = null; }
    for (const t of [cima, baixo]) t.parentElement!.style.display = "";
    const metros = (g: CanvasRenderingContext2D) => g.setTransform(K, 0, 0, K, X * dpr, Y * dpr);
    const limpar = (g: CanvasRenderingContext2D, c: Caixa | null) => { if (!c) return; g.setTransform(1, 0, 0, 1, 0, 0); const x = Math.floor((X + c.x0 * k) * dpr) - 2, y = Math.floor((Y + c.y0 * k) * dpr) - 2; g.clearRect(x, y, Math.ceil((c.x1 - c.x0) * K) + 5, Math.ceil((c.y1 - c.y0) * K) + 5); };
    // A câmera mudou: nada do que estava pintado serve.
    const chave = [X, Y, z, L, A].join();
    if (ultima?.chave !== chave) for (const g of [gc, gb]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, L, A); } else { limpar(gc, sujaCima); limpar(gb, sujaChao); }
    ultima = { chave };
    metros(gc); metros(gb);

    const naFoto = new Map<string, PoseNaFoto>([...poses].map(([id, p]) => [id, { dx: p.dx * M, dy: p.dy * M, esc: p.esc * (1 + 0.1 * (p.alt ?? 0)), alfa: p.alfa ?? 1, cinza: p.cinza ?? 0 }]));
    const foto = (onde: Onde, c: Pt, meia: number): Foto | null => {
      const t = onde === "chao" ? baixo : cima, x0 = Math.max(0, Math.floor(X + (c[0] - meia) * k)), y0 = Math.max(0, Math.floor(Y + (c[1] - meia) * k)), x1 = Math.min(largura, Math.ceil(X + (c[0] + meia) * k)), y1 = Math.min(altura, Math.ceil(Y + (c[1] + meia) * k)), l = x1 - x0, a = y1 - y0;
      if (l <= 0 || a <= 0) return null;
      gv.setTransform(dpr, 0, 0, dpr, 0, 0); gv.clearRect(x0, y0, l, a);
      const pronta = fotografar().revelar(gv, { x: X, y: Y, k: z, largura, altura }, dpr, { x: x0, y: y0, l, a }, t, naFoto);
      if (!pronta) return null;
      gv.setTransform(1, 0, 0, 1, 0, 0);
      gv.drawImage(t, x0 * dpr, y0 * dpr, l * dpr, a * dpr, x0 * dpr, y0 * dpr, l * dpr, a * dpr);
      return { cv: vidro, x: -X / k, y: -Y / k, K };
    };
    // Quem saiu do chão deixa a sombra nele.
    for (const [id, p] of alturas) { const c = corpo(id), r = T.gente().find((q) => q.id === id)?.raio, h = p.alt!; if (c && r) bolha(gb, c[0] + 0.1 * h, c[1] + 0.3 * h, r * (1.25 - 0.2 * h), "2,7,11", 0.7 - 0.3 * h); }
    let caixa: Caixa | null = daVolta;
    // Quem redesenha o mapa por cima dos tokens já traz as barras e os nomes: vem depois do recorte.
    const porCima = lista.filter(({ v }) => v.m.redesenha), comum = lista.filter(({ v }) => !v.m.redesenha);
    for (const x of [...comum, null, ...porCima]) {
      if (!x) { if (caixa && comum.some((y) => cabe(y.caixa))) { T.recortar(gc, unir(...comum.map((y) => y.caixa))); metros(gc); } continue; }
      const { v, t, caixa: c } = x;
      if (!cabe(c)) continue;
      caixa = caixa ? unir(caixa, c) : c;
      gc.save(); gb.save();
      v.m.pinta({ t, fim: v.fim, golpes: v.golpes, avisos: v.avisos, rumo: T.rumo, folha: folhaDe(T), px: 1 / k, K, chao: gb, cima: gc, corpo, lugar: T.centro, gente: T.gente, foto });
      gc.restore(); gb.restore();
    }
    if (daVolta && cabe(daVolta)) { gc.save(); esferas.pinta({ g: gc, t: agora, K, u: 1 / k, calmo, corpo, foto: (c, meia) => foto("cima", c, meia) }, T.esferas); gc.restore(); }
    sujaCima = sujaChao = caixa;
    for (const [id] of alturas) { const c = corpo(id); if (c) { const s: Caixa = { x0: c[0] - 2, y0: c[1] - 2, x1: c[0] + 2, y1: c[1] + 2 }; sujaChao = sujaChao ? unir(sujaChao, s) : s; } }
    return caixa;
  }

  return {
    mover, pintar, tela: gc, guardar,
    /** `golpes` antigos: o efeito já tinha perdido Durabilidade quando a cena abriu. */
    por(id: string, m: Magia, agora: number, pronta = false, golpeada = false) { vivas.set(id, { id, m, ini: agora - (pronta ? m.pronta - m.inicio : 0), fim: Infinity, golpes: golpeada ? [-1e6] : [], avisos: new Map() }); },
    /** O efeito acabou: a magia sai como na prancheta. */
    acabar(id: string, agora: number) { const v = vivas.get(id); if (v && v.fim === Infinity) v.fim = Math.max(agora - v.ini + v.m.inicio, v.m.pronta); },
    golpear(id: string, agora: number) { const v = vivas.get(id); v?.golpes.push(agora - v.ini + v.m.inicio); },
    /** `antigo`: já tinha acontecido quando a cena abriu. */
    avisar(id: string, chave: string, agora: number, antigo = false) { const v = vivas.get(id); v?.avisos.set(chave, antigo ? -1e6 : agora - v.ini + v.m.inicio); },
    tirar(id: string) { return vivas.delete(id); },
    /** Congela uma magia num instante da prancheta. */
    mostrar(id: string, m: Magia, t: number, fim = Infinity, golpes: number[] = [], avisos: readonly (readonly [string, number])[] = []) { vivas.clear(); vivas.set(id, { id, m, ini: 0, fim, golpes, avisos: new Map(avisos), em: t }); },
    orbitas: (l: readonly Orbita[]) => esferas.por(l), esferasDe: esferas,
    tem: () => vivas.size > 0 || !esferas.vazia(),
    /** Precisa de outro quadro. */ mexe: () => mexe,
    limpar() { vivas.clear(); esferas.limpar(); },
    parar() { vivas.clear(); esferas.limpar(); guardar(); fotografo?.parar(); fotografo = null; },
  };
}
export type PintorDasMagias = ReturnType<typeof criarPintorDasMagias>;
