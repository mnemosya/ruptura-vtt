"use server";

/** Grava a moldura do token (`token_moldura`) no payload do personagem — usado pela Forja ao selar. */

import { normalizeCharacter } from "@/lib/character";
import { getCharacter, updateCharacterSheetPayload } from "@/lib/character/storage";
import type { EstiloToken } from "@/lib/vtt/estiloToken";

export async function gravarEstiloTokenAction(characterId: string, estilo: EstiloToken): Promise<{ ok: boolean; erro?: string }> {
  try {
    const record = await getCharacter(characterId);
    if (!record) return { ok: false, erro: "Personagem não encontrado." };
    const atual = normalizeCharacter(record.payload);
    await updateCharacterSheetPayload(characterId, { ...atual, token_moldura: { moldura: estilo.moldura, cor: estilo.cor, brilho: estilo.brilho, ...(estilo.olhos ? { olhos: estilo.olhos } : {}) } });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Não foi possível gravar a moldura." };
  }
}
