"use server";

import { getScopedTableClient } from "../auth/scopedClient";
import { resolveCampaignAccess } from "./access";
import type { Blocos } from "./narrativeActions";

/**
 * Aba Arquivo do jogador (PRD, Parte 7). As páginas chegam pela política
 * de leitura de sempre: só as Públicas que esta conta pode ler. Sessões e
 * handouts ficam de fora daqui (handout vem de `meusHandouts`).
 * Novo e Mudou vêm de `campaign_narrative_leituras` (migration 20261207120000).
 */

type Resultado<T> = { ok: true; data: T } | { ok: false; error: string };
const FALHA = "Não foi possível abrir o arquivo. Atualize e tente de novo.";
const TIPOS = ["npc", "lugar", "anotacao"] as const;
export type TipoArquivo = (typeof TIPOS)[number];

async function exigirMembro(campaignId: string) {
  const a = await resolveCampaignAccess(campaignId);
  if (a.kind !== "ok") throw new Error("Você não tem acesso a esta campanha.");
  return a;
}

export interface PaginaArquivo {
  id: string;
  tipo: TipoArquivo;
  titulo: string;
  parent_id: string | null;
  /** Página de personagem de jogador (senão, PN). */
  pj: boolean;
  /** Ficha ligada à página: só o narrador recebe. */
  fichaId: string | null;
  /** Texto puro, para a busca. */
  corpo: string;
  novo: boolean;
  mudou: boolean;
}

export async function arquivoDoJogador(campaignId: string): Promise<Resultado<PaginaArquivo[]>> {
  try {
    const a = await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const [p, l, pjs] = await Promise.all([
      client.from("campaign_narrative_entries").select("id,tipo,titulo,parent_id,character_id,corpo,versao,atualizado_em")
        .eq("campaign_id", campaignId).eq("publica", true).is("excluida_em", null).in("tipo", [...TIPOS])
        .order("atualizado_em", { ascending: false }),
      client.from("campaign_narrative_leituras").select("entry_id,versao").eq("campaign_id", campaignId).eq("user_id", a.user.id),
      client.rpc("handout_pjs_da_campanha", { p_campaign_id: campaignId }),
    ]);
    if (p.error) throw p.error;
    const lidas = new Map((l.data ?? []).map((r) => [r.entry_id as string, r.versao as number]));
    const pj = new Set(((pjs.data ?? []) as unknown[]).map((x) => (typeof x === "string" ? x : String((x as Record<string, unknown>).handout_pjs_da_campanha ?? ""))));
    const linhas = (p.data ?? []) as { id: string; tipo: TipoArquivo; titulo: string | null; parent_id: string | null; character_id: string | null; corpo: string | null; versao: number }[];
    const ids = new Set(linhas.map((r) => r.id));
    return {
      ok: true,
      data: linhas.map((r) => ({
        id: r.id, tipo: r.tipo, titulo: r.titulo?.trim() || "Sem título",
        // A de fora que o jogador não lê: a de dentro sobe para a raiz.
        parent_id: r.parent_id && ids.has(r.parent_id) ? r.parent_id : null,
        pj: !!r.character_id && pj.has(r.character_id),
        fichaId: a.role === "narrator" ? r.character_id : null,
        corpo: r.corpo ?? "",
        novo: !lidas.has(r.id),
        mudou: lidas.has(r.id) && (lidas.get(r.id) ?? 0) < r.versao,
      })),
    };
  } catch {
    return { ok: false, error: FALHA };
  }
}

export interface LeituraPagina {
  id: string;
  tipo: TipoArquivo;
  titulo: string;
  blocos: Blocos | null;
  /** Editada desde a última leitura: índices dos blocos novos ou alterados. */
  mudou: boolean;
  alterados: number[];
  mencionadaEm: { id: string; titulo: string; tipo: TipoArquivo }[];
}

/** Abre a página, marca como lida e diz o que mudou desde a leitura anterior. */
export async function lerPaginaArquivo(campaignId: string, id: string): Promise<Resultado<LeituraPagina>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { data: pg, error } = await client.from("campaign_narrative_entries").select("id,tipo,titulo,blocos,versao,publica")
      .eq("campaign_id", campaignId).eq("id", id).is("excluida_em", null).maybeSingle();
    if (error) throw error;
    if (!pg || !pg.publica || !(TIPOS as readonly string[]).includes(pg.tipo as string)) return { ok: false, error: "Esta página não está mais no arquivo." };
    const [marca, men] = await Promise.all([
      client.rpc("narrativa_marcar_lida", { p_entry: id }),
      client.rpc("narrativa_mencionada_em", { p_campaign_id: campaignId, p_alvo: id }),
    ]);
    const antes = ((marca.data ?? []) as { versao_antes: number | null; blocos_antes: Blocos | null }[])[0];
    const blocos = (pg.blocos as Blocos | null) ?? null;
    const mudou = !!antes && antes.versao_antes != null && antes.versao_antes < (pg.versao as number);
    let alterados: number[] = [];
    if (mudou) {
      const vistos = new Set((antes?.blocos_antes?.content ?? []).map((b) => JSON.stringify(b)));
      alterados = (blocos?.content ?? []).map((b, i) => (vistos.has(JSON.stringify(b)) ? -1 : i)).filter((i) => i >= 0);
    }
    const mencoes = ((men.data ?? []) as { id: string; tipo: string; titulo: string | null; publica: boolean }[])
      .filter((m) => m.publica && (TIPOS as readonly string[]).includes(m.tipo))
      .map((m) => ({ id: m.id, titulo: m.titulo?.trim() || "Sem título", tipo: m.tipo as TipoArquivo }));
    return { ok: true, data: { id, tipo: pg.tipo as TipoArquivo, titulo: (pg.titulo as string | null)?.trim() || "Sem título", blocos, mudou, alterados, mencionadaEm: mencoes } };
  } catch {
    return { ok: false, error: FALHA };
  }
}
