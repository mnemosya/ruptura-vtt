/**
 * Markdown ↔ blocos do editor (PRD, Parte 2, 3.8).
 *
 * Importar: `#`…`###`, listas (com níveis), tarefas, citação, código,
 * tabela, `---` e imagens viram blocos; negrito, itálico, tachado e link
 * ficam. Imagem local entra como bloco vazio, para subir depois. O que
 * não tem bloco (HTML, nota de rodapé) entra como texto puro.
 *
 * Exportar: Recolher sai como título seguido do conteúdo; Destaque sai
 * como citação começando com o ícone. Imagens saem como
 * `imagem-<id>.webp`, e voltam ligadas ao mesmo arquivo numa importação.
 */
import { Lexer, type Token, type Tokens } from "marked";
import type { JSONContent } from "@tiptap/react";
import { iconeDestaque } from "./editor/iconesDestaque";

const ID_IMAGEM = /^imagem-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/i;
const WIKI = /\[\[([^\]\n]+)\]\]/g;

export interface ResultadoImportacao {
  doc: JSONContent;
  texto: string;
  blocos: number;
  /** `[[Nome]]` encontrados (viram menção na fase de menções; por ora, texto). */
  wiki: string[];
  /** Imagens que precisam ser subidas (nome do arquivo ou endereço). */
  imagens: string[];
}

type Marca = { type: string; attrs?: Record<string, unknown> };

// ── Importar ────────────────────────────────────────────────────────

function inline(tokens: Token[] | undefined, marcas: Marca[], imagens: JSONContent[]): JSONContent[] {
  const out: JSONContent[] = [];
  const texto = (t: string, m = marcas) => { if (t) out.push({ type: "text", text: t, ...(m.length ? { marks: m } : {}) }); };
  for (const tk of tokens ?? []) {
    switch (tk.type) {
      case "text": {
        const t = tk as Tokens.Text;
        if (t.tokens?.length) out.push(...inline(t.tokens, marcas, imagens)); else texto(decodificar(t.text));
        break;
      }
      case "escape": texto((tk as Tokens.Escape).text); break;
      case "strong": out.push(...inline((tk as Tokens.Strong).tokens, [...marcas, { type: "bold" }], imagens)); break;
      case "em": out.push(...inline((tk as Tokens.Em).tokens, [...marcas, { type: "italic" }], imagens)); break;
      case "del": out.push(...inline((tk as Tokens.Del).tokens, [...marcas, { type: "strike" }], imagens)); break;
      case "codespan": texto(decodificar((tk as Tokens.Codespan).text), [...marcas, { type: "code" }]); break;
      case "link": {
        const l = tk as Tokens.Link;
        out.push(...inline(l.tokens, [...marcas, { type: "link", attrs: { href: l.href } }], imagens));
        break;
      }
      case "br": out.push({ type: "hardBreak" }); break;
      case "image": {
        const im = tk as Tokens.Image;
        imagens.push(blocoImagem(im.href, im.text));
        break;
      }
      default: texto((tk as { raw?: string }).raw ?? "");
    }
  }
  return out;
}

const decodificar = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'");

function blocoImagem(href: string, alt: string): JSONContent {
  const nome = href.split("/").pop() ?? href;
  const m = nome.match(ID_IMAGEM);
  return { type: "imagem", attrs: { assetId: m ? m[1] : null, legenda: alt ?? "", tamanho: "g", origem: m ? null : nome } };
}

function paragrafo(tokens: Token[] | undefined): JSONContent[] {
  const imagens: JSONContent[] = [];
  const conteudo = inline(tokens, [], imagens);
  const so = conteudo.filter((c) => !(c.type === "text" && !c.text?.trim()));
  return [...(so.length ? [{ type: "paragraph", content: conteudo }] : []), ...imagens];
}

function lista(l: Tokens.List, nivel: number): JSONContent {
  const tarefa = l.items.some((i) => i.task);
  return {
    type: tarefa ? "taskList" : l.ordered ? "orderedList" : "bulletList",
    content: l.items.map((it) => {
      const filhos: JSONContent[] = [];
      for (const t of it.tokens) {
        if (t.type === "checkbox") continue;
        if (t.type === "list") {
          // Até 3 níveis (PRD 3.2): mais fundo que isso sobe para o 3º.
          if (nivel < 3) filhos.push(lista(t as Tokens.List, nivel + 1));
          else filhos.push(...(t as Tokens.List).items.map((x) => ({ type: "paragraph", content: inline(x.tokens.flatMap((y) => (y.type === "text" || y.type === "paragraph" ? (y as Tokens.Text).tokens ?? [] : [])), [], []) })));
        } else if (t.type === "text" || t.type === "paragraph") {
          filhos.push(...paragrafo((t as Tokens.Text).tokens ?? [{ type: "text", raw: t.raw, text: (t as Tokens.Text).text } as Token]));
        } else filhos.push(...blocos([t], nivel));
      }
      if (!filhos.length || filhos[0].type !== "paragraph") filhos.unshift({ type: "paragraph" });
      return tarefa ? { type: "taskItem", attrs: { checked: !!it.checked }, content: filhos } : { type: "listItem", content: filhos };
    }),
  };
}

function celula(tipo: "tableHeader" | "tableCell", c: Tokens.TableCell): JSONContent {
  const conteudo = inline(c.tokens, [], []);
  return { type: tipo, content: [{ type: "paragraph", ...(conteudo.length ? { content: conteudo } : {}) }] };
}

function blocos(tokens: Token[], nivel = 1): JSONContent[] {
  const out: JSONContent[] = [];
  for (const t of tokens) {
    switch (t.type) {
      case "space": case "def": break;
      case "heading": {
        const h = t as Tokens.Heading;
        const conteudo = inline(h.tokens, [], []);
        out.push({ type: "heading", attrs: { level: Math.min(h.depth, 3) }, ...(conteudo.length ? { content: conteudo } : {}) });
        break;
      }
      case "paragraph": out.push(...paragrafo((t as Tokens.Paragraph).tokens)); break;
      case "text": out.push(...paragrafo((t as Tokens.Text).tokens ?? [t])); break;
      case "list": out.push(lista(t as Tokens.List, nivel)); break;
      case "blockquote": {
        const dentro = blocos((t as Tokens.Blockquote).tokens).filter((b) => b.type === "paragraph");
        out.push({ type: "blockquote", content: dentro.length ? dentro : [{ type: "paragraph" }] });
        break;
      }
      case "code": {
        const c = t as Tokens.Code;
        out.push({ type: "codeBlock", ...(c.text ? { content: [{ type: "text", text: c.text }] } : {}) });
        break;
      }
      case "hr": out.push({ type: "horizontalRule" }); break;
      case "table": {
        const tb = t as Tokens.Table;
        out.push({ type: "table", content: [
          { type: "tableRow", content: tb.header.map((c) => celula("tableHeader", c)) },
          ...tb.rows.map((r) => ({ type: "tableRow", content: r.map((c) => celula("tableCell", c)) })),
        ] });
        break;
      }
      default: {
        // HTML, nota de rodapé e o que mais não tiver bloco: texto puro.
        const raw = ((t as { raw?: string }).raw ?? "").trim();
        if (raw) out.push({ type: "paragraph", content: [{ type: "text", text: raw }] });
      }
    }
  }
  return out;
}

export type AlvoWiki = { alvo: string; id: string; nome: string; tipo: string };

/** Troca `[[Nome]]` pela menção, quando `achar` reconhece o nome. Devolve os que ficaram como texto. */
function ligarWiki(n: JSONContent, achar: (nome: string) => AlvoWiki | null, sobrou: Set<string>) {
  if (!n.content) return;
  const novo: JSONContent[] = [];
  for (const c of n.content) {
    if (c.type !== "text" || !c.text?.includes("[[")) { ligarWiki(c, achar, sobrou); novo.push(c); continue; }
    let resto = c.text, m: RegExpExecArray | null;
    const re = new RegExp(WIKI.source, "g");
    let ultimo = 0;
    while ((m = re.exec(c.text))) {
      const nome = m[1].trim();
      const a = achar(nome);
      if (!a) { sobrou.add(nome); continue; }
      if (m.index > ultimo) novo.push({ ...c, text: c.text.slice(ultimo, m.index) });
      novo.push({ type: "mencao", attrs: { alvo: a.alvo, id: a.id, nome: a.nome, tipo: a.tipo } });
      ultimo = m.index + m[0].length;
    }
    resto = c.text.slice(ultimo);
    if (resto) novo.push({ ...c, text: resto });
  }
  n.content = novo;
}

export function importarMarkdown(md: string, achar?: (nome: string) => AlvoWiki | null): ResultadoImportacao {
  const conteudo = blocos(Lexer.lex(md.replace(/\r\n?/g, "\n"), { gfm: true }));
  const doc: JSONContent = { type: "doc", content: conteudo.length ? conteudo : [{ type: "paragraph" }] };
  const sobrou = new Set<string>();
  if (achar) ligarWiki(doc, achar, sobrou);
  const wiki = achar ? [...sobrou] : [...new Set([...md.matchAll(WIKI)].map((m) => m[1].trim()))];
  const imagens: string[] = [];
  percorrer(doc, (n) => { if (n.type === "imagem" && !n.attrs?.assetId) imagens.push(String(n.attrs?.origem ?? "imagem")); });
  return { doc, texto: textoDe(doc), blocos: conteudo.length, wiki, imagens };
}

function percorrer(n: JSONContent, f: (n: JSONContent) => void) {
  f(n);
  n.content?.forEach((c) => percorrer(c, f));
}

/** Texto puro do documento, para a busca (o mesmo papel do `getText` do editor). */
export function textoDe(doc: JSONContent): string {
  const linhas: string[] = [];
  const bloco = (n: JSONContent): string => (n.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : c.type === "hardBreak" ? "\n" : c.type === "mencao" ? String(c.attrs?.nome ?? "") : bloco(c))).join("");
  percorrer(doc, (n) => {
    if (["paragraph", "heading", "codeBlock", "detailsSummary"].includes(n.type ?? "")) linhas.push(bloco(n));
    if (n.type === "imagem" && n.attrs?.legenda) linhas.push(String(n.attrs.legenda));
  });
  return linhas.join("\n");
}

// ── Exportar ────────────────────────────────────────────────────────

const escapar = (s: string) => s.replace(/([\\`*_~])/g, "\\$1").replace(/^(\s*)([#>]|\d+\.|[-+](?=\s))/gm, "$1\\$2");

/** Nome atual de quem a menção cita (a exportação sai com o nome de hoje). */
let nomeDaMencao: (id: string, nome: string) => string = (_id, nome) => nome;

function exportarInline(nos: JSONContent[] | undefined): string {
  let out = "";
  for (const n of nos ?? []) {
    if (n.type === "hardBreak") { out += "  \n"; continue; }
    if (n.type === "mencao") { out += `[[${nomeDaMencao(String(n.attrs?.id ?? ""), String(n.attrs?.nome ?? ""))}]]`; continue; }
    if (n.type !== "text") { out += exportarInline(n.content); continue; }
    const marcas = n.marks ?? [];
    const temCodigo = marcas.some((m) => m.type === "code");
    let t = temCodigo ? `\`${n.text ?? ""}\`` : escapar(n.text ?? "");
    for (const m of marcas) {
      if (m.type === "bold") t = `**${t}**`;
      else if (m.type === "italic") t = `*${t}*`;
      else if (m.type === "strike") t = `~~${t}~~`;
    }
    const link = marcas.find((m) => m.type === "link");
    if (link) t = `[${t}](${String(link.attrs?.href ?? "")})`;
    out += t;
  }
  return out;
}

const recuar = (texto: string, n: number) => texto.split("\n").map((l) => (l ? " ".repeat(n) + l : l)).join("\n");

function exportarLista(n: JSONContent): string {
  let i = 0;
  return (n.content ?? []).map((item) => {
    i++;
    const marcador = n.type === "orderedList" ? `${i}. ` : n.type === "taskList" ? `- [${item.attrs?.checked ? "x" : " "}] ` : "- ";
    const largura = n.type === "orderedList" ? marcador.length : 2;
    const [primeiro, ...resto] = item.content ?? [];
    const cabeca = primeiro?.type === "paragraph" ? exportarInline(primeiro.content) : "";
    const corpo = (primeiro?.type === "paragraph" ? resto : item.content ?? []).map((c) => recuar(exportarBloco(c), largura)).join("\n");
    return marcador + cabeca + (corpo ? `\n${corpo}` : "");
  }).join("\n");
}

function exportarBloco(n: JSONContent): string {
  switch (n.type) {
    case "paragraph": return exportarInline(n.content);
    case "heading": return `${"#".repeat(Number(n.attrs?.level ?? 1))} ${exportarInline(n.content)}`;
    case "bulletList": case "orderedList": case "taskList": return exportarLista(n);
    case "blockquote": return (n.content ?? []).map(exportarBloco).join("\n\n").split("\n").map((l) => (l ? `> ${l}` : ">")).join("\n");
    case "destaque": return (n.content ?? []).map(exportarBloco).join("\n\n").split("\n").map((l, i) => `> ${i === 0 ? `${iconeDestaque(n.attrs?.icone).emoji} ` : ""}${l}`).join("\n");
    case "codeBlock": return `\`\`\`\n${(n.content ?? []).map((c) => c.text ?? "").join("")}\n\`\`\``;
    case "horizontalRule": return "---";
    case "imagem": {
      const id = n.attrs?.assetId;
      return `![${String(n.attrs?.legenda ?? "").replace(/[[\]]/g, "")}](${id ? `imagem-${id}.webp` : String(n.attrs?.origem ?? "imagem")})`;
    }
    case "details": {
      const [resumo, conteudo] = n.content ?? [];
      return [`### ${exportarInline(resumo?.content)}`, ...(conteudo?.content ?? []).map(exportarBloco)].join("\n\n");
    }
    case "table": {
      const linhas = (n.content ?? []).map((r) => (r.content ?? []).map((c) => (c.content ?? []).map((p) => exportarInline(p.content)).join(" ").replace(/\|/g, "\\|")));
      if (!linhas.length) return "";
      const cols = Math.max(...linhas.map((l) => l.length));
      const fmt = (l: string[]) => `| ${Array.from({ length: cols }, (_, i) => l[i] ?? "").join(" | ")} |`;
      return [fmt(linhas[0]), `| ${Array(cols).fill("---").join(" | ")} |`, ...linhas.slice(1).map(fmt)].join("\n");
    }
    default: return (n.content ?? []).map(exportarBloco).join("\n\n");
  }
}

export function exportarMarkdown(doc: JSONContent | null, nomeDe?: (id: string, nome: string) => string): string {
  nomeDaMencao = nomeDe ?? ((_id, nome) => nome);
  return `${(doc?.content ?? []).map(exportarBloco).filter((b) => b !== "").join("\n\n")}\n`;
}

/** Nome de arquivo seguro, sem repetir dentro do mesmo .zip. */
export function nomeDeArquivo(titulo: string, usados: Set<string>): string {
  const base = (titulo.trim() || "Sem título").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 120);
  let nome = `${base}.md`, i = 2;
  while (usados.has(nome.toLowerCase())) nome = `${base} (${i++}).md`;
  usados.add(nome.toLowerCase());
  return nome;
}
