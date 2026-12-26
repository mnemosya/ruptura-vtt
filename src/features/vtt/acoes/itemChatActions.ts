"use server";

/**
 * "Enviar ao chat" de uma arma ou item, pela janela de descrição do
 * combate. Como na magia, o navegador só diz qual: o texto é relido aqui.
 */

import { getItem } from "@/lib/content/queries";
import { normalizeItemContent } from "@/lib/character/inventory";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { addLog } from "@/lib/table/storage";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "../painel/acoes/comum";

export async function enviarItemAoChatAction(campaignId: string, slug: string, characterId: string | null): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const doc = await getItem(slug);
    if (!doc) return { ok: false, erro: "Item não encontrado." };
    const cru = doc.payload as Record<string, unknown>, m = normalizeItemContent(cru);
    const campos = (cru.estatisticas as { campos_tabela?: Record<string, unknown> } | undefined)?.campos_tabela ?? {};
    let autor: string | null = null;
    if (characterId) {
      const personagem = await getCharacterForCampaign(campaignId, characterId);
      if (!personagem || personagem.archived_at) return { ok: false, erro: "Você não pode enviar como este personagem." };
      autor = personagem.id;
    }
    const estatisticas = ["Dano", "Munição", "Mãos", "Propriedades"].flatMap((rotulo) => {
      const valor = campos[rotulo];
      return typeof valor === "string" && valor.trim() ? [{ rotulo, valor: valor.trim() }] : [];
    });
    await addLog({
      campaignId,
      characterId: autor ?? undefined,
      type: "compendio_compartilhado",
      visibility: "public",
      payload: {
        categoria: "itens", categoriaRotulo: m.categoria_label ?? "Item", slug: m.slug, nome: m.nome,
        origem: "oficial", origemRotulo: "Livro RUPTURA", tags: [],
        estatisticas, descricao: m.descricao_curta?.replace(/\*\*/g, "") ?? null, source: "vtt_combate",
      },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao enviar ao chat.") };
  }
}
