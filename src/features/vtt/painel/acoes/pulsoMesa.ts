"use server";

/**
 * PULSO DA MESA — o mínimo para saber se algo guardado no navegador
 * ficou velho, sem buscar a coisa em si:
 *
 *   · `conteudo`: carimbo do conteúdo próprio da campanha (override e
 *     homebrew publicados). Mudou → os catálogos da ficha são relidos.
 *   · `retratos`: o id da imagem de avatar de cada personagem pedido.
 *     Mudou → o chat pede aquele retrato de novo.
 *
 * São duas consultas pequenas. O que cada pessoa pode VER continua
 * decidido nas leituras de verdade (`retratos`, catálogos); daqui sai só
 * "mudou ou não".
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { getAdminSupabaseClient } from "@/lib/supabase/adminClient";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "./comum";

export interface PulsoDaMesa {
  conteudo: string;
  retratos: Record<string, string | null>;
}

const MAX_IDS = 100;

export async function lerPulsoDaMesaAction(
  campaignId: string,
  characterIds: string[],
): Promise<ResultadoPainel<PulsoDaMesa>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  const ids = Array.from(new Set((characterIds ?? []).filter((id) => typeof id === "string" && id.length > 0))).slice(0, MAX_IDS);

  try {
    const client = await getScopedTableClient();
    const admin = getAdminSupabaseClient();
    const [conteudo, personagens] = await Promise.all([
      client.from("campaign_content_documents").select("id, updated_at").eq("campaign_id", campaignId).eq("status", "published"),
      ids.length && admin
        ? admin.from("characters").select("id, avatar_image_id").eq("campaign_id", campaignId).in("id", ids)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (conteudo.error) throw new Error(conteudo.error.message);
    if (personagens.error) throw new Error(personagens.error.message);

    const linhas = (conteudo.data ?? []) as { id: string; updated_at: string }[];
    const ultimo = linhas.reduce((m, l) => (l.updated_at > m ? l.updated_at : m), "");
    const retratos: Record<string, string | null> = {};
    for (const l of (personagens.data ?? []) as { id: string; avatar_image_id: string | null }[]) retratos[l.id] = l.avatar_image_id;
    return { ok: true, dados: { conteudo: `${linhas.length}:${ultimo}`, retratos } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao conferir a mesa.") };
  }
}
