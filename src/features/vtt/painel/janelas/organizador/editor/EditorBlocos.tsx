"use client";

/**
 * Editor de blocos do Organizador (PRD, Parte 2; pranchetas E3-1, E3-2).
 *
 * TipTap: blocos de 3.2 com os atalhos de começo de linha, menu `/`
 * junto do cursor, barrinha de formatação ao selecionar (negrito,
 * itálico, tachado, link), alça à esquerda para arrastar e para o menu
 * do bloco (transformar, duplicar, excluir), imagem por `/`, colar e
 * arrastar. Quem salva é a página: aqui só avisamos o que mudou.
 *
 * O caderno do Bando usa este mesmo editor, numa coluna estreita.
 * Teclado: Alt+F10 entra na barrinha, ⌘/Ctrl+Shift+↑/↓ move o bloco.
 */

import { forwardRef, useCallback, useContext, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent, type Range } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { Placeholder } from "@tiptap/extensions";
import DragHandle from "@tiptap/extension-drag-handle-react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Bold, Copy, GripVertical, Italic, Link2, Plus, Strikethrough, Trash2 } from "lucide-react";
import { BLOCOS, TRANSFORMAVEIS, converterBloco, trechoDoNome, type BlocoDef } from "./blocos";
import { exitSuggestion } from "@tiptap/suggestion";
import { Barra, CHAVE_BARRA, Destaque, Imagem, LimiteListas, NaoSalvo, marcarSalvo, type EstadoBarra } from "./extensoes";
import { ICONES_DESTAQUE, iconeDestaque } from "./iconesDestaque";
import { ContextoImagem, ImagemBloco, enviarImagem } from "./ImagemBloco";
import { MenuFlutuante } from "./MenuFlutuante";
import { Movimento, SAIDA, copiaQueSome, mencaoNasce, parado, primeiraLinha } from "./movimento";
import { Arroba, CHAVE_ARROBA, ContextoMencoes, LinhaAlvo, Mencao, NOME_TIPO, buscarAlvos, type EstadoArroba, type ItemArroba } from "./mencoes";
import "./editor.css";

export interface EditorBlocosApi {
  /** O documento atual já está no servidor (tira as marcas de "não salvo"). */
  marcarSalvo: () => void;
  /** Troca o conteúdo (recarregar depois de conflito). */
  trocar: (doc: JSONContent) => void;
  focar: () => void;
}

const TIPOS_IMAGEM = /^image\//;
const CHAVE_BOLHA = "og-bolha";
const FOLGA = 8;

/** Letras que bateram com o que foi digitado depois do `/`. */
function NomeBloco({ nome, consulta }: { nome: string; consulta: string }) {
  const t = trechoDoNome(nome, consulta);
  return t ? <>{nome.slice(0, t[0])}<mark>{nome.slice(...t)}</mark>{nome.slice(t[1])}</> : <>{nome}</>;
}

/** De que lado do texto o menu abre e até que altura, pelo espaço visível na página. */
function ladoDoMenu(casco: HTMLElement | null, r: { top: number; bottom: number } | null, alto: number) {
  if (!casco || !r) return { acima: false, max: alto };
  const pagina = casco.closest(".og-rol, .bd-pag")?.getBoundingClientRect();
  const abaixo = Math.min(pagina?.bottom ?? innerHeight, innerHeight) - r.bottom - FOLGA * 2;
  const emCima = r.top - Math.max(pagina?.top ?? 0, 0) - FOLGA * 2;
  const acima = abaixo < Math.min(alto, 300) && emCima > abaixo;
  return { acima, max: Math.min(alto, Math.max(160, acima ? emCima : abaixo)) };
}

/** Texto antigo (antes do editor de blocos) vira um parágrafo por bloco de linhas. */
export function docDeTexto(texto: string | null): JSONContent {
  const partes = (texto ?? "").split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  return {
    type: "doc",
    content: partes.length
      ? partes.map((t) => ({ type: "paragraph", content: t.split("\n").flatMap((linha, i) => [
        ...(i ? [{ type: "hardBreak" }] : []), ...(linha ? [{ type: "text", text: linha }] : []),
      ]) }))
      : [{ type: "paragraph" }],
  };
}

/** Setas entre os botões; na grade, `colunas` é quanto ↑/↓ anda. */
function setasDoMenu(e: React.KeyboardEvent<HTMLDivElement>, colunas = 1) {
  const passo = ({ ArrowDown: colunas, ArrowUp: -colunas, ...(colunas > 1 ? { ArrowRight: 1, ArrowLeft: -1 } : {}) } as Record<string, number>)[e.key] ?? 0;
  if (!passo) return;
  e.preventDefault();
  const bs = [...e.currentTarget.querySelectorAll("button")], i = bs.indexOf(document.activeElement as HTMLButtonElement);
  bs[i < 0 ? (passo > 0 ? 0 : bs.length - 1) : (i + passo + bs.length) % bs.length]?.focus();
}

export const EditorBlocos = forwardRef<EditorBlocosApi, {
  campaignId: string;
  conteudo: JSONContent;
  onMudou: (doc: JSONContent, texto: string) => void;
  onErro: (m: string) => void;
  /** Enter no título desce para cá. */
  onSubir?: () => void;
}>(function EditorBlocos({ campaignId, conteudo, onMudou, onErro, onSubir }, ref) {
  const [barra, setBarra] = useState<EstadoBarra | null>(null);
  const [ativo, setAtivo] = useState(0);
  const [blocoMenu, setBlocoMenu] = useState<{ pos: number; x: number; y: number; acima: boolean; max: number } | null>(null);
  const [icones, setIcones] = useState<{ pos: number; x: number; y: number; acima: boolean } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const alvo = useRef<{ node: PMNode | null; pos: number }>({ node: null, pos: -1 });
  const barraRef = useRef<EstadoBarra | null>(null);
  const ativoRef = useRef(0);
  const casco = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  barraRef.current = barra; ativoRef.current = ativo;
  /** Só a seta rola a lista: rolar junto com o mouse brigaria com a roda. */
  const porTecla = useRef(false);
  /** O menu escolhe o lado ao abrir e fica nele enquanto a lista muda. */
  const lado = useRef<{ acima: boolean; max: number } | null>(null);
  const mouse = useRef<{ x: number; y: number } | null>(null);
  const aviso = useRef<HTMLDivElement>(null);
  const uid = useId();
  const avisar = useCallback((t: string) => { if (aviso.current) aviso.current.textContent = t; }, []);
  const abriu = useCallback((r: DOMRect | null, alto: number, texto: string) => {
    if (lado.current) return;
    lado.current = ladoDoMenu(casco.current, r, alto);
    mouse.current = null;
    avisar(texto);
  }, [avisar]);
  /** O mouse parado embaixo do menu que abriu não troca a escolha do teclado. */
  const mexeu = (e: React.MouseEvent) => {
    const a = mouse.current; mouse.current = { x: e.clientX, y: e.clientY };
    return !!a && (a.x !== e.clientX || a.y !== e.clientY);
  };
  const ctxMencoes = useContext(ContextoMencoes);
  const ctxRef = useRef(ctxMencoes); ctxRef.current = ctxMencoes;
  const [arroba, setArroba] = useState<EstadoArroba | null>(null);
  const [ativoA, setAtivoA] = useState(0);
  const arrobaRef = useRef<EstadoArroba | null>(null);
  const ativoARef = useRef(0);
  arrobaRef.current = arroba; ativoARef.current = ativoA;
  const onMudouRef = useRef(onMudou); onMudouRef.current = onMudou;
  const onErroRef = useRef(onErro); onErroRef.current = onErro;
  const onSubirRef = useRef(onSubir); onSubirRef.current = onSubir;

  /** Sobe e insere a imagem em `pos` (ou onde está o cursor). */
  const inserirImagens = useCallback(async (ed: Editor, arquivos: File[], pos?: number) => {
    for (const arquivo of arquivos) {
      try {
        const r = await enviarImagem(campaignId, arquivo);
        const no = { type: "imagem", attrs: { assetId: r.assetId, largura: r.largura, altura: r.altura } };
        if (pos != null) ed.chain().insertContentAt(pos, no).run();
        else ed.chain().focus().insertContent(no).run();
      } catch (e) {
        onErroRef.current(e instanceof Error ? e.message : "Não foi possível enviar a imagem.");
      }
    }
  }, [campaignId]);

  const pedirImagem = useCallback((ed: Editor, pos?: number) => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "image/png,image/jpeg,image/webp"; input.multiple = true;
    input.onchange = () => { const fs = [...(input.files ?? [])]; if (fs.length) void inserirImagens(ed, fs, pos); };
    input.click();
  }, [inserirImagens]);

  /** Aplica um bloco do `/`: linha vazia vira o bloco; linha com texto ganha o bloco logo abaixo. */
  const aplicar = useCallback((ed: Editor, range: Range, bloco: BlocoDef) => {
    if (bloco.id === "mencao") { ed.chain().focus().deleteRange(range).insertContent("@").run(); return; }
    ed.chain().focus().deleteRange(range).run();
    const { $from } = ed.state.selection;
    const vazia = $from.parent.isTextblock && $from.parent.content.size === 0;
    const inicio = $from.before($from.depth), fim = $from.after($from.depth);
    if (!bloco.criar) {
      if (vazia && $from.depth === 1) ed.chain().deleteRange({ from: inicio, to: fim }).run();
      pedirImagem(ed, vazia && $from.depth === 1 ? inicio : fim);
      return;
    }
    const no = bloco.criar();
    if (vazia) ed.chain().insertContentAt({ from: inicio, to: fim }, no).run();
    else ed.chain().insertContentAt(fim, no).run();
    ed.commands.focus();
  }, [pedirImagem]);

  /** Insere a menção escolhida no `@` (ou cria a página e então insere). */
  const inserirMencao = useCallback((ed: Editor, range: Range, item: ItemArroba) => {
    ed.chain().focus().deleteRange(range).run();
    const pos = range.from;
    const no = (a: { alvo: string; id: string; nome: string; tipo: string }) => [
      { type: "mencao", attrs: { alvo: a.alvo, id: a.id, nome: a.nome, tipo: a.tipo } }, { type: "text", text: " " },
    ];
    if (item.tipo === "alvo") { ed.chain().insertContentAt(pos, no(item.a)).run(); mencaoNasce(ed, pos); return; }
    void ctxRef.current?.criar(item.nome, item.menu).then((a) => {
      if (!a) return;
      ed.chain().focus().insertContentAt(pos, no(a)).run();
      mencaoNasce(ed, pos);
    });
  }, []);

  /** Clique no ícone do Destaque: abre (ou fecha) a escolha ao lado dele. */
  const abrirIcones = useCallback((pos: number, botao: HTMLElement) => {
    const r = botao.getBoundingClientRect(), c = casco.current!.getBoundingClientRect();
    const { acima } = ladoDoMenu(casco.current, r, 160);
    setIcones((m) => (m?.pos === pos ? null : { pos, acima, x: Math.max(0, Math.min(r.left - c.left, c.width - 276)), y: acima ? c.bottom - r.top + 6 : r.bottom - c.top + 6 }));
  }, []);

  const extensoes = useMemo(() => [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
      underline: false,
      dropcursor: { color: "#ff8a1f", width: 2 },
    }),
    TaskList, TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    Details.configure({ persist: true, HTMLAttributes: { class: "og-ed-recolher" } }), DetailsSummary, DetailsContent,
    Destaque.configure({ onIcone: abrirIcones }),
    Imagem.configure({ visao: ImagemBloco }),
    LimiteListas,
    NaoSalvo,
    Placeholder.configure({
      includeChildren: true,
      placeholder: ({ node, editor: ed }) => {
        if (node.type.name === "detailsSummary") return "Título do bloco";
        if (node.type.name === "heading") return `Título ${node.attrs.level}`;
        return ed.state.doc.childCount <= 1 ? "Escreva aqui, ou / para blocos." : "/ para blocos";
      },
    }),
    Mencao,
    Arroba.configure({
      buscar: (q) => (ctxRef.current ? buscarAlvos(ctxRef.current, q) : []),
      onEstado: (e) => {
        if (e?.itens.length) abriu(e.rect, 420, "Mencionar"); else lado.current = null;
        setArroba(e); if (!e || e.consulta !== arrobaRef.current?.consulta) setAtivoA(0);
      },
      onTecla: (ev) => {
        const a = arrobaRef.current;
        if (!a || !a.itens.length) return false;
        if (ev.key === "ArrowDown") { porTecla.current = true; setAtivoA((i) => (i + 1) % a.itens.length); return true; }
        if (ev.key === "ArrowUp") { porTecla.current = true; setAtivoA((i) => (i - 1 + a.itens.length) % a.itens.length); return true; }
        if (ev.key === "Enter" || ev.key === "Tab") { a.escolher(a.itens[Math.min(ativoARef.current, a.itens.length - 1)]); return true; }
        return false;
      },
      inserir: inserirMencao,
    }),
    Barra.configure({
      onEstado: (e) => {
        if (e) abriu(e.rect, 360, `${e.itens.length} blocos`); else lado.current = null;
        setBarra(e); if (!e || e.consulta !== barraRef.current?.consulta) setAtivo(0);
      },
      onTecla: (ev) => {
        const b = barraRef.current;
        if (!b || !b.itens.length) return false;
        if (ev.key === "ArrowDown") { porTecla.current = true; setAtivo((a) => (a + 1) % b.itens.length); return true; }
        if (ev.key === "ArrowUp") { porTecla.current = true; setAtivo((a) => (a - 1 + b.itens.length) % b.itens.length); return true; }
        if (ev.key === "Enter" || ev.key === "Tab") { b.escolher(b.itens[Math.min(ativoRef.current, b.itens.length - 1)]); return true; }
        return false;
      },
      aplicar,
    }),
    Movimento.configure({ onAviso: avisar }),
  ], [aplicar, inserirMencao, abriu, avisar, abrirIcones]);

  const editor = useEditor({
    extensions: extensoes,
    content: conteudo,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "og-ed", "aria-label": "Texto da página", "aria-multiline": "true", "data-testid": "organizador-texto" },
      handlePaste: (view, event) => {
        const fs = [...(event.clipboardData?.files ?? [])].filter((f) => TIPOS_IMAGEM.test(f.type));
        if (!fs.length || !editorRef.current) return false;
        void inserirImagens(editorRef.current, fs);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const fs = [...(event.dataTransfer?.files ?? [])].filter((f) => TIPOS_IMAGEM.test(f.type));
        if (!fs.length || !editorRef.current) return false;
        const onde = view.posAtCoords({ left: event.clientX, top: event.clientY });
        const $p = onde ? view.state.doc.resolve(onde.pos) : null;
        void inserirImagens(editorRef.current, fs, $p && $p.depth ? $p.after(1) : undefined);
        return true;
      },
      handleKeyDown: (view, event) => {
        // Seta para cima no começo do texto volta ao título.
        if (event.key === "ArrowUp" && !event.shiftKey && !event.metaKey && !event.ctrlKey && view.state.selection.from <= 1 && onSubirRef.current) { onSubirRef.current(); return true; }
        // Alt+F10 leva à barrinha, como nos editores de texto do sistema.
        if (event.key === "F10" && event.altKey) {
          const b = casco.current?.querySelector<HTMLElement>(".og-ed-bolha:not([data-saindo]) button");
          if (b) { b.focus(); return true; }
        }
        return false;
      },
    },
    // `getJSON()` traz objetos sem protótipo (os `attrs` do ProseMirror), que o envio
    // para a ação do servidor descarta. A cópia em JSON puro chega inteira.
    onUpdate: ({ editor: ed }) => onMudouRef.current(JSON.parse(JSON.stringify(ed.getJSON())) as JSONContent, ed.getText({ blockSeparator: "\n" })),
  }, [extensoes]);
  editorRef.current = editor;

  // Alça e barrinha registram plugins no editor: props novas a cada render
  // os reinstalariam, e isso derruba o menu `/` aberto.
  const aoTrocarNo = useCallback(({ node, pos }: { node: PMNode | null; pos: number }) => {
    const surgiu = !alvo.current.node && !!node;
    alvo.current = { node, pos };
    // Desliza de um bloco para outro, mas surge já no lugar.
    const el = casco.current?.querySelector<HTMLElement>(".og-ed-alca-casco");
    if (!el || !surgiu) return;
    if (!parado()) el.animate([{ opacity: 0 }, {}], { duration: 120, easing: SAIDA });
    el.dataset.surgindo = "";
    requestAnimationFrame(() => requestAnimationFrame(() => { delete el.dataset.surgindo; }));
  }, []);
  const posicaoAlca = useMemo(() => ({ placement: "left" as const, strategy: "absolute" as const }), []);
  /** A alça se alinha à primeira linha do bloco, não ao meio dele. */
  const linhaDaAlca = useCallback(() => {
    const ed = editorRef.current, { pos } = alvo.current;
    const el = ed && pos >= 0 ? ed.view.nodeDOM(pos) : null;
    if (!(el instanceof HTMLElement)) return null;
    const caixa = el.getBoundingClientRect(), linha = el.matches("hr") ? caixa : primeiraLinha(el);
    const alto = linha?.height ?? Math.min(caixa.height, 26);
    return { getBoundingClientRect: () => new DOMRect(caixa.left, linha?.top ?? caixa.top, caixa.width, alto) };
  }, []);
  /** O bloco arrastado esmaece onde está, até soltar. Sem tocar no estilo dele: o ProseMirror redesenharia. */
  const esmaecido = useRef<Animation | null>(null);
  const aoArrastar = useCallback(() => {
    const ed = editorRef.current, { pos } = alvo.current;
    const el = ed && pos >= 0 ? ed.view.nodeDOM(pos) : null;
    if (el instanceof HTMLElement) esmaecido.current = el.animate([{ opacity: 1 }, { opacity: .32 }], { duration: parado() ? 1 : 120, easing: SAIDA, fill: "forwards" });
  }, []);
  const aoSoltar = useCallback(() => { esmaecido.current?.cancel(); esmaecido.current = null; }, []);
  const bolha = useRef<HTMLElement | null>(null);
  const opcoesBolha = useMemo(() => ({
    placement: "top" as const, offset: 8,
    onShow: () => { bolha.current = casco.current?.querySelector<HTMLElement>(".og-ed-bolha:not([data-saindo])") ?? null; },
    onHide: () => {
      setLink(null);
      // O TipTap tira a barrinha na hora: quem some aos poucos é uma cópia.
      const el = bolha.current, c = casco.current;
      bolha.current = null;
      if (!el || !c || parado()) return;
      const copia = copiaQueSome(el, c, [{ opacity: 1 }, { opacity: 0 }], 120, SAIDA);
      copia.style.visibility = "visible";
      copia.style.animation = "none";
    },
  }), []);
  const apertado = useRef(false);
  const mostrarBolha = useCallback(({ editor: ed, state }: { editor: Editor; state: Editor["state"] }) =>
    !apertado.current && !state.selection.empty && !ed.isActive("imagem") && !ed.isActive("codeBlock"), []);

  // A barrinha espera o mouse soltar: durante o arrasto ela piscaria a cada letra.
  // E clicar nela não tira a seleção do texto (o `mousedown` é barrado antes do
  // TipTap, que senão ignoraria a próxima saída de foco e a deixaria aberta).
  useEffect(() => {
    const c = casco.current;
    if (!editor || !c) return;
    const meta = (m: string) => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(CHAVE_BOLHA, m).setMeta("addToHistory", false)); };
    const desce = (e: PointerEvent) => {
      if (e.button !== 0 || !editor.view.dom.contains(e.target as Node)) return;
      apertado.current = true;
      meta("hide");
    };
    const solta = () => {
      if (!apertado.current) return;
      apertado.current = false;
      // A seleção do ProseMirror só fecha depois do `pointerup`.
      setTimeout(() => {
        if (editor.isDestroyed || apertado.current || !mostrarBolha({ editor, state: editor.state })) return;
        meta("show"); meta("updatePosition");
      });
    };
    const naBolha = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest(".og-ed-bolha button")) { e.preventDefault(); e.stopPropagation(); }
    };
    c.addEventListener("pointerdown", desce, true);
    c.addEventListener("mousedown", naBolha, true);
    window.addEventListener("pointerup", solta);
    window.addEventListener("pointercancel", solta);
    window.addEventListener("dragend", solta);
    return () => {
      c.removeEventListener("pointerdown", desce, true);
      c.removeEventListener("mousedown", naBolha, true);
      window.removeEventListener("pointerup", solta);
      window.removeEventListener("pointercancel", solta);
      window.removeEventListener("dragend", solta);
    };
  }, [editor, mostrarBolha]);

  // O foco fica no texto; o leitor de tela acompanha a opção escolhida por aqui.
  const lista = barra ? "barra" : arroba?.itens.length ? "arroba" : null;
  const opcaoAtiva = lista === "barra" ? (barra?.itens.length ? `${uid}-b${ativo}` : null) : lista === "arroba" ? `${uid}-a${ativoA}` : null;
  useEffect(() => {
    const dom = editor && !editor.isDestroyed ? editor.view.dom : null;
    if (!dom) return;
    const por = (n: string, v: string | null) => { if (v) dom.setAttribute(n, v); else dom.removeAttribute(n); };
    por("aria-controls", lista && `${uid}-${lista}`);
    por("aria-autocomplete", lista && "list");
    por("aria-activedescendant", opcaoAtiva);
  }, [editor, lista, opcaoAtiva, uid]);

  const marcas = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      negrito: !!ed?.isActive("bold"), italico: !!ed?.isActive("italic"), tachado: !!ed?.isActive("strike"), link: !!ed?.isActive("link"),
    }),
  });

  useImperativeHandle(ref, () => ({
    marcarSalvo: () => { if (editor) marcarSalvo(editor, editor.state.doc); },
    trocar: (doc) => { if (!editor) return; editor.commands.setContent(doc, { emitUpdate: false }); marcarSalvo(editor, editor.state.doc); },
    focar: () => editor?.commands.focus("start"),
  }), [editor]);

  // Fecha o menu do bloco com clique fora e Esc.
  useEffect(() => {
    if (!blocoMenu) return;
    const fora = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest(".og-ed-blocomenu, .og-ed-alca")) setBlocoMenu(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setBlocoMenu(null); } };
    document.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", esc, true); };
  }, [blocoMenu]);

  // A escolha de ícone fecha com clique fora e Esc.
  useEffect(() => {
    if (!icones) return;
    const no = editorRef.current?.view.nodeDOM(icones.pos);
    const botao = no instanceof HTMLElement ? no.querySelector(".og-ed-destaque-ic") : null;
    botao?.setAttribute("aria-expanded", "true");
    const fora = (e: PointerEvent) => { const t = e.target as Element; if (!t.closest(".og-ed-icones") && !botao?.contains(t)) setIcones(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setIcones(null); editorRef.current?.commands.focus(); } };
    document.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", esc, true);
    return () => { botao?.removeAttribute("aria-expanded"); document.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", esc, true); };
  }, [icones]);

  // Esc fecha o menu `/` ou o `@` e não pode fechar a janela (por isso é barrado
  // aqui, antes do editor, que ignora tecla barrada); o texto digitado fica. Clique
  // fora do menu e do texto fecha o menu.
  useEffect(() => {
    if (!barra && !arroba) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      const ed = editorRef.current;
      if (ed && !ed.isDestroyed) exitSuggestion(ed.view, barra ? CHAVE_BARRA : CHAVE_ARROBA);
    };
    const fora = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(".og-ed-barra") || casco.current?.querySelector(".ProseMirror")?.contains(t)) return;
      setBarra(null); setArroba(null); lado.current = null;
    };
    window.addEventListener("keydown", esc, true);
    document.addEventListener("pointerdown", fora);
    return () => { window.removeEventListener("keydown", esc, true); document.removeEventListener("pointerdown", fora); };
  }, [barra, arroba]);

  // Mantém à vista a opção escolhida pelas setas. Nas pontas vai até o fim,
  // para o cabeçalho e o rodapé aparecerem junto. Mexe só na lista, sem
  // rolar a página por trás.
  useEffect(() => {
    if (!porTecla.current) return;
    porTecla.current = false;
    casco.current?.querySelectorAll<HTMLElement>(".og-ed-barra:not([data-saindo])").forEach((lista) => {
      const opcoes = [...lista.querySelectorAll<HTMLElement>(".og-mi, .og-ed-arroba-criar button")];
      const i = opcoes.findIndex((o) => o.hasAttribute("data-on"));
      if (i < 0) return;
      if (i === 0) { lista.scrollTop = 0; return; }
      if (i === opcoes.length - 1) { lista.scrollTop = lista.scrollHeight; return; }
      const l = lista.getBoundingClientRect(), o = opcoes[i].getBoundingClientRect();
      if (o.top < l.top) lista.scrollTop -= l.top - o.top;
      else if (o.bottom > l.bottom) lista.scrollTop += o.bottom - l.bottom;
    });
  }, [ativo, ativoA]);

  if (!editor) return <div className="og-ed og-ed-carregando" />;

  const posMenu = (r: DOMRect | null, larg = 340) => {
    const c = casco.current?.getBoundingClientRect();
    if (!r || !c) return { left: 0, top: 0 };
    // Numa coluna estreita (o caderno do bando, no painel) o menu ocupa a largura dela.
    const w = Math.min(larg, c.width);
    const { acima = false, max } = lado.current ?? {};
    return {
      left: Math.max(0, Math.min(r.left - c.left, c.width - w)), width: w, maxHeight: max,
      ...(acima ? { bottom: c.bottom - r.top + FOLGA } : { top: r.bottom - c.top + FOLGA }),
      transformOrigin: acima ? "0 100%" : "0 0",
    };
  };

  /** O bloco em que o menu foi aberto: a alça segue o mouse, ele não. */
  const noMenu = blocoMenu ? editor.state.doc.nodeAt(blocoMenu.pos) : null;
  const transformar = (b: BlocoDef) => {
    if (!noMenu || !blocoMenu) return;
    editor.chain().focus().insertContentAt({ from: blocoMenu.pos, to: blocoMenu.pos + noMenu.nodeSize }, converterBloco(noMenu, b.id)).run();
    setBlocoMenu(null);
    avisar(b.nome);
  };

  const destaque = icones ? editor.state.doc.nodeAt(icones.pos) : null;
  const trocarIcone = (id: string, nome: string) => {
    if (icones && destaque?.type.name === "destaque") {
      editor.chain().command(({ tr }) => { tr.setNodeMarkup(icones.pos, undefined, { ...destaque.attrs, icone: id }); return true; }).focus().run();
      avisar(`Ícone: ${nome}`);
    }
    setIcones(null);
  };

  const ativos = [
    { nome: "Negrito", Icone: Bold, on: !!marcas?.negrito, fazer: () => editor.chain().focus().toggleBold().run() },
    { nome: "Itálico", Icone: Italic, on: !!marcas?.italico, fazer: () => editor.chain().focus().toggleItalic().run() },
    { nome: "Tachado", Icone: Strikethrough, on: !!marcas?.tachado, fazer: () => editor.chain().focus().toggleStrike().run() },
  ];

  return (
    <ContextoImagem.Provider value={{ campaignId, editavel: true }}>
      <div ref={casco} className="og-ed-casco">
        <DragHandle editor={editor} className="drag-handle og-ed-alca-casco" getReferencedVirtualElement={linhaDaAlca} onElementDragStart={aoArrastar} onElementDragEnd={aoSoltar}
          onNodeChange={aoTrocarNo} computePositionConfig={posicaoAlca}>
          <div className="og-ed-alca">
            <button type="button" aria-label="Novo bloco abaixo" tabIndex={-1} onClick={() => {
              const { node, pos } = alvo.current;
              if (!node) return;
              const fim = pos + node.nodeSize;
              editor.chain().insertContentAt(fim, { type: "paragraph", content: [{ type: "text", text: "/" }] }).focus(fim + 2).run();
            }}><Plus size={16} aria-hidden="true" /></button>
            <button type="button" aria-label="Arrastar ou abrir o menu do bloco" tabIndex={-1} data-drag-handle
              onClick={(e) => {
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                const c = casco.current!.getBoundingClientRect();
                const { pos } = alvo.current, l = ladoDoMenu(casco.current, r, 480);
                // Na coluna estreita a alça fica fora do texto: o menu não sai junto.
                const x = Math.max(0, Math.min(r.left - c.left, c.width - 230));
                setBlocoMenu((m) => (m || pos < 0 ? null : { pos, x, y: l.acima ? c.bottom - r.top + 6 : r.bottom - c.top + 6, ...l }));
              }}><GripVertical size={16} aria-hidden="true" /></button>
          </div>
        </DragHandle>

        <BubbleMenu editor={editor} pluginKey={CHAVE_BOLHA} className="og-ed-bolha" role="toolbar" aria-label="Formatação"
          onKeyDown={({ nativeEvent: e }: React.KeyboardEvent<HTMLDivElement>) => {
            // O TipTap repassa um clone do evento, e nele ler `key` estoura: usar o original.
            if (link !== null) return;
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editor.commands.focus(); return; }
            const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!passo) return;
            e.preventDefault();
            const bs = [...(casco.current?.querySelectorAll<HTMLButtonElement>(".og-ed-bolha:not([data-saindo]) button") ?? [])], i = bs.indexOf(document.activeElement as HTMLButtonElement);
            bs[(i + passo + bs.length) % bs.length]?.focus();
          }} options={opcoesBolha} shouldShow={mostrarBolha}>
          {link === null ? (
            <>
              {ativos.map(({ nome, Icone, on, fazer }, i) => (
                <button key={nome} type="button" tabIndex={i ? -1 : 0} aria-label={nome} aria-pressed={on} title={nome} data-on={on || undefined} onClick={fazer}>
                  <Icone size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ))}
              <span />
              <button type="button" tabIndex={-1} aria-label="Link" aria-pressed={!!marcas?.link} title="Link" data-on={marcas?.link || undefined}
                onClick={() => setLink((editor.getAttributes("link").href as string) ?? "")}>
                <Link2 size={16} strokeWidth={1.9} aria-hidden="true" />
              </button>
            </>
          ) : (
            <form onSubmit={(e) => {
              e.preventDefault();
              const href = link.trim();
              if (!href) editor.chain().focus().extendMarkRange("link").unsetLink().run();
              else editor.chain().focus().extendMarkRange("link").setLink({ href: /^[a-z]+:/i.test(href) ? href : `https://${href}` }).run();
              setLink(null);
            }}>
              <input autoFocus value={link} placeholder="Cole o endereço" aria-label="Endereço do link"
                onChange={(e) => setLink(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setLink(null); editor.commands.focus(); } }} />
            </form>
          )}
        </BubbleMenu>

        <EditorContent editor={editor} />

        {barra && (
          <MenuFlutuante chave={barra.consulta} className="og-ed-barra og-rol" role="listbox" id={`${uid}-barra`} aria-label="Blocos" style={posMenu(barra.rect)}>
            <div className="og-ed-barra-cab">
              <span>Blocos</span>
              <span>{barra.itens.length} de {BLOCOS.length}</span>
            </div>
            {barra.itens.length ? barra.itens.map((b, i) => (
              <button key={b.id} data-linha={b.id} id={`${uid}-b${i}`} type="button" tabIndex={-1} role="option" aria-selected={i === ativo} className="og-mi" data-on={i === ativo || undefined}
                onMouseMove={(e) => { if (mexeu(e)) setAtivo(i); }} onMouseDown={(e) => { e.preventDefault(); barra.escolher(b); }}>
                <span className="og-ico"><b.Icone size={15} aria-hidden="true" /></span>
                <span className="og-mi-dois"><span><NomeBloco nome={b.nome} consulta={barra.consulta} /></span><span>{b.desc}</span></span>
                {b.atalho && <span className="og-ed-kbd">{b.atalho}</span>}
              </button>
            )) : <div className="og-ed-barra-nada" data-linha="nada">Nenhum bloco com “{barra.consulta}”</div>}
            <div className="og-ed-barra-pe" data-linha="pe"><span>↑↓ escolher</span><span>Enter inserir</span><span>Esc fechar</span></div>
          </MenuFlutuante>
        )}

        {arroba && arroba.itens.length > 0 && (() => {
          const alvos = arroba.itens.filter((i): i is Extract<ItemArroba, { tipo: "alvo" }> => i.tipo === "alvo");
          const criar = arroba.itens.filter((i): i is Extract<ItemArroba, { tipo: "criar" }> => i.tipo === "criar");
          return (
            <MenuFlutuante chave={arroba.consulta} className="og-ed-barra og-ed-arroba og-rol" role="listbox" id={`${uid}-arroba`} aria-label="Mencionar" style={posMenu(arroba.rect, 380)} data-testid="organizador-arroba">
              <div className="og-ed-barra-cab"><span>Mencionar</span><span>{ctxMencoes?.rotuloBusca ?? "5 menus e cenas"}</span></div>
              {alvos.map((it, i) => (
                <button key={it.a.id} data-linha={it.a.id} id={`${uid}-a${i}`} type="button" tabIndex={-1} role="option" aria-selected={i === ativoA} className="og-mi" data-on={i === ativoA || undefined}
                  onMouseMove={(e) => { if (mexeu(e)) setAtivoA(i); }} onMouseDown={(e) => { e.preventDefault(); arroba.escolher(it); }}>
                  <LinhaAlvo a={it.a} />
                </button>
              ))}
              {criar.length > 0 && (
                <div className="og-ed-arroba-criar" data-linha="criar">
                  <div>Criar “{criar[0].nome}” em…</div>
                  <div>
                    {criar.map((it, k) => (
                      <button key={it.menu} id={`${uid}-a${alvos.length + k}`} type="button" tabIndex={-1} role="option" aria-selected={alvos.length + k === ativoA}
                        aria-label={`Criar ${it.nome} em ${NOME_TIPO[it.menu]}`} data-on={alvos.length + k === ativoA || undefined}
                        onMouseMove={(e) => { if (mexeu(e)) setAtivoA(alvos.length + k); }}
                        onMouseDown={(e) => { e.preventDefault(); arroba.escolher(it); }} data-testid={`organizador-criar-${it.menu}`}>
                        {NOME_TIPO[it.menu]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </MenuFlutuante>
          );
        })()}

        {blocoMenu && (
          <MenuFlutuante focar className="og-ed-blocomenu og-ovl og-rol" role="menu" aria-label="Menu do bloco" tabIndex={-1}
            onKeyDown={(e) => setasDoMenu(e)}
            style={{ left: blocoMenu.x, [blocoMenu.acima ? "bottom" : "top"]: blocoMenu.y, maxHeight: blocoMenu.max, width: 230, padding: 6, transformOrigin: blocoMenu.acima ? "0 100%" : "0 0" }}>
            {noMenu?.isTextblock || ["bulletList", "orderedList", "taskList", "blockquote", "destaque"].includes(noMenu?.type.name ?? "") ? (
              <>
                <div className="og-tag">Transformar em</div>
                {BLOCOS.filter((b) => TRANSFORMAVEIS.includes(b.id)).map((b) => (
                  <button key={b.id} type="button" role="menuitem" className="og-mi" onClick={() => transformar(b)}>
                    <b.Icone size={15} aria-hidden="true" /><span className="og-mi-t">{b.nome}</span>
                  </button>
                ))}
                <div className="og-mi-sep" />
              </>
            ) : null}
            <button type="button" role="menuitem" className="og-mi" onClick={() => {
              if (noMenu) editor.chain().focus().insertContentAt(blocoMenu.pos + noMenu.nodeSize, noMenu.toJSON()).run();
              setBlocoMenu(null);
            }}><Copy size={15} aria-hidden="true" /><span className="og-mi-t">Duplicar</span></button>
            <button type="button" role="menuitem" className="og-mi" data-perigo onClick={() => {
              if (noMenu) editor.chain().focus().deleteRange({ from: blocoMenu.pos, to: blocoMenu.pos + noMenu.nodeSize }).run();
              setBlocoMenu(null);
            }}><Trash2 size={15} aria-hidden="true" /><span className="og-mi-t">Excluir</span></button>
          </MenuFlutuante>
        )}
        {icones && destaque?.type.name === "destaque" && (
          <MenuFlutuante focar className="og-ed-icones og-ovl" role="menu" aria-label="Ícone do destaque" tabIndex={-1} onKeyDown={(e) => setasDoMenu(e, 4)}
            style={{ left: icones.x, [icones.acima ? "bottom" : "top"]: icones.y, transformOrigin: icones.acima ? "0 100%" : "0 0" }}>
            {ICONES_DESTAQUE.map(({ id, nome, Icone }) => (
              <button key={id} type="button" role="menuitemradio" aria-checked={iconeDestaque(destaque.attrs.icone).id === id} onClick={() => trocarIcone(id, nome)}>
                <Icone size={18} aria-hidden="true" />{nome}
              </button>
            ))}
          </MenuFlutuante>
        )}
        <div ref={aviso} className="og-ed-aviso" role="status" />
      </div>
    </ContextoImagem.Provider>
  );
});
