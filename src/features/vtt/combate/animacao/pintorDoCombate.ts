/**
 * Põe os ataques no mapa: uma tela por cima dos tokens e outra por baixo, o
 * corpo de cada um e a etiqueta. Fora do React, e só pede quadro enquanto há
 * cena no ar.
 */

import { METRO, PERTO_NO_ESCURO } from "../../dominio/luz";
import type { Segmento } from "../../dominio/visao";
import type { CameraDaTela } from "../../mapa/clima/useTelaNoMapa";
import type { VistaDeAgora } from "../../mapa/pintorDaLuz";
import type { PM } from "../area";
import type { Momento } from "./ateOImpacto";
import { CAIU_EM, CONDICAO_EM } from "./criticos";
import { type CenaDeAtaque, type CenaMontada, type LinhaMontada, montarCena, type Pose, posesDaCena } from "./motor";
import { criarFila, type NoAr, tempoDaCena } from "./relogio";
import { ateAParede } from "./roteiro";
import { caixaDaCena, deixaNoChao, pintarCena, pintarChao, type Vista } from "./traco";

type P = { x: number; y: number };
interface Caixa { x: number; y: number; l: number; a: number }
/** Uma barra, um selo ou o nome de um token, a partir do centro dele: o traço passa por baixo. */
interface Placa extends Caixa { token: string; nome: { texto: string; fonte: string; espaco: string; x: number; y: number } | null }

/** O que o mapa deixa ver, lido a cada quadro. */
export interface NoMapaAgora {
  /** `null` = a cena toda. */ vista: VistaDeAgora | null;
  /** Quanto cada ponto está claro; `null` = a luz não conta. */ luz: HTMLCanvasElement | null;
  /** Onde a fumaça e a névoa deixam ver, em medidas do mapa. */ recorte: readonly (readonly P[])[] | null;
  /** Os tokens que o escuro não cobre. */ acima: ReadonlySet<string>;
}
export interface Palco {
  /** Onde moram as etiquetas e o que acompanha os corpos por cima do mapa. */ el: HTMLElement | null;
  paredes: readonly Segmento[];
  /** Onde o token está de verdade: é dali que as marcas por cima do mapa contam. */ lugarDe?: (id: string) => PM | null;
  /** O golpe chegou neste alvo, a condição apareceu ou o item caiu. Repete a cada quadro. */ aoAcertar?: (cena: string, alvo: string, momento: Momento) => void;
  /** Não há mais nada no ar. */ aoEsvaziar?: () => void;
}
export type PintorDoCombate = ReturnType<typeof criarPintorDoCombate>;

/** Quanto a etiqueta da condição fica acima da do golpe (px). */
const ENTRE_ETIQUETAS = 27;
/** Se a cena não vier, o token não fica preso onde estava. */
const PRESO_S = 20;
const POR_CIMA = ".rv-token-pv, .rv-token-pe, .rv-token-nome, .rv-token-ja-agiu, .vt-selo, .tm-selo";
/** Com símbolos sobre o token, a etiqueta sobe para não cobrir nenhum. */
const SOBRE_OS_SIMBOLOS = 16;
const COR_DO_ANEL = { ruim: "255,226,231", bom: "92,200,255" };
/** Os anéis da mesa (`.cbt-alvo`): cor e força do brilho. */
const ANEIS = { al: ["255,107,125", 0.5], am: ["0,212,255", 0.45] } as const;
const juntar = (a: Caixa | null, b: Caixa): Caixa => {
  if (!a) return b;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, l: Math.max(a.x + a.l, b.x + b.l) - x, a: Math.max(a.y + a.a, b.y + b.a) - y };
};
/** Troca a ordem sem perder o foco nem recomeçar as animações do token, onde o navegador deixa. */
const mover = (el: Element, antes: Element | null) => {
  const pai = el.parentElement as (Element & { moveBefore?: (el: Element, antes: Element | null) => void }) | null;
  if (pai?.moveBefore) pai.moveBefore(el, antes); else if (!el.contains(document.activeElement)) pai?.insertBefore(el, antes);
};
/** Para onde um grupo do mapa foi levado: o primeiro passo do `transform` dele. */
const passo = (el: Element | null | undefined): P => {
  const l = (el as SVGGraphicsElement | null | undefined)?.transform.baseVal, m = l?.numberOfItems ? l.getItem(0).matrix : null;
  return { x: m?.e ?? 0, y: m?.f ?? 0 };
};

export function criarPintorDoCombate(tela: HTMLCanvasElement, chao: () => HTMLCanvasElement | null, svg: SVGSVGElement, tam: number, mapa: () => NoMapaAgora) {
  /** Um metro em medidas do mapa. */
  const M = METRO * tam;
  const quadroDaTela = tela.parentElement!, folha = document.createElement("canvas"), g = tela.getContext("2d")!, f = folha.getContext("2d")!;
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)"), fila = criarFila(), placas = new WeakMap<CenaMontada, Placa[]>(), lados = new WeakMap<LinhaMontada, { lado: "cima" | "baixo"; largura: number }>();
  let embaixo: HTMLCanvasElement | null = null, camera: CameraDaTela | null = null, dpr = 1, raf = 0, agora = 0, palco: Palco = { el: null, paredes: [] }, canto: P = { x: 0, y: 0 };
  let suja: Caixa | null = null, sujo: Caixa | null = null, escondidos = new Set<HTMLElement>(), acesas = new Set<HTMLElement>(), foraDoLugar = new Set<string>(), objetosFora = new Set<string>(), parada: NoAr | null = null;
  /** Quem está por cima dos outros e quem vinha depois dele. */
  const erguidos = new Map<string, { peca: Element; depois: Element[] }>();
  /** Quem o Empurrão já levou, mas a cena ainda não: continua desenhado onde estava. */
  const presos = new Map<string, { id: string; em: PM; ate: number }>(), largados = new Set<string>();
  let posesAgora: ReadonlyMap<string, Pose> = new Map();

  const noToken = (id: string) => svg.querySelector<SVGGElement>(`g.rv-token[data-token-id="${CSS.escape(id)}"]`);
  /** O centro do token como está desenhado agora: vale também para quem está andando. */
  const centroDe = (t: SVGGElement): P => { const a = passo(t), b = passo(t.querySelector(".rv-token-avatar")?.parentElement); return { x: a.x + b.x, y: a.y + b.y }; };
  const medirPalco = () => { const a = svg.getBoundingClientRect(), b = palco.el?.getBoundingClientRect(); canto = b ? { x: a.left - b.left, y: a.top - b.top } : { x: 0, y: 0 }; };

  // ── Os corpos ─────────────────────────────────────────────────────
  function vestir(id: string, pose: Pose | null) {
    const t = noToken(id), avatar = t?.querySelector(".rv-token-avatar"), corpo = t?.querySelector(".rv-token-corpo"), golpe = t?.querySelector(".rv-token-golpe");
    if (avatar && corpo && golpe) {
      if (!pose) { avatar.removeAttribute("transform"); corpo.removeAttribute("transform"); golpe.setAttribute("display", "none"); }
      else {
        avatar.setAttribute("transform", `translate(${(pose.dx * M).toFixed(2)} ${(pose.dy * M).toFixed(2)})`);
        const a = pose.amassa, gi = a && (a.angulo * 180 / Math.PI).toFixed(2);
        corpo.setAttribute("transform", `${a ? `rotate(${gi}) scale(${a.x.toFixed(4)} ${a.y.toFixed(4)}) rotate(-${gi}) `.replace("--", "") : ""}scale(${pose.esc.toFixed(4)})`);
        const [tinta, anel] = golpe.children as unknown as SVGGraphicsElement[], aceso = pose.tinta > 0.01 || pose.anel > 0.01;
        if (aceso) golpe.removeAttribute("display"); else golpe.setAttribute("display", "none");
        tinta.setAttribute("opacity", pose.tinta.toFixed(3));
        anel.style.color = `rgb(${COR_DO_ANEL[pose.tom]})`;
        anel.setAttribute("opacity", pose.anel.toFixed(3));
        anel.setAttribute("stroke-width", (2 * (1 + 0.8 * pose.anel)).toFixed(2));
      }
    }
    if (t && avatar && corpo) porFantasmas(t, avatar, corpo, pose?.fantasmas ?? []);
    // Os anéis e símbolos por cima do mapa vão junto com o corpo.
    const k = M * (camera?.k ?? 1);
    if (pose?.base) { const l = palco.lugarDe?.(id); if (l) { const q = t && centroDe(t); if (q) pose = { ...pose, dx: q.x / M + pose.dx - l.x, dy: q.y / M + pose.dy - l.y }; } }
    palco.el?.querySelectorAll<HTMLElement>(`[data-corpo-de="${CSS.escape(id)}"]`).forEach((el) => { el.style.translate = pose ? `${(pose.dx * k).toFixed(2)}px ${(pose.dy * k).toFixed(2)}px` : ""; });
  }
  /** As cópias do corpo, por baixo dele: o Atordoamento que o dobra e os ecos do Empurrão. */
  function porFantasmas(t: Element, avatar: Element, corpo: Element, lista: NonNullable<Pose["fantasmas"]>) {
    const ja = [...t.querySelectorAll(".rv-token-fantasma")];
    for (const x of ja.slice(lista.length)) x.remove();
    lista.forEach((f, i) => {
      let el = ja[i];
      if (!el) {
        el = document.createElementNS("http://www.w3.org/2000/svg", "g");
        el.setAttribute("class", "rv-token-fantasma"); el.setAttribute("pointer-events", "none"); el.setAttribute("aria-hidden", "true");
        const copia = corpo.cloneNode(true) as Element;
        // Os recortes e a âncora do cartão continuam sendo os do token.
        for (const x of [copia, ...copia.querySelectorAll("*")]) for (const nome of ["id", "data-token-disco"]) x.removeAttribute(nome);
        copia.removeAttribute("class"); copia.removeAttribute("transform"); copia.querySelector(".rv-token-golpe")?.remove();
        el.append(copia);
        avatar.before(el);
      }
      el.setAttribute("transform", `translate(${(f.dx * M).toFixed(2)} ${(f.dy * M).toFixed(2)})`);
      el.setAttribute("opacity", f.alfa.toFixed(3));
    });
  }
  /** Do ponto de onde a pose conta para o lugar onde o token está desenhado. */
  function aqui(id: string, p: Pose): Pose {
    const t = p.base && noToken(id);
    if (!t) return p;
    const q = centroDe(t), x = p.base!.x - q.x / M, y = p.base!.y - q.y / M;
    return { ...p, dx: p.dx + x, dy: p.dy + y, fantasmas: p.fantasmas?.map((f) => ({ ...f, dx: f.dx + x, dy: f.dy + y })) };
  }
  function empurrar(id: string, d: PM | null) {
    const o = svg.querySelector<SVGGElement>(`.rv-objeto[data-objeto-id="${CSS.escape(id)}"]`);
    if (o) o.style.translate = d ? `${(d.x * M).toFixed(2)}px ${(d.y * M).toFixed(2)}px` : "";
  }
  /** No corpo a corpo, quem ataca passa por cima de quem está na mesma camada. */
  function erguer(ids: ReadonlySet<string>) {
    for (const [id, { peca, depois }] of erguidos) {
      if (ids.has(id)) continue;
      erguidos.delete(id);
      const antes = depois.find((x) => x.parentElement === peca.parentElement);
      if (antes) mover(peca, antes);
    }
    for (const id of ids) {
      const peca = erguidos.has(id) ? null : noToken(id)?.parentElement;
      if (!peca) continue;
      const depois: Element[] = [];
      for (let x = peca.nextElementSibling; x; x = x.nextElementSibling) depois.push(x);
      erguidos.set(id, { peca, depois });
      if (depois.length) mover(peca, null);
    }
  }
  /** Leva cada um ao lugar deste quadro e devolve ao seu quem já parou. */
  function mexer(poses: ReadonlyMap<string, Pose>, objetos: ReadonlyMap<string, PM>) {
    for (const id of foraDoLugar) if (!poses.has(id)) vestir(id, null);
    for (const id of objetosFora) if (!objetos.has(id)) empurrar(id, null);
    poses.forEach((p, id) => vestir(id, p));
    objetos.forEach((o, id) => empurrar(id, o));
    foraDoLugar = new Set(poses.keys());
    objetosFora = new Set(objetos.keys());
  }

  /** Enquanto a cena corre, o anel de quem está nela fica debaixo do token e do golpe, e não por cima do mapa. */
  function porAneis(b: CanvasRenderingContext2D | null, poses: ReadonlyMap<string, Pose>, acima: ReadonlySet<string>, { x: X, y: Y, k: z }: CameraDaTela) {
    const agora = new Set<HTMLElement>();
    for (const el of b ? palco.el?.querySelectorAll<HTMLElement>(".cbt-alvo[data-corpo-de]") ?? [] : []) {
      const id = el.dataset.corpoDe!, t = noToken(id), r = parseFloat(el.style.width) / 2;
      if (!t || !r) continue;
      const p = poses.get(id), q = centroDe(t), x = X + (q.x + (p?.dx ?? 0) * M) * z, y = Y + (q.y + (p?.dy ?? 0) * M) * z, [cor, brilho] = ANEIS[el.classList.contains("al") ? "al" : "am"];
      const f = r + 40, caixa = { x: x - f, y: y - f, l: f * 2, a: f * 2 }, c = acima.has(id) ? g : b!;
      c.save();
      c.beginPath(); c.rect(caixa.x, caixa.y, caixa.l, caixa.a); c.arc(x, y, r, 0, Math.PI * 2); c.clip("evenodd");
      c.shadowColor = `rgba(${cor},${brilho})`; c.shadowBlur = 24 * dpr; c.fillStyle = `rgb(${cor})`;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.shadowColor = "transparent"; c.beginPath(); c.arc(x, y, r + 2.5, 0, Math.PI * 2); c.fill();
      c.restore();
      if (c === g) suja = juntar(suja, caixa); else sujo = juntar(sujo, caixa);
      el.style.visibility = "hidden";
      agora.add(el);
    }
    for (const el of escondidos) if (!agora.has(el)) el.style.visibility = "";
    escondidos = agora;
  }

  // ── A etiqueta ────────────────────────────────────────────────────
  /** Os dois lugares da etiqueta de um alvo e o que o token ocupa entre eles, na tela. */
  function emVolta(m: CenaMontada, { alvo: { id, raio } }: LinhaMontada) {
    const t = camera && noToken(id);
    if (!t) return null;
    const c = centroDe(t), p = posesAgora.get(id), q = p?.base ? { x: c.x + p.dx * M, y: c.y + p.dy * M } : c, z = camera!.k, r = raio * 1.14 * M * z, x = camera!.x + q.x * z, y = camera!.y + q.y * z;
    const sobe = palco.el?.querySelector(`.efs[data-corpo-de="${CSS.escape(id)}"]`) ? SOBRE_OS_SIMBOLOS : 0;
    const pe = Math.max(r + 11.6, ...placasDe(m).filter((c) => c.token === id).map((c) => (c.y + c.a) * z));
    return { x, cima: y - r - 24 - sobe, baixo: y + pe + 16, corpo: { x: x - r, y: y - r, l: r * 2, a: r + pe } };
  }
  /** Em cima do token. Embaixo, quando em cima cobriria outro alvo do mesmo ataque ou a etiqueta dele. */
  function ladoDaEtiqueta(m: CenaMontada, l: LinhaMontada, el: HTMLElement): "cima" | "baixo" {
    const ja = lados.get(l);
    if (ja) return ja.lado;
    const largura = el.offsetWidth, meu = emVolta(m, l), ocupado: Caixa[] = [];
    const placa = (e: NonNullable<ReturnType<typeof emVolta>>, lado: "cima" | "baixo", w: number): Caixa => ({ x: e.x - w / 2, y: e[lado] - 12, l: w, a: 24 });
    for (const o of m.linhas) {
      const e = o.alvo.id !== l.alvo.id && emVolta(m, o), dela = lados.get(o);
      if (e) ocupado.push(e.corpo, ...(dela ? [placa(e, dela.lado, dela.largura)] : []));
    }
    const livre = (lado: "cima" | "baixo") => { const c = placa(meu!, lado, largura); return !ocupado.some((o) => c.x < o.x + o.l && o.x < c.x + c.l && c.y < o.y + o.a && o.y < c.y + c.a); };
    const lado = !meu || livre("cima") || !livre("baixo") ? "cima" : "baixo";
    lados.set(l, { lado, largura });
    return lado;
  }
  function porEtiqueta(m: CenaMontada, l: LinhaMontada, i: number, e: { alfa: number; desce: number; escala: number } | null, daCondicao = false) {
    const el = palco.el?.querySelector<HTMLElement>(`[data-etiqueta="${CSS.escape(`${m.cena.id}:${i}${daCondicao ? ":c" : ""}`)}"]`), onde = e && el ? emVolta(m, l) : null;
    if (!e || !el || !onde) return;
    acesas.add(el);
    const reto = (v: number) => Math.round(v * dpr) / dpr;
    const x = reto(canto.x + onde.x), lado = ladoDaEtiqueta(m, l, el), y = reto(canto.y + onde[lado] + (daCondicao ? (lado === "cima" ? -ENTRE_ETIQUETAS : ENTRE_ETIQUETAS) : 0));
    el.style.opacity = e.alfa.toFixed(3);
    el.style.transform = `translate(${x}px, ${(y + e.desce).toFixed(2)}px) translate(-50%, -50%) scale(${e.escala.toFixed(4)})`;
  }

  // ── O que o traço não cobre ───────────────────────────────────────
  function placasDe(m: CenaMontada): Placa[] {
    const prontas = placas.get(m);
    if (prontas) return prontas;
    const c = caixaDaCena(m, { k: M, P: (p) => [p.x * M, p.y * M], dpr: 1 }), folga = 2 * tam, lista: Placa[] = [];
    for (const t of svg.querySelectorAll<SVGGElement>("g.rv-token[data-token-id]")) {
      const q = centroDe(t);
      if (q.x < c.x - folga || q.x > c.x + c.l + folga || q.y < c.y - folga || q.y > c.y + c.a + folga) continue;
      for (const el of t.querySelectorAll<SVGGraphicsElement>(POR_CIMA)) {
        const b = el.getBBox(), o = passo(el), estilo = el instanceof SVGTextElement ? getComputedStyle(el) : null;
        if (!b.width || (estilo && Number(estilo.opacity) < 0.1)) continue;
        lista.push({
          token: t.dataset.tokenId!, x: o.x + b.x, y: o.y + b.y, l: b.width, a: b.height,
          nome: estilo && { texto: el.textContent ?? "", fonte: `${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`, espaco: estilo.letterSpacing, x: Number(el.getAttribute("x")), y: Number(el.getAttribute("y")) },
        });
      }
    }
    placas.set(m, lista);
    return lista;
  }
  function recortar(vivas: readonly CenaMontada[], poses: ReadonlyMap<string, Pose>, { x: X, y: Y, k: z }: CameraDaTela) {
    const lugares = new Map<string, P | null>();
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = g.strokeStyle = "#000";
    g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.lineWidth = 3;
    for (const m of vivas) for (const c of placasDe(m)) {
      if (!lugares.has(c.token)) { const t = noToken(c.token), p = poses.get(c.token), q = t && centroDe(t); lugares.set(c.token, q && { x: q.x + (p?.dx ?? 0) * M, y: q.y + (p?.dy ?? 0) * M }); }
      const o = lugares.get(c.token);
      if (!o) continue;
      g.setTransform(z * dpr, 0, 0, z * dpr, (X + o.x * z) * dpr, (Y + o.y * z) * dpr);
      if (c.nome) {
        g.font = c.nome.fonte;
        if ("letterSpacing" in g) g.letterSpacing = c.nome.espaco;
        g.strokeText(c.nome.texto, c.nome.x, c.nome.y);
        g.fillText(c.nome.texto, c.nome.x, c.nome.y);
      } else { g.beginPath(); g.roundRect(c.x - 1, c.y - 1, c.l + 2, c.a + 2, Math.min(c.l, c.a) / 2 + 1); g.fill(); }
    }
    if ("letterSpacing" in g) g.letterSpacing = "0px";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "source-over";
  }

  /** Quem joga só vê o traço por onde enxerga: à vista, no claro e fora da fumaça. Em volta dos seus, sempre. */
  function mascarar({ vista, luz, recorte, acima }: NoMapaAgora, vivas: readonly CenaMontada[], onde: Caixa, { x: X, y: Y, k: z }: CameraDaTela) {
    if (!vista && !recorte) return;
    if (folha.width !== tela.width || folha.height !== tela.height) { folha.width = tela.width; folha.height = tela.height; }
    const c = vista?.caixa, colar = (de: HTMLCanvasElement) => f.drawImage(de, X + c!.minX * tam * z, Y + c!.minY * tam * z, (c!.maxX - c!.minX) * tam * z, (c!.maxY - c!.minY) * tam * z);
    const redondo = (x: number, y: number, cheio: number, r: number) => {
      const tom = f.createRadialGradient(X + x * z, Y + y * z, cheio * z, X + x * z, Y + y * z, r * z);
      tom.addColorStop(0, "#fff"); tom.addColorStop(1, "rgba(255,255,255,0)");
      f.fillStyle = tom; f.beginPath(); f.arc(X + x * z, Y + y * z, r * z, 0, Math.PI * 2); f.fill();
    };
    f.setTransform(dpr, 0, 0, dpr, 0, 0);
    f.save();
    f.beginPath(); f.rect(onde.x, onde.y, onde.l, onde.a); f.clip();
    f.clearRect(onde.x, onde.y, onde.l, onde.a);
    f.fillStyle = "#fff";
    if (vista && luz) {
      // Um quarto de luz já deixa ver quem está ali: o traço também aparece inteiro.
      f.globalCompositeOperation = "lighter";
      for (let i = 0; i < 4; i++) colar(luz);
      f.globalCompositeOperation = "source-over";
      if (vista.noEscuro) colar(vista.noEscuro);
      for (const { ponto: p } of vista.olhos) redondo(p.x * tam, p.y * tam, PERTO_NO_ESCURO * M * 0.8, PERTO_NO_ESCURO * M);
    } else f.fillRect(onde.x, onde.y, onde.l, onde.a);
    f.globalCompositeOperation = "destination-in";
    if (vista) colar(vista.vista);
    if (recorte) {
      f.beginPath();
      for (const ps of recorte) { ps.forEach((p, i) => (i ? f.lineTo(X + p.x * z, Y + p.y * z) : f.moveTo(X + p.x * z, Y + p.y * z))); f.closePath(); }
      f.fillStyle = "#fff"; f.fill();
    }
    f.globalCompositeOperation = "source-over";
    for (const m of vivas) for (const b of [...(m.cena.de ? [m.cena.de] : []), ...m.linhas.map((l) => l.alvo)]) {
      if (acima.has(b.id)) redondo(b.em.x * M, b.em.y * M, (b.raio + m.rt * 1.1) * M, (b.raio + m.rt * 2.2) * M);
    }
    f.restore();
    g.save();
    g.beginPath(); g.rect(onde.x, onde.y, onde.l, onde.a); g.clip();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(folha, 0, 0);
    g.restore();
  }

  // ── O quadro ──────────────────────────────────────────────────────
  function desenhar() {
    if (!camera) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const { x: X, y: Y, k: z, largura, altura } = camera, k = M * z, poses = new Map<string, Pose>();
    const v: Vista = {
      k, P: (p) => [X + p.x * k, Y + p.y * k], dpr,
      corpo: ({ alvo: { id } }) => { const t = noToken(id), q = t && centroDe(t), p = poses.get(id); return q && { x: q.x / M + (p?.dx ?? 0), y: q.y / M + (p?.dy ?? 0) }; },
    };
    for (const [chave, x] of presos) if (x.ate < performance.now() / 1000) presos.delete(chave);
    const noAr = parada ? [parada] : fila.noAr(agora), L = Math.round(largura * dpr), A = Math.round(altura * dpr), quieto = calmo.matches && !parada;
    embaixo = chao();
    const b = embaixo?.getContext("2d") ?? null, visto = mapa();
    if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; suja = null; }
    if (embaixo && (embaixo.width !== L || embaixo.height !== A)) { embaixo.width = L; embaixo.height = A; sujo = null; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    b?.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (suja) g.clearRect(suja.x, suja.y, suja.l, suja.a);
    if (sujo) b?.clearRect(sujo.x, sujo.y, sujo.l, sujo.a);
    suja = sujo = null;
    const antes = acesas;
    acesas = new Set();
    const objetos = new Map<string, PM>(), golpes: { m: CenaMontada; em: number; corrido: number | undefined; alfa: number }[] = [];
    for (const { m, s, corrido, etiqueta } of noAr) {
      if (!parada) for (const l of m.linhas) {
        if (s < l.tiros[0].t1) continue;
        largar(m.cena.id, l.alvo.id);
        palco.aoAcertar?.(m.cena.id, l.alvo.id, "golpe");
        if (!l.critico?.condicao || s >= l.critico.t + CONDICAO_EM) palco.aoAcertar?.(m.cena.id, l.alvo.id, "selo");
        if (!l.critico?.cai || quieto || s >= l.critico.t + CAIU_EM) palco.aoAcertar?.(m.cena.id, l.alvo.id, "item");
      }
      // Com menos movimento, só o quadro parado, pelo tempo da etiqueta.
      const alfa = quieto ? Math.max(0, ...m.linhas.map((l) => etiqueta(l)?.alfa ?? 0)) : 1, em = quieto ? m.quieto : s;
      if (alfa > 0 && em < m.limpo) golpes.push({ m, em, corrido: quieto ? undefined : corrido, alfa });
      if (alfa > 0 && em < m.assenta) {
        const p = posesDaCena(m, em);
        p.corpos.forEach((x, id) => poses.set(id, aqui(id, { ...x, tinta: x.tinta * alfa, anel: x.anel * alfa })));
        p.objetos.forEach((o, id) => objetos.set(id, o));
      }
      m.linhas.forEach((l, i) => { if (!l.rotulo) return; const e = etiqueta(l); porEtiqueta(m, l, i, e && quieto ? { ...e, desce: 0, escala: 1 } : e); });
      m.linhas.forEach((l, i) => { if (!l.critico?.condicao || !l.rotulo) return; const e = etiqueta(l, l.critico.t + CONDICAO_EM); porEtiqueta(m, l, i, e && quieto ? { ...e, desce: 0, escala: 1 } : e, true); });
    }
    for (const { id, em } of presos.values()) if (!poses.has(id)) poses.set(id, aqui(id, { dx: 0, dy: 0, esc: 1, tinta: 0, anel: 0, tom: "bom", base: em }));
    posesAgora = poses;
    for (const el of antes) if (!acesas.has(el)) el.style.opacity = "0";
    /** As cenas em que alguém ainda se mexe; das outras, só sobra fumaça, estojo ou a arma cravada. */
    const vivas = golpes.filter(({ m, em }) => em < m.assenta).map(({ m }) => m), todas = golpes.map(({ m }) => m);
    porAneis(vivas.length ? b : null, poses, visto.acima, camera);
    for (const { m, em, corrido, alfa } of golpes) {
      const caixa = caixaDaCena(m, v);
      g.globalAlpha = alfa;
      pintarCena(g, m, em, v, corrido);
      g.globalAlpha = 1;
      suja = juntar(suja, caixa);
      if (!b || !deixaNoChao(m)) continue;
      b.globalAlpha = alfa;
      pintarChao(b, m, em, v);
      b.globalAlpha = 1;
      sujo = juntar(sujo, caixa);
    }
    if (suja) {
      const x = Math.max(0, Math.floor(suja.x)), y = Math.max(0, Math.floor(suja.y));
      suja = { x, y, l: Math.max(0, Math.min(largura, Math.ceil(suja.x + suja.l)) - x), a: Math.max(0, Math.min(altura, Math.ceil(suja.y + suja.a)) - y) };
      if (suja.l && suja.a) { recortar(todas, poses, camera); mascarar(visto, todas, suja, camera); }
    }
    mexer(poses, objetos);
    erguer(new Set(vivas.flatMap((m) => (m.cena.golpe && m.cena.de ? [m.cena.de.id] : []))));
    for (const q of [quadroDaTela, embaixo?.parentElement]) if (q) q.style.display = golpes.length ? "" : "none";
    palco.el?.toggleAttribute("data-em-cena", vivas.length > 0);
  }
  function quadro(ms: number) {
    raf = 0;
    agora = ms / 1000;
    desenhar();
    if (!fila.vazia() || presos.size) { raf = requestAnimationFrame(quadro); return; }
    guardarTelas();
    palco.aoEsvaziar?.();
  }
  /** As telas só ocupam memória enquanto há o que mostrar. */
  const guardarTelas = () => { for (const t of [tela, folha, embaixo]) if (t) t.width = t.height = 0; suja = sujo = null; };
  const largar = (cena: string, id?: string) => { for (const [chave, x] of presos) if (chave.startsWith(`${cena}:`) && (id === undefined || x.id === id)) { presos.delete(chave); largados.add(chave); } if (id === undefined) largados.add(cena); };
  const acordar = () => { if (!raf && !parada) raf = requestAnimationFrame(quadro); };
  const montar = (c: CenaDeAtaque, p: Palco) => { palco = p; medirPalco(); return montarCena(c, { ateAParede: ateAParede(p.paredes) }); };

  return {
    enquadrar(c: CameraDaTela) {
      camera = c;
      if (!parada && fila.vazia() && !presos.size) return;
      medirPalco();
      desenhar();
    },
    tocar(c: CenaDeAtaque, p: Palco) {
      parada = null;
      fila.por(montar(c, p), performance.now() / 1000);
      acordar();
    },
    /** O token continua desenhado em `em` até a cena `cena` o levar. Vale uma vez por cena. */
    prender(cena: string, id: string, em: PM, p: Palco) {
      const chave = `${cena}:${id}`;
      if (largados.has(chave) || largados.has(cena)) return;
      const ja = presos.get(chave);
      if (ja) { ja.em = em; return; }
      presos.set(chave, { id, em, ate: performance.now() / 1000 + PRESO_S });
      if (fila.vazia()) { palco = p; medirPalco(); }
      acordar();
    },
    /** Esta cena não vai mais levar ninguém. */
    largar(cena: string) { const tinha = presos.size; largar(cena); if (presos.size < tinha) acordar(); },
    /** A cena congelada em `s` segundos do relógio (com as paradas), para conferir ao lado da prancheta. */
    mostrar(c: CenaDeAtaque, s: number, p: Palco) {
      const f1 = criarFila(), m = montar(c, p);
      f1.por(m, 0);
      const corrido = s - m.inicio;
      parada = { m, s: tempoDaCena(corrido, m.paradas, m.inicio), corrido, etiqueta: (l, desde) => f1.noAr(corrido)[0]?.etiqueta(l, desde) ?? null };
      desenhar();
      return m;
    },
    /** Sai da tela; se o ataque acontecer de novo, prende de novo. */
    tirar(id: string) {
      const tinha = [...presos.keys()].filter((k) => k.startsWith(`${id}:`));
      for (const k of tinha) presos.delete(k);
      for (const k of largados) if (k === id || k.startsWith(`${id}:`)) largados.delete(k);
      if (fila.vazia() && !tinha.length) return;
      fila.tirar(id); acordar();
    },
    limpar() { parada = null; fila.limpar(); presos.clear(); largados.clear(); acordar(); },
    parar() {
      cancelAnimationFrame(raf);
      fila.limpar(); presos.clear();
      mexer(new Map(), new Map());
      erguer(new Set());
      for (const el of escondidos) el.style.visibility = "";
      for (const el of acesas) el.style.opacity = "0";
      guardarTelas();
      palco.el?.removeAttribute("data-em-cena");
    },
  };
}
