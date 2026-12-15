/**
 * Converte blocos da API oficial do Notion para o formato do Compêndio.
 *
 * Função pura: recebe os blocos já com os filhos carregados (campo
 * `filhos`, preenchido pelo leitor em `notion.ts`) e não faz rede.
 * Ver docs/product/PLANO_COMPENDIO_NOTION.md §4.
 */

import type { BlocoCompendio, DestinoCompendio, TrechoCompendio } from "./tipos";
import { classificarBloco, ehRank, type FamiliaEditorial } from "./semantica";

/** Bloco como vem da API do Notion, mais os filhos já carregados. */
/** Linha de um banco de dados do Notion (página), como o leitor entrega. */
export interface LinhaBancoNotion {
  id: string;
  titulo: string;
  /** Propriedades de texto, por nome. */
  textos: Record<string, string>;
  /** Propriedades de seleção, por nome. */
  selecoes: Record<string, string>;
  icone: string | null;
  editadoEm: string;
}

export interface BlocoNotion {
  id: string;
  type: string;
  has_children?: boolean;
  filhos?: BlocoNotion[];
  /** Só em `child_database`: as linhas do banco, já carregadas. */
  linhas?: LinhaBancoNotion[];
  /** Data source efetivamente consultado pelo leitor v1.5. */
  fonteLinhas?: string;
  [chave: string]: unknown;
}

interface RichTextNotion {
  type: "text" | "mention" | "equation";
  plain_text: string;
  href?: string | null;
  annotations?: { bold?: boolean; italic?: boolean; code?: boolean };
  mention?: { type: string; page?: { id: string } };
}

export interface ResultadoConversao {
  blocos: BlocoCompendio[];
  verbetes: { titulo: string; ancora: string }[];
  /** Tipos do Notion sem equivalente, para o relatório da sincronização. */
  naoSuportados: string[];
  /** Páginas filhas postas direto no texto (ex.: a Lista de Mercadorias): viram subpáginas do livro. */
  paginasFilhas: { pageId: string; titulo: string }[];
}

export function semHifens(id: string): string {
  return id.replace(/-/g, "");
}

export function* blocosEmOrdem(blocos: BlocoCompendio[]): Generator<BlocoCompendio> {
  for (const bloco of blocos) {
    yield bloco;
    if ("filhos" in bloco && bloco.filhos) yield* blocosEmOrdem(bloco.filhos);
    if ((bloco.tipo === "titulo" || bloco.tipo === "paragrafo") && bloco.corpo) yield* blocosEmOrdem(bloco.corpo);
    if (bloco.tipo === "lista") for (const item of bloco.itens) yield* blocosEmOrdem(item.filhos);
  }
}

/** Âncora estável a partir do texto: "SANGRANDO" → "sangrando". */
export function ancoraDe(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Preserva o destino do link, inclusive fragmentos que não são IDs de bloco. */
export function destinoDoLinkNotion(href: string): DestinoCompendio | null {
  let url: URL;
  try {
    url = new URL(href, "https://app.notion.com");
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol) || !/(?:^|\.)notion\.(?:so|com|site)$/i.test(url.hostname)) return null;
  const id = url.pathname.match(/([0-9a-f]{8}(?:-?[0-9a-f]{4}){3}-?[0-9a-f]{12})\/?$/i)?.[1];
  if (!id) return null;
  const fragmento = url.hash.slice(1);
  return { pageId: semHifens(id).toLowerCase(), ...(fragmento ? { ancora: fragmento } : {}) };
}

export function converterTexto(rich: RichTextNotion[] | undefined): TrechoCompendio[] {
  const saida: TrechoCompendio[] = [];
  for (const r of rich ?? []) {
    if (!r.plain_text) continue;
    const t: TrechoCompendio = { texto: r.plain_text };
    if (r.annotations?.bold) t.negrito = true;
    if (r.annotations?.italic) t.italico = true;
    if (r.annotations?.code) t.termo = true;
    if (r.type === "mention" && r.mention?.type === "page" && r.mention.page) {
      t.paginaNotionId = semHifens(r.mention.page.id).toLowerCase();
      const link = r.href ? destinoDoLinkNotion(r.href) : null;
      if (link?.pageId === t.paginaNotionId && link.ancora) t.fragmento = link.ancora;
    } else if (r.href) {
      const destino = destinoDoLinkNotion(r.href);
      if (destino) {
        t.paginaNotionId = destino.pageId;
        if (destino.ancora) t.fragmento = destino.ancora;
      } else if (!/^(?:javascript|data|vbscript):/i.test(r.href.trim())) t.url = r.href;
    }
    // Trechos vizinhos com as mesmas marcas viram um só (o Notion quebra muito).
    const ant = saida[saida.length - 1];
    if (ant && !ant.paginaNotionId && !t.paginaNotionId && !ant.url && !t.url
      && !!ant.negrito === !!t.negrito && !!ant.italico === !!t.italico && !!ant.termo === !!t.termo) {
      ant.texto += t.texto;
    } else saida.push(t);
  }
  return saida;
}

function textoPlano(trechos: TrechoCompendio[]): string {
  return trechos.map((t) => t.texto).join("").trim();
}

/** Callout de navegação "Anterior / Próximo" do fim de cada capítulo: a janela tem a sua própria. */
function ehNavegacao(bloco: BlocoNotion): boolean {
  if (bloco.type !== "callout") return false;
  const texto = textoPlano(converterTexto((bloco.callout as { rich_text?: RichTextNotion[] }).rich_text));
  return /^(anterior|próximo|proximo)\s*:/i.test(texto);
}

export function converterBlocos(blocos: BlocoNotion[], familia?: FamiliaEditorial): ResultadoConversao {
  const verbetes: ResultadoConversao["verbetes"] = [];
  const naoSuportados: string[] = [];
  const paginasFilhas: ResultadoConversao["paginasFilhas"] = [];
  const usadas = new Map<string, number>();
  const ancoraUnica = (texto: string) => {
    const base = ancoraDe(texto) || "secao";
    const n = (usadas.get(base) ?? 0) + 1;
    usadas.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };

  function converter(lista: BlocoNotion[], contexto = { rank: false, rotulos: false, exemplo: false, ficha: false }): BlocoCompendio[] {
    const saida: BlocoCompendio[] = [];
    for (const b of lista) {
      const dados = (b[b.type] ?? {}) as Record<string, unknown>;
      const rich = dados.rich_text as RichTextNotion[] | undefined;
      const origem = familia ? semHifens(b.id).toLowerCase() : undefined;
      const comOrigem = origem ? { origem } : {};
      const filhos = () => converter(b.filhos ?? [], contexto);
      const alvo = (titulo: string) => origem || ancoraUnica(titulo);
      switch (b.type) {
        case "paragraph": {
          const texto = converterTexto(rich);
          if (familia) {
            saida.push({ tipo: "paragrafo", texto, ...comOrigem, ...(b.filhos?.length ? { corpo: filhos() } : {}) });
          } else {
            if (texto.length) saida.push({ tipo: "paragrafo", texto });
            if (b.filhos?.length) saida.push(...filhos());
          }
          break;
        }
        case "heading_1":
        case "heading_2":
        case "heading_3":
        case "heading_4": {
          const texto = converterTexto(rich);
          const nivel = Number(b.type.slice(-1)) as 1 | 2 | 3 | 4;
          const titulo = textoPlano(texto);
          const editorial = familia ? classificarBloco(titulo, familia, { recolhivel: !!dados.is_toggleable, nivel, contextoRank: contexto.rank, emExemplo: contexto.exemplo }) : undefined;
          const ancora = alvo(titulo);
          const filhosDoTitulo = () => converter(b.filhos ?? [], {
            rank: contexto.rank || ehRank(titulo),
            rotulos: contexto.rotulos || (familia === "classe" && nivel === 4 && ehRank(titulo)),
            exemplo: contexto.exemplo || editorial?.papel === "exemplo",
            ficha: contexto.ficha,
          });
          if (dados.is_toggleable) {
            if (!editorial || editorial.categoria) verbetes.push({ titulo, ancora });
            saida.push({ tipo: "verbete", titulo: texto, ancora, filhos: filhosDoTitulo(), ...comOrigem, ...(editorial && { editorial }) });
          } else {
            saida.push({ tipo: "titulo", nivel, texto, ancora, ...comOrigem,
              ...(editorial && { editorial, corpo: filhosDoTitulo() }) });
          }
          break;
        }
        case "toggle": {
          const titulo = converterTexto(rich);
          const nome = textoPlano(titulo);
          const ancora = alvo(nome);
          const temCampos = b.filhos?.some((f) => {
            const dadosFilho = f[f.type] as { rich_text?: RichTextNotion[] } | undefined;
            return /^(?:nível|tipo|alcance|duração|gatilho|efeito|requisito|pré-requisito):/i.test(textoPlano(converterTexto(dadosFilho?.rich_text)));
          });
          const editorial = familia ? classificarBloco(nome, familia, { recolhivel: true, contextoRank: contexto.rank, temCampos, emExemplo: contexto.exemplo || contexto.ficha }) : undefined;
          if (!editorial || editorial.categoria) verbetes.push({ titulo: nome, ancora });
          saida.push({ tipo: "verbete", titulo, ancora, ...comOrigem, ...(editorial && { editorial }),
            filhos: converter(b.filhos ?? [], { ...contexto, exemplo: contexto.exemplo || editorial?.papel === "exemplo", ficha: contexto.ficha || editorial?.papel === "ficha" }) });
          break;
        }
        case "bulleted_list_item":
        case "numbered_list_item": {
          const ordenada = b.type === "numbered_list_item";
          const item = { texto: converterTexto(rich), filhos: filhos(), ...comOrigem };
          const ant = saida[saida.length - 1];
          if (ant?.tipo === "lista" && ant.ordenada === ordenada) ant.itens.push(item);
          else saida.push({ tipo: "lista", ordenada, itens: [item] });
          break;
        }
        case "code": {
          if (!familia) {
            naoSuportados.push(b.type);
            saida.push({ tipo: "nao_suportado", tipoNotion: b.type });
            break;
          }
          const diagrama = converterTexto(rich);
          const legenda = converterTexto(dados.caption as RichTextNotion[] | undefined);
          saida.push({ ...comOrigem, tipo: "paragrafo", texto: diagrama, preservarColunas: true });
          if (legenda.length) saida.push({ tipo: "paragrafo", texto: legenda });
          break;
        }
        case "quote":
          saida.push({ ...comOrigem, tipo: "citacao", texto: converterTexto(rich), filhos: filhos() });
          break;
        case "callout": {
          if (!familia && ehNavegacao(b)) break;
          const icone = (dados.icon as { emoji?: string } | null)?.emoji ?? null;
          saida.push({ ...comOrigem, tipo: "destaque", icone, texto: converterTexto(rich), filhos: filhos() });
          break;
        }
        case "table": {
          const linhasNotion = (b.filhos ?? []).filter((l) => l.type === "table_row");
          const linhas = linhasNotion.map((l) => ((l.table_row as { cells?: RichTextNotion[][] }).cells ?? []).map(converterTexto));
          saida.push({
            ...comOrigem,
            tipo: "tabela",
            cabecalhoLinha: !!dados.has_column_header,
            cabecalhoColuna: !!dados.has_row_header,
            ...(familia ? { origensLinhas: linhasNotion.map((l) => semHifens(l.id).toLowerCase()) } : {}),
            linhas,
          });
          break;
        }
        case "image": {
          const arquivo = dados as { type?: string; file?: { url: string }; external?: { url: string }; caption?: RichTextNotion[] };
          const url = arquivo.type === "external" ? arquivo.external?.url : arquivo.file?.url;
          if (url) saida.push({ ...comOrigem, tipo: "imagem", url, legenda: converterTexto(arquivo.caption) });
          break;
        }
        case "link_to_page": {
          const alvo = dados as { type?: string; page_id?: string };
          if (alvo.type === "page_id" && alvo.page_id) saida.push({ ...comOrigem, tipo: "link_pagina", paginaNotionId: semHifens(alvo.page_id) });
          break;
        }
        case "divider":
          saida.push({ ...comOrigem, tipo: "divisor" });
          break;
        // Contêineres sem significado visual próprio: o conteúdo segue no fluxo.
        case "column_list":
        case "column":
        case "synced_block":
          saida.push(...filhos());
          break;
        case "child_database": {
          const linhas = b.linhas ?? [];
          if (!linhas.length) break;
          saida.push({
            ...comOrigem,
            tipo: "galeria",
            titulo: (dados as { title?: string }).title ?? "",
            itens: linhas.map((l) => ({
              pageId: semHifens(l.id),
              titulo: l.titulo,
              // "Descrição" quando existe; senão o primeiro texto preenchido (ex.: "Papel" nas Classes).
              ...descricaoERotulo(l.textos),
              etiquetas: Object.values(l.selecoes).filter(Boolean),
              imagem: null,
              icone: l.icone,
            })),
          });
          break;
        }
        case "child_page": {
          const titulo = ((dados as { title?: string }).title ?? "").trim();
          const pageId = semHifens(b.id);
          paginasFilhas.push({ pageId, titulo });
          saida.push({ ...comOrigem, tipo: "link_pagina", paginaNotionId: pageId, titulo });
          break;
        }
        // Índices não fazem parte do texto do capítulo.
        case "table_of_contents":
        case "breadcrumb":
          break;
        case "embed": {
          const incorporacao = dados as { url?: string; caption?: RichTextNotion[] };
          if (!incorporacao.url?.trim() && !incorporacao.caption?.length && !b.filhos?.length) break;
          naoSuportados.push(b.type);
          saida.push({ ...comOrigem, tipo: "nao_suportado", tipoNotion: b.type });
          break;
        }
        default:
          naoSuportados.push(b.type);
          saida.push({ ...comOrigem, tipo: "nao_suportado", tipoNotion: b.type });
      }
    }
    return familia ? agruparAbertos(saida, contexto) : saida;
  }

  // Headings abertos do Notion delimitam seções de irmãos no mesmo contêiner.
  function agruparAbertos(lista: BlocoCompendio[], contexto: { rank: boolean; rotulos: boolean; exemplo: boolean }): BlocoCompendio[] {
    const saida: BlocoCompendio[] = [];
    const pilha: Extract<BlocoCompendio, { tipo: "titulo" }>[] = [];
    let rotulo: Extract<BlocoCompendio, { tipo: "paragrafo" }> | undefined;
    for (const bloco of lista) {
      const nivel = bloco.editorial?.nivel;
      if (nivel) {
        rotulo = undefined;
        while (pilha.length && pilha.at(-1)!.nivel >= nivel) pilha.pop();
      }
      const pai = pilha.at(-1);
      const rank = contexto.rank || pilha.some((titulo) => ehRank(textoPlano(titulo.texto)));
      const rankH4 = contexto.rotulos || pilha.some((titulo) => titulo.nivel === 4 && ehRank(textoPlano(titulo.texto)));
      const emExemplo = contexto.exemplo || pilha.some((titulo) => titulo.editorial?.papel === "exemplo");
      if (emExemplo && bloco.tipo === "verbete" && bloco.editorial?.categoria) {
        bloco.editorial = { ...bloco.editorial, papel: "subsecao", categoria: undefined };
      }
      if (bloco.tipo === "titulo" && bloco.editorial) {
        bloco.editorial = classificarBloco(textoPlano(bloco.texto), familia!, { recolhivel: false, nivel: bloco.nivel, contextoRank: rank, emExemplo });
      }
      const ehRotulo = familia === "classe" && rankH4 && !emExemplo && bloco.tipo === "paragrafo"
        && bloco.texto.every((t) => t.negrito || !t.texto.trim())
        && /^[\p{Lu}\d][^.!?:]{1,79}$/u.test(textoPlano(bloco.texto))
        && textoPlano(bloco.texto) === textoPlano(bloco.texto).toLocaleUpperCase("pt-BR");
      if (ehRotulo && bloco.tipo === "paragrafo") {
        rotulo = bloco;
        bloco.editorial = classificarBloco(textoPlano(bloco.texto), "classe", { recolhivel: false, rotuloLocal: true });
        bloco.corpo ??= [];
        (pai?.corpo ?? saida).push(bloco);
      } else {
        (rotulo?.corpo ?? pai?.corpo ?? saida).push(bloco);
      }
      if (bloco.tipo === "titulo") pilha.push(bloco);
    }
    return saida;
  }

  return { blocos: converter(blocos), verbetes, naoSuportados, paginasFilhas };
}

/**
 * Descrição do card: "Descrição", ou o primeiro texto preenchido (o "Papel" das Classes).
 * Rótulo: o primeiro OUTRO texto preenchido (a "Casa-Vertente" das Vertentes).
 */
function descricaoERotulo(textos: Record<string, string>): { descricao: string; rotulo: string | null } {
  const preenchidos = Object.entries(textos).filter(([, t]) => t.trim());
  const chaveDescricao = textos["Descrição"]?.trim() ? "Descrição" : preenchidos[0]?.[0];
  const descricao = chaveDescricao ? textos[chaveDescricao] : "";
  const rotulo = preenchidos.find(([k]) => k !== chaveDescricao)?.[1] ?? null;
  return { descricao, rotulo };
}

/** "22. CONDIÇÕES" → { numero: 22, titulo: "CONDIÇÕES" }. */
export function separarNumero(tituloPagina: string): { numero: number | null; titulo: string } {
  const m = tituloPagina.trim().match(/^(\d+)\.\s*(.+)$/);
  return m ? { numero: Number(m[1]), titulo: m[2].trim() } : { numero: null, titulo: tituloPagina.trim() };
}
