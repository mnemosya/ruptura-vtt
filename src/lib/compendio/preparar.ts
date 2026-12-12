import { createHash } from "node:crypto";
import { COMPENDIO_V15, VERSAO_CONVERSOR, versaoProcessamento } from "./configuracao";
import { blocosEmOrdem, converterBlocos, converterTexto, semHifens, separarNumero, type BlocoNotion } from "./converter";
import { lerIndice } from "./indice";
import type { ClienteNotion } from "./notion";
import type { CapituloCompendio, CorrespondenciaCompendio, DestinoCompendio } from "./tipos";
import type { FamiliaEditorial } from "./semantica";
import { localizarAncora, mesmaAncora, referenciasDosBlocos, resolverCorrespondencia, trechosDoBloco } from "./referencias";

type MetadadosPagina = Awaited<ReturnType<ClienteNotion["pagina"]>>;
type PaginaCapturada = MetadadosPagina & { blocos: BlocoNotion[] };

export interface CapturaCompendioV15 {
  raiz: string;
  processamento: string;
  capturadaEm: string;
  raizEditadoEm?: string;
  indice: BlocoNotion[];
  paginas: Record<string, PaginaCapturada>;
  correspondencias?: CorrespondenciaCompendio[];
}

const fonte = COMPENDIO_V15;
const processamento = versaoProcessamento(fonte);
const idNotion = /^[a-f0-9]{32}$/;
const hashJson = (valor: unknown) => createHash("sha256").update(JSON.stringify(valor)).digest("hex");

function lerCapitulos(indice: BlocoNotion[], primeira: boolean) {
  const partes = indice.filter((bloco) => bloco.type === "heading_1");
  const secoes = partes.map((bloco) => {
    const dados = bloco.heading_1 as { rich_text?: Parameters<typeof converterTexto>[0] } | undefined;
    return converterTexto(dados?.rich_text).map((t) => t.texto).join("").trim();
  });
  if ((primeira ? partes.length !== fonte.fimDasPartes.length : partes.length === 0) || secoes.some((s) => !s) || new Set(secoes).size !== partes.length) {
    throw new Error("Inventário inválido: são esperadas sete Partes distintas.");
  }

  const entradas = lerIndice(indice);
  const ids = entradas.map((e) => e.notionPageId);
  const numerados = entradas.filter((e) => separarNumero(e.tituloPagina).numero !== null);
  if (ids.some((id) => !idNotion.test(id)) || new Set(ids).size !== ids.length
    || !numerados.length || (primeira && numerados.length !== fonte.capitulos.length)) {
    throw new Error("Inventário inválido: são esperados 42 capítulos numerados com IDs únicos.");
  }
  if (primeira) numerados.forEach((entrada, i) => {
    const parte = fonte.fimDasPartes.findIndex((fim) => i < fim);
    if (entrada.notionPageId !== fonte.capitulos[i] || separarNumero(entrada.tituloPagina).numero !== i + 1
      || entrada.secao !== secoes[parte]) {
      throw new Error(`Capítulo ${i + 1} fora do inventário ou da ordem canônica.`);
    }
  });
  const registrosDasGalerias = fonte.galerias.flatMap((galeria) => [...galeria.paginas] as string[]);
  if (ids.some((id) => id === fonte.raiz || registrosDasGalerias.includes(id))) {
    throw new Error("O índice contém a própria raiz ou um registro reservado às galerias.");
  }
  return entradas;
}

function descobrirSubpaginas(pageId: string, blocos: BlocoNotion[], primeira: boolean): string[] {
  const alvos: string[] = [];
  const galeriasVistas = new Set<string>();
  const ids = new Set<string>();

  function percorrer(lista: BlocoNotion[]) {
    for (const bloco of lista) {
      const id = semHifens(bloco.id);
      if (!idNotion.test(id) || ids.has(id)) throw new Error(`Bloco repetido ou inválido em ${pageId}: ${id}.`);
      ids.add(id);
      if (bloco.type === "image") {
        const imagem = bloco.image as { type?: string; file?: { url?: string }; external?: { url?: string } } | undefined;
        if (!(imagem?.type === "external" ? imagem.external?.url : imagem?.file?.url)) {
          throw new Error(`Imagem sem referência: ${id} da página ${pageId}.`);
        }
      }

      if (bloco.type === "child_page") {
        alvos.push(id);
      } else if (bloco.type === "child_database") {
        const galeria = fonte.galerias.find((g) => g.bloco === id && g.capitulo === pageId);
        if (!galeria || bloco.fonteLinhas !== galeria.fonte || !Array.isArray(bloco.linhas)) {
          throw new Error(`Galeria ${id} sem captura da fonte revisada no capítulo correto.`);
        }
        const registros = bloco.linhas.map((linha) => semHifens(linha.id));
        const esperados: readonly string[] = galeria.paginas;
        if (new Set(registros).size !== registros.length || !registros.length
          || (primeira && (registros.length !== esperados.length || registros.some((registro) => !esperados.includes(registro))))) {
          throw new Error(`Inventário divergente na galeria ${id}. Esperados: ${esperados.join(", ")}. Recebidos: ${registros.join(", ")}.`);
        }
        galeriasVistas.add(id);
        alvos.push(...registros);
      } else {
        if (bloco.has_children && (!Array.isArray(bloco.filhos) || !bloco.filhos.length)) {
          throw new Error(`Captura de filhos incompleta: bloco ${id} da página ${pageId}.`);
        }
        if (bloco.filhos) percorrer(bloco.filhos);
      }
    }
  }

  percorrer(blocos);
  for (const galeria of fonte.galerias) {
    if (galeria.capitulo === pageId && !galeriasVistas.has(galeria.bloco)) {
      throw new Error(`Galeria obrigatória ausente em ${pageId}: ${galeria.bloco}.`);
    }
  }
  return alvos;
}

function conferirPagina(id: string, pagina: PaginaCapturada | undefined): asserts pagina is PaginaCapturada {
  if (!pagina || semHifens(pagina.id) !== id || !pagina.titulo.trim() || !Number.isFinite(Date.parse(pagina.editadoEm))
    || !Array.isArray(pagina.blocos) || !pagina.blocos.length) {
    throw new Error(`Página ausente, com identidade divergente ou captura incompleta: ${id}.`);
  }
}

/** Coleta e valida o livro completo. O leitor pode reutilizar checkpoints privados. */
export async function coletarCompendioV15(notion: ClienteNotion, primeira = true): Promise<CapturaCompendioV15> {
  if (versaoProcessamento(notion.configuracao) !== processamento) throw new Error("Leitor fora da configuração v1.5.");
  const raizInicial = await notion.pagina(fonte.raiz);
  const indice = await notion.blocos(fonte.raiz);
  const entradas = lerCapitulos(indice, primeira);
  const paginas: CapturaCompendioV15["paginas"] = {};
  const fila = new Map(entradas.map((e) => [e.notionPageId, 0]));
  for (const [id, profundidade] of fila) {
    if (id === fonte.raiz) throw new Error("Ciclo de páginas: retorno à raiz.");
    try {
      const pagina = { ...await notion.pagina(id), blocos: await notion.blocos(id) };
      conferirPagina(id, pagina);
      for (const subpagina of descobrirSubpaginas(id, pagina.blocos, primeira)) {
        if (fila.has(subpagina)) continue;
        if (profundidade >= fonte.profundidadeMaximaSubpaginas) {
          throw new Error(`Limite entre páginas excedido em ${subpagina}.`);
        }
        fila.set(subpagina, profundidade + 1);
      }
      paginas[id] = pagina;
    } catch (causa) {
      throw new Error(`Falha ao coletar a página ${id}.`, { cause: causa });
    }
  }
  const captura = { raiz: fonte.raiz, processamento, capturadaEm: new Date().toISOString(),
    raizEditadoEm: raizInicial.editadoEm, indice, paginas };
  validarCaptura(captura, primeira);
  await conferirRevisaoCapturada(notion, captura);
  return captura;
}

export async function conferirRevisaoCapturada(notion: ClienteNotion, captura: CapturaCompendioV15) {
  for (const [id, pagina] of Object.entries(captura.paginas)) {
    if ((await notion.pagina(id)).editadoEm !== pagina.editadoEm) {
      throw new Error(`A página ${id} mudou durante a coleta ou preparação.`);
    }
  }
  if (notion.registrosGaleria) {
    for (const galeria of fonte.galerias) {
      const blocos = [...captura.paginas[galeria.capitulo].blocos];
      let bloco: BlocoNotion | undefined;
      while (blocos.length && !bloco) {
        const candidato = blocos.pop()!;
        if (semHifens(candidato.id) === galeria.bloco) bloco = candidato;
        else blocos.push(...candidato.filhos ?? []);
      }
      const capturados = bloco?.linhas?.map(linha => semHifens(linha.id));
      const vigentes = await notion.registrosGaleria(galeria.bloco);
      if (!capturados || vigentes.length !== capturados.length || vigentes.some((id, i) => id !== capturados[i])) {
        throw new Error(`A galeria ${galeria.bloco} mudou durante a coleta ou preparação.`);
      }
    }
  }
  if ((await notion.pagina(captura.raiz)).editadoEm !== captura.raizEditadoEm) {
    throw new Error("O índice mudou durante a coleta ou preparação.");
  }
}

type PaginaPlanejada = { id: string; pai: string | null; secao: string; numero: number | null };

function validarCaptura(captura: CapturaCompendioV15, primeira: boolean) {
  if (captura.raiz !== fonte.raiz || captura.processamento !== processamento) {
    throw new Error("Captura de fonte ou versão de conversor diferente. Faça uma coleta integral.");
  }
  if (!Number.isFinite(Date.parse(captura.capturadaEm)) || !Array.isArray(captura.indice) || !captura.paginas) {
    throw new Error("Captura v1.5 incompleta.");
  }
  const capitulos = lerCapitulos(captura.indice, primeira);
  const pais = new Map<string, string | null>(capitulos.map((e) => [e.notionPageId, null]));
  const plano: PaginaPlanejada[] = [];
  const duplicatas: { pai: string; pagina: string }[] = [];

  function visitar(pagina: PaginaPlanejada, caminho: readonly string[]) {
    conferirPagina(pagina.id, captura.paginas[pagina.id]);
    plano.push(pagina);
    const subs = descobrirSubpaginas(pagina.id, captura.paginas[pagina.id].blocos, primeira);
    for (const id of subs) {
      if (caminho.includes(id)) throw new Error(`Ciclo de páginas: ${[...caminho, id].join(" → ")}.`);
      if (pais.has(id)) {
        if (pais.get(id) !== pagina.id) throw new Error(`Página ${id} com pais conflitantes: ${pais.get(id)} e ${pagina.id}.`);
        duplicatas.push({ pai: pagina.id, pagina: id });
        continue;
      }
      if (caminho.length - 2 >= fonte.profundidadeMaximaSubpaginas) {
        throw new Error(`Limite entre páginas excedido: ${[...caminho, id].join(" → ")}.`);
      }
      pais.set(id, pagina.id);
      visitar({ id, pai: pagina.id, secao: captura.paginas[pagina.id].titulo, numero: null }, [...caminho, id]);
    }
  }

  for (const entrada of capitulos) {
    const id = entrada.notionPageId;
    conferirPagina(id, captura.paginas[id]);
    const numero = separarNumero(entrada.tituloPagina).numero;
    if (separarNumero(captura.paginas[id].titulo).numero !== numero) {
      throw new Error(`Numeração da página ${id} diverge do índice.`);
    }
    visitar({ id, pai: null, secao: entrada.secao, numero }, [fonte.raiz, id]);
  }
  if (Object.keys(captura.paginas).some((id) => !pais.has(id))) {
    throw new Error("A captura contém páginas sem vínculo com o índice ou com uma subpágina descoberta.");
  }
  return { plano, duplicatas };
}

export interface HashPaginaCandidata {
  id: string;
  hash: string;
}

/** Converte somente uma captura integral validada. A saída ainda requer revisão de mídia e conteúdo. */
export function prepararCompendioV15(captura: CapturaCompendioV15, commit: string | null, anterior: readonly HashPaginaCandidata[] = [], primeira = true) {
  const { plano, duplicatas } = validarCaptura(captura, primeira);
  if (commit !== null && !/^[a-f0-9]{40}$/.test(commit)) throw new Error("Informe o commit de origem do conversor.");

  const galeriaDaPagina = new Map<string, number>();
  fonte.galerias.forEach(({ capitulo, bloco }, indice) => {
    const restantes = [...captura.paginas[capitulo].blocos];
    while (restantes.length) {
      const atual = restantes.pop()!;
      if (semHifens(atual.id) === bloco) {
        for (const linha of atual.linhas ?? []) galeriaDaPagina.set(semHifens(linha.id), indice);
        break;
      }
      restantes.push(...atual.filhos ?? []);
    }
  });
  const familias = new Map<string, FamiliaEditorial>();
  const documentos: CapituloCompendio[] = plano.map(({ id, pai, secao, numero }, ordem) => {
    const pagina = captura.paginas[id];
    const familia: FamiliaEditorial = galeriaDaPagina.get(id) === 0 ? "classe"
      : galeriaDaPagina.get(id) === 1 ? "vertente"
      : id === fonte.capitulos[14] ? "condicoes" : id === fonte.capitulos[20] ? "combate"
      : (fonte.capitulos.slice(30, 39) as readonly string[]).includes(id) || (pai && familias.get(pai) === "lore") ? "lore" : "regras";
    familias.set(id, familia);
    const convertida = converterBlocos(pagina.blocos, familia);
    const referencias = referenciasDosBlocos(convertida.blocos);
    if (convertida.naoSuportados.length || !convertida.blocos.length) {
      throw new Error(`Conversão incompleta de ${id}: ${[...new Set(convertida.naoSuportados)].join(", ") || "corpo vazio"}.`);
    }
    return {
      notionPageId: id,
      versaoLivro: "1.5",
      ...(familia === "classe" || familia === "vertente" ? { categoriaReferencia: familia } : {}),
      referencias,
      notionEditadoEm: pagina.editadoEm,
      numero,
      titulo: numero === null ? pagina.titulo : separarNumero(pagina.titulo).titulo,
      secao,
      ordem: ordem + 1,
      paiPageId: pai,
      blocos: convertida.blocos,
      verbetes: referencias.filter((r) => r.categoria).map(({ titulo, ancora }) => ({ titulo, ancora })),
    };
  });

  const capas = new Map<string, string>();
  for (const documento of documentos) {
    for (const bloco of blocosEmOrdem(documento.blocos)) {
      if (bloco.tipo !== "imagem") continue;
      capas.set(documento.notionPageId, bloco.url);
      break;
    }
  }
  for (const documento of documentos) {
    const galeriaEsperada = fonte.galerias.find((g) => g.capitulo === documento.notionPageId);
    if (!galeriaEsperada) continue;
    const exibidos = new Set<string>();
    for (const bloco of blocosEmOrdem(documento.blocos)) {
      if (bloco.tipo !== "galeria") continue;
      for (const card of bloco.itens) {
        exibidos.add(card.pageId);
        card.imagem = capas.get(card.pageId) ?? null;
      }
    }
    if (!exibidos.size || (primeira && galeriaEsperada.paginas.some((id) => !exibidos.has(id)))) {
      throw new Error(`A conversão perdeu a galeria da página ${documento.notionPageId}.`);
    }
  }

  const porId = new Map(documentos.map((documento) => [documento.notionPageId, documento]));
  const correspondencias = captura.correspondencias ?? [];
  function existe(destino: DestinoCompendio): boolean {
    const pagina = porId.get(destino.pageId);
    return !!pagina && (!destino.ancora || !!localizarAncora(pagina.blocos, destino.ancora));
  }
  const aceitas: CorrespondenciaCompendio[] = [];
  for (const item of correspondencias) {
    const { anterior, atual, evidencia } = item;
    if (!idNotion.test(anterior.pageId) || !evidencia.trim() || existe(anterior) || !existe(atual)
      || aceitas.some((outra) => outra.anterior.pageId === anterior.pageId && mesmaAncora(outra.anterior.ancora, anterior.ancora))) {
      throw new Error(`Correspondência de identidade inválida ou conflitante: ${anterior.pageId}#${anterior.ancora ?? ""}.`);
    }
    aceitas.push(item);
    const pagina = porId.get(atual.pageId)!;
    (pagina.correspondencias ??= []).push(item);
  }
  const referenciasPendentes: { pagina: string; destino: DestinoCompendio }[] = [];
  const relatadas = new Set<string>();
  for (const documento of documentos) {
    for (const bloco of blocosEmOrdem(documento.blocos)) {
      const links = trechosDoBloco(bloco).flatMap((t) => t.paginaNotionId ? [{ pageId: t.paginaNotionId, ancora: t.fragmento }] : []);
      if (bloco.tipo === "link_pagina") links.push({ pageId: bloco.paginaNotionId, ancora: undefined });
      for (const destino of links) {
        const chave = JSON.stringify([documento.notionPageId, destino]);
        if (relatadas.has(chave) || existe(resolverCorrespondencia(destino, aceitas))) continue;
        relatadas.add(chave);
        referenciasPendentes.push({ pagina: documento.notionPageId, destino });
      }
    }
  }

  const paginas = documentos.map((documento) => ({ id: documento.notionPageId, hash: hashJson(documento) }));
  const hashesAnteriores = new Map(anterior.map(({ id, hash }) => [id, hash]));
  const ids = new Set(paginas.map((p) => p.id));
  const manifesto = {
    versao: fonte.versao,
    raiz: fonte.raiz,
    apiNotion: fonte.apiNotion,
    destino: fonte.destino,
    galerias: fonte.galerias,
    commit,
    conversor: VERSAO_CONVERSOR,
    processamento,
    capturadaEm: captura.capturadaEm,
    hashCaptura: hashJson(captura),
    paginas,
    complementares: plano.filter((p) => p.numero === null && !fonte.galerias.some((g) => (g.paginas as readonly string[]).includes(p.id))),
    duplicatas,
    referenciasPendentes,
    diff: {
      novos: paginas.filter((p) => !hashesAnteriores.has(p.id)).map((p) => p.id),
      alterados: paginas.filter((p) => hashesAnteriores.has(p.id) && hashesAnteriores.get(p.id) !== p.hash).map((p) => p.id),
      ausentes: anterior.filter((p) => !ids.has(p.id)).map((p) => p.id),
    },
  };

  return { manifesto, documentos };
}

export type CandidatoCompendioV15 = ReturnType<typeof prepararCompendioV15>;
