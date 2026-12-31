"use server";

/**
 * Leitura do Compêndio (livro do Notion, `content_type = "capitulo"`).
 *
 * Três tamanhos, sob demanda:
 *   1. `listarCapitulosAction`: linhas leves (sem blocos), ao abrir a aba;
 *   2. `abrirCapituloAction`: os blocos de UM capítulo, ao lê-lo;
 *   3. `textosDoLivroAction`: o texto corrido de todos, só na primeira
 *      busca que precisar do conteúdo.
 *
 * Todo mundo da mesa lê tudo (decisão de 02/10/2026). A leitura usa o
 * cliente público da Biblioteca: a RLS só entrega documentos publicados.
 */

import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { getContentAdminStatus } from "@/lib/auth/contentAdmin";
import { esquecerCatalogosOficiais, TAG_OFICIAIS, VALIDADE_S } from "@/lib/console/catalogosGuardados";
import { getContentClient } from "@/lib/content/client";
import { sincronizarAgora, talvezSincronizar } from "@/lib/compendio/sincronizacaoAutomatica";
import { blocosEmOrdem } from "@/lib/compendio/converter";
import { COMPENDIO_V15, sincronizacaoCompendioPermitida } from "@/lib/compendio/configuracao";
import { descreverPendencia } from "@/lib/compendio/revisao";
import { PACK_COMPENDIO, pendenciasDeRevisao } from "@/lib/compendio/sincronizar";
import type { CapituloCompendio } from "@/lib/compendio/tipos";
import { addLog } from "@/lib/table/storage";
import { getCurrentUser } from "@/lib/auth/session";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "@/features/vtt/painel/acoes/comum";

/**
 * Quem pode ler o livro: na mesa, quem tem acesso à campanha; fora dela
 * (`campaignId` nulo: página Compêndio da área autenticada e a tela de
 * acesso), qualquer pessoa, mesmo sem conta. O livro publicado já é
 * leitura pública na RLS (`content_documents_public_read`); o que segue
 * exigindo a mesa é enviar ao chat.
 */
async function exigirLeitor(campaignId: string | null): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (campaignId) return exigirAcessoPainel(campaignId);
  return { ok: true };
}
import { conteudoDoTrecho, rotuloCapitulo, textoPlanoDosBlocos, trechosBuscaDosBlocos, type LinhaCapitulo, type TrechoBuscaLivro } from "./modelo";

import { assertDevRouteAllowed } from "@/lib/dev/guard";

async function pacoteAtual(versao?: "1.2") {
  if (versao === "1.2") {
    assertDevRouteAllowed();
    return PACK_COMPENDIO;
  }
  if (process.env.COMPENDIO_FONTE !== "novo-livro") return PACK_COMPENDIO;
  const id = COMPENDIO_V15.destino.pack;
  const { data, error } = await getContentClient().from("content_packs").select("status").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.status === "published" ? id : PACK_COMPENDIO;
}

function consultaBase(pacote: string = PACK_COMPENDIO) {
  return getContentClient()
    .from("content_documents")
    .select("payload")
    .eq("content_type", "capitulo")
    .eq("source_pack_id", pacote)
    .eq("status", "published");
}

async function consultarPagina(pageId: string, versao?: "1.2") {
  const pacote = await pacoteAtual(versao);
  const pagina = await consultaBase(pacote).eq("slug", pageId).maybeSingle();
  if (pagina.error || pagina.data || pacote === PACK_COMPENDIO) return pagina;
  return consultaBase().eq("slug", pageId).maybeSingle();
}

/** A lista é leve, mas montá-la lê o livro inteiro do banco: fica guardada no servidor. */
const linhasGuardadas = unstable_cache(
  async (pacote: string): Promise<LinhaCapitulo[]> => {
    const { data, error } = await consultaBase(pacote);
    if (error) throw new Error(error.message);
    return (data ?? []).map(({ payload }) => {
      const p = payload as CapituloCompendio;
      const arteSumario = p.versaoLivro === "1.5" && !p.paiPageId && (p.numero === 1 || p.numero === 31 || p.numero === 40)
        ? p.capa?.url ?? Array.from(blocosEmOrdem(p.blocos)).find(b => b.tipo === "imagem")?.url
        : undefined;
      return { arteSumario, pageId: p.notionPageId, numero: p.numero, titulo: p.titulo, secao: p.secao, ordem: p.ordem, verbetes: p.verbetes, editadoEm: p.notionEditadoEm, paiPageId: p.paiPageId ?? null, versaoLivro: p.versaoLivro, categoriaReferencia: p.categoriaReferencia, referencias: p.referencias, correspondencias: p.correspondencias };
    }).sort((a, b) => a.ordem - b.ordem);
  },
  ["linhas-do-livro"],
  { tags: [TAG_OFICIAIS], revalidate: VALIDADE_S },
);

export async function listarCapitulosAction(campaignId: string | null, versao?: "1.2"): Promise<ResultadoPainel<LinhaCapitulo[]>> {
  const v = await exigirLeitor(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const linhas = await linhasGuardadas(await pacoteAtual(versao));
    // Usar o Compêndio é o que mantém o livro em dia: checa o Notion em segundo
    // plano, no máximo a cada 12 horas (Fase 3, sincronizacaoAutomatica.ts).
    // Só quem tem conta dispara a checagem; a leitura da tela de acesso, não.
    if (!versao && sincronizacaoCompendioPermitida() && (campaignId || (await getCurrentUser()))) after(() => talvezSincronizar());
    return { ok: true, dados: linhas };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível carregar o Compêndio.") };
  }
}

export async function abrirCapituloAction(campaignId: string | null, pageId: string, versao?: "1.2"): Promise<ResultadoPainel<CapituloCompendio>> {
  const v = await exigirLeitor(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const { data, error } = await consultarPagina(pageId, versao);
    if (error) throw new Error(error.message);
    if (!data) return { ok: false, erro: "Capítulo não encontrado." };
    return { ok: true, dados: data.payload as CapituloCompendio };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível abrir o capítulo.") };
  }
}

export async function textosDoLivroAction(campaignId: string | null, versao?: "1.2"): Promise<ResultadoPainel<[string, TrechoBuscaLivro[]][]>> {
  const v = await exigirLeitor(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const { data, error } = await consultaBase(await pacoteAtual(versao));
    if (error) throw new Error(error.message);
    return {
      ok: true,
      dados: (data ?? []).map(({ payload }) => {
        const p = payload as CapituloCompendio;
        return [p.notionPageId, trechosBuscaDosBlocos([...p.abertura ?? [], ...p.blocos])];
      }),
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível carregar o texto do livro.") };
  }
}

/** Resumo de uma sincronização manual, para a mensagem na tela. */
export interface ResumoSincronizacao {
  criados: number;
  atualizados: number;
  arquivados: number;
  falhas: string[];
}

/** Só administradoras de conteúdo veem o botão "Sincronizar agora". */
export async function podeSincronizarAction(): Promise<boolean> {
  return sincronizacaoCompendioPermitida() && (await getContentAdminStatus()).isAdmin;
}

export async function sincronizarAgoraAction(): Promise<ResultadoPainel<ResumoSincronizacao>> {
  if (!sincronizacaoCompendioPermitida()) return { ok: false, erro: "Sincronização indisponível neste ambiente." };
  if (!(await getContentAdminStatus()).isAdmin) return { ok: false, erro: "Só administradoras de conteúdo podem sincronizar o livro." };
  try {
    const rel = await sincronizarAgora();
    if (!rel) return { ok: false, erro: "Sincronização indisponível: falta NOTION_TOKEN ou a chave de serviço no servidor." };
    esquecerCatalogosOficiais();
    return {
      ok: true,
      dados: {
        criados: rel.criados.length,
        atualizados: rel.atualizados.length,
        arquivados: rel.arquivados.length,
        falhas: rel.falhas.map((f) => `${f.capitulo}: ${f.erro}`),
      },
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "A sincronização falhou.") };
  }
}

/** Teto do texto gravado no cartão do chat — o cartão é uma referência, não o capítulo inteiro. */
const MAX_TEXTO_CARTAO = 1500;

/**
 * "Enviar ao chat" de um verbete (ou de uma página inteira, sem âncora).
 * Grava o mesmo evento `compendio_compartilhado` de antes, com o texto relido
 * AQUI do livro publicado — o browser só diz qual trecho. O cartão guarda o
 * texto daquele momento e o destino para "Abrir no livro".
 */
export async function enviarTrechoAoChatAction(campaignId: string, pageId: string, ancora: string | null): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const { data, error } = await consultarPagina(pageId);
    if (error) throw new Error(error.message);
    if (!data) return { ok: false, erro: "Página não encontrada no livro." };
    const p = data.payload as CapituloCompendio;
    const trecho = conteudoDoTrecho(p, ancora);
    if (!trecho) return { ok: false, erro: "Referência não encontrada." };
    const { nome } = trecho;
    let { texto } = trecho;
    if (texto.length > MAX_TEXTO_CARTAO) texto = `${texto.slice(0, MAX_TEXTO_CARTAO).trimEnd()}…`;
    await addLog({
      campaignId,
      type: "compendio_compartilhado",
      visibility: "public",
      payload: {
        categoria: "livro",
        categoriaRotulo: `Compêndio · ${p.paiPageId ? p.secao : rotuloCapitulo(p)}`,
        slug: trecho.ancora ? `${pageId}#${trecho.ancora}` : pageId,
        nome,
        origem: "oficial",
        origemRotulo: `Livro RUPTURA v${p.versaoLivro ?? "1.2"}`,
        versaoLivro: p.versaoLivro ?? "1.2",
        resumo: texto.split("\n")[0] ?? "",
        descricao: texto || null,
        pageId,
        ancora: trecho.ancora,
        source: "vtt_compendio_livro",
      },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao enviar ao chat.") };
  }
}

/**
 * Regras a revisar (Fase 5): arquivos de regras cuja página no livro mudou
 * depois da revisão. Só para administradoras de conteúdo; lê o livro
 * publicado (cliente público) e o manifesto de revisão do repositório.
 */
export async function regrasARevisarAction(): Promise<ResultadoPainel<{ chave: string; texto: string; arquivo: string }[]>> {
  if (!(await getContentAdminStatus()).isAdmin) return { ok: false, erro: "Só administradoras de conteúdo." };
  try {
    if (await pacoteAtual() !== PACK_COMPENDIO) return { ok: true, dados: [] };
    return {
      ok: true,
      dados: (await pendenciasDeRevisao(getContentClient())).map((p) => ({ chave: p.chave, texto: descreverPendencia(p), arquivo: p.arquivo })),
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível conferir as regras.") };
  }
}

/** Espaços e quebras colapsados: a seleção do navegador e o texto corrido do livro diferem nisso. */
function normalizarTrecho(texto: string): string {
  return texto.normalize("NFC").replace(/[\s\u00a0]+/g, " ").trim();
}

/**
 * "Enviar trecho ao chat" (menu de contexto sobre uma seleção). Vai só o trecho
 * selecionado, com a origem (página e, se houver, o verbete). O servidor confere
 * que o trecho está MESMO naquela página do livro publicado — o cartão nunca
 * atribui ao livro um texto que não está nele.
 */
export async function enviarSelecaoAoChatAction(
  campaignId: string,
  pageId: string,
  ancora: string | null,
  trecho: string,
): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  const selecionado = normalizarTrecho(trecho);
  if (!selecionado) return { ok: false, erro: "Nada selecionado." };
  if (selecionado.length > MAX_TEXTO_CARTAO) return { ok: false, erro: `Trecho longo demais (máximo de ${MAX_TEXTO_CARTAO} caracteres).` };
  try {
    const { data, error } = await consultarPagina(pageId);
    if (error) throw new Error(error.message);
    if (!data) return { ok: false, erro: "Página não encontrada no livro." };
    const p = data.payload as CapituloCompendio;
    const alvo = ancora ? conteudoDoTrecho(p, ancora) : null;
    const referencia = alvo && normalizarTrecho(`${alvo.nome} ${alvo.texto}`).includes(selecionado) ? alvo : null;
    if (!normalizarTrecho(textoPlanoDosBlocos([...p.abertura ?? [], ...p.blocos])).includes(selecionado)) {
      return { ok: false, erro: "O trecho selecionado não confere com o texto do livro." };
    }
    const origem = referencia?.nome ?? p.titulo;
    await addLog({
      campaignId,
      type: "compendio_compartilhado",
      visibility: "public",
      payload: {
        categoria: "livro",
        categoriaRotulo: `Trecho · Compêndio · ${p.paiPageId ? p.secao : rotuloCapitulo(p)}`,
        slug: referencia?.ancora ? `${pageId}#${referencia.ancora}` : pageId,
        nome: origem,
        origem: "oficial",
        origemRotulo: `Livro RUPTURA v${p.versaoLivro ?? "1.2"}`,
        versaoLivro: p.versaoLivro ?? "1.2",
        resumo: selecionado,
        descricao: null,
        trecho: true,
        pageId,
        ancora: referencia?.ancora ?? null,
        source: "vtt_compendio_trecho",
      },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao enviar ao chat.") };
  }
}
