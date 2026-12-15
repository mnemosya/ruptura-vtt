"use client";

/**
 * Editor de blocos do Organizador (PRD, Parte 2; pranchetas E3-1, E3-2).
 *
 * TipTap: blocos de 3.2 com os atalhos de começo de linha, menu `/`
 * junto do cursor, barrinha de formatação ao selecionar (negrito,
 * itálico, tachado, link), alça à esquerda para arrastar e para o menu
 * do bloco (transformar, duplicar, excluir), imagem por `/`, colar e
 * arrastar. Quem salva é a página: aqui só avisamos o que mudou.
 */

import { forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor, type JSONContent, type Range } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { Placeholder } from "@tiptap/extensions";
import DragHandle from "@tiptap/extension-drag-handle-react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Bold, Copy, GripVertical, Italic, Link2, Plus, Strikethrough, Trash2 } from "lucide-react";
import { BLOCOS, TRANSFORMAVEIS, type BlocoDef } from "./blocos";
import { Barra, Destaque, Imagem, LimiteListas, NaoSalvo, marcarSalvo, type EstadoBarra } from "./extensoes";
import { ContextoImagem, ImagemBloco, enviarImagem } from "./ImagemBloco";
import { Arroba, ContextoMencoes, LinhaAlvo, Mencao, NOME_TIPO, buscarAlvos, type EstadoArroba, type ItemArroba } from "./mencoes";
import "./editor.css";

export interface EditorBlocosApi {
  /** O documento atual já está no servidor (tira as marcas de "não salvo"). */
  marcarSalvo: () => void;
  /** Troca o conteúdo (recarregar depois de conflito). */
  trocar: (doc: JSONContent) => void;
  focar: () => void;
}

const TIPOS_IMAGEM = /^image\//;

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
  const [blocoMenu, setBlocoMenu] = useState<{ pos: number; x: number; y: number } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const alvo = useRef<{ node: PMNode | null; pos: number }>({ node: null, pos: -1 });
  const barraRef = useRef<EstadoBarra | null>(null);
  const ativoRef = useRef(0);
  const casco = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  barraRef.current = barra; ativoRef.current = ativo;
  /** Só a seta rola a lista: rolar junto com o mouse brigaria com a roda. */
  const porTecla = useRef(false);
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
    if (item.tipo === "alvo") { ed.chain().insertContentAt(pos, no(item.a)).run(); return; }
    void ctxRef.current?.criar(item.nome, item.menu).then((a) => {
      if (a) ed.chain().focus().insertContentAt(pos, no(a)).run();
    });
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
    Destaque,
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
      onEstado: (e) => { setArroba(e); if (!e || e.consulta !== arrobaRef.current?.consulta) setAtivoA(0); },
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
      onEstado: (e) => { setBarra(e); if (!e || e.consulta !== barraRef.current?.consulta) setAtivo(0); },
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
  ], [aplicar, inserirMencao]);

  const editor = useEditor({
    extensions: extensoes,
    content: conteudo,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "og-ed", "aria-label": "Texto da página", "data-testid": "organizador-texto" },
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
        if (event.key === "ArrowUp" && view.state.selection.from <= 1 && onSubirRef.current) { onSubirRef.current(); return true; }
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
  const aoTrocarNo = useCallback(({ node, pos }: { node: PMNode | null; pos: number }) => { alvo.current = { node, pos }; }, []);
  const posicaoAlca = useMemo(() => ({ placement: "left-start" as const, strategy: "absolute" as const }), []);
  const opcoesBolha = useMemo(() => ({ placement: "top" as const, offset: 8 }), []);
  const mostrarBolha = useCallback(({ editor: ed, state }: { editor: Editor; state: Editor["state"] }) =>
    !state.selection.empty && !ed.isActive("imagem") && !ed.isActive("codeBlock"), []);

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

  // Esc com o menu `/` ou o `@` aberto não pode fechar a janela; clique
  // fora do menu e do texto fecha o menu.
  useEffect(() => {
    if (!barra && !arroba) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") e.preventDefault(); };
    const fora = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(".og-ed-barra") || casco.current?.querySelector(".ProseMirror")?.contains(t)) return;
      setBarra(null); setArroba(null);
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
    casco.current?.querySelectorAll<HTMLElement>(".og-ed-barra").forEach((lista) => {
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
    return { left: Math.max(0, Math.min(r.left - c.left, c.width - w)), top: r.bottom - c.top + 8, width: w };
  };

  const transformar = (id: string) => {
    const { pos, node } = alvo.current;
    if (!node || pos < 0) return;
    const def = BLOCOS.find((b) => b.id === id);
    if (!def?.criar) return;
    const novo = def.criar();
    const texto = node.textContent;
    const preencher = (j: JSONContent): JSONContent => {
      if (j.type === "paragraph" || j.type === "heading" || j.type === "codeBlock") return { ...j, content: texto ? [{ type: "text", text: texto }] : undefined };
      return { ...j, content: j.content?.map((c, i) => (i === 0 ? preencher(c) : c)) };
    };
    editor.chain().focus().insertContentAt({ from: pos, to: pos + node.nodeSize }, preencher(novo)).run();
    setBlocoMenu(null);
  };

  const ativos = [
    { nome: "Negrito", Icone: Bold, on: editor.isActive("bold"), fazer: () => editor.chain().focus().toggleBold().run() },
    { nome: "Itálico", Icone: Italic, on: editor.isActive("italic"), fazer: () => editor.chain().focus().toggleItalic().run() },
    { nome: "Tachado", Icone: Strikethrough, on: editor.isActive("strike"), fazer: () => editor.chain().focus().toggleStrike().run() },
  ];

  return (
    <ContextoImagem.Provider value={{ campaignId, editavel: true }}>
      <div ref={casco} className="og-ed-casco">
        <DragHandle editor={editor} onNodeChange={aoTrocarNo} computePositionConfig={posicaoAlca}>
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
                setBlocoMenu((m) => (m ? null : { pos: alvo.current.pos, x: r.left - c.left, y: r.bottom - c.top + 6 }));
              }}><GripVertical size={16} aria-hidden="true" /></button>
          </div>
        </DragHandle>

        <BubbleMenu editor={editor} className="og-ed-bolha" options={opcoesBolha} shouldShow={mostrarBolha}>
          {link === null ? (
            <>
              {ativos.map(({ nome, Icone, on, fazer }) => (
                <button key={nome} type="button" aria-label={nome} title={nome} data-on={on || undefined} onClick={fazer}>
                  <Icone size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ))}
              <span />
              <button type="button" aria-label="Link" title="Link" data-on={editor.isActive("link") || undefined}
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
          <div className="og-ed-barra og-rol" role="listbox" aria-label="Blocos" style={posMenu(barra.rect)}>
            <div className="og-ed-barra-cab">
              <span>Blocos</span>
              <span>{barra.itens.length} de {BLOCOS.length}</span>
            </div>
            {barra.itens.length ? barra.itens.map((b, i) => (
              <button key={b.id} type="button" role="option" aria-selected={i === ativo} className="og-mi" data-on={i === ativo || undefined}
                onMouseMove={() => setAtivo(i)} onMouseDown={(e) => { e.preventDefault(); barra.escolher(b); }}>
                <span className="og-ico"><b.Icone size={15} aria-hidden="true" /></span>
                <span className="og-mi-dois"><span>{b.nome}</span><span>{b.desc}</span></span>
                {b.atalho && <span className="og-ed-kbd">{b.atalho}</span>}
              </button>
            )) : <div className="og-ed-barra-nada">Nenhum bloco com “{barra.consulta}”</div>}
            <div className="og-ed-barra-pe"><span>↑↓ escolher</span><span>Enter inserir</span><span>Esc fechar</span></div>
          </div>
        )}

        {arroba && arroba.itens.length > 0 && (() => {
          const alvos = arroba.itens.filter((i): i is Extract<ItemArroba, { tipo: "alvo" }> => i.tipo === "alvo");
          const criar = arroba.itens.filter((i): i is Extract<ItemArroba, { tipo: "criar" }> => i.tipo === "criar");
          return (
            <div className="og-ed-barra og-ed-arroba og-rol" role="listbox" aria-label="Mencionar" style={posMenu(arroba.rect, 380)} data-testid="organizador-arroba">
              <div className="og-ed-barra-cab"><span>Mencionar</span><span>{ctxMencoes?.rotuloBusca ?? "5 menus e cenas"}</span></div>
              {alvos.map((it, i) => (
                <button key={it.a.id} type="button" role="option" aria-selected={i === ativoA} className="og-mi" data-on={i === ativoA || undefined}
                  onMouseMove={() => setAtivoA(i)} onMouseDown={(e) => { e.preventDefault(); arroba.escolher(it); }}>
                  <LinhaAlvo a={it.a} />
                </button>
              ))}
              {criar.length > 0 && (
                <div className="og-ed-arroba-criar">
                  <div>Criar “{criar[0].nome}” em…</div>
                  <div>
                    {criar.map((it, k) => (
                      <button key={it.menu} type="button" data-on={alvos.length + k === ativoA || undefined}
                        onMouseDown={(e) => { e.preventDefault(); arroba.escolher(it); }} data-testid={`organizador-criar-${it.menu}`}>
                        {NOME_TIPO[it.menu]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {blocoMenu && (
          <div className="og-ed-blocomenu og-ovl og-rol" role="menu" aria-label="Menu do bloco" style={{ left: blocoMenu.x, top: blocoMenu.y, width: 230, padding: 6 }}>
            {alvo.current.node?.isTextblock || ["bulletList", "orderedList", "taskList", "blockquote", "destaque"].includes(alvo.current.node?.type.name ?? "") ? (
              <>
                <div className="og-tag">Transformar em</div>
                {BLOCOS.filter((b) => TRANSFORMAVEIS.includes(b.id)).map((b) => (
                  <button key={b.id} type="button" role="menuitem" className="og-mi" onClick={() => transformar(b.id)}>
                    <b.Icone size={15} aria-hidden="true" /><span className="og-mi-t">{b.nome}</span>
                  </button>
                ))}
                <div className="og-mi-sep" />
              </>
            ) : null}
            <button type="button" role="menuitem" className="og-mi" onClick={() => {
              const { node, pos } = alvo.current;
              if (node) editor.chain().focus().insertContentAt(pos + node.nodeSize, node.toJSON()).run();
              setBlocoMenu(null);
            }}><Copy size={15} aria-hidden="true" /><span className="og-mi-t">Duplicar</span></button>
            <button type="button" role="menuitem" className="og-mi" data-perigo onClick={() => {
              const { node, pos } = alvo.current;
              if (node) editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
              setBlocoMenu(null);
            }}><Trash2 size={15} aria-hidden="true" /><span className="og-mi-t">Excluir</span></button>
          </div>
        )}
      </div>
    </ContextoImagem.Provider>
  );
});
