/**
 * O mapa redesenhado numa tela, para uma lente poder entortá-lo: o navegador
 * não deixa ler o que já pintou. O que é traço (grade, terreno, objetos,
 * tokens) vira imagem uma vez e fica guardado até mudar; as imagens da cena e
 * as telas de luz, clima e visão entram ao vivo, na ordem em que o mapa as põe.
 */

import type { CameraDaTela } from "../../mapa/clima/useTelaNoMapa";

/** Em pixels da tela, a partir do canto do mapa. */
export interface Retangulo { x: number; y: number; l: number; a: number }
export interface PoseNaFoto { /** Em medidas do mapa. */ dx: number; dy: number; esc: number }
type Tela = CanvasRenderingContext2D;

/** O que muda a aparência de um elemento do mapa. O resto do estilo não chega à imagem. */
const ESTILOS = [
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-opacity", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "vector-effect",
  "opacity", "color", "visibility", "display", "filter", "clip-path", "clip-rule", "mask", "mix-blend-mode", "paint-order", "transform", "transform-origin", "transform-box", "translate", "rotate", "scale",
  "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline", "text-transform", "stop-color", "stop-opacity", "overflow",
] as const;
/** Valor inicial: não precisa ir escrito. */
const INICIAIS: Readonly<Record<string, string>> = {
  "fill-opacity": "1", "fill-rule": "nonzero", stroke: "none", "stroke-opacity": "1", "stroke-dasharray": "none", "stroke-dashoffset": "0px", "stroke-linecap": "butt", "stroke-linejoin": "miter", "stroke-miterlimit": "4", "vector-effect": "none",
  opacity: "1", filter: "none", "clip-path": "none", "clip-rule": "nonzero", mask: "none", "mix-blend-mode": "normal", "paint-order": "normal", transform: "none", translate: "none", rotate: "none", scale: "none", "dominant-baseline": "auto", "text-transform": "none",
};
const SVG = "http://www.w3.org/2000/svg", XLINK = "http://www.w3.org/1999/xlink";
/** O que o pintor mexe a cada quadro: na imagem do token, fica parado. */
const DO_GESTO = ["rv-token-avatar", "rv-token-corpo"];
/** Folga em volta do pedido, para a imagem servir enquanto o efeito anda um pouco. */
const FOLGA = 60;
/** A imagem de um traço que muda sem parar não é refeita mais que isto. */
const ENTRE_FOTOS_MS = 90;

const novaTela = (l: number, a: number): Tela => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(l)); c.height = Math.max(1, Math.ceil(a)); return c.getContext("2d")!; };
const cruza = (a: Retangulo, b: Retangulo) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.a && b.y < a.y + a.a;
const contem = (a: Retangulo, b: Retangulo) => a.x <= b.x && a.y <= b.y && a.x + a.l >= b.x + b.l && a.y + a.a >= b.y + b.a;

// ── O que a imagem precisa levar dentro ─────────────────────────────

const embutidos = new Map<string, Promise<string | null>>();
/** Uma imagem dentro de um SVG só aparece se for junto. `null`: o servidor dela não deixa ler. */
function embutir(url: string): Promise<string | null> {
  if (url.startsWith("data:")) return Promise.resolve(url);
  const ja = embutidos.get(url);
  if (ja) return ja;
  const p = fetch(url).then(async (r) => {
    if (!r.ok) return null;
    const b = await r.blob();
    return new Promise<string | null>((ok) => { const l = new FileReader(); l.onload = () => ok(l.result as string); l.onerror = () => ok(null); l.readAsDataURL(b); });
  }).catch(() => null);
  embutidos.set(url, p);
  return p;
}
const fontes = new Map<string, Promise<string>>();
/** As letras do mapa: só as famílias pedidas e só os pedaços do alfabeto que o português usa. */
function fontesDe(familias: ReadonlySet<string>): Promise<string> {
  const chave = [...familias].sort().join("|");
  let p = fontes.get(chave);
  if (p) return p;
  const regras: CSSFontFaceRule[] = [];
  for (const folha of document.styleSheets) {
    let lista: CSSRuleList;
    try { lista = folha.cssRules; } catch { continue; }
    for (const r of lista) if (r instanceof CSSFontFaceRule) regras.push(r);
  }
  const limpa = (f: string) => f.trim().replace(/^["']|["']$/g, "");
  p = Promise.all(regras.flatMap((r) => {
    const alcance = r.style.getPropertyValue("unicode-range"), url = /url\(["']?([^"')]+)/.exec(r.style.getPropertyValue("src"))?.[1];
    if (!url || !familias.has(limpa(r.style.getPropertyValue("font-family"))) || (alcance && !/U\+(0{1,4}|00)-0*FF\b/i.test(alcance))) return [];
    return [embutir(new URL(url, r.parentStyleSheet?.href ?? document.baseURI).href).then((d) => d && r.cssText.replace(/src:[^;}]+/, `src: url("${d}")`))];
  })).then((l) => l.filter(Boolean).join("\n"));
  fontes.set(chave, p);
  return p;
}

interface Copia { no: Element; familias: Set<string>; imagens: { el: Element; url: string }[] }
/** A cópia de um pedaço do mapa com o estilo escrito em cada elemento. */
function copiar(el: Element, cabe: (el: Element) => boolean, raiz: boolean, feito: Copia): Element | null {
  if (el.tagName === "foreignObject" || el.tagName === "title" || el.classList.contains("rv-token-fantasma")) return null;
  const cs = getComputedStyle(el);
  if (cs.display === "none" || (cs.opacity === "0" && !raiz)) return null;
  const c = el.cloneNode(false) as Element;
  for (const nome of ["class", "style", "tabindex", "role", "aria-label"]) c.removeAttribute(nome);
  const parado = raiz || DO_GESTO.some((x) => el.classList.contains(x));
  if (parado) c.removeAttribute("transform");
  const fixo = cs.vectorEffect === "non-scaling-stroke", dpr = Math.min(2, window.devicePixelRatio || 1);
  let estilo = "";
  for (const nome of ESTILOS) {
    if (parado && (nome === "transform" || nome === "translate" || nome === "rotate" || nome === "scale")) continue;
    const v = cs.getPropertyValue(nome);
    if (!v || INICIAIS[nome] === v || ((nome === "transform-origin" || nome === "transform-box") && cs.transform === "none" && cs.rotate === "none" && cs.scale === "none")) continue;
    // Traço que não engrossa com o zoom conta em pixels da página; a imagem conta em pontos da tela.
    if (fixo && (nome === "stroke-width" || nome === "stroke-dasharray" || nome === "stroke-dashoffset")) { estilo += `${nome}:${v.replace(/[\d.]+/g, (n) => String(Number(n) * dpr))};`; continue; }
    estilo += `${nome}:${v.replace(/url\("[^"#]*#/g, 'url("#')};`;
  }
  // O estilo já diz para onde o elemento foi levado.
  if (!parado && cs.transform !== "none") c.removeAttribute("transform");
  c.setAttribute("style", estilo);
  if (el instanceof SVGTextContentElement) for (const f of cs.fontFamily.split(",")) feito.familias.add(f.trim().replace(/^["']|["']$/g, ""));
  if (el instanceof SVGImageElement) feito.imagens.push({ el: c, url: el.href.baseVal });
  const muitos = el.children.length > 24;
  for (const f of el.childNodes) {
    if (f.nodeType === 3) c.append(f.cloneNode());
    else if (f instanceof Element && (!muitos || cabe(f))) { const n = copiar(f, cabe, false, feito); if (n) c.append(n); }
  }
  return c;
}

/** Os desenhos que os elementos usam por nome: degradês, hachuras, recortes. */
function definicoes(svg: SVGSVGElement, texto: string): string {
  const levados = new Map<string, string>(), fila = [...texto.matchAll(/url\((?:"|&quot;|')?#([^"')&]+)/g)].map((m) => m[1]);
  for (let id = fila.pop(); id !== undefined; id = fila.pop()) {
    if (levados.has(id)) continue;
    const el = svg.querySelector(`#${CSS.escape(id)}`), t = el ? new XMLSerializer().serializeToString(el) : "";
    levados.set(id, t);
    fila.push(...[...t.matchAll(/url\((?:"|&quot;|')?#([^"')&]+)/g)].map((m) => m[1]));
  }
  return [...levados.values()].join("");
}

/** Os elementos, na ordem, como uma imagem da caixa pedida. `k`: pontos da imagem por medida do mapa. */
async function revelar(svg: SVGSVGElement, els: readonly Element[], caixa: Retangulo, k: number, cabe: (el: Element) => boolean, raiz: boolean): Promise<{ cv: HTMLCanvasElement; faltou: boolean }> {
  const feito: Copia = { no: document.createElementNS(SVG, "g"), familias: new Set(), imagens: [] };
  for (const el of els) { const c = copiar(el, cabe, raiz, feito); if (c) feito.no.append(c); }
  const dados = await Promise.all(feito.imagens.map((i) => embutir(new URL(i.url, document.baseURI).href)));
  feito.imagens.forEach(({ el }, i) => { el.removeAttributeNS(XLINK, "href"); if (dados[i]) el.setAttribute("href", dados[i]!); else el.remove(); });
  const miolo = new XMLSerializer().serializeToString(feito.no), L = Math.ceil(caixa.l * k), A = Math.ceil(caixa.a * k);
  const letras = feito.familias.size ? await fontesDe(feito.familias) : "";
  const texto = `<svg xmlns="${SVG}" xmlns:xlink="${XLINK}" width="${L}" height="${A}" viewBox="${caixa.x} ${caixa.y} ${L / k} ${A / k}"><style>${letras}</style><defs>${definicoes(svg, miolo)}</defs>${miolo}</svg>`;
  const url = URL.createObjectURL(new Blob([texto], { type: "image/svg+xml" }));
  try {
    const im = new Image(); im.src = url;
    await im.decode();
    const g = novaTela(L, A);
    g.drawImage(im, 0, 0, L, A);
    return { cv: g.canvas, faltou: dados.some((d) => !d) };
  } finally { URL.revokeObjectURL(url); }
}

// ── O fotógrafo ─────────────────────────────────────────────────────

interface Traco { cv: HTMLCanvasElement | null; /** Em medidas do mapa. */ caixa: Retangulo; k: number; velho: boolean; fazendo: boolean; feitoEm: number }
interface Retrato extends Traco { faltou: boolean; imagem: SVGImageElement | null; raio: number }
type Camada = { tipo: "traco"; els: Element[] } | { tipo: "imagens"; el: Element } | { tipo: "tela"; cv: HTMLCanvasElement; modo: GlobalCompositeOperation; alfa: number } | { tipo: "tokens"; el: Element };

const NADA: Retangulo = { x: 0, y: 0, l: 0, a: 0 };
const traco = (): Traco => ({ cv: null, caixa: NADA, k: 0, velho: true, fazendo: false, feitoEm: 0 });

export function criarFotografo(svg: SVGSVGElement, aoMudar: () => void) {
  const mundo = svg.querySelector<SVGGElement>("#rv-mapa-mundo")!;
  let camadas: Camada[] | null = null, vivo = true;
  const tracos = new Map<Element, Traco>(), retratos = new Map<string, Retrato>();

  const nossa = (el: Element) => !!el.closest(".rv-ataques");
  const olho = new MutationObserver((ms) => {
    let mudou = false;
    for (const m of ms) {
      const alvo = m.target instanceof Element ? m.target : m.target.parentElement;
      if (!alvo || nossa(alvo) || alvo.closest("foreignObject, .rv-token-fantasma")) continue;
      if (alvo === mundo || m.type === "childList") camadas = null;
      const token = alvo.closest<SVGGElement>("g.rv-token[data-token-id]");
      if (token) {
        // Andar, recuar e corar é do quadro, não da imagem.
        if ((m.attributeName === "transform" && (alvo === token || DO_GESTO.some((x) => alvo.classList.contains(x)))) || alvo.closest(".rv-token-golpe")) continue;
        const r = retratos.get(token.dataset.tokenId!);
        if (r && !r.velho) { r.velho = true; mudou = true; }
        continue;
      }
      if (alvo.closest(".rv-camada-tokens")) continue;
      for (const t of tracos.values()) if (!t.velho) { t.velho = true; mudou = true; }
    }
    if (mudou) aoMudar();
  });
  olho.observe(mundo, { subtree: true, childList: true, attributes: true, characterData: true });

  /** As camadas por baixo de `fim`, da mais funda à mais alta. */
  function lerCamadas(): Camada[] {
    const l: Camada[] = [];
    for (const el of mundo.children) {
      if (el.classList.contains("rv-fora-da-grade") || (!nossa(el) && getComputedStyle(el).display === "none")) { l.push({ tipo: "traco", els: [] }); continue; }
      const telas = el.querySelectorAll("canvas");
      if (el.classList.contains("rv-camada-tokens")) { l.push({ tipo: "tokens", el }); continue; }
      if (telas.length) {
        for (const cv of telas) {
          let modo = "normal", alfa = 1;
          for (let x: Element | null = cv; x && x !== mundo; x = x.parentElement) { const cs = getComputedStyle(x); alfa *= Number(cs.opacity); if (cs.mixBlendMode !== "normal") modo = cs.mixBlendMode; }
          l.push({ tipo: "tela", cv, modo: (modo === "normal" ? "source-over" : modo === "plus-lighter" ? "lighter" : modo) as GlobalCompositeOperation, alfa });
        }
        if (nossa(el)) continue;
      } else if (el.querySelector(".rv-imagem-cena")) { l.push({ tipo: "imagens", el }); continue; }
      const antes = l[l.length - 1];
      if (antes?.tipo === "traco" && antes.els.length) antes.els.push(el); else l.push({ tipo: "traco", els: [el] });
    }
    return l;
  }
  /** Até onde vai o que está por baixo desta tela nossa. */
  const ate = (limite: Element): Camada[] => {
    const l: Camada[] = camadas ??= lerCamadas(), fica: Camada[] = [];
    const antesDele = (el: Element) => !!(el.compareDocumentPosition(limite) & Node.DOCUMENT_POSITION_FOLLOWING);
    for (const c of l) {
      const el = c.tipo === "traco" ? c.els[0] : c.tipo === "tela" ? c.cv : c.el;
      if (!el || !antesDele(el)) continue;
      // Um traço que começa embaixo e continua por cima do limite só entra até ele.
      fica.push(c.tipo === "traco" ? { tipo: "traco", els: c.els.filter(antesDele) } : c);
    }
    return fica;
  };

  function pedir(t: Traco, els: readonly Element[], caixa: Retangulo, k: number, raiz: boolean, pronto?: (faltou: boolean) => void) {
    if (t.fazendo || performance.now() - t.feitoEm < ENTRE_FOTOS_MS) return;
    t.fazendo = true; t.velho = false;
    const a = mundo.getScreenCTM(), z = a ? Math.abs(a.a) : 1, dentro = (el: Element) => {
      if (!a) return true;
      const b = el.getBoundingClientRect();
      return cruza({ x: (b.x - a.e) / z, y: (b.y - a.f) / z, l: b.width / z, a: b.height / z }, caixa);
    };
    revelar(svg, els, caixa, k, raiz ? () => true : dentro, raiz).then(({ cv, faltou }) => {
      if (!vivo) return;
      t.cv = cv; t.caixa = caixa; t.k = k; pronto?.(faltou); aoMudar();
    }, () => {}).finally(() => { t.fazendo = false; t.feitoEm = performance.now(); });
  }

  /** Uma imagem da cena, ao vivo, com o corte e o giro do mapa. */
  function porImagens(g: Tela, el: Element, c: CameraDaTela, dpr: number) {
    const base = mundo.getScreenCTM();
    if (!base) return;
    for (const im of el.querySelectorAll<SVGImageElement>("image")) {
      const m = im.getScreenCTM(), x = im.x.baseVal.value, y = im.y.baseVal.value, l = im.width.baseVal.value, a = im.height.baseVal.value;
      let alfa = 1;
      for (let e: Element | null = im; e && e !== mundo; e = e.parentElement) alfa *= Number(getComputedStyle(e).opacity);
      if (!m || alfa <= 0) continue;
      const r = base.inverse().multiply(m), z = c.k * dpr;
      g.save();
      g.setTransform(z * r.a, z * r.b, z * r.c, z * r.d, (c.x + r.e * c.k) * dpr, (c.y + r.f * c.k) * dpr);
      g.globalAlpha = alfa; g.imageSmoothingQuality = "high";
      try { g.drawImage(im, x, y, l, a); } catch { /* ainda carregando */ }
      g.restore();
    }
  }

  function porToken(g: Tela, t: SVGGElement, c: CameraDaTela, dpr: number, onde: Retangulo, pose: PoseNaFoto | undefined): boolean {
    const id = t.dataset.tokenId!, m = t.transform.baseVal.numberOfItems ? t.transform.baseVal.getItem(0).matrix : null, disco = t.querySelector<SVGCircleElement>("[data-token-disco]"), raio = disco?.r.baseVal.value ?? 20;
    if (!m) return true;
    const meia = raio * 2.6 + 24, px = c.x + m.e * c.k, py = c.y + m.f * c.k;
    if (!cruza({ x: px - meia * c.k, y: py - meia * c.k, l: 2 * meia * c.k, a: 2 * meia * c.k }, onde)) return true;
    let r = retratos.get(id);
    if (!r) retratos.set(id, r = { ...traco(), faltou: false, imagem: null, raio });
    const k = c.k * dpr;
    // O canto da imagem cai num ponto inteiro da tela: nada borra.
    const inteiro = (p: number) => (Math.floor((p - meia * c.k) * dpr) - p * dpr) / k;
    if (r.velho || Math.abs(r.k / k - 1) > 0.01) pedir(r, [t], { x: inteiro(px), y: inteiro(py), l: 2 * meia, a: 2 * meia }, k, true, (faltou) => { r!.faltou = faltou; r!.imagem = faltou ? t.querySelector("image") : null; r!.raio = raio; });
    if (!r.cv) return false;
    g.save();
    let alfa = 1;
    for (let e: Element | null = t; e && e !== mundo; e = e.parentElement) alfa *= Number(getComputedStyle(e).opacity);
    g.globalAlpha = alfa;
    const e = pose?.esc ?? 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.translate((px + (pose?.dx ?? 0) * c.k) * dpr, (py + (pose?.dy ?? 0) * c.k) * dpr);
    g.scale((e * k) / r.k, (e * k) / r.k);
    g.drawImage(r.cv, r.caixa.x * r.k, r.caixa.y * r.k);
    if (r.imagem) {
      // O retrato mora num lugar que não deixa ler: entra por cima do disco, no mesmo recorte.
      const R = (r.raio - 1) * r.k, { naturalWidth: w = 1, naturalHeight: h = 1 } = r.imagem as unknown as HTMLImageElement, s = (2 * R) / Math.min(w, h);
      g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
      try { g.drawImage(r.imagem, (-w * s) / 2, (-h * s) / 2, w * s, h * s); } catch { /* ainda carregando */ }
    }
    g.restore();
    return true;
  }

  return {
    /**
     * Pinta em `g`, no lugar certo da tela, tudo o que o mapa mostra em `onde`
     * por baixo de `limite`. `false`: ainda falta alguma imagem.
     */
    revelar(g: Tela, c: CameraDaTela, dpr: number, onde: Retangulo, limite: Element, poses?: ReadonlyMap<string, PoseNaFoto>): boolean {
      let pronta = true;
      const naTela = { x: (onde.x - c.x) / c.k, y: (onde.y - c.y) / c.k, l: onde.l / c.k, a: onde.a / c.k }, k = c.k * dpr, canto = svg.getBoundingClientRect();
      g.save();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.beginPath(); g.rect(onde.x, onde.y, onde.l, onde.a); g.clip();
      for (const camada of ate(limite)) {
        if (camada.tipo === "imagens") porImagens(g, camada.el, c, dpr);
        else if (camada.tipo === "tokens") {
          for (const t of camada.el.querySelectorAll<SVGGElement>("g.rv-token[data-token-id]")) if (!porToken(g, t, c, dpr, onde, poses?.get(t.dataset.tokenId!))) pronta = false;
        } else if (camada.tipo === "tela") {
          const { cv, modo, alfa } = camada, b = cv.getBoundingClientRect();
          if (!cv.width || !cv.height || !b.width || !b.height) continue;
          g.save(); g.globalCompositeOperation = modo; g.globalAlpha = alfa;
          g.drawImage(cv, b.x - canto.x, b.y - canto.y, b.width, b.height);
          g.restore();
        } else if (camada.els.length) {
          let t = tracos.get(camada.els[0]);
          if (!t) tracos.set(camada.els[0], t = traco());
          const serve = t.cv && Math.abs(t.k / k - 1) < 0.01 && contem(t.caixa, naTela);
          if (t.velho || !serve) {
            const f = FOLGA / c.k, reto = (v: number, o: number) => (Math.floor((o + (v - f) * c.k) * dpr) - o * dpr) / k;
            pedir(t, camada.els, { x: reto(naTela.x, c.x), y: reto(naTela.y, c.y), l: naTela.l + 2 * f + 1 / k, a: naTela.a + 2 * f + 1 / k }, k, false);
          }
          if (!t.cv || !contem(t.caixa, naTela)) pronta = false;
          if (t.cv) g.drawImage(t.cv, c.x + t.caixa.x * c.k, c.y + t.caixa.y * c.k, (t.cv.width / t.k) * c.k, (t.cv.height / t.k) * c.k);
        }
      }
      g.restore();
      return pronta;
    },
    /** Nada mais usa a foto: devolve a memória. */
    guardar() { tracos.clear(); retratos.clear(); camadas = null; },
    parar() { vivo = false; olho.disconnect(); tracos.clear(); retratos.clear(); },
  };
}
export type Fotografo = ReturnType<typeof criarFotografo>;
