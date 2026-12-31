"use server";

/**
 * Personagem sem campanha, do lado do dono: levar para uma campanha da
 * qual participa. Entra direto, sem pedido ao narrador
 * (`entrar_personagem_na_campanha`, migration 20261204150000). Cancelar
 * pedido continua para pedidos feitos antes dessa mudança.
 */

import { lerAjustes } from "@/lib/campaign/ajustes";
import "server-only";
import { revalidatePath } from "next/cache";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { cancelCharacterJoin, enterCharacterIntoCampaign } from "@/lib/character/storage";

type Resultado = { ok: true; entrouDireto?: boolean } | { ok: false; erro: string };

const mensagem = (e: unknown, padrao: string) => (e instanceof Error ? e.message.replace(/^[^:]+: /, "") : padrao);

export async function enviarParaCampanhaAction(characterId: string, campaignId: string): Promise<Resultado> {
  const acesso = await resolveCampaignAccess(campaignId);
  if (acesso.kind !== "ok") return { ok: false, erro: acesso.kind === "no_session" ? "Sessão expirada." : "Você não participa desta campanha." };
  if (acesso.role === "player" && !lerAjustes(acesso.campaign.ajustes).aceitaTrazidos) {
    return { ok: false, erro: "Esta campanha não aceita personagens de outras campanhas." };
  }
  try {
    await enterCharacterIntoCampaign(characterId, campaignId);
    revalidatePath("/mesas/personagens");
    return { ok: true, entrouDireto: true };
  } catch (e) {
    return { ok: false, erro: mensagem(e, "Falha ao enviar o personagem.") };
  }
}

export async function cancelarPedidoAction(characterId: string): Promise<Resultado> {
  try {
    await cancelCharacterJoin(characterId);
    revalidatePath("/mesas/personagens");
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagem(e, "Falha ao cancelar o pedido.") };
  }
}
