/**
 * Extensões próprias do editor do Organizador:
 *
 * - `destaque`: caixa com ícone, que se troca clicando nele;
 * - `imagem`: arquivo da campanha (id, não URL: a URL assinada vence),
 *   com legenda e três tamanhos;
 * - `barra`: o menu `/`, sobre o Suggestion do TipTap;
 * - `limiteListas`: Tab não aninha além de 3 níveis;
 * - `naoSalvo`: marca os blocos que ainda não chegaram ao servidor
 *   (prancheta E7-3), comparando com o último documento salvo.
 */
import { Extension, Node, mergeAttributes, type Editor, type Range } from "@tiptap/react";
import { ReactNodeViewRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { ComponentType } from "react";
import type { ReactNodeViewProps } from "@tiptap/react";
import { iconeDestaque } from "./iconesDestaque";
import { filtrarBlocos, type BlocoDef } from "./blocos";

// ── Destaque ────────────────────────────────────────────────────────

export const Destaque = Node.create<{ onIcone: (pos: number, botao: HTMLElement) => void }>({
  name: "destaque",
  addOptions: () => ({ onIcone: () => {} }),
  group: "block",
  content: "paragraph+",
  defining: true,
  addAttributes: () => ({
    icone: { default: "aviso", parseHTML: (el: HTMLElement) => iconeDestaque(el.dataset.icone).id, renderHTML: (a: Record<string, unknown>) => ({ "data-icone": iconeDestaque(a.icone).id }) },
  }),
  parseHTML: () => [{ tag: "aside[data-destaque]" }],
  renderHTML: ({ HTMLAttributes }) => ["aside", mergeAttributes(HTMLAttributes, { "data-destaque": "", class: "og-ed-destaque" }), ["div", 0]],
  // À mão, e não em React: o texto precisa estar no lugar já na mesma transação,
  // senão a conversão não tem o que medir para animar.
  addNodeView() {
    return ({ node, getPos }) => {
      const dom = document.createElement("aside"), botao = document.createElement("button"), contentDOM = document.createElement("div");
      dom.className = "og-ed-destaque";
      dom.dataset.destaque = "";
      botao.type = "button"; botao.tabIndex = -1; botao.contentEditable = "false"; botao.className = "og-ed-destaque-ic";
      botao.setAttribute("aria-haspopup", "menu");
      const pintar = (n: PMNode) => {
        const { id, nome } = iconeDestaque(n.attrs.icone);
        dom.dataset.icone = id;
        botao.title = "Trocar ícone";
        botao.setAttribute("aria-label", `Trocar ícone: ${nome}`);
      };
      pintar(node);
      botao.addEventListener("mousedown", (e) => e.preventDefault());
      botao.addEventListener("click", () => { const pos = getPos(); if (pos != null) this.options.onIcone(pos, botao); });
      dom.append(botao, contentDOM);
      return {
        dom, contentDOM,
        update: (n) => { if (n.type !== node.type) return false; pintar(n); return true; },
        stopEvent: (e) => botao.contains(e.target as globalThis.Node),
        ignoreMutation: (m) => m.type !== "selection" && !contentDOM.contains(m.target),
      };
    };
  },
});

// ── Imagem ──────────────────────────────────────────────────────────

export type TamanhoImagem = "p" | "m" | "g";

export const Imagem = Node.create<{ visao: ComponentType<ReactNodeViewProps> | null }>({
  name: "imagem",
  group: "block",
  atom: true,
  draggable: true,
  addOptions: () => ({ visao: null }),
  addAttributes: () => ({
    assetId: { default: null },
    legenda: { default: "" },
    tamanho: { default: "g" as TamanhoImagem },
    largura: { default: null },
    altura: { default: null },
    /** Nome do arquivo de origem, numa imagem importada que ainda não subiu. */
    origem: { default: null },
  }),
  parseHTML: () => [{ tag: "figure[data-imagem]" }],
  renderHTML: ({ HTMLAttributes }) => ["figure", mergeAttributes(HTMLAttributes, { "data-imagem": "" })],
  addNodeView() {
    return this.options.visao ? ReactNodeViewRenderer(this.options.visao) : null;
  },
});

// ── Menu `/` ────────────────────────────────────────────────────────

export interface EstadoBarra {
  itens: BlocoDef[];
  consulta: string;
  rect: DOMRect | null;
  escolher: (b: BlocoDef) => void;
}

export const CHAVE_BARRA = new PluginKey("og-barra");

export const Barra = Extension.create<{
  onEstado: (e: EstadoBarra | null) => void;
  onTecla: (e: KeyboardEvent) => boolean;
  aplicar: (editor: Editor, range: Range, bloco: BlocoDef) => void;
}>({
  name: "barra",
  addOptions: () => ({ onEstado: () => {}, onTecla: () => false, aplicar: () => {} }),
  addProseMirrorPlugins() {
    const opts = this.options;
    return [
      Suggestion<BlocoDef, BlocoDef>({
        editor: this.editor,
        char: "/",
        pluginKey: CHAVE_BARRA,
        allowSpaces: false,
        startOfLine: false,
        // Não abre dentro de código nem no título de Recolher.
        allow: ({ state, range }) => {
          const $p = state.doc.resolve(range.from);
          return $p.parent.type.name !== "codeBlock";
        },
        items: ({ query }) => filtrarBlocos(query),
        command: ({ editor, range, props }) => opts.aplicar(editor, range, props),
        render: () => {
          const publicar = (p: SuggestionProps<BlocoDef, BlocoDef>) => {
            // Enquanto busca, a lista vem vazia: mostrar isso piscaria "nenhum bloco".
            if (p.loading) return;
            // Três letras sem resultado: é texto ("/nada"), não um pedido de bloco.
            if (!p.items.length && p.query.length >= 3) { opts.onEstado(null); return; }
            opts.onEstado({ itens: p.items, consulta: p.query, rect: p.clientRect?.() ?? null, escolher: (b) => p.command(b) });
          };
          return {
            onStart: publicar,
            onUpdate: publicar,
            onKeyDown: (p: SuggestionKeyDownProps) => {
              if (p.event.key === "Escape") { opts.onEstado(null); return true; }
              return opts.onTecla(p.event);
            },
            onExit: () => opts.onEstado(null),
          };
        },
      }),
    ];
  },
});

// ── Listas até 3 níveis ─────────────────────────────────────────────

const LISTAS = new Set(["bulletList", "orderedList", "taskList"]);

export const LimiteListas = Extension.create({
  name: "limiteListas",
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        const { $from } = editor.state.selection;
        let niveis = 0;
        for (let d = $from.depth; d > 0; d--) if (LISTAS.has($from.node(d).type.name)) niveis++;
        // Já no 3º nível: consome o Tab (não aninha mais, e não sai do editor).
        return niveis >= 3;
      },
    };
  },
});

// ── Blocos ainda não salvos ─────────────────────────────────────────

export const chaveNaoSalvo = new PluginKey<{ salvo: PMNode | null; deco: DecorationSet }>("og-nao-salvo");

function decorar(doc: PMNode, salvo: PMNode | null): DecorationSet {
  if (!salvo) return DecorationSet.empty;
  const inicio = salvo.content.findDiffStart(doc.content);
  if (inicio == null) return DecorationSet.empty;
  const fim = salvo.content.findDiffEnd(doc.content);
  const ate = fim ? Math.max(fim.b, inicio) : doc.content.size;
  const decos: Decoration[] = [];
  doc.forEach((no, pos) => {
    const fimNo = pos + no.nodeSize;
    if (fimNo >= inicio && pos <= ate) decos.push(Decoration.node(pos, fimNo, { class: "og-nao-salvo" }));
  });
  return DecorationSet.create(doc, decos);
}

export const NaoSalvo = Extension.create({
  name: "naoSalvo",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: chaveNaoSalvo,
        state: {
          init: (_, state) => ({ salvo: state.doc, deco: DecorationSet.empty }),
          apply: (tr, v, _old, novo) => {
            const meta = tr.getMeta(chaveNaoSalvo) as { salvo: PMNode } | undefined;
            const salvo = meta ? meta.salvo : v.salvo;
            if (!meta && !tr.docChanged) return v;
            return { salvo, deco: decorar(novo.doc, salvo) };
          },
        },
        props: { decorations: (state) => chaveNaoSalvo.getState(state)?.deco },
      }),
    ];
  },
});

/** Diz ao marcador que `doc` é o que está no servidor agora. */
export function marcarSalvo(editor: Editor, doc: PMNode) {
  editor.view.dispatch(editor.state.tr.setMeta(chaveNaoSalvo, { salvo: doc }).setMeta("addToHistory", false));
}
