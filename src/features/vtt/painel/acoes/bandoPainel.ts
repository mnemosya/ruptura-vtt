"use server";

/**
 * Bando do painel (prancheta F-Bando-P3-Navegavel; migration
 * 20261212040000_bando_painel).
 *
 * Faixa (nome, Cobalto, Alerta, caixa), inventário do bando e caderno.
 * Entre ficha e bando, tudo passa pelas RPCs `bando_receber` /
 * `bando_entregar`: as duas pontas mudam na mesma transação, contra o
 * snapshot da ficha que esta ação leu. Um item pego continua sendo do
 * bando: a linha fica com `character_id` de quem carrega, e a instância
 * na ficha leva `bandoId` = id da linha.
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { getCharacterForCampaign, listCharactersForNarratorCampaign, listControlledCharacters } from "@/lib/character/storage";
import { addInstanceToInventory, normalizeCharacter, type InventoryItemInstance } from "@/lib/character";
import { listCampaignRoster } from "@/lib/table/storage";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "./comum";
import { seguirSem } from "@/lib/logger";

export interface BandoFaixa {
  nome: string;
  cobalto: number;
  alerta: number;
  caixa: number;
}

export interface ItemDoBando {
  /** Id da linha em `campaign_bando_itens`. */
  id: string;
  instancia: InventoryItemInstance;
  /** Quem carrega agora; `null` = no inventário do bando. */
  comId: string | null;
  comNome: string | null;
}

export interface IntegranteBando {
  id: string;
  nome: string;
  /** A conta logada pode agir com este personagem (pegar, devolver). */
  meu: boolean;
}

export interface EntradaResumo {
  id: string;
  titulo: string;
  corpo: string;
  fixada: boolean;
  criadoEm: string;
  atualizadoEm: string;
  autorNome: string | null;
}

export interface Bando {
  faixa: BandoFaixa;
  itens: ItemDoBando[];
  integrantes: IntegranteBando[];
  entradas: EntradaResumo[];
  souNarrador: boolean;
  /** Para "quem editou por último" sem expor e-mail: id da conta → nome exibido. */
  meuId: string;
}

const FAIXA_VAZIA: BandoFaixa = { nome: "", cobalto: 0, alerta: 0, caixa: 0 };

/** Mensagens que o banco escreve em português sobem como estão; o resto vira genérico. */
function erroDoBanco(e: unknown, padrao: string): string {
  const m = (e as { message?: string })?.message ?? "";
  if (/Só o narrador|não está mais no bando|já está com este item|está com este item/.test(m)) return m;
  if (/changed_retry|crew_item_changed/.test(m)) return "Alguém mexeu nisso ao mesmo tempo. Tente de novo.";
  if (/insufficient_privilege|not_campaign_member/.test(m)) return "Você não pode mexer nisso.";
  return padrao;
}

/** Nome exibido de cada conta, para "Mara editou há 2 min" (roster: nunca e-mail). */
async function nomesDasContas(campaignId: string, ids: string[]): Promise<Map<string, string>> {
  if (!ids.some(Boolean)) return new Map();
  const roster = await listCampaignRoster(campaignId).catch(seguirSem("bandoPainel.listCampaignRoster", []));
  return new Map(roster.map((r) => [r.userId, r.role === "narrator" ? "Narrador" : r.displayName]));
}

export async function lerBandoAction(campaignId: string): Promise<ResultadoPainel<Bando>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const souNarrador = v.acesso.role === "narrator";
    const semeia = await client.rpc("bando_semear_caderno", { p_campaign_id: campaignId });
    if (semeia.error) throw semeia.error;
    const [faixaR, itensR, entradasR, personagens, meus] = await Promise.all([
      client.from("campaign_bandos").select("nome, cobalto, alerta, caixa").eq("campaign_id", campaignId).maybeSingle(),
      client.rpc("bando_listar_itens", { p_campaign_id: campaignId }),
      client.from("campaign_bando_entradas")
        .select("id, titulo, corpo, fixada_em, criado_em, atualizado_em, atualizado_por, criado_por")
        .eq("campaign_id", campaignId).is("excluida_em", null).is("parent_id", null)
        .order("criado_em", { ascending: false }),
      souNarrador ? listCharactersForNarratorCampaign(campaignId) : Promise.resolve([]),
      souNarrador ? Promise.resolve([]) : listControlledCharacters(campaignId, { somenteEditar: true }),
    ]);
    if (faixaR.error) throw faixaR.error;
    if (itensR.error) throw itensR.error;
    if (entradasR.error) throw entradasR.error;

    const linhasEntradas = (entradasR.data ?? []) as {
      id: string; titulo: string; corpo: string; fixada_em: string | null; criado_em: string; atualizado_em: string; atualizado_por: string | null; criado_por: string;
    }[];
    const nomes = await nomesDasContas(campaignId, linhasEntradas.map((e) => e.atualizado_por ?? e.criado_por));

    const integrantes: IntegranteBando[] = souNarrador
      ? personagens
        .filter((c) => !c.archived_at && c.payload?.metadados?.tipo_personagem !== "pn")
        .map((c) => ({ id: c.id, nome: c.name, meu: false }))
      : meus.filter((c) => !c.archived_at).map((c) => ({ id: c.id, nome: c.name, meu: true }));

    return {
      ok: true,
      dados: {
        souNarrador,
        meuId: v.acesso.user.id,
        faixa: (faixaR.data as BandoFaixa | null) ?? FAIXA_VAZIA,
        integrantes,
        itens: ((itensR.data ?? []) as { id: string; payload: InventoryItemInstance; character_id: string | null; character_name: string | null }[])
          .map((r) => ({ id: r.id, instancia: r.payload, comId: r.character_id, comNome: r.character_name })),
        entradas: linhasEntradas.map((e) => ({
          id: e.id, titulo: e.titulo, corpo: e.corpo, fixada: !!e.fixada_em,
          criadoEm: e.criado_em, atualizadoEm: e.atualizado_em,
          autorNome: nomes.get(e.atualizado_por ?? e.criado_por) ?? null,
        })),
      },
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao carregar o bando.") };
  }
}

export async function salvarFaixaAction(
  campaignId: string,
  campos: Partial<BandoFaixa>,
): Promise<ResultadoPainel<BandoFaixa>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("bando_salvar", {
      p_campaign_id: campaignId,
      p_nome: campos.nome ?? null,
      p_caixa: campos.caixa ?? null,
      p_cobalto: campos.cobalto ?? null,
      p_alerta: campos.alerta ?? null,
    });
    if (error) throw error;
    const r = data as BandoFaixa;
    return { ok: true, dados: { nome: r.nome, cobalto: r.cobalto, alerta: r.alerta, caixa: r.caixa } };
  } catch (e) {
    return { ok: false, erro: erroDoBanco(e, "Não foi possível salvar o bando.") };
  }
}

type FichaGravada = ReturnType<typeof normalizeCharacter>;

/**
 * Ficha → bando: a instância inteira sai da ficha. Se ela veio do bando
 * (`bandoId`), a linha volta a ficar livre com o estado atual (cargas
 * gastas, munição); senão vira linha nova.
 */
export async function mandarParaBandoAction(
  campaignId: string,
  characterId: string,
  instanceId: string,
): Promise<ResultadoPainel<{ character: FichaGravada }>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const registro = await getCharacterForCampaign(campaignId, characterId);
    if (!registro) return { ok: false, erro: "Personagem não encontrado nesta campanha." };
    const inventario = (registro.payload.inventario ?? []) as InventoryItemInstance[];
    const instancia = inventario.find((i) => i.id === instanceId);
    if (!instancia) return { ok: false, erro: "Este item não está mais no inventário." };
    const proxima = { ...registro.payload, inventario: inventario.filter((i) => i.id !== instanceId) };
    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("bando_receber", {
      p_campaign_id: campaignId,
      p_character_id: characterId,
      p_expected_character: registro.payload,
      p_next_character: proxima,
      p_instancia: instancia,
    });
    if (error) throw error;
    return { ok: true, dados: { character: normalizeCharacter((data as { character: unknown }).character) } };
  } catch (e) {
    return { ok: false, erro: erroDoBanco(e, "Não foi possível mandar o item para o bando.") };
  }
}

/** Quem carrega devolve; o narrador também pode devolver por qualquer um. */
export async function devolverAoBandoAction(campaignId: string, itemId: string): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data: linha, error } = await client.from("campaign_bando_itens").select("id, character_id").eq("id", itemId).maybeSingle();
    if (error) throw error;
    if (!linha) return { ok: false, erro: "Este item não está mais no bando." };
    const comId = (linha as { character_id: string | null }).character_id;
    if (!comId) return { ok: true };
    const registro = await getCharacterForCampaign(campaignId, comId);
    const instancia = ((registro?.payload.inventario ?? []) as InventoryItemInstance[]).find((i) => (i as { bandoId?: string }).bandoId === itemId);
    if (!registro || !instancia) {
      // A ficha já não tem o item (usado ou descartado): a lista se arruma sozinha.
      await client.rpc("bando_listar_itens", { p_campaign_id: campaignId });
      return { ok: true };
    }
    const r = await mandarParaBandoAction(campaignId, comId, instancia.id);
    return r.ok ? { ok: true } : { ok: false, erro: r.erro };
  } catch (e) {
    return { ok: false, erro: erroDoBanco(e, "Não foi possível devolver o item.") };
  }
}

/** Bando → ficha. O jogador pega para um personagem seu; o narrador entrega a qualquer integrante. */
export async function entregarItemAction(
  campaignId: string,
  itemId: string,
  characterId: string,
): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data: linha, error } = await client.from("campaign_bando_itens").select("id, payload, character_id").eq("id", itemId).maybeSingle();
    if (error) throw error;
    if (!linha) return { ok: false, erro: "Este item não está mais no bando." };
    const row = linha as { id: string; payload: InventoryItemInstance; character_id: string | null };
    if (row.character_id) return { ok: false, erro: "Alguém já está com este item." };
    const registro = await getCharacterForCampaign(campaignId, characterId);
    if (!registro) return { ok: false, erro: "Personagem não encontrado nesta campanha." };
    const instancia = { ...row.payload, estado: "mochila", bandoId: row.id } as InventoryItemInstance;
    const ficha = normalizeCharacter(registro.payload);
    const proxima = { ...registro.payload, inventario: addInstanceToInventory({ ...ficha, inventario: (registro.payload.inventario ?? []) as InventoryItemInstance[] }, instancia).inventario ?? [] };
    const { error: e2 } = await client.rpc("bando_entregar", {
      p_campaign_id: campaignId,
      p_item_id: row.id,
      p_character_id: characterId,
      p_expected_character: registro.payload,
      p_next_character: proxima,
    });
    if (e2) throw e2;
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: erroDoBanco(e, "Não foi possível entregar o item.") };
  }
}

/** Quantidade de um item livre; `null` descarta. */
export async function ajustarItemBandoAction(
  campaignId: string,
  itemId: string,
  quantidade: number | null,
): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data: linha, error } = await client.from("campaign_bando_itens").select("payload").eq("id", itemId).maybeSingle();
    if (error) throw error;
    if (!linha) return { ok: false, erro: "Este item não está mais no bando." };
    const atual = (linha as { payload: InventoryItemInstance }).payload;
    const { error: e2 } = await client.rpc("bando_ajustar_item", {
      p_campaign_id: campaignId,
      p_item_id: itemId,
      p_expected: atual,
      p_next: quantidade == null ? null : { ...atual, quantidade: Math.max(1, Math.round(quantidade)) },
    });
    if (e2) throw e2;
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: erroDoBanco(e, "Não foi possível mudar o item.") };
  }
}

// ── Caderno ─────────────────────────────────────────────────────────

export interface EntradaCompleta extends EntradaResumo {
  /** Só quem escreveu lê. */ privada: boolean;
  /** Foi esta pessoa que escreveu. */ minha: boolean;
  blocos: unknown | null;
  versao: number;
  parentId: string | null;
}

const ENTRADA = "id, titulo, corpo, blocos, versao, parent_id, fixada_em, criado_em, atualizado_em, atualizado_por, criado_por";

type LinhaEntrada = {
  id: string; titulo: string; corpo: string; blocos: unknown | null; versao: number; parent_id: string | null;
  fixada_em: string | null; criado_em: string; atualizado_em: string; atualizado_por: string | null; criado_por: string;
};

/** As entradas que só quem escreveu lê. Sem a coluna no banco, nenhuma. */
async function soMinhas(client: Awaited<ReturnType<typeof getScopedTableClient>>, campaignId: string): Promise<Set<string>> {
  const { data, error } = await client.from("campaign_bando_entradas").select("id").eq("campaign_id", campaignId).eq("privada", true);
  return new Set(error ? [] : (data ?? []).map((r) => r.id as string));
}

function entradaDe(r: LinhaEntrada, nomes: Map<string, string>, eu: string, privadas: ReadonlySet<string>): EntradaCompleta {
  return {
    privada: privadas.has(r.id), minha: r.criado_por === eu,
    id: r.id, titulo: r.titulo, corpo: r.corpo, blocos: r.blocos, versao: r.versao, parentId: r.parent_id,
    fixada: !!r.fixada_em, criadoEm: r.criado_em, atualizadoEm: r.atualizado_em,
    autorNome: nomes.get(r.atualizado_por ?? r.criado_por) ?? null,
  };
}

/** Todas as entradas fora da lixeira (para "aqui dentro", menções e "Mencionada em"). */
export async function listarEntradasAction(campaignId: string): Promise<ResultadoPainel<EntradaCompleta[]>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const semeia = await client.rpc("bando_semear_caderno", { p_campaign_id: campaignId });
    if (semeia.error) throw semeia.error;
    const { data, error } = await client.from("campaign_bando_entradas").select(ENTRADA)
      .eq("campaign_id", campaignId).is("excluida_em", null).order("criado_em", { ascending: false });
    if (error) throw error;
    const linhas = (data ?? []) as LinhaEntrada[];
    const nomes = await nomesDasContas(campaignId, linhas.map((r) => r.atualizado_por ?? r.criado_por));
    const privadas = await soMinhas(client, campaignId);
    return { ok: true, dados: linhas.map((r) => entradaDe(r, nomes, v.acesso.user.id, privadas)) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao carregar o caderno.") };
  }
}

export async function lerEntradaAction(campaignId: string, id: string): Promise<ResultadoPainel<EntradaCompleta>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_bando_entradas").select(ENTRADA)
      .eq("campaign_id", campaignId).eq("id", id).is("excluida_em", null).maybeSingle();
    if (error) throw error;
    if (!data) return { ok: false, erro: "Esta entrada foi excluída." };
    const r = data as LinhaEntrada;
    const nomes = await nomesDasContas(campaignId, [r.atualizado_por ?? r.criado_por]);
    return { ok: true, dados: entradaDe(r, nomes, v.acesso.user.id, await soMinhas(client, campaignId)) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao abrir a entrada.") };
  }
}

/** Entrada nova. `texto` (do campo da lista): a primeira linha vira o título, o resto o corpo. */
export async function criarEntradaAction(
  campaignId: string,
  campos: { titulo?: string; blocos?: unknown; corpo?: string; parentId?: string | null },
): Promise<ResultadoPainel<{ id: string }>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data, error } = await client.from("campaign_bando_entradas").insert({
      campaign_id: campaignId,
      titulo: (campos.titulo ?? "").slice(0, 200),
      blocos: campos.blocos ?? null,
      corpo: campos.corpo ?? "",
      parent_id: campos.parentId ?? null,
      criado_por: v.acesso.user.id,
    }).select("id").single();
    if (error) throw error;
    return { ok: true, dados: { id: (data as { id: string }).id } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível criar a entrada.") };
  }
}

/** Salva título/blocos contra a versão lida; outra pessoa ter salvo antes = conflito. */
export async function salvarEntradaAction(
  campaignId: string,
  id: string,
  versao: number,
  campos: { titulo?: string; blocos?: unknown; corpo?: string },
): Promise<ResultadoPainel<{ versao: number; atualizadoEm: string }> & { conflito?: boolean }> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const patch: Record<string, unknown> = {};
    if (campos.titulo !== undefined) patch.titulo = campos.titulo.slice(0, 200);
    if (campos.blocos !== undefined) patch.blocos = campos.blocos;
    if (campos.corpo !== undefined) patch.corpo = campos.corpo;
    const { data, error } = await client.from("campaign_bando_entradas").update(patch)
      .eq("campaign_id", campaignId).eq("id", id).eq("versao", versao).is("excluida_em", null)
      .select("versao, atualizado_em").maybeSingle();
    if (error) throw error;
    if (!data) return { ok: false, conflito: true, erro: "Outra pessoa salvou esta entrada antes." };
    const r = data as { versao: number; atualizado_em: string };
    return { ok: true, dados: { versao: r.versao, atualizadoEm: r.atualizado_em } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível salvar a entrada.") };
  }
}

/** "Só minha" ou "Do grupo": só quem escreveu decide (o banco confere). */
export async function privarEntradaAction(campaignId: string, id: string, privada: boolean): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_bando_entradas").update({ privada })
      .eq("campaign_id", campaignId).eq("id", id).eq("criado_por", v.acesso.user.id);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível mudar quem lê a entrada.") };
  }
}

export async function fixarEntradaAction(campaignId: string, id: string, fixar: boolean): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { error } = await client.from("campaign_bando_entradas").update({ fixada_em: fixar ? new Date().toISOString() : null })
      .eq("campaign_id", campaignId).eq("id", id);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível fixar a entrada.") };
  }
}

/** Lixeira: `excluir` marca (com as de dentro), `restaurar` desfaz. */
export async function excluirEntradaAction(campaignId: string, id: string, excluir: boolean): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data: todas, error: e1 } = await client.from("campaign_bando_entradas").select("id, parent_id").eq("campaign_id", campaignId);
    if (e1) throw e1;
    const ids = new Set([id]);
    let cresceu = true;
    while (cresceu) {
      cresceu = false;
      for (const r of (todas ?? []) as { id: string; parent_id: string | null }[]) {
        if (r.parent_id && ids.has(r.parent_id) && !ids.has(r.id)) { ids.add(r.id); cresceu = true; }
      }
    }
    const { error } = await client.from("campaign_bando_entradas").update({ excluida_em: excluir ? new Date().toISOString() : null })
      .eq("campaign_id", campaignId).in("id", [...ids]);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível excluir a entrada.") };
  }
}
