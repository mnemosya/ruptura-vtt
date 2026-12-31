"use server";

import { getScopedTableClient } from "../auth/scopedClient";
import { resolveCampaignAccess } from "./access";
import { garantirPaginasDePersonagens, lerFichasDaCampanha, type Ficha } from "./fichasDoOrganizador";
import { listCampaignRoster } from "../table/storage";
import { listCharacterControllers, listCharactersForNarratorCampaign } from "../character/storage";
import { seguirSem } from "../logger";

/**
 * Organizador da campanha (PRD_ORGANIZADOR_DA_CAMPANHA).
 *
 * Cada menu é uma lista de páginas. A página é um documento livre com
 * uma visibilidade (Privada ou Pública, para a mesa toda ou escolhidos),
 * pode ficar dentro de outra (Lugares e Anotações, até 3 níveis), pode
 * ser fixada no topo e vai para a lixeira por 30 dias antes de sumir.
 *
 * Nada aqui decide quem vê o quê: a RLS (`narrativa_pode_ver_valores`)
 * faz isso. As regras de árvore, lixeira e visibilidade também vivem no
 * banco (migration 20261206120000), para não existirem duas versões.
 */

export type MenuOrganizador = "sessao" | "npc" | "handout" | "lugar" | "anotacao";
export type OrdemLista = "recentes" | "az";

/** O que a lista precisa de cada página — sem o texto. */
export interface PaginaResumo {
  id: string;
  tipo: MenuOrganizador;
  titulo: string | null;
  parent_id: string | null;
  publica: boolean;
  fixada_em: string | null;
  atualizado_em: string;
  criado_em: string;
  acontecida_em: string | null;
  online_session_id: string | null;
  character_id: string | null;
  /** Sessão zero ou teste: fica na lista, sem número (PRD 2.5). */
  nao_conta: boolean;
  /** A ficha desta página foi excluída (PRD 5.7): o cabeçalho avisa. */
  ficha_excluida: boolean;
}

/** Sessão online por trás da página de sessão: hora de fim, ao vivo, quantos estavam. */
export interface InfoSessao {
  inicio: string;
  fim: string | null;
  aoVivo: boolean;
  manual: boolean;
  presentes: number;
}

/** Documento do editor de blocos (JSON do TipTap). `corpo` guarda o texto puro, para a busca. */
export type Blocos = { type: "doc"; content?: unknown[] };

/** Documento de um handout (PRD 6.2): pele, ajustes, campos soltos e partes. */
export interface DocHandout {
  pele: string;
  aj: Record<string, string>;
  f: Record<string, string | null>;
  doc: { k: string; x?: string; r?: string; t?: string; v?: string; w?: string; lado?: string; apagada?: boolean; antes?: string }[];
}

export interface Pagina extends PaginaResumo {
  corpo: string | null;
  blocos: Blocos | null;
  handout: DocHandout | null;
  /** Retrato de PN sem ficha (arquivo da campanha). */
  retrato_image_id: string | null;
  versao: number;
  /** Lista de exceções: vazia com `publica` = a mesa toda. */
  escolhidos: string[];
}

export interface PaginaNaLixeira {
  id: string;
  tipo: MenuOrganizador;
  titulo: string | null;
  corpo: string | null;
  excluida_em: string;
  parent_id: string | null;
  /** Páginas que foram excluídas junto (as de dentro). */
  dentro: number;
  /** Título da página de fora, se ela ainda existe. */
  fora: string | null;
}

type Resultado<T> = { ok: true; data: T } | { ok: false; error: string };
const FALHA = "Não foi possível completar a operação. Atualize e tente de novo.";
const RESUMO = "id,tipo,titulo,parent_id,publica,fixada_em,atualizado_em,criado_em,acontecida_em,online_session_id,character_id,nao_conta,ficha_excluida";

async function exigirNarrador(campaignId: string) {
  const access = await resolveCampaignAccess(campaignId);
  if (access.kind !== "ok" || access.role !== "narrator") {
    throw new Error("Só o narrador organiza a campanha.");
  }
  return access;
}

/** Mensagem do banco que pode ir para a tela (regras de árvore e permissão). */
function mensagem(e: unknown): string {
  const m = e instanceof Error ? e.message : (e as { message?: string })?.message;
  if (m && /níveis|dentro dela mesma|mesmo menu|Lugares e Anotações|narrador|Handout não encontrado|Escolha quem ainda/.test(m)) return m;
  return FALHA;
}

// ── Leitura ─────────────────────────────────────────────────────────

/** Todas as páginas fora da lixeira, mais a ordem escolhida em cada menu. */
export async function listarPaginas(campaignId: string): Promise<Resultado<{
  paginas: PaginaResumo[]; ordem: Partial<Record<MenuOrganizador, OrdemLista>>; campanha: string;
  sessoes: Record<string, InfoSessao>;
  /** Handouts: pele e quem tem (ids de personagem). */
  handouts: Record<string, { pele: string; quem: string[] }>;
}>> {
  try {
    const access = await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    // Toda ficha selada tem página (PRD 5.2); as que faltam nascem agora.
    await garantirPaginasDePersonagens(campaignId, access.user.id).catch(seguirSem("narrativeActions.garantirPaginasDePersonagens"));
    const [p, o, s] = await Promise.all([
      client.from("campaign_narrative_entries").select(RESUMO)
        .eq("campaign_id", campaignId).is("excluida_em", null)
        .order("atualizado_em", { ascending: false }),
      client.from("campaign_narrative_prefs").select("tipo,ordem")
        .eq("campaign_id", campaignId).eq("user_id", access.user.id),
      client.from("campaign_online_sessions").select("id,started_at,ended_at,manual").eq("campaign_id", campaignId),
    ]);
    const [hp, hq] = await Promise.all([
      client.from("campaign_narrative_entries").select("id,pele:handout->>pele").eq("campaign_id", campaignId).eq("tipo", "handout"),
      client.from("campaign_handout_posse").select("entry_id,character_id").eq("campaign_id", campaignId),
    ]);
    const handouts: Record<string, { pele: string; quem: string[] }> = {};
    for (const r of (hp.data ?? []) as unknown as { id: string; pele: string | null }[]) handouts[r.id] = { pele: r.pele ?? "papel", quem: [] };
    for (const r of hq.data ?? []) handouts[r.entry_id as string]?.quem.push(r.character_id as string);
    if (p.error) throw p.error;
    const ordem: Partial<Record<MenuOrganizador, OrdemLista>> = {};
    for (const r of (o.data ?? []) as { tipo: MenuOrganizador; ordem: OrdemLista }[]) ordem[r.tipo] = r.ordem;
    const paginas = (p.data ?? []) as PaginaResumo[];
    const online = (s.data ?? []) as { id: string; started_at: string; ended_at: string | null; manual: boolean }[];
    const contagem = new Map<string, number>();
    if (online.length) {
      const { data: part } = await client.from("campaign_session_participants").select("session_id")
        .in("session_id", online.map((x) => x.id)).eq("incluido", true);
      for (const r of part ?? []) contagem.set(r.session_id as string, (contagem.get(r.session_id as string) ?? 0) + 1);
    }
    const porSessao = new Map(online.map((x) => [x.id, x]));
    const sessoes: Record<string, InfoSessao> = {};
    for (const pg of paginas) {
      const x = pg.online_session_id ? porSessao.get(pg.online_session_id) : null;
      if (x) sessoes[pg.id] = { inicio: x.started_at, fim: x.ended_at, aoVivo: !x.ended_at, manual: x.manual, presentes: contagem.get(x.id) ?? 0 };
    }
    return { ok: true, data: { paginas, ordem, campanha: access.campaign.name, sessoes, handouts } };
  } catch (e) {
    return { ok: false, error: mensagem(e) === FALHA ? "Não foi possível carregar o Organizador." : mensagem(e) };
  }
}

export async function lerPagina(campaignId: string, id: string): Promise<Resultado<Pagina>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const [p, v] = await Promise.all([
      client.from("campaign_narrative_entries").select(`${RESUMO},corpo,blocos,versao,handout,retrato_image_id`)
        .eq("campaign_id", campaignId).eq("id", id).maybeSingle(),
      client.from("campaign_narrative_visibility").select("user_id").eq("entry_id", id),
    ]);
    if (p.error) throw p.error;
    if (!p.data) return { ok: false, error: "Esta página não existe mais." };
    return { ok: true, data: { ...(p.data as Omit<Pagina, "escolhidos">), escolhidos: (v.data ?? []).map((r) => r.user_id as string) } };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Busca no título e no texto, sem acento nem maiúscula. Sem `tipo`, nos cinco menus. */
/** Pedaço do trecho de "Mencionada em": texto, ou a menção (que a tela mostra com o nome atual). */
export type PedacoTrecho = { t: string } | { m: { alvo: string; id: string; nome: string } };

export interface Mencao extends PaginaResumo {
  trecho: PedacoTrecho[];
}

type No = { type?: string; text?: string; attrs?: Record<string, unknown>; content?: No[] };

/** O bloco de texto em volta da primeira menção a `alvo`, cortado a ~70 letras de cada lado. */
function trechoDe(doc: No, alvo: string): PedacoTrecho[] {
  let achado: No | null = null;
  const procurar = (n: No): boolean => {
    if (n.content?.some((c) => c.type === "mencao" && c.attrs?.id === alvo)) { achado = n; return true; }
    return (n.content ?? []).some(procurar);
  };
  procurar(doc);
  const bloco = achado as No | null;
  if (!bloco) return [];
  const pedacos: PedacoTrecho[] = (bloco.content ?? []).map((c) => (c.type === "mencao"
    ? { m: { alvo: String(c.attrs?.alvo ?? "pagina"), id: String(c.attrs?.id ?? ""), nome: String(c.attrs?.nome ?? "") } }
    : { t: c.type === "hardBreak" ? " " : c.text ?? "" }));
  const i = pedacos.findIndex((x) => "m" in x && x.m.id === alvo);
  const LADO = 70;
  let antes = 0;
  for (let k = i - 1; k >= 0; k--) {
    const x = pedacos[k];
    const n = "t" in x ? x.t.length : x.m.nome.length;
    if (antes + n > LADO && "t" in x) { pedacos[k] = { t: `…${x.t.slice(x.t.length - (LADO - antes)).replace(/^\S*\s/, "")}` }; pedacos.splice(0, k); break; }
    antes += n;
  }
  const j = pedacos.findIndex((x) => "m" in x && x.m.id === alvo);
  let depois = 0;
  for (let k = j + 1; k < pedacos.length; k++) {
    const x = pedacos[k];
    const n = "t" in x ? x.t.length : x.m.nome.length;
    if (depois + n > LADO && "t" in x) { pedacos[k] = { t: `${x.t.slice(0, LADO - depois).replace(/\s\S*$/, "")}…` }; pedacos.splice(k + 1); break; }
    depois += n;
  }
  return pedacos;
}

/** "Mencionada em" (PRD 4.4): as páginas que citam `alvoId` (página ou cena), com o trecho. */
export async function mencionadaEm(campaignId: string, alvoId: string): Promise<Resultado<Mencao[]>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("narrativa_mencionada_em", { p_campaign_id: campaignId, p_alvo: alvoId });
    if (error) throw error;
    const linhas = (data ?? []) as (PaginaResumo & { blocos: No | null })[];
    return {
      ok: true,
      data: linhas.map(({ blocos, ...r }) => {
        const resumo = Object.fromEntries(RESUMO.split(",").map((k) => [k, (r as Record<string, unknown>)[k]])) as unknown as PaginaResumo;
        return { ...resumo, trecho: blocos ? trechoDe(blocos, alvoId) : [] };
      }),
    };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Primeiras linhas de uma página, para a prévia da menção. */
export async function previaPagina(campaignId: string, id: string): Promise<Resultado<string>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_narrative_entries").select("corpo").eq("campaign_id", campaignId).eq("id", id).maybeSingle();
    if (error) throw error;
    const t = String(data?.corpo ?? "").replace(/\s+/g, " ").trim();
    return { ok: true, data: t.length > 160 ? `${t.slice(0, 160).replace(/\s\S*$/, "")}…` : t };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

export async function buscarPaginas(
  campaignId: string, termo: string, tipo?: MenuOrganizador,
): Promise<Resultado<PaginaResumo[]>> {
  try {
    await exigirNarrador(campaignId);
    const t = termo.trim();
    if (!t) return { ok: true, data: [] };
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("narrativa_buscar", {
      p_campaign_id: campaignId, p_termo: t, p_tipo: tipo ?? null,
    });
    if (error) throw error;
    return { ok: true, data: (data ?? []) as PaginaResumo[] };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

// ── Escrita ─────────────────────────────────────────────────────────

export async function criarPagina(campaignId: string, tipo: MenuOrganizador, opcoes: {
  titulo?: string | null; parentId?: string | null; corpo?: string | null; blocos?: Blocos | null; handout?: DocHandout | null;
} = {}): Promise<Resultado<PaginaResumo>> {
  try {
    const access = await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_narrative_entries").insert({
      campaign_id: campaignId, tipo, titulo: opcoes.titulo?.trim() || null,
      corpo: opcoes.corpo ?? null, blocos: opcoes.blocos ?? null, parent_id: opcoes.parentId ?? null,
      handout: tipo === "handout" ? opcoes.handout ?? null : null,
      publica: false, criado_por: access.user.id,
      acontecida_em: tipo === "sessao" ? new Date().toISOString() : null,
    }).select(RESUMO).single();
    if (error) throw error;
    return { ok: true, data: data as PaginaResumo };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/**
 * Salva título e texto. `versao` é a que a tela carregou: se outra aba
 * salvou antes, nada é gravado e volta `conflito` (Parte 2, 3.7).
 */
export async function salvarPagina(campaignId: string, id: string, versao: number, campos: {
  titulo?: string | null; corpo?: string | null; blocos?: Blocos | null; handout?: DocHandout | null; retrato?: string | null;
}): Promise<{ ok: true; versao: number; atualizado_em: string } | { ok: false; conflito?: boolean; error: string }> {
  try {
    await exigirNarrador(campaignId);
    const patch: Record<string, unknown> = {};
    if (campos.titulo !== undefined) patch.titulo = campos.titulo?.trim() || null;
    if (campos.corpo !== undefined) patch.corpo = campos.corpo ?? null;
    if (campos.blocos !== undefined) patch.blocos = campos.blocos ?? null;
    if (campos.handout !== undefined) patch.handout = campos.handout ?? null;
    if (campos.retrato !== undefined) patch.retrato_image_id = campos.retrato ?? null;
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_narrative_entries")
      .update(patch).eq("id", id).eq("campaign_id", campaignId).eq("versao", versao)
      .select("versao,atualizado_em").maybeSingle();
    if (error) throw error;
    if (!data) return { ok: false, conflito: true, error: "Esta página mudou em outra aba." };
    return { ok: true, versao: data.versao as number, atualizado_em: data.atualizado_em as string };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/**
 * Privada, Pública para a mesa toda, ou Pública só para escolhidos —
 * uma RPC, uma transação: a lista nunca fica vazia por engano, o que
 * nesta modelagem revelaria a página para todos.
 */
export async function definirVisibilidade(
  campaignId: string, id: string, publica: boolean, escolhidos: string[] | null,
): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("narrativa_definir_visibilidade", {
      p_entry: id, p_publica: publica, p_user_ids: publica && escolhidos && escolhidos.length ? escolhidos : null,
    });
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

export async function fixarPagina(campaignId: string, id: string, fixar: boolean): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_narrative_entries")
      .update({ fixada_em: fixar ? new Date().toISOString() : null }).eq("id", id).eq("campaign_id", campaignId);
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Põe a página dentro de outra (ou na raiz, com `null`). O banco recusa 4º nível e ciclo. */
export async function moverPagina(campaignId: string, id: string, parentId: string | null): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_narrative_entries")
      .update({ parent_id: parentId }).eq("id", id).eq("campaign_id", campaignId);
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Cópia Privada, no mesmo lugar — é como se faz a versão que a mesa conhece. */
export async function duplicarPagina(campaignId: string, id: string): Promise<Resultado<PaginaResumo>> {
  const original = await lerPagina(campaignId, id);
  if (!original.ok) return original;
  const p = original.data;
  return criarPagina(campaignId, p.tipo === "sessao" ? "anotacao" : p.tipo, {
    titulo: `${p.titulo?.trim() || "Sem título"} (cópia)`,
    corpo: p.corpo,
    blocos: p.blocos,
    handout: p.handout,
    parentId: p.tipo === "sessao" ? null : p.parent_id,
  });
}

export async function definirOrdem(campaignId: string, tipo: MenuOrganizador, ordem: OrdemLista): Promise<Resultado<null>> {
  try {
    const access = await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_narrative_prefs")
      .upsert({ campaign_id: campaignId, user_id: access.user.id, tipo, ordem });
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/**
 * "Preparar a próxima sessão" (Parte 6, 7.2): abre "Preparo — Sessão N"
 * em Anotações, criando-a Privada e vazia se ainda não existe. N é o
 * número da próxima sessão: as sessões fora da lixeira, mais um.
 */
export async function prepararProximaSessao(campaignId: string): Promise<Resultado<PaginaResumo>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { count, error } = await client.from("campaign_narrative_entries")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId).eq("tipo", "sessao").is("excluida_em", null);
    if (error) throw error;
    const titulo = `Preparo — Sessão ${(count ?? 0) + 1}`;
    const existente = await client.from("campaign_narrative_entries").select(RESUMO)
      .eq("campaign_id", campaignId).eq("tipo", "anotacao").eq("titulo", titulo).is("excluida_em", null)
      .limit(1).maybeSingle();
    if (existente.error) throw existente.error;
    if (existente.data) return { ok: true, data: existente.data as PaginaResumo };
    return criarPagina(campaignId, "anotacao", { titulo });
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

// ── Lixeira ─────────────────────────────────────────────────────────

export async function excluirPagina(campaignId: string, id: string): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("narrativa_excluir", { p_entry: id });
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

export async function restaurarPagina(campaignId: string, id: string): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("narrativa_restaurar", { p_entry: id });
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Excluir de vez: a página e as que estavam dentro somem (cascata do banco). */
export async function excluirDeVez(campaignId: string, id: string): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_narrative_entries")
      .delete().eq("id", id).eq("campaign_id", campaignId).not("excluida_em", "is", null);
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

export async function listarLixeira(campaignId: string): Promise<Resultado<PaginaNaLixeira[]>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_narrative_entries")
      .select("id,tipo,titulo,corpo,excluida_em,excluida_com,parent_id")
      .eq("campaign_id", campaignId).not("excluida_em", "is", null)
      .order("excluida_em", { ascending: false });
    if (error) throw error;
    const linhas = (data ?? []) as (Omit<PaginaNaLixeira, "dentro" | "fora"> & { excluida_com: string | null })[];
    const paisIds = [...new Set(linhas.map((l) => l.parent_id).filter((x): x is string => !!x))];
    const pais = paisIds.length
      ? await client.from("campaign_narrative_entries").select("id,titulo,excluida_em").in("id", paisIds)
      : { data: [] as { id: string; titulo: string | null; excluida_em: string | null }[] };
    const fora = new Map((pais.data ?? []).filter((p) => !p.excluida_em).map((p) => [p.id, p.titulo?.trim() || "Sem título"]));
    return {
      ok: true,
      data: linhas.filter((l) => !l.excluida_com).map((l) => ({
        id: l.id, tipo: l.tipo, titulo: l.titulo, corpo: l.corpo, excluida_em: l.excluida_em, parent_id: l.parent_id,
        dentro: linhas.filter((x) => x.excluida_com === l.id).length,
        fora: l.parent_id ? fora.get(l.parent_id) ?? null : null,
      })),
    };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

// ── Sessões (Parte 1) ───────────────────────────────────────────────

export interface SessionParticipant {
  user_id: string;
  primeiro_visto: string;
  ultimo_visto: string;
  origem: "automatico" | "manual";
  incluido: boolean;
}

/**
 * Participantes de uma sessão registrada (0146), acumulados pelos
 * batimentos. Quem estava com "Aparecer offline" não está aqui (PRES-01).
 */
export async function listSessionParticipants(sessionId: string): Promise<{
  participants: SessionParticipant[]; error?: string;
}> {
  try {
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_session_participants")
      .select("user_id,primeiro_visto,ultimo_visto,origem,incluido")
      .eq("session_id", sessionId).order("primeiro_visto");
    if (error) throw error;
    return { participants: (data ?? []) as SessionParticipant[] };
  } catch {
    return { participants: [], error: "Não foi possível carregar os participantes." };
  }
}

/** Correção manual da lista — só do narrador, e auditada no banco. */
export async function setSessionParticipant(
  campaignId: string, sessionId: string, userId: string, incluir: boolean,
): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("set_session_participant", {
      p_session_id: sessionId, p_user_id: userId, p_incluir: incluir,
    });
    if (error) throw error;
    return { ok: true, data: null };
  } catch {
    return { ok: false, error: FALHA };
  }
}


// ── PN/PJs (PRD, Parte 4) ───────────────────────────────────────────

/** Cabeçalho ao vivo de todas as fichas da campanha (5.3). */
export async function lerFichas(campaignId: string): Promise<Resultado<Record<string, Ficha>>> {
  try {
    await exigirNarrador(campaignId);
    return { ok: true, data: await lerFichasDaCampanha(campaignId) };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Associa uma ficha a uma página de PN (5.5); a automática vai para a lixeira e as menções vêm junto. */
export async function associarFicha(campaignId: string, id: string, characterId: string): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.rpc("narrativa_associar_ficha", { p_entry: id, p_character: characterId });
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Tira o cabeçalho e devolve o título livre; a página e o corpo ficam. */
export async function desassociarFicha(campaignId: string, id: string): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_narrative_entries").update({ character_id: null })
      .eq("campaign_id", campaignId).eq("id", id);
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

// ── Sessões (PRD, Parte 1) ──────────────────────────────────────────

export interface Presente {
  userId: string;
  nome: string;
  /** Personagem que a pessoa usou (2.4); "narração" para o narrador. */
  personagem: string | null;
  narrador: boolean;
  origem: "automatico" | "manual" | null;
  incluido: boolean;
  primeiro: string | null;
  ultimo: string | null;
}

/** Presentes de uma sessão, mais quem da mesa não está (para corrigir à mão). */
export async function lerPresentes(campaignId: string, sessionId: string): Promise<Resultado<Presente[]>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const [part, elenco, controles, fichas] = await Promise.all([
      client.from("campaign_session_participants").select("user_id,primeiro_visto,ultimo_visto,origem,incluido").eq("session_id", sessionId),
      listCampaignRoster(campaignId),
      listCharacterControllers(campaignId).catch(seguirSem("narrativeActions.listCharacterControllers", [])),
      listCharactersForNarratorCampaign(campaignId).catch(seguirSem("narrativeActions.listCharactersForNarratorCampaign", [])),
    ]);
    if (part.error) throw part.error;
    const nomeFicha = new Map(fichas.filter((c) => c.status !== "removed" && !c.archived_at).map((c) => [c.id, c.name]));
    const linhas = new Map((part.data ?? []).map((r) => [r.user_id as string, r]));
    const lista: Presente[] = elenco.map((m) => {
      const r = linhas.get(m.userId);
      const ficha = controles.find((c) => c.user_id === m.userId && nomeFicha.has(c.character_id));
      return {
        userId: m.userId, nome: m.displayName, narrador: m.role === "narrator",
        personagem: m.role === "narrator" ? "narração" : ficha ? nomeFicha.get(ficha.character_id) ?? null : null,
        origem: r ? (r.origem as "automatico" | "manual") : null,
        incluido: r ? !!r.incluido : false,
        primeiro: r ? (r.primeiro_visto as string) : null,
        ultimo: r ? (r.ultimo_visto as string) : null,
      };
    });
    lista.sort((a, b) => Number(b.narrador) - Number(a.narrador) || Number(b.incluido) - Number(a.incluido) || (a.primeiro ?? "").localeCompare(b.primeiro ?? ""));
    return { ok: true, data: lista };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Registra uma sessão que já aconteceu fora do VTT (2.3). */
export async function registrarSessao(campaignId: string, dados: {
  inicio: string; fim: string | null; presentes: string[];
}): Promise<Resultado<PaginaResumo>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data: id, error } = await client.rpc("narrativa_registrar_sessao", {
      p_campaign_id: campaignId, p_inicio: dados.inicio, p_fim: dados.fim, p_presentes: dados.presentes,
    });
    if (error) throw error;
    const r = await client.from("campaign_narrative_entries").select(RESUMO).eq("id", id as string).single();
    if (r.error) throw r.error;
    return { ok: true, data: r.data as PaginaResumo };
  } catch (e) {
    const m = e instanceof Error ? e.message : (e as { message?: string })?.message;
    return { ok: false, error: m && /no passado/.test(m) ? m : mensagem(e) };
  }
}

/** "Não conta" (2.5): sessão zero ou teste fica na lista, sem número. */
export async function definirNaoConta(campaignId: string, id: string, naoConta: boolean): Promise<Resultado<null>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_narrative_entries").update({ nao_conta: naoConta })
      .eq("campaign_id", campaignId).eq("id", id).eq("tipo", "sessao");
    if (error) throw error;
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

// ── Handouts (PRD, Parte 5) ─────────────────────────────────────────

export interface PersonagemDaMesa {
  id: string;
  nome: string;
  jogador: string | null;
  /** Está com a mesa aberta agora (sessão ao vivo, visto há pouco). */
  naMesa: boolean;
}

/** PJs da campanha, para Entregar e Mostrar ao grupo. */
export async function personagensDaMesa(campaignId: string): Promise<Resultado<PersonagemDaMesa[]>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const [ids, controles, elenco, fichas, viva] = await Promise.all([
      client.rpc("handout_pjs_da_campanha", { p_campaign_id: campaignId }),
      listCharacterControllers(campaignId).catch(seguirSem("narrativeActions.listCharacterControllers", [])),
      listCampaignRoster(campaignId).catch(seguirSem("narrativeActions.listCampaignRoster", [])),
      listCharactersForNarratorCampaign(campaignId).catch(seguirSem("narrativeActions.listCharactersForNarratorCampaign", [])),
      client.from("campaign_online_sessions").select("id").eq("campaign_id", campaignId).is("ended_at", null).maybeSingle(),
    ]);
    if (ids.error) throw ids.error;
    const pjs = new Set(((ids.data ?? []) as unknown[]).map((x) => (typeof x === "string" ? x : Object.values(x as object)[0] as string)));
    const nomes = new Map(elenco.map((p) => [p.userId, p]));
    const recentes = new Set<string>();
    if (viva.data?.id) {
      const desde = new Date(Date.now() - 3 * 60e3).toISOString();
      const { data } = await client.from("campaign_session_participants").select("user_id")
        .eq("session_id", viva.data.id).eq("incluido", true).gte("ultimo_visto", desde);
      for (const r of data ?? []) recentes.add(r.user_id as string);
    }
    const lista = fichas.filter((c) => pjs.has(c.id)).map((c) => {
      const dono = controles.find((x) => x.character_id === c.id && nomes.get(x.user_id)?.role === "player")?.user_id;
      return { id: c.id, nome: c.name, jogador: dono ? nomes.get(dono)?.displayName ?? null : null, naMesa: !!dono && recentes.has(dono) };
    }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return { ok: true, data: lista };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

export interface EntregaHandout {
  id: string;
  entryId: string;
  modo: "mostrado" | "entregue" | "liberado" | "mapa" | "aberto";
  personagens: string[];
  grupo: boolean;
  sessionId: string | null;
  em: string;
}

const entregaDe = (r: Record<string, unknown>): EntregaHandout => ({
  id: r.id as string, entryId: r.entry_id as string, modo: r.modo as EntregaHandout["modo"],
  personagens: (r.personagens as string[]) ?? [], grupo: !!r.grupo, sessionId: (r.session_id as string) ?? null, em: r.criado_em as string,
});

/** Seção Entregas da página do handout (6.5). */
export async function listarEntregas(campaignId: string, entryId: string): Promise<Resultado<EntregaHandout[]>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_handout_entregas").select("id,entry_id,modo,personagens,grupo,session_id,criado_em")
      .eq("campaign_id", campaignId).eq("entry_id", entryId).order("criado_em");
    if (error) throw error;
    return { ok: true, data: (data ?? []).map(entregaDe) };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Seção Handouts da página da sessão (6.5). */
export async function handoutsDaSessao(campaignId: string, sessionId: string): Promise<Resultado<EntregaHandout[]>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_handout_entregas").select("id,entry_id,modo,personagens,grupo,session_id,criado_em")
      .eq("campaign_id", campaignId).eq("session_id", sessionId).order("criado_em");
    if (error) throw error;
    return { ok: true, data: (data ?? []).map(entregaDe) };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}

/** Entregar a personagens, liberar para mais gente ou mostrar ao grupo (6.4). */
export async function entregarHandout(campaignId: string, entryId: string, dados: {
  modo: EntregaHandout["modo"]; personagens: string[]; grupo: boolean;
}): Promise<Resultado<string>> {
  try {
    await exigirNarrador(campaignId);
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("narrativa_entregar_handout", {
      p_entry: entryId, p_modo: dados.modo, p_personagens: dados.personagens, p_grupo: dados.grupo,
    });
    if (error) throw error;
    return { ok: true, data: data as string };
  } catch (e) {
    return { ok: false, error: mensagem(e) };
  }
}
