"use server";

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { LANTERNAS, type Lanterna, lanternasDe, type LanternasDoPersonagem } from "@/lib/character/lanternas";
import type { PontoAxial } from "../dominio/escalaMapa";
import { obterControleAction } from "./sceneActions";

type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: string };

/** Que lanternas cada personagem carrega. O jogador só recebe os que controla. */
export async function lerLanternasAction(campaignId: string, ids: string[]): Promise<Resultado<Record<string, LanternasDoPersonagem>>> {
  const acesso = await resolveCampaignAccess(campaignId);
  if (acesso.kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  let pedidos = [...new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [])].slice(0, 300);
  if (acesso.role !== "narrator") {
    const controle = await obterControleAction(campaignId);
    const meus = controle.ok ? controle.dados?.controlledCharacterIds ?? [] : [];
    pedidos = pedidos.filter((id) => meus.includes(id));
  }
  if (!pedidos.length) return { ok: true, dados: {} };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("characters").select("id, inventario:payload->inventario").eq("campaign_id", campaignId).in("id", pedidos);
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: Object.fromEntries((data ?? []).map((c) => [String(c.id), lanternasDe(c.inventario)])) };
}

type LuzGravada = { camadas: Record<string, unknown>; revision: number };
async function usarLuz(campaignId: string, rpc: string, args: Record<string, unknown>, semRpc: string): Promise<Resultado<LuzGravada>> {
  if ((await resolveCampaignAccess(campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc(rpc, args);
  if (error) return { ok: false, erro: error.code === "PGRST202" || error.code === "42883" ? semRpc : error.message };
  const d = data as Partial<LuzGravada> | null;
  return d?.camadas ? { ok: true, dados: { camadas: d.camadas, revision: Number(d.revision) || 0 } } : { ok: false, erro: "Resposta inválida do servidor." };
}

/** O jogador usa o interruptor da sala em que o token está. O banco confere o token e a distância até a porta. */
export async function usarInterruptorAction(params: {
  campaignId: string; portaId: string; tokenId: string; ponto: PontoAxial; ligar: boolean;
}): Promise<Resultado<LuzGravada>> {
  return usarLuz(params.campaignId, "vtt_usar_interruptor", {
    p_abertura_id: params.portaId, p_token_id: params.tokenId, p_ponto: { q: Number(params.ponto?.q), r: Number(params.ponto?.r) }, p_ligar: params.ligar === true,
  }, "O banco ainda não deixa o jogador usar o interruptor.");
}

/** O jogador acende ou apaga a lanterna do próprio token. O banco confere o token e o item. */
export async function usarLanternaAction(params: {
  campaignId: string; tokenId: string; qual: Lanterna; ligada: boolean;
}): Promise<Resultado<LuzGravada>> {
  if (!LANTERNAS.includes(params.qual)) return { ok: false, erro: "Lanterna inválida." };
  return usarLuz(params.campaignId, "vtt_usar_lanterna", { p_token_id: params.tokenId, p_qual: params.qual, p_ligada: params.ligada === true }, "O banco ainda não deixa o jogador usar a lanterna.");
}
