"use server";

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { normalizeCharacter } from "@/lib/character";
import { ACCESS_ACTION_PA } from "@/lib/rulesetV12/accessChallenge";
import { readSelectedTokenHud } from "@/lib/vtt/hudStorage";
import {
  type DesafioAcesso, type DesafioGravado, desafioDeJson, requisitos, tentativasPorAcao,
} from "../dominio/desafioAcesso";
import { ESTADOS_PORTA, type EstadoPorta } from "../dominio/paredes";
import { mutateSelectedTokenHudAction } from "./hudActions";
import { seguirSem } from "@/lib/logger";

type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: string };
export interface PortaDepois { desafio: DesafioAcesso | null; estado: EstadoPorta; revision: number }

/** O banco ainda não tem o desafio (migration não aplicada): as portas seguem como antes. */
const semTabela = (erro: { code?: string }) => erro.code === "PGRST202" || erro.code === "42883" || erro.code === "42P01";

function portaDepois(data: unknown): PortaDepois | null {
  const o = data as { desafio?: unknown; estado?: unknown; revision?: unknown } | null;
  if (!o || !ESTADOS_PORTA.includes(o.estado as EstadoPorta)) return null;
  return { desafio: o.desafio ? desafioDeJson(o.desafio) : null, estado: o.estado as EstadoPorta, revision: Number(o.revision) || 0 };
}

/** Cada um recebe o que pode saber: o Código só vai para o narrador. */
export async function lerDesafiosAction(params: { campaignId: string; sceneId: string }): Promise<Resultado<DesafioAcesso[]>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_ler_desafios", { p_scene_id: params.sceneId });
  if (error) return semTabela(error) ? { ok: true, dados: [] } : { ok: false, erro: error.message };
  return { ok: true, dados: (Array.isArray(data) ? data : []).map(desafioDeJson).filter((d): d is DesafioAcesso => d !== null) };
}

/** Cria, muda ou tira (`desafio: null`) o desafio de uma porta. Só o narrador. */
export async function gravarDesafioAction(params: {
  campaignId: string; portaId: string; desafio: Partial<DesafioGravado> | null; estado?: EstadoPorta; revision?: number;
}): Promise<Resultado<PortaDepois>> {
  const a = await resolveCampaignAccess(params.campaignId);
  if (a.kind !== "ok" || a.role !== "narrator") return { ok: false, erro: "Só o narrador prepara o desafio." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_gravar_desafio", {
    p_abertura_id: params.portaId, p_desafio: params.desafio, p_estado: params.estado ?? null, p_revision: params.revision ?? null,
  });
  if (error) return { ok: false, erro: semTabela(error) ? "O banco ainda não guarda desafios de acesso." : error.message };
  const dados = portaDepois(data);
  return dados ? { ok: true, dados } : { ok: false, erro: "Resposta inválida do servidor." };
}

export interface OperadorDaPorta { nivel: number; temKit: boolean }

async function lerOperador(campaignId: string, tokenId: string, mecanica: boolean): Promise<(OperadorDaPorta & { temFicha: boolean }) | null> {
  const raw = await readSelectedTokenHud(tokenId).catch(seguirSem("desafioActions.readSelectedTokenHud", null));
  if (!raw || String(raw.campaignId) !== campaignId || raw.canControl !== true) return null;
  if (!raw.character) return { nivel: 0, temKit: false, temFicha: false };
  const ficha = normalizeCharacter(raw.character);
  const req = requisitos(mecanica);
  return {
    nivel: Number(ficha.pericias?.[req.periciaSlug]) || 0,
    temKit: (ficha.inventario ?? []).some((i) => i.itemSlug === req.kitSlug),
    temFicha: true,
  };
}

/** Perícia e kit de quem vai operar, da ficha gravada. */
export async function lerOperadorDaPortaAction(params: { campaignId: string; tokenId: string; mecanica: boolean }): Promise<Resultado<OperadorDaPorta>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const dados = await lerOperador(params.campaignId, params.tokenId, params.mecanica === true);
  return dados ? { ok: true, dados } : { ok: false, erro: "Este token não é seu." };
}

/**
 * Uma tentativa. O banco confere a combinação; aqui se contam as
 * tentativas da ação pela perícia gravada e, na primeira, se gastam os
 * 2 PA. `aviso` vem quando a tentativa valeu e os PA não foram gastos.
 */
export async function tentarAcessoAction(params: {
  campaignId: string; portaId: string; tokenId: string; mecanica: boolean; combinacao: number[]; auxilios: number;
}): Promise<Resultado<PortaDepois & { aviso?: string }>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  if (!Array.isArray(params.combinacao) || !params.combinacao.every(Number.isInteger)) return { ok: false, erro: "Combinação inválida." };
  const operador = await lerOperador(params.campaignId, params.tokenId, params.mecanica === true);
  if (!operador) return { ok: false, erro: "Este token não é seu." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_tentar_acesso", {
    p_abertura_id: params.portaId, p_token_id: params.tokenId, p_combinacao: params.combinacao,
    p_max: tentativasPorAcao(operador.nivel, params.auxilios),
  });
  if (error) return { ok: false, erro: error.message };
  const dados = portaDepois(data);
  if (!dados) return { ok: false, erro: "Resposta inválida do servidor." };
  // Token sem ficha não tem PA para gastar.
  if ((data as { nova?: unknown }).nova !== true || !operador.temFicha) return { ok: true, dados };
  const pa = await mutateSelectedTokenHudAction({
    campaignId: params.campaignId, tokenId: params.tokenId, mutation: { type: "pa", delta: ACCESS_ACTION_PA },
  }).catch(() => ({ ok: false }));
  return { ok: true, dados: pa.ok ? dados : { ...dados, aviso: `Os ${ACCESS_ACTION_PA} PA não foram gastos na ficha.` } };
}

export async function encerrarAcessoAction(params: { campaignId: string; portaId: string; tokenId: string }): Promise<Resultado<PortaDepois>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_encerrar_acesso", { p_abertura_id: params.portaId, p_token_id: params.tokenId });
  if (error) return { ok: false, erro: error.message };
  const dados = portaDepois(data);
  return dados ? { ok: true, dados } : { ok: false, erro: "Resposta inválida do servidor." };
}
