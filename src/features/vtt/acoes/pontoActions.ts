"use server";

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { meusHandouts } from "@/lib/campaign/handoutMesaActions";
import { getAdminSupabaseClient } from "@/lib/supabase/adminClient";
import { lugarDoPontoValido, nomeDoPontoValido, type PontoDeInteresse } from "../dominio/pontos";

type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: string };
const BASE = "id, scene_id, nome, q, r, visivel, revision";
type Linha = Record<string, unknown>;
type Lido<T> = { data: T | null; error: { code?: string; message: string } | null };
/** Lê também o ícone; no banco sem essa coluna o pedido inteiro é recusado antes de escrever, e vai de novo sem ela. */
async function comIcone<T>(pedir: (colunas: string) => PromiseLike<Lido<T>>): Promise<Lido<T>> {
  // Da mais nova para a mais antiga: cada coluna entrou numa migração.
  for (const colunas of [`${BASE}, icone, arrombavel, nome_escondido`, `${BASE}, icone, arrombavel`, `${BASE}, icone`]) {
    const r = await pedir(colunas);
    if (!r.error || (r.error.code !== "42703" && r.error.code !== "PGRST204")) return r;
  }
  return await pedir(BASE);
}
/** O banco ainda não tem a tabela (migration não aplicada): a mesa segue sem pontos. */
const semTabela = (erro: { code?: string }) => erro.code === "42P01" || erro.code === "PGRST205";
const SEM_BANCO = "O banco ainda não guarda Pontos de Interesse.";

function converter(row: Record<string, unknown>): PontoDeInteresse {
  return {
    id: row.id as string, sceneId: row.scene_id as string, nome: row.nome as string,
    q: Number(row.q), r: Number(row.r), visivel: row.visivel === true, revision: Number(row.revision),
    icone: typeof row.icone === "string" ? row.icone : null, arrombavel: row.arrombavel === true, nomeEscondido: row.nome_escondido === true,
  };
}

async function narrador(campaignId: string) {
  const a = await resolveCampaignAccess(campaignId);
  return a.kind === "ok" && a.role === "narrator" ? a : null;
}

/** A coluna `tirado_em` ainda não existe (migration da investigação não aplicada). */
const semColuna = (erro: { code?: string }) => erro.code === "42703" || erro.code === "PGRST204";

/** A RLS entrega os escondidos só ao narrador. Os tirados do mapa ficam guardados e não vêm. */
export async function lerPontosAction(params: { campaignId: string; sceneId: string }): Promise<Resultado<PontoDeInteresse[]>> {
  const acesso = await resolveCampaignAccess(params.campaignId);
  if (acesso.kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const narra = acesso.role === "narrator";
  const client = await getScopedTableClient();
  const ler = (c: string) => client.from("vtt_pontos").select(c).eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId);
  let { data, error } = await comIcone<Linha[]>((c) => ler(c).is("tirado_em", null).order("created_at") as unknown as PromiseLike<Lido<Linha[]>>);
  if (error && semColuna(error)) ({ data, error } = await comIcone<Linha[]>((c) => ler(c).order("created_at") as unknown as PromiseLike<Lido<Linha[]>>));
  if (error) return semTabela(error) ? { ok: true, dados: [] } : { ok: false, erro: error.message };
  // O nome escondido não sai do servidor para o jogador.
  return { ok: true, dados: (data ?? []).map((row) => converter(row)).map((p) => (p.nomeEscondido && !narra ? { ...p, nome: "" } : p)) };
}

export async function criarPontoAction(params: { campaignId: string; sceneId: string; nome: string; q: number; r: number; visivel: boolean }): Promise<Resultado<PontoDeInteresse>> {
  const a = await narrador(params.campaignId);
  if (!a) return { ok: false, erro: "Só o narrador põe Pontos de Interesse." };
  if (!nomeDoPontoValido(params.nome) || !lugarDoPontoValido(params.q, params.r) || typeof params.visivel !== "boolean") return { ok: false, erro: "Ponto de Interesse inválido." };
  const client = await getScopedTableClient();
  const { data, error } = await comIcone<Linha>((c) => client.from("vtt_pontos").insert({
    scene_id: params.sceneId, campaign_id: params.campaignId, criador_id: a.user.id,
    nome: params.nome.trim(), q: params.q, r: params.r, visivel: params.visivel,
  }).select(c).single() as unknown as PromiseLike<Lido<Linha>>);
  if (error || !data) return { ok: false, erro: error && semTabela(error) ? SEM_BANCO : error?.message ?? "Não foi possível criar o Ponto de Interesse." };
  return { ok: true, dados: converter(data) };
}

export async function mudarPontoAction(params: { campaignId: string; sceneId: string; id: string; nome?: string; q?: number; r?: number; visivel?: boolean; icone?: string | null; arrombavel?: boolean; nomeEscondido?: boolean }): Promise<Resultado<PontoDeInteresse>> {
  if (!await narrador(params.campaignId)) return { ok: false, erro: "Só o narrador muda Pontos de Interesse." };
  const patch: Record<string, unknown> = {};
  if (params.nome !== undefined) { if (!nomeDoPontoValido(params.nome)) return { ok: false, erro: "Nome inválido." }; patch.nome = params.nome.trim(); }
  if (params.q !== undefined || params.r !== undefined) { if (!lugarDoPontoValido(params.q, params.r)) return { ok: false, erro: "Lugar inválido." }; patch.q = params.q; patch.r = params.r; }
  if (params.visivel !== undefined) { if (typeof params.visivel !== "boolean") return { ok: false, erro: "Visibilidade inválida." }; patch.visivel = params.visivel; }
  if (params.arrombavel !== undefined) patch.arrombavel = params.arrombavel === true;
  if (params.nomeEscondido !== undefined) patch.nome_escondido = params.nomeEscondido === true;
  if (params.icone !== undefined) { if (params.icone !== null && !/^[A-Za-z0-9]{1,40}$/.test(params.icone)) return { ok: false, erro: "Ícone inválido." }; patch.icone = params.icone; }
  if (!Object.keys(patch).length) return { ok: false, erro: "Nenhuma alteração enviada." };
  const client = await getScopedTableClient();
  const { data, error } = await comIcone<Linha>((c) => client.from("vtt_pontos").update(patch)
    .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).eq("id", params.id).select(c).maybeSingle() as unknown as PromiseLike<Lido<Linha>>);
  if (error || !data) return { ok: false, erro: error?.message ?? "O Ponto de Interesse não existe mais." };
  return { ok: true, dados: converter(data) };
}

/** Tira do mapa e guarda: o desafio e o documento do ponto voltam com ele no Desfazer. */
export async function removerPontoAction(params: { campaignId: string; sceneId: string; id: string }): Promise<Resultado<{ id: string }>> {
  if (!await narrador(params.campaignId)) return { ok: false, erro: "Só o narrador tira Pontos de Interesse." };
  const client = await getScopedTableClient();
  const onde = <T extends { eq: (c: string, v: string) => T }>(q: T) => q.eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).eq("id", params.id);
  let { data, error } = await onde(client.from("vtt_pontos").update({ tirado_em: new Date().toISOString() })).select("id").maybeSingle();
  if (error && semColuna(error)) ({ data, error } = await onde(client.from("vtt_pontos").delete()).select("id").maybeSingle());
  if (error || !data) return { ok: false, erro: error?.message ?? "O Ponto de Interesse não existe mais." };
  return { ok: true, dados: { id: data.id as string } };
}

/** Desfaz o "Tirar do mapa". */
export async function restaurarPontoAction(params: { campaignId: string; sceneId: string; id: string }): Promise<Resultado<PontoDeInteresse>> {
  if (!await narrador(params.campaignId)) return { ok: false, erro: "Só o narrador muda Pontos de Interesse." };
  const client = await getScopedTableClient();
  const { data, error } = await comIcone<Linha>((c) => client.from("vtt_pontos").update({ tirado_em: null })
    .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).eq("id", params.id).select(c).maybeSingle() as unknown as PromiseLike<Lido<Linha>>);
  if (error || !data) return { ok: false, erro: error?.message ?? "O Ponto de Interesse não existe mais." };
  return { ok: true, dados: converter(data) };
}

// ── Documento do ponto (só o narrador sabe que existe) ───────────────

export interface DocumentoDoPonto { pontoId: string; entryId: string; titulo: string }

/** Handouts da campanha, para escolher o que o ponto guarda. */
export async function listarHandoutsAction(params: { campaignId: string }): Promise<Resultado<{ id: string; titulo: string }[]>> {
  if (!await narrador(params.campaignId)) return { ok: true, dados: [] };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("campaign_narrative_entries").select("id, titulo")
    .eq("campaign_id", params.campaignId).eq("tipo", "handout").is("excluida_em", null).order("titulo");
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: (data ?? []).map((r) => ({ id: r.id as string, titulo: (r.titulo as string) || "Sem título" })) };
}

export async function lerDocumentosDosPontosAction(params: { campaignId: string }): Promise<Resultado<DocumentoDoPonto[]>> {
  if (!await narrador(params.campaignId)) return { ok: true, dados: [] };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("vtt_ponto_documentos").select("ponto_id, entry_id").eq("campaign_id", params.campaignId);
  if (error) return semTabela(error) ? { ok: true, dados: [] } : { ok: false, erro: error.message };
  const ids = (data ?? []).map((r) => r.entry_id as string);
  if (!ids.length) return { ok: true, dados: [] };
  const { data: entradas } = await client.from("campaign_narrative_entries").select("id, titulo").in("id", ids);
  const titulo = new Map((entradas ?? []).map((e) => [e.id as string, (e.titulo as string) || "Sem título"]));
  return { ok: true, dados: (data ?? []).map((r) => ({ pontoId: r.ponto_id as string, entryId: r.entry_id as string, titulo: titulo.get(r.entry_id as string) ?? "Sem título" })) };
}

/** `entryId` nulo tira o documento do ponto. */
export async function prenderDocumentoAction(params: { campaignId: string; pontoId: string; entryId: string | null }): Promise<Resultado<null>> {
  if (!await narrador(params.campaignId)) return { ok: false, erro: "Só o narrador prende documentos." };
  const client = await getScopedTableClient();
  const { error } = params.entryId
    ? await client.from("vtt_ponto_documentos").upsert({ ponto_id: params.pontoId, entry_id: params.entryId, campaign_id: params.campaignId })
    : await client.from("vtt_ponto_documentos").delete().eq("ponto_id", params.pontoId).eq("campaign_id", params.campaignId);
  if (error) return { ok: false, erro: semTabela(error) ? SEM_BANCO : error.message };
  return { ok: true, dados: null };
}

/**
 * Entrega o documento do ponto a quem investigou ou ao grupo, e ele abre na tela de quem recebeu.
 * "mostrado" e não "entregue": a entrega comum só deixa um aviso e é recusada quando a pessoa já tem o documento.
 */
export async function entregarDocumentoDoPontoAction(params: { campaignId: string; pontoId: string; characterId: string | null }): Promise<Resultado<null>> {
  if (!await narrador(params.campaignId)) return { ok: false, erro: "Só o narrador entrega documentos." };
  const client = await getScopedTableClient();
  const { data: doc } = await client.from("vtt_ponto_documentos").select("entry_id").eq("ponto_id", params.pontoId).eq("campaign_id", params.campaignId).maybeSingle();
  if (!doc) return { ok: false, erro: "Este ponto não guarda documento." };
  const { error } = await client.rpc("narrativa_entregar_handout", {
    p_entry: doc.entry_id, p_modo: "mostrado", p_personagens: params.characterId ? [params.characterId] : [], p_grupo: !params.characterId,
  });
  // 22023: todos os escolhidos já têm o documento.
  if (error && error.code !== "22023") return { ok: false, erro: error.message };
  return { ok: true, dados: null };
}

/**
 * Documentos de ponto que os personagens desta pessoa já têm, para reabrir pelo cartão do ponto.
 * A lista de quem guarda o quê é só do narrador: aqui ela é lida pelo servidor e cortada pelo que a pessoa possui.
 */
export async function lerMeusDocumentosDosPontosAction(params: { campaignId: string }): Promise<Resultado<DocumentoDoPonto[]>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const meus = await meusHandouts(params.campaignId);
  if (!meus.ok || !meus.data.length) return { ok: true, dados: [] };
  const titulo = new Map(meus.data.map((h) => [h.entryId, h.titulo]));
  const admin = getAdminSupabaseClient();
  if (!admin) return { ok: true, dados: [] };
  const { data, error } = await admin.from("vtt_ponto_documentos").select("ponto_id, entry_id").eq("campaign_id", params.campaignId).in("entry_id", [...titulo.keys()]);
  if (error) return { ok: true, dados: [] };
  return { ok: true, dados: (data ?? []).map((r) => ({ pontoId: r.ponto_id as string, entryId: r.entry_id as string, titulo: titulo.get(r.entry_id as string) ?? "Sem título" })) };
}
