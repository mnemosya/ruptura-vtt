/**
 * Modelo puro do Compêndio (livro sincronizado do Notion).
 * Sem React e sem rede: agrupar o índice, buscar e resolver termos.
 * Ver docs/product/PLANO_COMPENDIO_NOTION.md, Fase 2.
 */

import { ancoraDoBloco, filhosDoBloco, localizarAncora, trechosDoBloco } from "@/lib/compendio/referencias";
import { nomeDaCondicaoPorAlias, separarCustos } from "@/lib/compendio/semantica";
import { ancoraDe } from "@/lib/compendio/converter";
import type { BlocoCompendio, CapituloCompendio, CategoriaReferencia, CorrespondenciaCompendio, ReferenciaCompendio, TrechoCompendio } from "@/lib/compendio/tipos";

/** Até quantos parágrafos de abertura sobem para o herói quando a página tem capa. */
export const MAX_PARAGRAFOS_ABERTURA = 3;

/** Epígrafe (citação de abertura, com os parágrafos dentro dela) sobe para o herói até este tamanho. */
export const MAX_CARACTERES_EPIGRAFE = 2000;

/**
 * Com capa, a abertura da página vai para o herói, como no Códex de Classe:
 *   - um destaque de apresentação no começo, como texto corrido (as Vertentes);
 *   - a epígrafe (citação de abertura, inclusive os parágrafos aninhados nela);
 *   - os parágrafos seguintes, até o limite da página (3 por padrão), parando
 *     no primeiro título, verbete, lista…
 * Se a página começa com UMA tabela ou imagem (as Classes abrem com a tabela de
 * Ranking; Braxus, com o mapa), ela fica no corpo, logo depois do herói, e os
 * parágrafos que vêm depois dela sobem. Divisores no começo são pulados.
 */
export function separarAbertura(blocos: BlocoCompendio[], limiteParagrafos = MAX_PARAGRAFOS_ABERTURA): { abertura: BlocoCompendio[]; corpo: BlocoCompendio[] } {
  const abertura: BlocoCompendio[] = [];
  const pularDivisores = (k: number) => {
    while (k < blocos.length && blocos[k].tipo === "divisor") k++;
    return k;
  };
  let i = pularDivisores(0);
  let adiado: BlocoCompendio | null = null;
  if (blocos[i]?.tipo === "tabela" || blocos[i]?.tipo === "imagem") {
    adiado = blocos[i];
    i = pularDivisores(i + 1);
  }
  // Destaque de apresentação (as Vertentes abrem com "A Biótica é a vertente que…"):
  // no herói vira texto corrido, sem a caixa — como o Códex de Vertente da Forja.
  const exemplo = (bloco: BlocoCompendio) => bloco.editorial?.papel === "exemplo"
    || /^exemplos?\b/i.test(textoPlanoDosBlocos([bloco]).trim());
  const d = blocos[i];
  if (d?.tipo === "destaque" && !exemplo(d) && !/^(CANALIZAÇÃO|MANIFESTAÇÃO)(?:\s|:|$)/i.test(textoPlanoDosBlocos([d]).trim()) && textoPlanoDosBlocos([d]).length <= MAX_CARACTERES_EPIGRAFE) {
    abertura.push({ tipo: "paragrafo", texto: d.texto }, ...d.filhos);
    i = pularDivisores(i + 1);
  }
  const b = blocos[i];
  if (b?.tipo === "citacao" && !exemplo(b) && textoPlanoDosBlocos([b]).length <= MAX_CARACTERES_EPIGRAFE) {
    abertura.push(b);
    i = pularDivisores(i + 1);
  }
  let paragrafos = 0;
  while (i < blocos.length && blocos[i].tipo === "paragrafo" && paragrafos < limiteParagrafos) {
    abertura.push(blocos[i++]);
    paragrafos++;
  }
  // Sem abertura, nada muda de lugar.
  if (abertura.length === 0) return { abertura, corpo: blocos };
  return { abertura, corpo: adiado ? [adiado, ...blocos.slice(i)] : blocos.slice(i) };
}

/** Linha leve de um capítulo: o que a aba e o índice precisam, sem os blocos. */
export interface LinhaCapitulo {
  arteSumario?: string;
  pageId: string;
  numero: number | null;
  titulo: string;
  secao: string;
  ordem: number;
  verbetes: { titulo: string; ancora: string }[];
  versaoLivro?: CapituloCompendio["versaoLivro"];
  categoriaReferencia?: CategoriaReferencia;
  referencias?: ReferenciaCompendio[];
  correspondencias?: CorrespondenciaCompendio[];
  /** Última edição no Notion. */
  editadoEm?: string;
  /** Subpágina de galeria (uma Vertente, uma Classe): o capítulo onde ela está. */
  paiPageId?: string | null;
}

/** Capítulo do livro onde uma página está, subindo pelas subpáginas (página dentro de página). */
export function capituloRaiz(linhas: LinhaCapitulo[], pageId: string): string {
  const porId = new Map(linhas.map((c) => [c.pageId, c]));
  let atual = pageId;
  const vistos = new Set<string>();
  while (!vistos.has(atual)) {
    vistos.add(atual);
    const pai = porId.get(atual)?.paiPageId;
    if (!pai) return atual;
    atual = pai;
  }
  return atual;
}

/** Só os capítulos do livro (sem as subpáginas das galerias). */
export function soCapitulos(linhas: LinhaCapitulo[]): LinhaCapitulo[] {
  return linhas.filter((c) => !c.paiPageId);
}

/** Evento de janela que pede ao painel para abrir o livro num destino (`detail: DestinoLivro`). */
export const EVENTO_ABRIR_COMPENDIO = "ruptura:abrir-compendio";

/** Destino de navegação dentro do livro. */
export interface DestinoLivro {
  pageId: string;
  ancora?: string;
}

export function rotuloCapitulo(c: Pick<LinhaCapitulo, "numero" | "titulo">): string {
  return c.numero != null ? `${c.numero}. ${c.titulo}` : c.titulo;
}

/** Seções na ordem em que aparecem no livro. */
export function agruparPorSecao(linhas: LinhaCapitulo[]): { secao: string; capitulos: LinhaCapitulo[] }[] {
  const grupos: { secao: string; capitulos: LinhaCapitulo[] }[] = [];
  for (const c of soCapitulos(linhas).sort((a, b) => a.ordem - b.ordem)) {
    const g = grupos.find((x) => x.secao === c.secao);
    if (g) g.capitulos.push(c);
    else grupos.push({ secao: c.secao, capitulos: [c] });
  }
  return grupos;
}

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function textoDe(trechos: TrechoCompendio[]): string {
  return trechos.map((t) => t.texto).join("");
}

export interface TrechoBuscaLivro {
  texto: string;
  ancora?: string;
}

export function trechosBuscaDosBlocos(blocos: BlocoCompendio[]): TrechoBuscaLivro[] {
  const partes: TrechoBuscaLivro[] = [];
  const incluir = (texto: string, ancora?: string) => {
    if (texto) partes.push({ texto, ancora });
  };
  const andar = (lista: BlocoCompendio[], ancoraPai?: string) => {
    for (const b of lista) {
      const ancora = ancoraDoBloco(b) ?? ancoraPai;
      switch (b.tipo) {
        case "titulo":
        case "paragrafo":
        case "citacao":
        case "destaque":
          incluir(textoDe(b.texto), ancora);
          break;
        case "verbete":
          incluir(textoDe(b.titulo), ancora);
          break;
        case "lista":
          for (const i of b.itens) {
            const ancoraItem = i.origem ?? ancora;
            incluir(textoDe(i.texto), ancoraItem);
            andar(i.filhos, ancoraItem);
          }
          continue;
        case "tabela":
          b.linhas.forEach((linha, i) => incluir(linha.map(textoDe).join(" · "), b.origensLinhas?.[i] ?? ancora));
          break;
        case "imagem":
          incluir(textoDe(b.legenda), ancora);
          break;
      }
      andar(filhosDoBloco(b), ancora);
    }
  };
  andar(blocos);
  return partes;
}

export function textoPlanoDosBlocos(blocos: BlocoCompendio[]): string {
  return trechosBuscaDosBlocos(blocos).map(({ texto }) => texto).join("\n");
}

export type ResultadoBusca =
  | { tipo: "capitulo"; capitulo: LinhaCapitulo }
  | { tipo: "verbete"; capitulo: LinhaCapitulo; titulo: string; ancora: string; contexto?: string }
  | { tipo: "texto"; capitulo: LinhaCapitulo; trecho: string; ancora?: string };

const MAX_TEXTO_POR_CAPITULO = 3;
const MAX_RESULTADOS_TEXTO = 30;

/**
 * Busca no livro: títulos de capítulo, verbetes e, se o texto corrido já
 * foi carregado, o conteúdo. Ordem: capítulos, verbetes, trechos.
 */
export function buscarNoLivro(linhas: LinhaCapitulo[], consulta: string, textos?: Map<string, TrechoBuscaLivro[]>): ResultadoBusca[] {
  const q = normalizar(consulta);
  if (q.length < 2) return [];
  const ordenadas = [...linhas].sort((a, b) => a.ordem - b.ordem);
  const capitulos: ResultadoBusca[] = ordenadas
    .filter((c) => normalizar(rotuloCapitulo(c)).includes(q))
    .map((capitulo) => ({ tipo: "capitulo", capitulo }));
  const destinosExatos = candidatosDeReferencia(consulta, indiceDeReferencias(linhas));
  const verbetes: ResultadoBusca[] = ordenadas.flatMap((capitulo) => {
    const referencias = capitulo.referencias?.filter((ref) => ref.categoria) ?? capitulo.verbetes;
    const titulos = new Map(capitulo.referencias?.map((ref) => [ref.ancora, ref.titulo]));
    return referencias.filter((ref) => normalizar(ref.titulo).includes(q)
      || destinosExatos.some((alvo) => alvo.pageId === capitulo.pageId && alvo.ancora === ref.ancora))
      .map((ref) => {
        const caminho = capitulo.referencias?.find((r) => r.ancora === ref.ancora)?.caminho;
        const contexto = caminho?.map((id) => titulos.get(id)).filter(Boolean).join(" › ");
        return { tipo: "verbete" as const, capitulo, titulo: ref.titulo, ancora: ref.ancora, contexto };
      });
  });
  const trechos: ResultadoBusca[] = [];
  if (textos) {
    for (const capitulo of ordenadas) {
      const partes = textos.get(capitulo.pageId);
      if (!partes) continue;
      let achados = 0;
      for (const { texto, ancora } of partes) {
        if (achados >= MAX_TEXTO_POR_CAPITULO || trechos.length >= MAX_RESULTADOS_TEXTO) break;
        for (const linha of texto.split("\n")) {
          if (achados >= MAX_TEXTO_POR_CAPITULO || trechos.length >= MAX_RESULTADOS_TEXTO) break;
          const pos = normalizar(linha).indexOf(q);
          if (pos < 0) continue;
          trechos.push({ tipo: "texto", capitulo, trecho: recortar(linha, pos, q.length), ancora });
          achados++;
        }
      }
    }
  }
  return [...capitulos, ...verbetes, ...trechos];
}

/** Trecho de até ~140 caracteres em volta do achado. `normalizar` preserva o tamanho em texto comum. */
function recortar(linha: string, pos: number, tam: number): string {
  const ini = Math.max(0, pos - 60);
  const fim = Math.min(linha.length, pos + tam + 80);
  return `${ini > 0 ? "…" : ""}${linha.slice(ini, fim).trim()}${fim < linha.length ? "…" : ""}`;
}

/**
 * Índice de termos: o nome de cada verbete aponta para ele. É o que faz a
 * etiqueta `Lento` virar link para o verbete LENTO do capítulo 22.
 * Termos repetidos em mais de um capítulo ficam com o primeiro do livro.
 */
export function indiceDeTermos(linhas: LinhaCapitulo[]): Map<string, DestinoLivro> {
  const mapa = new Map<string, DestinoLivro>();
  for (const c of [...linhas].sort((a, b) => a.ordem - b.ordem)) {
    // Subpágina (BIÓTICA, VANGUARDA): o próprio nome também é termo.
    if (c.paiPageId) {
      const chave = normalizar(c.titulo);
      if (!mapa.has(chave)) mapa.set(chave, { pageId: c.pageId });
    }
    for (const v of c.verbetes) {
      const chave = normalizar(v.titulo);
      const destino = { pageId: c.pageId, ancora: v.ancora };
      if (!mapa.has(chave)) mapa.set(chave, destino);
      // No livro, ações são intituladas "ESCAPAR 2 PA" ou "RESISTIR 1 REAÇÃO";
      // no texto corrido e no catálogo, o termo é apenas o nome da ação.
      const semCusto = chave.replace(/\s+(?:(?:\d+(?:\s*[/–-]\s*\d+)?\s*)?(?:pa|reacao|reacoes)|livre)$/, "");
      if (semCusto !== chave && !mapa.has(semCusto)) mapa.set(semCusto, destino);
    }
  }
  return mapa;
}

/**
 * Resolve uma etiqueta de termo: "Lento", "Envenenado 1" ou "Sangrando"
 * apontam para o verbete; custos como "1 PA" ficam só etiqueta.
 */
export function resolverTermo(termo: string, indice: Map<string, DestinoLivro>): DestinoLivro | null {
  const chave = normalizar(termo);
  return indice.get(chave) ?? indice.get(chave.replace(/\s+\d+$/, "")) ?? null;
}

interface CandidatoReferencia extends DestinoLivro {
  categoria?: CategoriaReferencia;
  caminho: string[];
  pericia?: boolean;
  atributo?: boolean;
}

export type IndiceReferencias = Map<string, CandidatoReferencia[]>;

const guiaDeCriacao = "4310a136355281f08064d19b08bde0e5";
const escalpos = "4310a1363552816faac2f2eb9a6b364a";
const utilidades = "4310a1363552816aad56fc0bb61a4bf2";

const linksDoGuiaDeCriacao = new Map([
  ["cabelo polimorfico", escalpos],
  ["chifre quimerico", escalpos],
  ["olho polimorfico", escalpos],
  ["orelha quimerica", escalpos],
  ["pele polimorfica", escalpos],
  ["escalpos de moda", escalpos],
  ["mochila mk-i", utilidades],
]);

export function referenciaDoGuiaDeCriacao(texto: string, indice: IndiceReferencias, pageId?: string) {
  if (pageId !== guiaDeCriacao) return;
  const chave = normalizar(texto);
  const capitulo = linksDoGuiaDeCriacao.get(chave);
  if (!capitulo) return;
  const destinos = (indice.get(chave) ?? []).filter(destino => destino.pageId === capitulo);
  if (destinos.length === 1) return destinos[0];
}

const capituloDeAtributos = "4310a136355281f4a848d5e7e4b309d2";
const aplicacoesDasPericias = "4340a136355281758532e874a055e8cc";
const atributos = new Set(["corpo", "mente", "animo"]);
const regrasDeConsulta = new Map<string, Record<string, string[]>>([
  ["4310a13635528190b074d03af41b9825", {
    "pontos de vida (pv)": ["PV", "Pontos de Vida"],
    "pontos de estresse (pe)": ["PE", "Pontos de Estresse"],
    mana: [],
    "colapso fisico e mental": ["Colapso"],
  }],
  ["4310a136355281fcb479dc4d6f54bf7b", { "pontos de acao": ["PA"] }],
  ["4310a13635528190b558c1bc15b19eb7", { sobrecarga: [], ruptura: [] }],
  ["4310a13635528164b0f9ce9c773f6746", { "margem de impacto": [] }],
  ["4310a1363552811d8697f79d73c3a89e", { "dado de sobrecarga": [] }],
  ["4310a13635528151b7b0ec84b7d59a5e", { precisao: [] }],
]);

export function indiceDeReferencias(linhas: LinhaCapitulo[]): IndiceReferencias {
  const indice: IndiceReferencias = new Map();
  function adicionar(nome: string, alvo: CandidatoReferencia) {
    const chave = normalizar(nome);
    if (!chave) return;
    const candidatos = indice.get(chave) ?? [];
    if (!candidatos.some((c) => c.pageId === alvo.pageId && c.ancora === alvo.ancora)) {
      indice.set(chave, [...candidatos, alvo]);
    }
  }

  for (const pagina of linhas) {
    const pageId = pagina.pageId;
    if (pagina.categoriaReferencia || (pagina.paiPageId && pagina.versaoLivro !== "1.5")) {
      adicionar(pagina.titulo, { pageId, categoria: pagina.categoriaReferencia, caminho: [] });
    }
    if (pagina.referencias) {
      for (const item of pagina.referencias) {
        const alvo = { pageId, ancora: item.ancora, categoria: item.categoria, caminho: item.caminho };
        const chave = normalizar(item.nome);
        const pericia = pageId === capituloDeAtributos && item.caminho.includes(aplicacoesDasPericias)
          ? item.nome.match(/^(.+?)\s+\([CMA](?:,\s*[CMA])*\)$/i)?.[1]
          : undefined;
        const aliases = regrasDeConsulta.get(pageId)?.[chave];
        if (pericia) {
          adicionar(pericia, { ...alvo, pericia: true });
          adicionar(item.nome, { ...alvo, pericia: true });
        } else if (pageId === capituloDeAtributos && atributos.has(chave) && item.papel === "subsecao") {
          adicionar(item.nome, { ...alvo, atributo: true });
        } else if (Array.isArray(aliases)) {
          for (const nome of [item.nome, ...aliases]) adicionar(nome, alvo);
        } else if (item.categoria) {
          for (const nome of [item.nome, item.titulo, ...item.aliases ?? []]) adicionar(nome, alvo);
        } else if (linksDoGuiaDeCriacao.get(normalizar(item.nome)) === pageId) {
          adicionar(item.nome, alvo);
        }
      }
    } else {
      for (const item of pagina.verbetes) {
        const categoria = normalizar(pagina.titulo) === "condicoes" ? "condicao"
          : /(^| )combate$/.test(normalizar(pagina.titulo)) ? "acao" : undefined;
        const alvo: CandidatoReferencia = { pageId, ancora: item.ancora, categoria, caminho: [] };
        adicionar(item.titulo, alvo);
        adicionar(separarCustos(item.titulo).nome, alvo);
      }
    }
  }
  return indice;
}

export function candidatosDeReferencia(
  termo: string, indice: IndiceReferencias,
  contexto: { pageId?: string; caminho?: string[]; categoria?: CategoriaReferencia; pericia?: boolean } = {},
): CandidatoReferencia[] {
  const chave = normalizar(termo);
  let candidatos = (indice.get(chave) ?? []).filter(candidato =>
    candidato.categoria || !candidato.ancora || linksDoGuiaDeCriacao.get(chave) !== candidato.pageId);
  if (!candidatos.length && (!contexto.categoria || contexto.categoria === "condicao")) {
    const alias = nomeDaCondicaoPorAlias(chave);
    if (alias) candidatos = (indice.get(alias) ?? []).filter((c) => c.categoria === "condicao");
  }
  if (contexto.pericia) candidatos = candidatos.filter(candidato => candidato.pericia);
  if (!candidatos.length && !contexto.categoria) {
    const base = chave.replace(/\s+[0-5]$/, "");
    if (base !== chave) {
      const encontrados = indice.get(base) ?? [];
      if (contexto.pericia) candidatos = encontrados.filter(candidato => candidato.pericia);
      else if (encontrados.length === 1 && (encontrados[0].pericia || encontrados[0].atributo)) candidatos = encontrados;
    }
  }
  if (contexto.categoria) {
    const daCategoria = candidatos.filter((c) => c.categoria === contexto.categoria);
    candidatos = daCategoria.length ? daCategoria : candidatos.filter((c) => !c.categoria);
  }
  const locais = candidatos.filter((c) => c.pageId === contexto.pageId);
  if (!locais.length) return candidatos;
  const caminho = contexto.caminho ?? [];
  const comAfinidade = locais.map((c) => {
    let comum = 0;
    while (comum < c.caminho.length && c.caminho[comum] === caminho[comum]) comum++;
    return { c, comum };
  });
  const melhor = Math.max(...comAfinidade.map((item) => item.comum));
  return comAfinidade.filter((item) => item.comum === melhor).map(({ c }) => c);
}

export function resolverReferencia(...args: Parameters<typeof candidatosDeReferencia>): DestinoLivro | null {
  const candidatos = candidatosDeReferencia(...args);
  return candidatos.length === 1 ? { pageId: candidatos[0].pageId, ancora: candidatos[0].ancora } : null;
}

export function caminhoParaAncora(blocos: BlocoCompendio[], ancora: string): string[] | null {
  return localizarAncora(blocos, ancora)?.abertos ?? null;
}

export function conteudoDoTrecho(pagina: CapituloCompendio, ancora: string | null) {
  const blocos = [...pagina.abertura ?? [], ...pagina.blocos];
  if (!ancora) return { ancora: null, nome: pagina.titulo, texto: textoPlanoDosBlocos(blocos).trim() };
  const alvo = localizarAncora(blocos, ancora);
  if (!alvo) return null;
  const { bloco } = alvo;
  const indexado = pagina.referencias?.find((ref) => ref.ancora === alvo.ancora);
  if (bloco.editorial ? !(indexado ? indexado.categoria : bloco.editorial.categoria) : bloco.tipo !== "verbete") return null;
  const nome = textoDe(trechosDoBloco(alvo.bloco)).trim();
  const filhos = filhosDoBloco(alvo.bloco);
  return { ancora: alvo.ancora, nome, texto: textoPlanoDosBlocos(filhos).trim() };
}

/** Âncora usada nos títulos do capítulo (mesma regra do conversor). */
export { ancoraDe };

/** Capítulo anterior e seguinte na ordem do livro. */
export function vizinhos(linhas: LinhaCapitulo[], pageId: string): { anterior: LinhaCapitulo | null; proximo: LinhaCapitulo | null } {
  const ordenadas = soCapitulos(linhas).sort((a, b) => a.ordem - b.ordem);
  // Numa subpágina, os vizinhos são os do capítulo onde ela está.
  const alvo = capituloRaiz(linhas, pageId);
  const i = ordenadas.findIndex((c) => c.pageId === alvo);
  return { anterior: i > 0 ? ordenadas[i - 1] : null, proximo: i >= 0 && i < ordenadas.length - 1 ? ordenadas[i + 1] : null };
}

/** Entrada do índice dentro de um capítulo: um subcapítulo, com suas subpáginas. */
export interface EntradaIndiceCapitulo {
  ancora: string | null;
  texto: string;
  recolhivel?: boolean;
  profundidade?: number;
  subpaginas: { pageId: string; titulo: string }[];
}

/**
 * Índice de um capítulo: títulos (até o nível 3) e verbetes recolhíveis são
 * subcapítulos. Os títulos dentro de um verbete pertencem ao conteúdo dele,
 * não viram entradas do índice. Cards de galeria e páginas filhas continuam
 * associados ao subcapítulo onde aparecem. Subpáginas antes do primeiro
 * subcapítulo ficam numa entrada sem âncora.
 */
export function indiceDoCapitulo(blocos: BlocoCompendio[], semantico = false): EntradaIndiceCapitulo[] {
  if (semantico) {
    const entradas: EntradaIndiceCapitulo[] = [];
    const paginasVistas = new Set<string>();
    function percorrer(lista: BlocoCompendio[], profundidade: number, pai?: EntradaIndiceCapitulo) {
      for (const b of lista) {
        if ((b.tipo === "titulo" || b.tipo === "verbete") && b.editorial) {
          const entrada = {
            ancora: b.ancora, texto: textoDe(trechosDoBloco(b)), recolhivel: b.editorial.recolhivel, profundidade, subpaginas: [],
          };
          entradas.push(entrada);
          percorrer(filhosDoBloco(b), profundidade + 1, entrada);
        } else if (b.tipo === "galeria" || b.tipo === "link_pagina") {
          const novas = b.tipo === "galeria" ? b.itens : [{ pageId: b.paginaNotionId, titulo: b.titulo ?? "" }];
          const subpaginas = novas.flatMap(({ pageId, titulo }) => {
            if (paginasVistas.has(pageId)) return [];
            paginasVistas.add(pageId);
            return [{ pageId, titulo }];
          });
          if (pai) pai.subpaginas.push(...subpaginas);
          else if (subpaginas.length) entradas.push({ ancora: null, texto: "", subpaginas });
        } else if (b.tipo === "lista") {
          for (const item of b.itens) percorrer(item.filhos, profundidade, pai);
        } else {
          percorrer(filhosDoBloco(b), profundidade, pai);
        }
      }
    }
    percorrer(blocos, 0);
    return entradas;
  }
  const entradas: EntradaIndiceCapitulo[] = [];
  const atual = () => {
    if (!entradas.length) entradas.push({ ancora: null, texto: "", subpaginas: [] });
    return entradas[entradas.length - 1];
  };
  const subpaginasDe = (lista: BlocoCompendio[], entrada: EntradaIndiceCapitulo) => {
    for (const b of lista) {
      if (b.tipo === "galeria") entrada.subpaginas.push(...b.itens.map((c) => ({ pageId: c.pageId, titulo: c.titulo })));
      else if (b.tipo === "link_pagina") entrada.subpaginas.push({ pageId: b.paginaNotionId, titulo: b.titulo ?? "" });
      else if ("filhos" in b && b.filhos) subpaginasDe(b.filhos, entrada);
    }
  };
  const andar = (lista: BlocoCompendio[]) => {
    for (const b of lista) {
      if (b.tipo === "titulo" && b.nivel <= 3) entradas.push({ ancora: b.ancora, texto: textoDe(b.texto), subpaginas: [] });
      else if (b.tipo === "verbete") {
        const entrada = { ancora: b.ancora, texto: textoDe(b.titulo), recolhivel: true, subpaginas: [] };
        entradas.push(entrada);
        subpaginasDe(b.filhos, entrada);
      }
      else if (b.tipo === "galeria") atual().subpaginas.push(...b.itens.map((c) => ({ pageId: c.pageId, titulo: c.titulo })));
      else if (b.tipo === "link_pagina") atual().subpaginas.push({ pageId: b.paginaNotionId, titulo: b.titulo ?? "" });
      else if ("filhos" in b && b.filhos) andar(b.filhos);
    }
  };
  andar(blocos);
  return entradas;
}

const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "os", "as", "em", "no", "na", "à", "ao", "seu", "sua", "ou"]);
/** "CRIANDO SEU REFRATÁRIO" → "Criando seu Refratário" (o livro guarda os títulos em caixa alta). */
export function tituloCapitulo(t: string) {
  return t.toLocaleLowerCase("pt-BR").split(/\s+/).map((p, i) => (i && MINUSCULAS.has(p) ? p : p.charAt(0).toLocaleUpperCase("pt-BR") + p.slice(1))).join(" ");
}
