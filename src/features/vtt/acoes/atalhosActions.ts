"use server";

/** A ordem dos atalhos do combate, guardada na ficha do personagem. */

import "server-only";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { mensagemDeErro, type ResultadoPainel } from "../painel/acoes/comum";
import { lerAtalhos } from "../combate/arsenal";
import { manda, mudarFicha, quemPede } from "./trocaServidor";

export async function guardarAtalhosAction(campaignId: string, characterId: string, chaves: string[]): Promise<ResultadoPainel> {
  const v = await quemPede(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  if (!manda(v.quem, characterId)) return { ok: false, erro: "Você não controla este personagem." };
  try {
    const personagem = await getCharacterForCampaign(campaignId, characterId);
    if (!personagem || personagem.archived_at) return { ok: false, erro: "Personagem indisponível." };
    const atalhos = lerAtalhos(chaves);
    await mudarFicha(campaignId, characterId, (c) => ({ ...c, atalhos_combate: atalhos }));
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "O atalho não foi guardado.") };
  }
}
