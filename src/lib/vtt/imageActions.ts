"use server";

/**
 * Ações de imagens usadas pela mesa e pelos avatares.
 * O fluxo tem um passo que nenhuma outra ação
 * da mesa tem: o browser fala com o Storage DIRETO, por uma capability
 * que este servidor emitiu.
 *
 * O passo a passo, e o que cada parte garante:
 *
 *   1. o browser prepara o arquivo em memória (WebP, downscale, sha256)
 *      e mostra o preview LOCAL — nada saiu daqui ainda;
 *   2. `reservarUploadAction` autoriza pela INTENÇÃO, reserva o teto
 *      físico de quota e devolve uma signed upload URL;
 *   3. o browser dá `PUT` nessa URL;
 *   4. `finalizar*Action` VALIDA o objeto de verdade (decodifica e
 *      reencoda no servidor) e, na MESMA transação do banco, promove o
 *      arquivo e cria o uso.
 *
 * Nunca existe arquivo pronto sem dono, e nunca existe uso apontando
 * para arquivo não validado.
 *
 * Como em `sceneActions.ts`, todo ponto de entrada revalida o acesso à
 * campanha antes de qualquer coisa — a RLS e as RPCs são a garantia
 * forte; isto aqui é a garantia de UX (erro cedo, em português).
 */

import "server-only";
import { getScopedTableClient } from "../auth/scopedClient";
import { resolveCampaignAccess } from "../campaign/access";
import { getCurrentUser } from "../auth/session";
import {
  ImagemIndisponivelError,
  assinarDownloadUrls,
  enderecosFixos,
  assinarInteira,
  assinarUploadUrl,
  guardarInteira,
  removerObjetoMarcado,
  validarEReencodar,
} from "./imageService";

export interface ResultadoAcao<T = undefined> {
  ok: boolean;
  erro?: string;
  dados?: T;
}

async function exigirAcesso(campaignId: string) {
  const acesso = await resolveCampaignAccess(campaignId);
  if (acesso.kind !== "ok") {
    return { erro: acesso.kind === "no_session" ? "Sessão expirada." : "Você não tem acesso a esta campanha." };
  }
  return { acesso };
}

/** Erro de RPC vira mensagem legível; erro de configuração vira uma frase que diz o que fazer. */
function mensagemDeErro(e: unknown, padrao: string): string {
  if (e instanceof ImagemIndisponivelError) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return padrao;
}

export type IntencaoUpload = "fundo" | "tile" | "retrato" | "avatar" | "chat" | "companheiro";

export interface ReservaUpload {
  /** `true` quando o conteúdo já existia nesta campanha: não há o que enviar. */
  reutilizado: boolean;
  assetId: string;
  reservaId: string | null;
  uploadUrl: string | null;
  widthPx: number | null;
  heightPx: number | null;
}

/**
 * Passo 2. A autorização mora na RPC (`reservar_upload_vtt_imagem`),
 * que decide pela intenção: fundo e tile exigem narrador; retrato exige
 * controle sobre AQUELE token. O escopo nunca vem do cliente como
 * afirmação — ele é gravado na reserva e revalidado no finalize.
 */
export async function reservarUploadAction(
  campaignId: string,
  sha256: string,
  intencao: IntencaoUpload,
  tokenId: string | null = null,
  /** Alvo da intenção `avatar` — a ficha cuja cara está sendo trocada. */
  characterId: string | null = null,
): Promise<ResultadoAcao<ReservaUpload>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };

  try {
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("reservar_upload_vtt_imagem", {
      p_campaign_id: campaignId,
      p_sha256: sha256,
      p_intencao: intencao,
      p_token_id: tokenId,
      p_character_id: characterId,
    });
    if (error || !data) return { ok: false, erro: error?.message ?? "Não foi possível preparar o envio." };

    const bruto = data as {
      reutilizado: boolean; asset_id: string; reserva_id: string | null;
      storage_path: string; width_px: number | null; height_px: number | null;
    };

    // Conteúdo repetido não sobe de novo — e, sem upload, não há URL
    // para assinar.
    if (bruto.reutilizado) {
      return {
        ok: true,
        dados: {
          reutilizado: true, assetId: bruto.asset_id, reservaId: null, uploadUrl: null,
          widthPx: bruto.width_px, heightPx: bruto.height_px,
        },
      };
    }

    // O caminho vem do BANCO (`vtt_imagem_storage_path`), nunca do
    // browser: um caminho enviado por fora apontaria para a pasta de
    // outra campanha.
    const { url } = await assinarUploadUrl(bruto.storage_path);
    return {
      ok: true,
      dados: {
        reutilizado: false, assetId: bruto.asset_id, reservaId: bruto.reserva_id,
        uploadUrl: url, widthPx: null, heightPx: null,
      },
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível preparar o envio.") };
  }
}

/**
 * Guarda a imagem INTEIRA de um retrato cujo recorte (`sha256`) já está
 * pronto. Quem autoriza é a mesma reserva do recorte: com o arquivo pronto
 * ela devolve `reutilizado`, depois de conferir o controle sobre o alvo.
 */
export async function guardarImagemInteiraAction(
  campaignId: string,
  sha256: string,
  alvo: { tokenId: string } | { characterId: string },
  dados: FormData,
): Promise<ResultadoAcao> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const arquivo = dados.get("arquivo");
  if (!(arquivo instanceof File)) return { ok: false, erro: "Nenhuma imagem recebida." };

  try {
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("reservar_upload_vtt_imagem", {
      p_campaign_id: campaignId,
      p_sha256: sha256,
      p_intencao: "tokenId" in alvo ? "retrato" : "avatar",
      p_token_id: "tokenId" in alvo ? alvo.tokenId : null,
      p_character_id: "characterId" in alvo ? alvo.characterId : null,
    });
    if (error || !data) return { ok: false, erro: error?.message ?? "Não foi possível guardar a imagem inteira." };
    const reserva = data as { reutilizado: boolean; reserva_id: string | null; storage_path: string };
    if (!reserva.reutilizado) {
      if (reserva.reserva_id) await client.rpc("cancelar_upload_vtt_imagem", { p_reserva_id: reserva.reserva_id });
      return { ok: false, erro: "O retrato ainda não foi enviado." };
    }
    await guardarInteira(reserva.storage_path, Buffer.from(await arquivo.arrayBuffer()));
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível guardar a imagem inteira.") };
  }
}

/** URL da imagem inteira de um retrato; `null` quando só existe o recorte. */
export async function lerImagemInteiraAction(
  campaignId: string,
  assetId: string,
): Promise<ResultadoAcao<{ url: string | null }>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const usuario = await getCurrentUser();
  if (!usuario) return { ok: false, erro: "Sessão expirada." };
  try {
    return { ok: true, dados: { url: await assinarInteira(assetId, usuario.id) } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível carregar a imagem.") };
  }
}

/** Desistir depois do `PUT`: devolve a quota e marca o objeto para coleta. */
export async function cancelarUploadAction(
  campaignId: string,
  reservaId: string,
): Promise<ResultadoAcao> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { error } = await client.rpc("cancelar_upload_vtt_imagem", { p_reserva_id: reservaId });
    if (error) return { ok: false, erro: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível cancelar o envio.") };
  }
}

export interface ColocacaoImagem {
  sceneId: string;
  papel: "fundo" | "tile";
  centroQ: number;
  centroR: number;
  larguraM: number;
  alturaM?: number | null;
  rotacaoGraus?: number;
  opacidade?: number;
  camada?: "abaixo_grade" | "acima_grade";
}

/**
 * Passo 4, caminho da cena. A validação server-side acontece ANTES da
 * RPC porque é ela que produz os números que a RPC vai gravar: tamanho
 * e dimensões REAIS, medidos decodificando o objeto. O que o cliente
 * declarou não chega ao banco.
 */
export async function finalizarUploadCenaAction(
  campaignId: string,
  reservaId: string,
  storagePathSha: string,
  colocacao: ColocacaoImagem,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };

  try {
    const medida = await validarEReencodar(`${campaignId}/${storagePathSha}.webp`);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("finalizar_upload_e_criar_imagem_cena", {
      p_reserva_id: reservaId,
      p_bytes_reais: medida.bytes,
      p_width_px: medida.widthPx,
      p_height_px: medida.heightPx,
      p_scene_id: colocacao.sceneId,
      p_papel: colocacao.papel,
      p_centro_q: colocacao.centroQ,
      p_centro_r: colocacao.centroR,
      p_largura_m: colocacao.larguraM,
      p_altura_m: colocacao.alturaM ?? null,
      p_rotacao_graus: colocacao.rotacaoGraus ?? 0,
      p_opacidade: colocacao.opacidade ?? 1,
      p_camada: colocacao.camada ?? "abaixo_grade",
    });
    if (error) return { ok: false, erro: error.message };
    return { ok: true, dados: data };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível concluir o envio.") };
  }
}

/** Passo 4, caminho do retrato. Mesmo rigor, alvo diferente. */
export async function finalizarUploadRetratoAction(
  campaignId: string,
  reservaId: string,
  storagePathSha: string,
  tokenId: string,
  expectedRevision: number,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };

  try {
    const medida = await validarEReencodar(`${campaignId}/${storagePathSha}.webp`);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("finalizar_upload_e_definir_retrato", {
      p_reserva_id: reservaId,
      p_bytes_reais: medida.bytes,
      p_width_px: medida.widthPx,
      p_height_px: medida.heightPx,
      p_token_id: tokenId,
      p_expected_revision: expectedRevision,
    });
    if (error) return { ok: false, erro: error.message };
    return { ok: true, dados: data };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível concluir o envio.") };
  }
}

/**
 * Passo 4, caminho do AVATAR da ficha (0104). Mesmo rigor dos outros
 * dois: o servidor decodifica o objeto e grava as medidas REAIS, e a
 * RPC revalida que esta reserva foi autorizada para ESTA ficha.
 */
export async function finalizarUploadAvatarAction(
  campaignId: string,
  reservaId: string,
  storagePathSha: string,
  characterId: string,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };

  try {
    const medida = await validarEReencodar(`${campaignId}/${storagePathSha}.webp`);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("finalizar_upload_e_definir_avatar", {
      p_reserva_id: reservaId,
      p_bytes_reais: medida.bytes,
      p_width_px: medida.widthPx,
      p_height_px: medida.heightPx,
      p_character_id: characterId,
    });
    if (error) return { ok: false, erro: error.message };
    return { ok: true, dados: data };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível concluir o envio.") };
  }
}

/**
 * Passo 4, caminho do CHAT: só promove o arquivo. A mensagem que o cita
 * é gravada em seguida por `enviarMensagemChatAction`, que confere se
 * quem manda pode anexar aquela imagem (migration 0153).
 */
export async function finalizarUploadChatAction(
  campaignId: string,
  reservaId: string,
  storagePathSha: string,
): Promise<ResultadoAcao<{ assetId: string }>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };

  try {
    const medida = await validarEReencodar(`${campaignId}/${storagePathSha}.webp`);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("finalizar_upload_chat", {
      p_reserva_id: reservaId,
      p_bytes_reais: medida.bytes,
      p_width_px: medida.widthPx,
      p_height_px: medida.heightPx,
    });
    if (error || !data) return { ok: false, erro: error?.message ?? "Não foi possível concluir o envio." };
    return { ok: true, dados: { assetId: String((data as { asset_id: string }).asset_id) } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível concluir o envio.") };
  }
}

/**
 * URL assinada do avatar de uma ficha, em uma ida só.
 *
 * O id do arquivo é COLUNA de `characters`, não campo do `payload` que
 * o console carrega — e denormalizá-lo para dentro do payload criaria
 * duas fontes para o mesmo fato, que é como um avatar "fantasma"
 * sobrevive a uma troca. Então o console pergunta pela URL, e quem
 * resolve id → assinatura é o servidor, onde a decisão de acesso mora.
 *
 * `null` significa "não há avatar" OU "você não pode ver este" — a
 * mesma indistinção deliberada do resto da assinatura: confirmar que um
 * arquivo existe já é contar que ele existe.
 */
export async function lerAvatarAssinadoAction(
  campaignId: string,
  characterId: string,
): Promise<ResultadoAcao<{ imageId: string | null; url: string | null }>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const usuario = await getCurrentUser();
  if (!usuario) return { ok: false, erro: "Sessão expirada." };

  const client = await getScopedTableClient();
  // A RLS de `characters` já decide quem lê a linha; nada aqui a
  // contorna.
  const { data, error } = await client
    .from("characters").select("avatar_image_id").eq("id", characterId).maybeSingle();
  if (error) return { ok: false, erro: error.message };

  const imageId = (data?.avatar_image_id as string | null) ?? null;
  if (!imageId) return { ok: true, dados: { imageId: null, url: null } };

  try {
    const mapa = await enderecosFixos([imageId], usuario.id);
    return { ok: true, dados: { imageId, url: mapa.get(imageId) ?? null } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível carregar o avatar.") };
  }
}

/** Ligar/desligar o avatar a partir de um arquivo que já existe (ou remover). */
export async function definirAvatarPersonagemAction(
  campaignId: string,
  characterId: string,
  imageId: string | null,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("set_character_avatar_image", {
    p_character_id: characterId,
    p_image_id: imageId,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

/**
 * Imagem do companheiro de caça (Domador). Mesmo caminho do avatar da
 * ficha: coluna própria (`companion_image_id`), assinatura decidida no
 * servidor e reserva autorizada para ESTA ficha.
 */
export async function finalizarUploadCompanheiroAction(
  campaignId: string,
  reservaId: string,
  storagePathSha: string,
  characterId: string,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };

  try {
    const medida = await validarEReencodar(`${campaignId}/${storagePathSha}.webp`);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("finalizar_upload_e_definir_companheiro", {
      p_reserva_id: reservaId,
      p_bytes_reais: medida.bytes,
      p_width_px: medida.widthPx,
      p_height_px: medida.heightPx,
      p_character_id: characterId,
    });
    if (error) return { ok: false, erro: error.message };
    return { ok: true, dados: data };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível concluir o envio.") };
  }
}

/** URL assinada da imagem do companheiro; `null` = sem imagem (ou sem acesso a ela). */
export async function lerImagemCompanheiroAction(
  campaignId: string,
  characterId: string,
): Promise<ResultadoAcao<{ imageId: string | null; url: string | null }>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const usuario = await getCurrentUser();
  if (!usuario) return { ok: false, erro: "Sessão expirada." };

  const client = await getScopedTableClient();
  const { data, error } = await client
    .from("characters").select("companion_image_id").eq("id", characterId).maybeSingle();
  if (error) return { ok: false, erro: error.message };

  const imageId = (data?.companion_image_id as string | null) ?? null;
  if (!imageId) return { ok: true, dados: { imageId: null, url: null } };

  try {
    const mapa = await enderecosFixos([imageId], usuario.id);
    return { ok: true, dados: { imageId, url: mapa.get(imageId) ?? null } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível carregar a imagem do companheiro.") };
  }
}

/** Ligar a imagem do companheiro a um arquivo que já existe, ou tirá-la (`null`). */
export async function definirImagemCompanheiroAction(
  campaignId: string,
  characterId: string,
  imageId: string | null,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("set_character_companion_image", {
    p_character_id: characterId,
    p_image_id: imageId,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

/** Retrato vindo de arquivo já existente na campanha (reuso da biblioteca). */
export async function definirRetratoImagemAction(
  campaignId: string,
  tokenId: string,
  imageId: string | null,
  expectedRevision: number,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("set_vtt_token_portrait_image", {
    p_token_id: tokenId, p_image_id: imageId, p_expected_revision: expectedRevision,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

/**
 * Aba "Endereço" do editor de retrato. Existe como ação separada porque
 * `edit_vtt_token` é narrador-only e este caminho precisa estar
 * disponível a quem controla o token.
 */
export async function definirRetratoUrlAction(
  campaignId: string,
  tokenId: string,
  url: string | null,
  expectedRevision: number,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("set_vtt_token_portrait_url", {
    p_token_id: tokenId, p_url: url, p_expected_revision: expectedRevision,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

/**
 * Assina em LOTE, resolvendo a autorização id por id (a RPC
 * `vtt_asset_assinavel_para` considera visibilidade da colocação E da
 * camada da cena). Id não autorizado some da resposta em silêncio: um
 * erro distinguiria "não pode" de "não existe", e isso já é informação.
 *
 * O TTL é curto (5 min) porque uma URL já emitida sobrevive a esconder
 * a imagem — a 0100 chama isso de consistência eventual de privacidade.
 * Quem chama renova antes de vencer.
 */
export async function assinarImagensAction(
  campaignId: string,
  assetIds: string[],
): Promise<ResultadoAcao<Record<string, string>>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const usuario = await getCurrentUser();
  if (!usuario) return { ok: false, erro: "Sessão expirada." };

  try {
    const mapa = await assinarDownloadUrls(assetIds, usuario.id);
    return { ok: true, dados: Object.fromEntries(mapa) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível carregar as imagens.") };
  }
}

/**
 * Como `assinarImagensAction`, mas devolvendo o endereço FIXO de cada
 * imagem (`/api/imagens/<id>`), que não vence. É o que serve a quem
 * guarda o endereço e desenha depois — chat, miniaturas de cena,
 * menções —, onde uma URL de 5 min aparecia quebrada. O mapa continua
 * em `assinarImagensAction`, com a renovação de `useImagensDaCena`.
 */
export async function enderecosImagensAction(
  campaignId: string,
  assetIds: string[],
): Promise<ResultadoAcao<Record<string, string>>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const usuario = await getCurrentUser();
  if (!usuario) return { ok: false, erro: "Sessão expirada." };

  try {
    return { ok: true, dados: Object.fromEntries(await enderecosFixos(assetIds, usuario.id)) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível carregar as imagens.") };
  }
}

/**
 * Exclui um arquivo da biblioteca da campanha.
 *
 * A RPC recusa se houver QUALQUER uso (cena, retrato, avatar) e diz
 * quantos — apagar em cascata seria decidir, daqui, que a imagem some
 * da cena de outra pessoa. Ela só marca `deleting` e devolve o
 * caminho; é esta action que tira o objeto do bucket e confirma, que é
 * onde existe a credencial de serviço.
 */
export async function excluirImagemDaBibliotecaAction(
  campaignId: string,
  assetId: string,
): Promise<ResultadoAcao<undefined>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_excluir_imagem_da_campanha", {
    p_campaign_id: campaignId,
    p_asset_id: assetId,
  });
  if (error) return { ok: false, erro: error.message };
  const caminho = typeof data === "string" ? data : null;
  if (!caminho) return { ok: false, erro: "O servidor não devolveu o arquivo a remover." };

  try {
    // Falha aqui NÃO é falha da exclusão: a linha já está marcada e a
    // coleta termina o serviço. Dizer "não deu" faria a pessoa tentar
    // de novo um trabalho que já está feito.
    await removerObjetoMarcado(caminho);
  } catch {
    /* ver acima */
  }
  return { ok: true };
}

/** Acervo da campanha — narrador vê tudo; participante, só o que enviou (RPC). */
export async function lerBibliotecaImagensAction(
  campaignId: string,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("read_vtt_campaign_images", { p_campaign_id: campaignId });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

// ── Colocações já existentes: ler, ajustar, mover, remover ──────────
// Todas narrador-only no banco (`vtt_exigir_narrador_da_cena`) e todas
// com `revision` otimista, a convenção das RPCs de token: quem escreve
// manda a revisão que leu, e a escrita só passa se ainda for a corrente.

export async function lerImagensCenaAction(
  campaignId: string,
  sceneId: string,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("read_vtt_scene_images", { p_scene_id: sceneId });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

/** Colocar um arquivo que já está na biblioteca — sem upload nenhum. */
export async function criarImagemCenaAction(
  campaignId: string,
  imageId: string,
  colocacao: ColocacaoImagem,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("criar_vtt_scene_image", {
    p_scene_id: colocacao.sceneId,
    p_image_id: imageId,
    p_papel: colocacao.papel,
    p_centro_q: colocacao.centroQ,
    p_centro_r: colocacao.centroR,
    p_largura_m: colocacao.larguraM,
    p_altura_m: colocacao.alturaM ?? null,
    p_rotacao_graus: colocacao.rotacaoGraus ?? 0,
    p_opacidade: colocacao.opacidade ?? 1,
    p_camada: colocacao.camada ?? "abaixo_grade",
    p_reserva_id: null,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

export interface AjusteImagemCena {
  larguraM?: number | null;
  alturaM?: number | null;
  rotacaoGraus?: number | null;
  opacidade?: number | null;
  camada?: "abaixo_grade" | "acima_grade" | null;
  z?: number | null;
  visivel?: boolean | null;
  travado?: boolean | null;
  /**
   * Volta a altura para a proporção do arquivo. Existe como flag porque
   * `null` em `alturaM` é indistinguível de "não mexer neste campo".
   */
  limparAltura?: boolean;
  /**
   * Centro novo — só o gesto de escalar PELO CANTO usa. Arrastar um
   * canto mantém o canto oposto parado, e isso muda largura e centro ao
   * mesmo tempo: as duas coisas precisam ir na MESMA escrita, senão a
   * segunda chega com a revisão que a primeira invalidou e quem assiste
   * vê a imagem crescer e só depois pular de lugar (0110).
   */
  centroQ?: number | null;
  centroR?: number | null;
}

export async function atualizarImagemCenaAction(
  campaignId: string,
  id: string,
  expectedRevision: number,
  ajuste: AjusteImagemCena,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("atualizar_vtt_scene_image", {
    p_id: id,
    p_expected_revision: expectedRevision,
    p_largura_m: ajuste.larguraM ?? null,
    p_altura_m: ajuste.alturaM ?? null,
    p_rotacao_graus: ajuste.rotacaoGraus ?? null,
    p_opacidade: ajuste.opacidade ?? null,
    p_camada: ajuste.camada ?? null,
    p_z: ajuste.z ?? null,
    p_visivel: ajuste.visivel ?? null,
    p_travado: ajuste.travado ?? null,
    p_limpar_altura: ajuste.limparAltura ?? false,
    p_centro_q: ajuste.centroQ ?? null,
    p_centro_r: ajuste.centroR ?? null,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

export async function moverImagemCenaAction(
  campaignId: string,
  id: string,
  centroQ: number,
  centroR: number,
  expectedRevision: number,
): Promise<ResultadoAcao<unknown>> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("mover_vtt_scene_image", {
    p_id: id, p_centro_q: centroQ, p_centro_r: centroR, p_expected_revision: expectedRevision,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: data };
}

/**
 * Remove a COLOCAÇÃO. O arquivo continua: outro uso pode apontar para
 * ele, e quem decide se ele vai embora é a coleta, por ausência de uso.
 */
export async function removerImagemCenaAction(
  campaignId: string,
  id: string,
  expectedRevision: number,
): Promise<ResultadoAcao> {
  const v = await exigirAcesso(campaignId);
  if (v.erro) return { ok: false, erro: v.erro };
  const client = await getScopedTableClient();
  const { error } = await client.rpc("excluir_vtt_scene_image", {
    p_id: id, p_expected_revision: expectedRevision,
  });
  if (error) return { ok: false, erro: error.message };
  return { ok: true };
}
