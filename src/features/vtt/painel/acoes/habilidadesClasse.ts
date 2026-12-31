"use server";

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { getCharacterForCampaign, listControlledCharacters, updateCharacterSheetPayload } from "@/lib/character/storage";
import { applyClassCommand, progression, readClassPlay, reached } from "@/lib/character/classManagement";
import type { Character } from "@/lib/character/types";
import { projetarEntrada } from "../feed/contratos";
import type { TableLogEntry } from "@/lib/table";
import { addLog } from "@/lib/table/storage";
import { lerTrilha, opcoesDaFicha, situarFicha, type OpcaoHabilidadeClasse } from "./decisaoDano";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "./comum";

type Pedido = { campaignId: string; characterId: string; logId: string };

/** A ficha que a conta pode usar, situada na cena e na rodada da mesa. */
async function abrirFicha(campaignId: string, characterId: string) {
  const acesso = await exigirAcessoPainel(campaignId);
  if (!acesso.ok) return acesso;
  if (acesso.acesso.role !== "narrator") {
    const controlados = await listControlledCharacters(campaignId, { somenteEditar: true });
    if (!controlados.some((a) => a.id === characterId)) return { ok: false as const, erro: "Escolha uma ficha que você controla." };
  }
  const registro = await getCharacterForCampaign(campaignId, characterId);
  if (!registro || registro.archived_at) return { ok: false as const, erro: "Ficha indisponível." };
  return { ok: true as const, registro, ficha: situarFicha(registro.payload, acesso.acesso.campaign, await lerTrilha(campaignId)) };
}

export async function lerHabilidadesDosCardsAction(pedido: Omit<Pedido, "logId"> & { logIds: string[] }): Promise<ResultadoPainel<Record<string, OpcaoHabilidadeClasse[]>>> {
  if (!pedido.logIds.length) return { ok: true, dados: {} };
  const r = await abrirFicha(pedido.campaignId, pedido.characterId);
  if (!r.ok) return r;
  const p = progression(r.ficha);
  if (!p || !["ancora", "infiltrador", "cacador", "combatente", "vanguarda"].includes(p.classe_id)) return { ok: true, dados: {} };
  const st = readClassPlay(r.ficha);
  const client = await getScopedTableClient();
  const ids = [...new Set(pedido.logIds)];
  const dados: Record<string, OpcaoHabilidadeClasse[]> = {};
  for (let inicio = 0; inicio < ids.length; inicio += 100) {
    const entradas = await client.from("table_logs").select().in("id", ids.slice(inicio, inicio + 100))
      .eq("campaign_id", pedido.campaignId).is("deleted_at", null);
    if (entradas.error) return { ok: false, erro: entradas.error.message };
    for (const log of (entradas.data ?? []) as TableLogEntry[]) {
      const opcoes = log.type.startsWith("attack_")
        ? await opcoesDaFicha(log, pedido.characterId, r.ficha)
        : opcoesDoTeste(log, pedido.characterId, p, st);
      if (opcoes.length) dados[log.id] = opcoes;
    }
  }
  return { ok: true, dados };
}

function opcoesDoTeste(log: TableLogEntry, characterId: string, p: NonNullable<ReturnType<typeof progression>>, st: ReturnType<typeof readClassPlay>): OpcaoHabilidadeClasse[] {
  const cartao = projetarEntrada(log);
  if (!cartao) return [];
  const rank = p.ranking;
  if (cartao.kind === "rolagem" && cartao.teste?.faces === 10) {
    const outro = cartao.autoria.characterId;
    if (p.classe_id === "ancora" && outro && outro !== characterId && st.resource > 0 &&
        (reached(rank, "S") || (st.focus.includes(outro) && !st.uses[`round:intervencao:${outro}`])) && !log.payload.intervencaoClasse) {
      const opcoes: OpcaoHabilidadeClasse[] = [{ id: "ajustar", nome: "Ajustar", confirmacao: "O teste ainda não teve seus efeitos resolvidos" }];
      if (cartao.teste.classificacao === "falha_padrao" || cartao.teste.classificacao === "falha_critica") {
        opcoes.push({ id: "conter", nome: "Conter a Consequência" });
      }
      return opcoes;
    }
    if (p.classe_id === "infiltrador" && outro === characterId && cartao.sucesso && st.resource > 0 &&
        !log.payload.brechaClasse && !["ATAQUE","DEFESA"].includes(cartao.tipoTeste)) {
      return [{ id: "brecha_margem", nome: "Brecha · +2 na margem", confirmacao: "Este teste foi de infiltração" }];
    }
  }
  return [];
}

/** "Não usar": quem tinha a vez deixa o dano seguir. */
export async function dispensarHabilidadeAction(pedido: Pedido): Promise<ResultadoPainel> {
  const r = await abrirFicha(pedido.campaignId, pedido.characterId);
  if (!r.ok) return r;
  try {
    const log = await lerAtaque(pedido);
    if (!log) return { ok: false, erro: "Este ataque não está mais disponível." };
    await addLog({ campaignId: pedido.campaignId, characterId: pedido.characterId, type: "attack_ability_declined", visibility: log.visibility,
      payload: { workflowId: log.payload.workflowId, ataqueLogId: log.id } });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível seguir com o dano.") };
  }
}

/** Marca a região atingida; o dano já entrou e não muda. */
export async function marcarPontoFracoAction(pedido: Pedido): Promise<ResultadoPainel> {
  const r = await abrirFicha(pedido.campaignId, pedido.characterId);
  if (!r.ok) return r;
  try {
    const log = await lerAtaque(pedido);
    const opcao = log && (await opcoesDaFicha(log, pedido.characterId, r.ficha)).find((o) => o.id === "marcar_ponto_fraco");
    if (!opcao) return { ok: false, erro: "Marcar Ponto Fraco está indisponível neste ataque." };
    const regiao = String(log.payload.regiao);
    const { character, error } = applyClassCommand(r.ficha, { type: "pontoFraco", alvo: String(log.payload.alvoCharacterId), regiao }, 0);
    if (error) return { ok: false, erro: error };
    // Só o estado da classe muda: cena e rodada da mesa não são gravadas na ficha.
    await updateCharacterSheetPayload(pedido.characterId, {
      ...r.registro.payload,
      metadados: { ...r.registro.payload.metadados, classe_v12: character.metadados?.classe_v12 } as typeof r.registro.payload.metadados,
    });
    await addLog({ campaignId: pedido.campaignId, characterId: pedido.characterId, type: "attack_class_effect", visibility: log.visibility,
      payload: { workflowId: log.payload.workflowId, efeito: { id: opcao.id, nome: opcao.nome, autor: r.registro.name, detalhe: "Região marcada até o fim da cena" } } });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Não foi possível marcar.") };
  }
}

async function lerAtaque({ campaignId, logId }: Pedido): Promise<TableLogEntry | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("id", logId).eq("campaign_id", campaignId)
    .in("type", ["attack_resolved", "attack_damage_applied"]).is("deleted_at", null).maybeSingle();
  if (error) throw new Error(error.message);
  return data as TableLogEntry | null;
}

export async function aplicarHabilidadeDoCardAction(
  pedido: Pedido & { habilidade: string; indiceDado?: number },
): Promise<ResultadoPainel> {
  const client = await getScopedTableClient();
  const { error } = await client.rpc("vtt_apply_class_card_effect", {
    p_campaign: pedido.campaignId, p_actor: pedido.characterId, p_log: pedido.logId,
    p_ability: pedido.habilidade, p_die_index: pedido.indiceDado ?? null,
  });
  return error ? { ok: false, erro: error.message } : { ok: true };
}

export async function fazerManutencaoClasseAction(
  campaignId: string, characterId: string, unidade: number, itemId: string,
): Promise<ResultadoPainel<{ source: Character; alvo: string; antes: number; depois: number }>> {
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_class_maintenance", {
    p_campaign: campaignId, p_actor: characterId, p_unit: unidade, p_item: itemId,
  });
  return error || !data ? { ok: false, erro: error?.message ?? "Manutenção indisponível." } : { ok: true, dados: data };
}
