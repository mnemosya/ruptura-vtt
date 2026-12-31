"use client";

/**
 * Menções (PRD, Parte 3; prancheta E3-3).
 *
 * O documento guarda só `{alvo, id, nome}`: a etiqueta mostra o nome
 * ATUAL de quem foi citado (renomear atualiza todas), e o `nome` é o
 * último conhecido, para a menção apagada de uma página excluída.
 * Quem sabe o que existe é a janela, pelo `ContextoMencoes`.
 */

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Extension, Node, mergeAttributes, NodeViewWrapper, ReactNodeViewRenderer, type Editor, type Range, type ReactNodeViewProps } from "@tiptap/react";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";
import { Calendar, FileText, Map as MapIcon, MapPin, NotebookPen, NotebookText, Package, User, Users, type LucideIcon } from "lucide-react";
import type { MenuOrganizador } from "@/lib/campaign/narrativeActions";

/** `entrada`, `integrante` e `item` são do Bando (caderno do bando usa o mesmo editor). */
export type TipoAlvo = MenuOrganizador | "cena" | "entrada" | "integrante" | "item";

export interface AlvoMencao {
  alvo: "pagina" | "cena" | "entrada" | "integrante" | "item";
  id: string;
  nome: string;
  tipo: TipoAlvo;
  /** Segunda linha na busca: "PN/PJs · PN", "Cena · pasta Armazém 7"… */
  meta: string;
  publica?: boolean;
  /** Página-mãe (Lugares, Anotações) ou pasta (cena). */
  dentro?: string | null;
  arquivada?: boolean;
  apresentada?: boolean;
  miniatura?: string | null;
}

export interface ContextoMencoesValor {
  alvos: AlvoMencao[];
  /** Páginas abertas por último (ids), para a busca vazia. */
  recentes: string[];
  /** Nome de quem está na lixeira: a menção apagada mostra o último nome. */
  apagados: Map<string, string>;
  abrir: (a: { alvo: string; id: string }) => void;
  criar: (nome: string, tipo: TipoAlvo) => Promise<AlvoMencao | null>;
  previa: (id: string) => Promise<string>;
  /** Onde o `@` oferece criar quando não acha (padrão: os menus do Organizador). */
  menusCriar?: TipoAlvo[];
  /** Segunda linha do cabeçalho da busca. */
  rotuloBusca?: string;
}

export const ContextoMencoes = createContext<ContextoMencoesValor | null>(null);

export const ICONE_TIPO: Record<TipoAlvo, LucideIcon> = {
  sessao: Calendar, npc: Users, handout: FileText, lugar: MapPin, anotacao: NotebookPen, cena: MapIcon,
  entrada: NotebookText, integrante: User, item: Package,
};
export const NOME_TIPO: Record<TipoAlvo, string> = {
  sessao: "Sessões", npc: "PN/PJs", handout: "Handouts", lugar: "Lugares", anotacao: "Anotações", cena: "Cena",
  entrada: "Caderno", integrante: "Integrante", item: "Inventário do bando",
};

export const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";

// ── Etiqueta ────────────────────────────────────────────────────────

function EtiquetaMencao({ node }: ReactNodeViewProps) {
  const ctx = useContext(ContextoMencoes);
  const id = String(node.attrs.id ?? "");
  const vivo = ctx?.alvos.find((a) => a.id === id) ?? null;
  const nome = vivo?.nome ?? ctx?.apagados.get(id) ?? String(node.attrs.nome ?? "");
  const tipo = (vivo?.tipo ?? (node.attrs.alvo === "cena" ? "cena" : node.attrs.tipo ?? "anotacao")) as TipoAlvo;
  const Icone = ICONE_TIPO[tipo] ?? FileText;
  const [previa, setPrevia] = useState<string | null>(null);
  const [aberta, setAberta] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const entrar = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setAberta(true);
      if ((vivo?.alvo === "pagina" || vivo?.alvo === "entrada") && previa === null) void ctx?.previa(id).then(setPrevia);
    }, 250);
  };
  const sair = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setAberta(false), 120); };

  return (
    <NodeViewWrapper as="span" className="og-men-casco" contentEditable={false}>
      <span className="og-men" data-morta={!vivo || undefined} data-testid="organizador-mencao" role="link" tabIndex={-1}
        onMouseEnter={entrar} onMouseLeave={sair}
        onClick={() => { if (vivo) ctx?.abrir({ alvo: vivo.alvo, id }); }}>
        <Icone size={12} strokeWidth={1.9} aria-hidden="true" />{nome}
      </span>
      {aberta && (
        <span className="og-men-previa og-ovl" onMouseEnter={entrar} onMouseLeave={sair} data-testid="organizador-previa">
          <span className="og-men-previa-cab">
            <Icone size={14} strokeWidth={1.9} aria-hidden="true" />
            <span className="og-tag">{NOME_TIPO[tipo]}</span>
            <i />
            {vivo && vivo.alvo === "pagina" && vivo.publica !== undefined && <span className="og-tag" data-publica={vivo.publica || undefined}>{vivo.publica ? "Pública" : "Privada"}</span>}
          </span>
          {vivo?.alvo === "cena" && <span className="og-men-mini" style={vivo.miniatura ? { backgroundImage: `url(${vivo.miniatura})` } : undefined} />}
          <span className="og-men-previa-nome">{nome}</span>
          {!vivo ? (
            <span className="og-men-previa-x">{tipo === "cena" ? "Esta cena foi excluída." : tipo === "item" ? "Este item saiu do bando." : tipo === "integrante" ? "Este personagem saiu da mesa." : tipo === "entrada" ? "Esta entrada foi excluída." : "Esta página foi excluída."}</span>
          ) : vivo.alvo === "pagina" || vivo.alvo === "entrada" ? (
            previa ? <span className="og-men-previa-x">{previa}</span> : null
          ) : vivo.alvo === "item" || vivo.alvo === "integrante" ? (
            <span className="og-men-previa-x">{vivo.meta}</span>
          ) : (
            <span className="og-men-previa-x">
              {vivo.apresentada ? "Os jogadores estão vendo esta cena agora." : vivo.arquivada ? "Cena arquivada." : "Os jogadores não estão nesta cena."}
            </span>
          )}
          {vivo?.dentro && <span className="og-tag og-men-previa-pe">{vivo.alvo === "cena" ? `Pasta ${vivo.dentro}` : `Dentro de ${vivo.dentro}`}</span>}
        </span>
      )}
    </NodeViewWrapper>
  );
}

export const Mencao = Node.create({
  name: "mencao",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    alvo: { default: "pagina" },
    id: { default: null },
    nome: { default: "" },
    tipo: { default: null },
  }),
  parseHTML: () => [{ tag: "span[data-mencao]" }],
  renderHTML: ({ HTMLAttributes, node }) => ["span", mergeAttributes(HTMLAttributes, { "data-mencao": "" }), `@${node.attrs.nome}`],
  renderText: ({ node }) => String(node.attrs.nome ?? ""),
  addNodeView() {
    return ReactNodeViewRenderer(EtiquetaMencao, { as: "span" });
  },
});

// ── Busca do `@` ────────────────────────────────────────────────────

export type ItemArroba = { tipo: "alvo"; a: AlvoMencao } | { tipo: "criar"; menu: TipoAlvo; nome: string };

export const MENUS_CRIAR: TipoAlvo[] = ["npc", "lugar", "anotacao", "handout"];

/** Resultados para `consulta`: páginas antes de cenas, começo do nome antes do meio, arquivadas no fim. */
export function buscarAlvos(ctx: ContextoMencoesValor, consulta: string): ItemArroba[] {
  const q = normalizar(consulta);
  let lista: AlvoMencao[];
  if (!q) {
    const porId = new Map(ctx.alvos.map((a) => [a.id, a]));
    const rec = ctx.recentes.map((id) => porId.get(id)).filter((a): a is AlvoMencao => !!a);
    lista = [...rec, ...ctx.alvos.filter((a) => a.alvo !== "cena" && !rec.includes(a))].slice(0, 6);
  } else {
    const peso = (a: AlvoMencao) => (a.arquivada ? 4 : 0) + (a.alvo === "cena" ? 2 : 0) + (normalizar(a.nome).startsWith(q) ? 0 : 1);
    lista = ctx.alvos.filter((a) => normalizar(a.nome).includes(q)).sort((a, b) => peso(a) - peso(b)).slice(0, 8);
  }
  const itens: ItemArroba[] = lista.map((a) => ({ tipo: "alvo", a }));
  const nome = consulta.trim();
  // O `@` aceita espaços: sem resultado e já com seis palavras, é uma frase, e o
  // Enter tem de quebrar a linha em vez de criar uma página com ela.
  if (!lista.length && nome.split(/\s+/).length > 5) return [];
  if (nome && !ctx.alvos.some((a) => normalizar(a.nome) === q)) {
    for (const menu of ctx.menusCriar ?? MENUS_CRIAR) itens.push({ tipo: "criar", menu, nome });
  }
  return itens;
}

export interface EstadoArroba {
  itens: ItemArroba[];
  consulta: string;
  rect: DOMRect | null;
  escolher: (i: ItemArroba) => void;
}

export const CHAVE_ARROBA = new PluginKey("og-arroba");

export const Arroba = Extension.create<{
  buscar: (consulta: string) => ItemArroba[];
  onEstado: (e: EstadoArroba | null) => void;
  onTecla: (e: KeyboardEvent) => boolean;
  inserir: (editor: Editor, range: Range, item: ItemArroba) => void;
}>({
  name: "arroba",
  addOptions: () => ({ buscar: () => [], onEstado: () => {}, onTecla: () => false, inserir: () => {} }),
  addProseMirrorPlugins() {
    const opts = this.options;
    return [
      Suggestion<ItemArroba, ItemArroba>({
        editor: this.editor,
        char: "@",
        pluginKey: CHAVE_ARROBA,
        allowSpaces: true,
        allow: ({ state, range }) => state.doc.resolve(range.from).parent.type.name !== "codeBlock",
        items: ({ query }) => opts.buscar(query),
        command: ({ editor, range, props }) => opts.inserir(editor, range, props),
        render: () => {
          const publicar = (p: SuggestionProps<ItemArroba, ItemArroba>) => {
            if (p.loading) return;
            opts.onEstado({ itens: p.items, consulta: p.query, rect: p.clientRect?.() ?? null, escolher: (i) => p.command(i) });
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

/** Linha de resultado da busca do `@` (prancheta E3-3). */
export function LinhaAlvo({ a }: { a: AlvoMencao }) {
  const Icone = ICONE_TIPO[a.tipo];
  return (
    <>
      {a.alvo === "cena" ? (
        <span className="og-men-mini og-men-mini-p" style={a.miniatura ? { backgroundImage: `url(${a.miniatura})` } : undefined} />
      ) : a.tipo === "npc" ? (
        <span className="og-men-ini" data-pj={a.meta.endsWith("PJ") || undefined}>{iniciais(a.nome)}</span>
      ) : (
        <span className="og-ico"><Icone size={15} strokeWidth={1.9} aria-hidden="true" /></span>
      )}
      <span className="og-mi-dois">
        <span>{a.nome}</span>
        <span>{a.meta}{a.arquivada ? " · arquivada" : ""}</span>
      </span>
    </>
  );
}
