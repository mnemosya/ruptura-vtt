"use server";

import { getScopedTableClient } from "../auth/scopedClient";
import { resolveCampaignAccess } from "./access";
import type { DocHandout } from "./narrativeActions";

/**
 * Handouts na mesa (Organizador, fase 7): o lado do jogador e o pino no
 * mapa. O jogador nunca lê a página do narrador: as funções do banco
 * (migration 20261206230000) conferem se um personagem dele tem o handout.
 */

type Resultado<T> = { ok: true; data: T } | { ok: false; error: string };
const FALHA = "Não foi possível completar a operação. Atualize e tente de novo.";
const mensagem = (e: unknown) => {
  const m = e instanceof Error ? e.message : (e as { message?: string })?.message;
  return m && /narrador|não está mais no mapa|Handout não encontrado|Cena não encontrada/.test(m) ? m : FALHA;
};

async function exigirMembro(campaignId: string) {
  const a = await resolveCampaignAccess(campaignId);
  if (a.kind !== "ok") throw new Error("Você não tem acesso a esta campanha.");
  return a;
}

/** Nomes dos personagens (o jogador lê as fichas que controla). */
async function nomesDe(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const client = await getScopedTableClient();
  const { data } = await client.from("characters").select("id,name").in("id", ids);
  return Object.fromEntries((data ?? []).map((c) => [c.id as string, (c.name as string) ?? ""]));
}

export interface MeuHandout {
  entryId: string;
  titulo: string;
  pele: string;
  /** Nomes dos meus personagens que têm. */
  com: string[];
  modo: "mostrado" | "entregue" | "liberado" | "mapa" | "aberto";
  em: string;
  visto: boolean;
  sessao: number | null;
}

/** Handouts que algum personagem meu tem, do mais novo ao mais velho. */
export async function meusHandouts(campaignId: string): Promise<Resultado<MeuHandout[]>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("handout_meus", { p_campaign_id: campaignId });
    if (error) throw error;
    const linhas = (data ?? []) as { entry_id: string; titulo: string | null; pele: string | null; personagens: string[]; modo: string | null; recebido_em: string; visto: boolean; sessao_numero: number | null }[];
    const nomes = await nomesDe([...new Set(linhas.flatMap((l) => l.personagens))]);
    return {
      ok: true,
      data: linhas.map((l) => ({
        entryId: l.entry_id, titulo: l.titulo?.trim() || "Sem título", pele: l.pele ?? "papel",
        com: l.personagens.map((p) => nomes[p]).filter((x): x is string => !!x),
        modo: (l.modo ?? "entregue") as MeuHandout["modo"], em: l.recebido_em, visto: l.visto, sessao: l.sessao_numero,
      })),
    };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/**
 * O que os jogadores têm na mão, para a aba Arquivo do narrador: cada
 * handout que algum PJ recebeu, com quem está e como chegou por último.
 * A posse só é legível pelo dono da campanha (política da migration
 * 20261206220000).
 */
export async function handoutsDaMesa(campaignId: string): Promise<Resultado<MeuHandout[]>> {
  try {
    const a = await exigirMembro(campaignId);
    if (a.role !== "narrator") throw new Error("Só o narrador vê os handouts da mesa.");
    const client = await getScopedTableClient();
    const [posse, pjs] = await Promise.all([
      client.from("campaign_handout_posse").select("entry_id,character_id,entrega_id,recebido_em")
        .eq("campaign_id", campaignId).order("recebido_em", { ascending: false }),
      client.rpc("handout_pjs_da_campanha", { p_campaign_id: campaignId }),
    ]);
    if (posse.error) throw posse.error;
    if (pjs.error) throw pjs.error;
    const ativos = new Set(((pjs.data ?? []) as unknown[]).map((x) => (typeof x === "string" ? x : String((x as Record<string, unknown>).handout_pjs_da_campanha ?? ""))));
    const linhas = ((posse.data ?? []) as { entry_id: string; character_id: string; entrega_id: string | null; recebido_em: string }[])
      .filter((l) => ativos.has(l.character_id));
    if (!linhas.length) return { ok: true, data: [] };

    const ids = [...new Set(linhas.map((l) => l.entry_id))];
    const [paginas, entregas, nomes] = await Promise.all([
      client.from("campaign_narrative_entries").select("id,titulo,handout").in("id", ids),
      client.from("campaign_handout_entregas").select("id,modo,session_id").eq("campaign_id", campaignId).in("entry_id", ids),
      nomesDe([...new Set(linhas.map((l) => l.character_id))]),
    ]);
    if (paginas.error) throw paginas.error;
    if (entregas.error) throw entregas.error;
    const pagina = new Map((paginas.data ?? []).map((p) => [p.id as string, p as { titulo: string | null; handout: { pele?: string } | null }]));
    const entrega = new Map((entregas.data ?? []).map((e) => [e.id as string, e as { modo: MeuHandout["modo"]; session_id: string | null }]));
    const sessoes = new Map<string, number | null>();
    await Promise.all([...new Set((entregas.data ?? []).map((e) => e.session_id as string | null).filter((x): x is string => !!x))]
      .map(async (s) => { const r = await client.rpc("handout_sessao_numero", { p_session: s }); sessoes.set(s, (r.data as number | null) ?? null); }));

    return {
      ok: true,
      data: ids.map((id) => {
        // Já vem do mais novo ao mais velho: a primeira é a entrega mais recente.
        const minhas = linhas.filter((l) => l.entry_id === id);
        const ultima = minhas[0]!;
        const en = ultima.entrega_id ? entrega.get(ultima.entrega_id) : undefined;
        const p = pagina.get(id);
        return {
          entryId: id, titulo: p?.titulo?.trim() || "Sem título", pele: p?.handout?.pele ?? "papel",
          com: minhas.map((l) => nomes[l.character_id]).reverse().filter((x): x is string => !!x),
          modo: en?.modo ?? "entregue", em: ultima.recebido_em, visto: true,
          sessao: en?.session_id ? sessoes.get(en.session_id) ?? null : null,
        };
      }),
    };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Quem tem o handout mostra ao grupo: todos os personagens passam a ter. */
export async function mostrarHandoutAoGrupo(campaignId: string, entryId: string): Promise<Resultado<null>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("handout_repassar", { p_entry: entryId, p_para: [], p_grupo: true });
    // 22023: todos já têm.
    if (error && error.code !== "22023") throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** O documento atual, para quem tem (ou para o narrador). */
export async function lerHandout(campaignId: string, entryId: string): Promise<Resultado<{ titulo: string; handout: DocHandout; com: string[] } | null>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("handout_ler", { p_entry: entryId });
    if (error) throw error;
    const l = ((data ?? []) as { titulo: string | null; handout: DocHandout | null; personagens: string[] }[])[0];
    if (!l?.handout) return { ok: true, data: null };
    const nomes = await nomesDe(l.personagens);
    return { ok: true, data: { titulo: l.titulo?.trim() || "Sem título", handout: l.handout, com: l.personagens.map((p) => nomes[p]).filter((x): x is string => !!x) } };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

export async function marcarHandoutsVistos(campaignId: string, entryIds: string[]): Promise<Resultado<null>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("handout_marcar_visto", { p_campaign_id: campaignId, p_entries: entryIds });
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

// ── Pino de handout no mapa ─────────────────────────────────────────

export interface PinoHandout {
  id: string;
  entryId: string;
  titulo: string;
  pele: string;
  q: number;
  r: number;
  visivel: boolean;
  /** Nomes de quem abriu pelo pino (só o narrador recebe). */
  abriram: string[];
  /** Algum personagem meu já tem este handout. */
  euTenho: boolean;
}

export async function pinosDaCena(campaignId: string, sceneId: string): Promise<Resultado<PinoHandout[]>> {
  try {
    const a = await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("handout_pinos_da_cena", { p_scene: sceneId });
    if (error) throw error;
    const linhas = (data ?? []) as { id: string; entry_id: string; titulo: string | null; pele: string | null; q: number; r: number; visivel: boolean; abriram: string[]; eu_tenho: boolean }[];
    const narrador = a.kind === "ok" && a.role === "narrator";
    const nomes = narrador ? await nomesDe([...new Set(linhas.flatMap((l) => l.abriram))]) : {};
    return {
      ok: true,
      data: linhas.map((l) => ({
        id: l.id, entryId: l.entry_id, titulo: l.titulo?.trim() || "Sem título", pele: l.pele ?? "papel", q: l.q, r: l.r, visivel: l.visivel,
        abriram: narrador ? l.abriram.map((p) => nomes[p]).filter((x): x is string => !!x) : [], euTenho: l.eu_tenho,
      })),
    };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

export async function porPino(campaignId: string, entryId: string, sceneId: string, q: number, r: number): Promise<Resultado<string>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("handout_pino_por", { p_entry: entryId, p_scene: sceneId, p_q: q, p_r: r });
    if (error) throw error;
    return { ok: true, data: data as string };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** `visivel` true/false mostra ou esconde; null tira do mapa. */
export async function mudarPino(campaignId: string, pinoId: string, visivel: boolean | null): Promise<Resultado<null>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("handout_pino_mudar", { p_pino: pinoId, p_visivel: visivel });
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Jogador abre pelo pino: o personagem dele guarda o handout. */
export async function abrirPino(campaignId: string, pinoId: string): Promise<Resultado<string>> {
  try {
    await exigirMembro(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("handout_abrir_pino", { p_pino: pinoId });
    if (error) throw error;
    return { ok: true, data: data as string };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}
