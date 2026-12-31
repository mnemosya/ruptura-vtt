/**
 * Movimento do editor de blocos: o bloco que muda de tipo sai de onde o
 * texto estava, o marcador digitado (`##`, `-`) sai para trás, e o que foi
 * movido desliza até o lugar novo. Tempos e curvas são os da skill editor-craft.
 *
 * Só anima com a Web Animations API, que não toca nos atributos do DOM:
 * o ProseMirror não percebe. Digitar e quebrar linha nunca animam.
 * Aqui também mora ⌘/Ctrl+Shift+↑/↓, que move o bloco do cursor.
 */
import { Extension, type Editor } from "@tiptap/react";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";

/** Marca a transação cujo resultado desliza (mover bloco). */
export const META_MOVER = "og-mover";

/** Mola sem repique (1 − (1 + ωt)·e^(−ωt), ω = 9,2): o que abre ou nasce. */
export const MOLA = `linear(${Array.from({ length: 41 }, (_, i) => (i === 40 ? 1 : +(1 - (1 + 9.2 * i / 40) * Math.exp(-9.2 * i / 40)).toFixed(4))).join(",")})`;
/** O que vai de um lugar a outro. */
export const SUAVE = "cubic-bezier(.65, 0, .25, 1)";
/** O que surge ou some no lugar. */
export const SAIDA = "cubic-bezier(.23, 1, .32, 1)";
/** Menu fechando. */
export const VOLTA = "cubic-bezier(.4, 0, .2, 1)";

const CONVERTER = 240, MOVER = 220, MARCA = 160, NASCER = 220;
/** O que foi digitado no começo da linha e vira bloco. */
const E_MARCA = /^(#{1,3}|[-+*]|\d+\.|\[[ xX]?\]|>|```\S*|~~~\S*|-{3}|—-|_{3}|\*{3})$/;
const ITENS = new Set(["listItem", "taskItem"]);
const LISTAS = new Set(["bulletList", "orderedList", "taskList"]);

export const parado = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Cópia inerte de `el` dentro de `pai`, que some sozinha. Não responde a clique, leitor de tela nem teste. */
export function copiaQueSome(el: HTMLElement, pai: HTMLElement, quadros: Keyframe[], duration: number, easing: string) {
  const copia = el.cloneNode(true) as HTMLElement;
  for (const x of [copia, ...copia.querySelectorAll<HTMLElement>("*")]) for (const a of ["id", "role", "data-testid", "aria-label", "aria-selected"]) x.removeAttribute(a);
  copia.dataset.saindo = "";
  copia.inert = true;
  copia.setAttribute("aria-hidden", "true");
  copia.style.pointerEvents = "none";
  pai.append(copia);
  const some = () => copia.remove();
  copia.animate(quadros, { duration, easing, fill: "forwards" }).finished.then(some, some);
  return copia;
}

/** Retângulo da primeira linha de texto do elemento, pulando `pular` letras. `null` quando não há texto. */
export function primeiraLinha(el: HTMLElement, pular = 0): DOMRect | null {
  const textos = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = textos.nextNode(); n; n = textos.nextNode()) {
    const texto = n.textContent ?? "", inicio = Math.min(pular, texto.length);
    pular -= inicio;
    if (!texto.slice(inicio).trim()) continue;
    const r = document.createRange();
    r.setStart(n, inicio);
    r.setEnd(n, texto.length);
    const linha = [...r.getClientRects()].find((c) => c.width > 0 && c.height > 0);
    if (linha) return linha;
  }
  return null;
}

/** Blocos de primeiro nível e itens de lista, com a posição de cada um. */
function percorrer(doc: PMNode, ver: (no: PMNode, pos: number) => boolean) {
  doc.descendants((no, pos, pai) => {
    if (pai === doc || ITENS.has(no.type.name)) return ver(no, pos);
    return LISTAS.has(no.type.name);
  });
}

/** O índice do bloco que trocou de tipo, se foi só isso que mudou na estrutura. */
function convertido(antes: PMNode, depois: PMNode): number {
  // Converter o último bloco ganha um parágrafo vazio embaixo (TrailingNode).
  const sobra = depois.childCount === antes.childCount + 1 && depois.lastChild?.type.name === "paragraph" && !depois.lastChild.content.size;
  if (antes.childCount !== depois.childCount && !sobra) return -1;
  for (let i = 0; i < antes.childCount; i++) {
    const a = antes.child(i), d = depois.child(i);
    if (a !== d && (a.type !== d.type || a.attrs.level !== d.attrs.level)) return i;
  }
  return -1;
}

interface Marca { texto: string; tamanho: number; rect: DOMRect; fonte: string; cor: string }
interface Medida {
  topos: Map<PMNode, number>; indice: number; linha: DOMRect | null; corpo: number; moveu: boolean;
  marca: Marca | null; divisores: PMNode[];
  /** Formatação por atalho (`**assim**`) ou link colado: só o trecho novo se mexe. */
  trecho: "atalho" | "colado" | null;
}

/** O marcador que o atalho vai apagar, medido antes de sumir. */
function marcaDigitada(ed: Editor): Marca | null {
  const { $from } = ed.state.selection;
  // O TipTap escreve o espaço antes de aplicar a regra: aqui já está "## ".
  const antes = $from.parent.textBetween(0, $from.parentOffset), texto = antes.trim();
  if (!E_MARCA.test(texto)) return null;
  const a = ed.view.domAtPos($from.start()), b = ed.view.domAtPos($from.pos);
  const r = document.createRange();
  r.setStart(a.node, a.offset); r.setEnd(b.node, b.offset);
  const rect = r.getClientRects()[0], pai = elDe(ed, $from.before());
  if (!rect || !pai) return null;
  const cs = getComputedStyle(pai);
  return { texto, tamanho: antes.length, rect, fonte: cs.font, cor: cs.color };
}

/** O marcador sai: some deslizando para trás, por cima do lugar em que estava. */
function marcaSai(ed: Editor, m: Marca, titulo: boolean) {
  const casco = ed.view.dom.closest<HTMLElement>(".og-ed-casco");
  if (!casco) return;
  const c = casco.getBoundingClientRect(), el = document.createElement("span");
  el.className = "og-ed-marca";
  el.textContent = m.texto;
  Object.assign(el.style, { left: `${m.rect.left - c.left}px`, top: `${m.rect.top - c.top}px`, font: m.fonte, lineHeight: `${m.rect.height}px`, color: m.cor });
  copiaQueSome(el, casco, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(-.35em) scale(${titulo ? 1.15 : 1})` }], MARCA, SAIDA);
}

/** O que é próprio do tipo novo nasce: marcador da lista, aspas, ícone, fundo da caixa. */
function nascer(el: HTMLElement) {
  const cresce = [{ opacity: 0, scale: ".4" }, {}], mola = { duration: NASCER, easing: MOLA };
  if (el.matches("ul, ol")) {
    for (const li of el.querySelectorAll<HTMLElement>(":scope > li")) {
      const caixa = li.querySelector<HTMLElement>(":scope > label");
      if (caixa) caixa.animate(cresce, mola); else li.animate(cresce, { ...mola, pseudoElement: "::before" });
    }
    return;
  }
  if (el.matches("blockquote")) el.animate(cresce, { ...mola, pseudoElement: "::before" });
  el.querySelector(":scope > .og-ed-destaque-ic")?.animate(cresce, mola);
  if (el.matches("pre, aside")) el.animate([{ backgroundColor: "transparent", boxShadow: "none" }, {}], { duration: CONVERTER, easing: SAIDA });
}

/** A menção inserida cresce a partir da esquerda. A etiqueta é React: chega um instante depois. */
export function mencaoNasce(ed: Editor, pos: number) {
  if (parado()) return;
  requestAnimationFrame(() => {
    if (ed.isDestroyed) return;
    const no = ed.view.nodeDOM(pos), el = no instanceof HTMLElement ? no.querySelector<HTMLElement>(".og-men") : null;
    el?.animate([{ opacity: 0, transform: "scale(.9)", transformOrigin: "0 50%" }, { opacity: 1, transform: "none", transformOrigin: "0 50%" }], { duration: 180, easing: MOLA });
  });
}

const elDe = (ed: Editor, pos: number) => {
  const el = ed.view.nodeDOM(pos);
  return el instanceof HTMLElement ? el : null;
};
function posDoFilho(doc: PMNode, indice: number) {
  let pos = 0;
  for (let i = 0; i < indice; i++) pos += doc.child(i).nodeSize;
  return pos;
}
/** Elemento que dá o corpo da letra: o texto dentro da lista, da citação ou do destaque. */
const corpoDe = (el: HTMLElement) => parseFloat(getComputedStyle(el.matches("ul, ol, aside, blockquote") ? el.querySelector("p") ?? el : el).fontSize);

/** Move o bloco (ou o item da lista) do cursor uma posição. */
export function moverBloco(ed: Editor, dir: -1 | 1): boolean {
  const { doc, selection: sel, tr } = ed.state;
  const { $from, $to } = sel;
  if ($from.depth === 0) return false;
  let prof = 0;
  for (let d = $from.depth; d > 1; d--) {
    if (ITENS.has($from.node(d).type.name) && $from.node(d - 1).childCount > 1 && $from.sharedDepth($to.pos) >= d) { prof = d - 1; break; }
  }
  const pai = $from.node(prof), base = prof ? $from.start(prof) : 0;
  const de = $from.index(prof), ate = $to.depth >= prof ? Math.min($to.index(prof), pai.childCount - 1) : de;
  const vizinho = dir < 0 ? de - 1 : ate + 1;
  if (vizinho < 0 || vizinho >= pai.childCount) return true;
  let inicio = base;
  for (let i = 0; i < Math.min(de, vizinho); i++) inicio += pai.child(i).nodeSize;
  const grupo: PMNode[] = [];
  for (let i = de; i <= ate; i++) grupo.push(pai.child(i));
  const viz = pai.child(vizinho), tamanho = grupo.reduce((s, n) => s + n.nodeSize, 0);
  tr.replaceWith(inicio, inicio + tamanho + viz.nodeSize, dir < 0 ? [...grupo, viz] : [viz, ...grupo]);
  const delta = dir * viz.nodeSize;
  if (sel instanceof TextSelection) tr.setSelection(TextSelection.create(tr.doc, sel.anchor + delta, sel.head + delta));
  else tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(sel.from + delta, doc.content.size))));
  ed.view.dispatch(tr.setMeta(META_MOVER, true).scrollIntoView());
  return true;
}

export const Movimento = Extension.create<{ onAviso: (texto: string) => void }, { medida: Medida | null }>({
  name: "movimento",
  addOptions: () => ({ onAviso: () => {} }),
  addStorage: () => ({ medida: null }),

  addKeyboardShortcuts() {
    const mover = (dir: -1 | 1) => () => {
      const antes = this.editor.state.doc;
      const ok = moverBloco(this.editor, dir);
      if (ok && this.editor.state.doc !== antes) this.options.onAviso(dir < 0 ? "Movido para cima" : "Movido para baixo");
      return ok;
    };
    return { "Mod-Shift-ArrowUp": mover(-1), "Mod-Shift-ArrowDown": mover(1) };
  },

  // O TipTap não tem gancho de extensão para o antes; o evento tem.
  onBeforeCreate() {
    this.editor.on("beforeTransaction", ({ editor, transaction, nextState }) => {
      this.storage.medida = null;
      if (!transaction.docChanged || parado()) return;
      const antes = editor.state.doc;
      const moveu = !!transaction.getMeta(META_MOVER) || transaction.getMeta("uiEvent") === "drop";
      const indice = moveu ? -1 : convertido(antes, nextState.doc);
      const divisores: PMNode[] = [];
      if (!moveu) {
        const havia = new Set<PMNode>();
        antes.forEach((no) => { if (no.type.name === "horizontalRule") havia.add(no); });
        nextState.doc.forEach((no) => { if (no.type.name === "horizontalRule" && !havia.has(no)) divisores.push(no); });
      }
      const atalho = !!transaction.getMeta("inputRule");
      const trecho = atalho ? "atalho" : transaction.getMeta("uiEvent") === "paste" || transaction.getMeta("paste") ? "colado" : null;
      const blocos = moveu || indice >= 0 || divisores.length > 0;
      // Trocar o documento inteiro (recarregar depois de conflito) não é conversão.
      if ((!blocos && !trecho) || trocaTudo(transaction, antes)) return;
      const topos = new Map<PMNode, number>();
      if (blocos) percorrer(antes, (no, pos) => {
        const el = elDe(editor, pos);
        if (el) topos.set(no, el.getBoundingClientRect().top);
        return true;
      });
      const marca = atalho ? marcaDigitada(editor) : null;
      const el = indice >= 0 ? elDe(editor, posDoFilho(antes, indice)) : null;
      this.storage.medida = {
        topos, indice, moveu, marca, divisores, trecho: blocos || marca ? null : trecho,
        linha: el && primeiraLinha(el, marca?.tamanho), corpo: el ? corpoDe(el) : 0,
      };
    });
  },

  onTransaction({ editor }) {
    const m = this.storage.medida;
    if (!m) return;
    this.storage.medida = null;
    const doc = editor.state.doc;
    if (m.trecho) {
      const { node } = editor.view.domAtPos(editor.state.selection.from, -1);
      const perto = node instanceof Element ? node : node.parentElement;
      if (m.trecho === "colado") perto?.closest("a")?.animate([{ opacity: 0 }, {}], { duration: 120, easing: SAIDA });
      else {
        perto?.closest("strong")?.animate([{ fontWeight: 400 }, {}], { duration: 160, easing: SAIDA });
        perto?.closest("code")?.animate([{ backgroundColor: "transparent", boxShadow: "none" }, {}], { duration: 200, easing: SAIDA });
      }
      return;
    }
    // Lê tudo antes de animar: medir no meio pegaria elementos já deslocados.
    const passos: Array<[HTMLElement, Keyframe]> = [];
    const riscos: HTMLElement[] = [];
    percorrer(doc, (no, pos) => {
      if (m.divisores.includes(no)) { const hr = elDe(editor, pos); if (hr) riscos.push(hr); }
      const topo = m.topos.get(no);
      if (topo === undefined) return true;
      const el = elDe(editor, pos);
      const dy = el ? topo - el.getBoundingClientRect().top : 0;
      if (el && Math.abs(dy) > .5) passos.push([el, { transform: `translateY(${dy}px)` }]);
      return false;
    });
    const el = m.indice >= 0 ? elDe(editor, posDoFilho(doc, m.indice)) : null;
    const linha = el && m.linha ? primeiraLinha(el) : null;
    if (el && linha && m.linha) {
      const caixa = el.getBoundingClientRect(), escala = m.corpo / corpoDe(el);
      passos.push([el, {
        transformOrigin: `${linha.left - caixa.left}px ${linha.top - caixa.top}px`,
        transform: `translate(${m.linha.left - linha.left}px, ${m.linha.top - linha.top}px) scale(${escala})`,
      }]);
    }
    const duration = m.moveu ? MOVER : CONVERTER;
    for (const [alvo, de] of passos) {
      alvo.animate([de, { ...(de.transformOrigin ? { transformOrigin: de.transformOrigin } : {}), transform: "none" }], { duration, easing: SUAVE });
    }
    // O losango do meio passa da linha: o recorte deixa folga em cima e embaixo.
    for (const hr of riscos) hr.animate([{ clipPath: "inset(-6px 100% -6px 0)" }, { clipPath: "inset(-6px 0 -6px 0)" }], { duration: CONVERTER, easing: SUAVE });
    if (el) nascer(el);
    if (m.marca) marcaSai(editor, m.marca, !!el?.matches("h1, h2, h3"));
  },
});

/** A transação trocou o documento de ponta a ponta. */
function trocaTudo(tr: Transaction, antes: PMNode) {
  let tudo = false;
  tr.mapping.maps[0]?.forEach((de, ate) => { if (antes.childCount > 1 && de === 0 && ate === antes.content.size) tudo = true; });
  return tudo && !tr.getMeta(META_MOVER);
}
