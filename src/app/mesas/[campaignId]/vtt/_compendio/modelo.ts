/**
 * Modelo puro do Compêndio (livro sincronizado do Notion).
 * Sem React e sem rede: agrupar o índice, buscar e resolver termos.
 * Ver docs/prd/PLANO_COMPENDIO_NOTION.md, Fase 2.
 */

import { ancoraDe } from "../../../../../lib/compendio/converter";
import type { BlocoCompendio, CapituloCompendio, TrechoCompendio } from "../../../../../lib/compendio/tipos";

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
  const d = blocos[i];
  if (d?.tipo === "destaque" && textoPlanoDosBlocos([d]).length <= MAX_CARACTERES_EPIGRAFE) {
    abertura.push({ tipo: "paragrafo", texto: d.texto }, ...d.filhos);
    i = pularDivisores(i + 1);
  }
  const b = blocos[i];
  if (b?.tipo === "citacao" && textoPlanoDosBlocos([b]).length <= MAX_CARACTERES_EPIGRAFE) {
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
  pageId: string;
  versaoLivro?: CapituloCompendio["versaoLivro"];
  numero: number | null;
  titulo: string;
  secao: string;
  ordem: number;
  verbetes: { titulo: string; ancora: string }[];
  /** Última edição no Notion. */
  editadoEm?: string;
  /** Subpágina de galeria (uma Vertente, uma Classe): o capítulo onde ela está. */
  paiPageId?: string | null;
}

/** Capítulo do livro onde uma página está, subindo pelas subpáginas (página dentro de página). */
export function capituloRaiz(linhas: LinhaCapitulo[], pageId: string): string {
  const porId = new Map(linhas.map((c) => [c.pageId, c]));
  let atual = pageId;
  for (let i = 0; i < 10; i++) {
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

/** Texto corrido de um capítulo, para a busca no conteúdo. */
export function textoPlanoDosBlocos(blocos: BlocoCompendio[]): string {
  const partes: string[] = [];
  const andar = (lista: BlocoCompendio[]) => {
    for (const b of lista) {
      switch (b.tipo) {
        case "titulo":
        case "paragrafo":
        case "citacao":
        case "destaque":
          partes.push(textoDe(b.texto));
          break;
        case "verbete":
          partes.push(textoDe(b.titulo));
          break;
        case "lista":
          for (const i of b.itens) {
            partes.push(textoDe(i.texto));
            andar(i.filhos);
          }
          break;
        case "tabela":
          for (const linha of b.linhas) partes.push(linha.map(textoDe).join(" · "));
          break;
        case "imagem":
          partes.push(textoDe(b.legenda));
          break;
      }
      if ("filhos" in b) andar(b.filhos);
    }
  };
  andar(blocos);
  return partes.filter(Boolean).join("\n");
}

export type ResultadoBusca =
  | { tipo: "capitulo"; capitulo: LinhaCapitulo }
  | { tipo: "verbete"; capitulo: LinhaCapitulo; titulo: string; ancora: string }
  | { tipo: "texto"; capitulo: LinhaCapitulo; trecho: string };

const MAX_TEXTO_POR_CAPITULO = 3;
const MAX_RESULTADOS_TEXTO = 30;

/**
 * Busca no livro: títulos de capítulo, verbetes e, se o texto corrido já
 * foi carregado, o conteúdo. Ordem: capítulos, verbetes, trechos.
 */
export function buscarNoLivro(linhas: LinhaCapitulo[], consulta: string, textos?: Map<string, string>): ResultadoBusca[] {
  const q = normalizar(consulta);
  if (q.length < 2) return [];
  const ordenadas = [...linhas].sort((a, b) => a.ordem - b.ordem);
  const capitulos: ResultadoBusca[] = ordenadas
    .filter((c) => normalizar(rotuloCapitulo(c)).includes(q))
    .map((capitulo) => ({ tipo: "capitulo", capitulo }));
  const verbetes: ResultadoBusca[] = ordenadas.flatMap((capitulo) =>
    capitulo.verbetes.filter((v) => normalizar(v.titulo).includes(q)).map((v) => ({ tipo: "verbete" as const, capitulo, titulo: v.titulo, ancora: v.ancora })),
  );
  const trechos: ResultadoBusca[] = [];
  if (textos) {
    for (const capitulo of ordenadas) {
      const texto = textos.get(capitulo.pageId);
      if (!texto) continue;
      let achados = 0;
      for (const linha of texto.split("\n")) {
        if (achados >= MAX_TEXTO_POR_CAPITULO || trechos.length >= MAX_RESULTADOS_TEXTO) break;
        const pos = normalizar(linha).indexOf(q);
        if (pos < 0) continue;
        trechos.push({ tipo: "texto", capitulo, trecho: recortar(linha, pos, q.length) });
        achados++;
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

/** Verbetes pais que precisam estar abertos para uma âncora existir no DOM. */
export function caminhoParaAncora(blocos: BlocoCompendio[], ancora: string): string[] | null {
  const procurar = (lista: BlocoCompendio[], pais: string[]): string[] | null => {
    for (const bloco of lista) {
      if ((bloco.tipo === "verbete" || bloco.tipo === "titulo") && bloco.ancora === ancora) {
        return bloco.tipo === "verbete" ? [...pais, ancora] : pais;
      }
      const proximosPais = bloco.tipo === "verbete" ? [...pais, bloco.ancora] : pais;
      const filhos = bloco.tipo === "lista"
        ? bloco.itens.flatMap((item) => item.filhos)
        : "filhos" in bloco ? bloco.filhos : [];
      const encontrado = procurar(filhos, proximosPais);
      if (encontrado) return encontrado;
    }
    return null;
  };
  return procurar(blocos, []);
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
  subpaginas: { pageId: string; titulo: string }[];
}

/**
 * Índice de um capítulo: títulos (até o nível 3) e verbetes recolhíveis são
 * subcapítulos. Os títulos dentro de um verbete pertencem ao conteúdo dele,
 * não viram entradas do índice. Cards de galeria e páginas filhas continuam
 * associados ao subcapítulo onde aparecem. Subpáginas antes do primeiro
 * subcapítulo ficam numa entrada sem âncora.
 */
export function indiceDoCapitulo(blocos: BlocoCompendio[]): EntradaIndiceCapitulo[] {
  const entradas: EntradaIndiceCapitulo[] = [];
  const atual = () => {
    if (!entradas.length) entradas.push({ ancora: null, texto: "", subpaginas: [] });
    return entradas[entradas.length - 1];
  };
  const subpaginasDe = (lista: BlocoCompendio[], entrada: EntradaIndiceCapitulo) => {
    for (const b of lista) {
      if (b.tipo === "galeria") entrada.subpaginas.push(...b.itens.map((c) => ({ pageId: c.pageId, titulo: c.titulo })));
      else if (b.tipo === "link_pagina") entrada.subpaginas.push({ pageId: b.paginaNotionId, titulo: b.titulo ?? "" });
      else if ("filhos" in b) subpaginasDe(b.filhos, entrada);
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
      else if ("filhos" in b) andar(b.filhos);
    }
  };
  andar(blocos);
  return entradas;
}
