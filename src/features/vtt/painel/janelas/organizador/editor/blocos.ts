/**
 * Os blocos do menu `/` (PRD, Parte 2, 3.2 e 3.3): nome, descrição,
 * o atalho de começo de linha que faz o mesmo, apelidos para o filtro
 * e o conteúdo que o bloco cria. A Menção (`@`) entra na fase 4.
 */
import type { JSONContent } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  AlertTriangle, ChevronsDownUp, Code2, Heading1, Heading2, Heading3, Image as ImageIcon, List, ListChecks,
  ListOrdered, Minus, Quote, Table, Type, AtSign, type LucideIcon,
} from "lucide-react";

export interface BlocoDef {
  id: string;
  nome: string;
  desc: string;
  atalho?: string;
  apelidos: string[];
  Icone: LucideIcon;
  /** Conteúdo novo. `null` = bloco que pede algo antes (a imagem abre o seletor de arquivo). */
  criar: (() => JSONContent) | null;
}

const p = (texto?: string): JSONContent => ({ type: "paragraph", ...(texto ? { content: [{ type: "text", text: texto }] } : {}) });
const celula = (tipo: "tableHeader" | "tableCell"): JSONContent => ({ type: tipo, content: [p()] });
const linha = (tipo: "tableHeader" | "tableCell"): JSONContent => ({ type: "tableRow", content: [celula(tipo), celula(tipo), celula(tipo)] });

export const BLOCOS: BlocoDef[] = [
  { id: "texto", nome: "Texto", desc: "Parágrafo simples", apelidos: ["paragrafo", "p", "texto"], Icone: Type, criar: () => p() },
  { id: "h1", nome: "Título 1", desc: "Seção grande", atalho: "#", apelidos: ["titulo", "h1", "t1", "cabecalho"], Icone: Heading1, criar: () => ({ type: "heading", attrs: { level: 1 } }) },
  { id: "h2", nome: "Título 2", desc: "Seção com linha", atalho: "##", apelidos: ["titulo", "h2", "t2", "subtitulo", "secao"], Icone: Heading2, criar: () => ({ type: "heading", attrs: { level: 2 } }) },
  { id: "h3", nome: "Título 3", desc: "Título pequeno", atalho: "###", apelidos: ["titulo", "h3", "t3"], Icone: Heading3, criar: () => ({ type: "heading", attrs: { level: 3 } }) },
  { id: "lista", nome: "Lista", desc: "Itens com marcador", atalho: "-", apelidos: ["lista", "marcador", "bullet", "ul"], Icone: List, criar: () => ({ type: "bulletList", content: [{ type: "listItem", content: [p()] }] }) },
  { id: "numerada", nome: "Lista numerada", desc: "Passos em ordem", atalho: "1.", apelidos: ["lista", "numerada", "numero", "ol", "passos"], Icone: ListOrdered, criar: () => ({ type: "orderedList", content: [{ type: "listItem", content: [p()] }] }) },
  { id: "tarefas", nome: "Lista de tarefas", desc: "Itens para marcar", atalho: "[]", apelidos: ["lista", "tarefa", "todo", "checklist", "caixa"], Icone: ListChecks, criar: () => ({ type: "taskList", content: [{ type: "taskItem", attrs: { checked: false }, content: [p()] }] }) },
  { id: "tabela", nome: "Tabela", desc: "3 colunas, com cabeçalho", apelidos: ["tabela", "tab", "table", "grade"], Icone: Table, criar: () => ({ type: "table", content: [linha("tableHeader"), linha("tableCell"), linha("tableCell")] }) },
  { id: "divisor", nome: "Divisor", desc: "Linha entre partes", atalho: "---", apelidos: ["divisor", "linha", "separador", "hr"], Icone: Minus, criar: () => ({ type: "horizontalRule" }) },
  { id: "recolher", nome: "Recolher", desc: "Abre e fecha o que está dentro", apelidos: ["recolher", "toggle", "sanfona", "esconder"], Icone: ChevronsDownUp, criar: () => ({ type: "details", content: [{ type: "detailsSummary" }, { type: "detailsContent", content: [p()] }] }) },
  { id: "destaque", nome: "Destaque", desc: "Regra da casa ou aviso", apelidos: ["destaque", "aviso", "callout", "alerta", "regra"], Icone: AlertTriangle, criar: () => ({ type: "destaque", content: [p()] }) },
  { id: "citacao", nome: "Citação", desc: "Fala ou trecho de documento", atalho: ">", apelidos: ["citacao", "quote", "fala"], Icone: Quote, criar: () => ({ type: "blockquote", content: [p()] }) },
  { id: "codigo", nome: "Código", desc: "Texto monoespaçado", atalho: "```", apelidos: ["codigo", "code", "mono", "terminal"], Icone: Code2, criar: () => ({ type: "codeBlock" }) },
  { id: "mencao", nome: "Menção", desc: "Cita outra página ou cena", atalho: "@", apelidos: ["mencao", "citar", "link", "pagina", "cena"], Icone: AtSign, criar: () => p() },
  { id: "imagem", nome: "Imagem", desc: "Do computador; colar ou arrastar também", apelidos: ["imagem", "img", "foto", "figura"], Icone: ImageIcon, criar: null },
];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Filtro do `/`: pelo nome e pelos apelidos, sem acento. */
export function filtrarBlocos(consulta: string): BlocoDef[] {
  const q = norm(consulta.trim());
  if (!q) return BLOCOS;
  const nome = BLOCOS.filter((b) => norm(b.nome).startsWith(q) || norm(b.nome).split(" ").some((w) => w.startsWith(q)));
  const apelido = BLOCOS.filter((b) => !nome.includes(b) && b.apelidos.some((a) => a.startsWith(q)));
  return [...nome, ...apelido];
}

/** Os blocos que o menu do bloco oferece em "Transformar em…" (os de texto). */
export const TRANSFORMAVEIS = ["texto", "h1", "h2", "h3", "lista", "numerada", "tarefas", "citacao", "codigo", "destaque"];

/** Onde a consulta bate no nome (para realçar as letras), ou `null`. */
export function trechoDoNome(nome: string, consulta: string): [number, number] | null {
  const q = norm(consulta.trim()), n = norm(nome);
  // Sem acento o comprimento não muda (NFD + corte); se mudar, melhor não realçar.
  if (!q || n.length !== nome.length) return null;
  const i = n.startsWith(q) ? 0 : n.indexOf(` ${q}`) + 1;
  return i > 0 || n.startsWith(q) ? [i, i + q.length] : null;
}

/**
 * O conteúdo de `no` no tipo `id`, linha a linha: negrito, link e menção
 * continuam, e cada item de uma lista segue sendo um item (ou um bloco).
 */
export function converterBloco(no: PMNode, id: string): JSONContent[] {
  if (id === "codigo") {
    const linhas: string[] = [];
    const ler = (n: PMNode) => linhas.push(n.textBetween(0, n.content.size, "\n", (f) => (f.type.name === "hardBreak" ? "\n" : String(f.attrs.nome ?? ""))));
    if (no.isTextblock) ler(no); else no.descendants((n) => { if (n.isTextblock) ler(n); return !n.isTextblock; });
    const texto = linhas.join("\n");
    return [{ type: "codeBlock", ...(texto ? { content: [{ type: "text", text: texto }] } : {}) }];
  }
  const linhas: JSONContent[][] = [];
  const ler = (n: PMNode) => {
    if (n.type.name !== "codeBlock") { linhas.push((n.toJSON() as JSONContent).content ?? []); return; }
    for (const t of n.textContent.split("\n")) linhas.push(t ? [{ type: "text", text: t }] : []);
  };
  if (no.isTextblock) ler(no); else no.descendants((n) => { if (n.isTextblock) ler(n); return !n.isTextblock; });
  const com = (base: JSONContent, content: JSONContent[]): JSONContent => (content.length ? { ...base, content } : base);
  const paragrafos = linhas.map((l) => com({ type: "paragraph" }, l));
  switch (id) {
    case "h1": case "h2": case "h3": return linhas.map((l) => com({ type: "heading", attrs: { level: Number(id[1]) } }, l));
    case "lista": return [{ type: "bulletList", content: paragrafos.map((x) => ({ type: "listItem", content: [x] })) }];
    case "numerada": return [{ type: "orderedList", content: paragrafos.map((x) => ({ type: "listItem", content: [x] })) }];
    case "tarefas": return [{ type: "taskList", content: paragrafos.map((x) => ({ type: "taskItem", attrs: { checked: false }, content: [x] })) }];
    case "citacao": return [{ type: "blockquote", content: paragrafos }];
    case "destaque": return [{ type: "destaque", ...(no.type.name === "destaque" ? { attrs: no.attrs } : {}), content: paragrafos }];
    default: return paragrafos;
  }
}
