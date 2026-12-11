"use server";

import { getScopedTableClient } from "../../../../../../lib/auth/scopedClient";
import { getCharacterForCampaign, listControlledCharacters } from "../../../../../../lib/character/storage";
import { progression, readClassPlay, reached } from "../../../../../../lib/character/classManagement";
import type { Character } from "../../../../../../lib/character/types";
import { projetarEntrada } from "../feed/contratos";
import type { TableLogEntry } from "../../../../../../lib/table";
import { lerTrilhaDaCenaAtiva } from "../../../../../../lib/vtt/sceneStorage";
import { exigirAcessoPainel, type ResultadoPainel } from "./comum";

type Pedido = { campaignId: string; characterId: string; logId: string };
export type OpcaoHabilidadeClasse = { id: string; nome: string; confirmacao?: string; dados?: number[] };

export async function lerHabilidadesDosCardsAction(pedido: Omit<Pedido, "logId"> & { logIds: string[] }): Promise<ResultadoPainel<Record<string, OpcaoHabilidadeClasse[]>>> {
  if (!pedido.logIds.length) return { ok: true, dados: {} };
  const acesso = await exigirAcessoPainel(pedido.campaignId);
  if (!acesso.ok) return acesso;
  if (acesso.acesso.role !== "narrator") {
    const controlados = await listControlledCharacters(pedido.campaignId, { somenteEditar: true });
    if (!controlados.some((a) => a.id === pedido.characterId)) return { ok: false, erro: "Escolha uma ficha que você controla." };
  }
  const registro = await getCharacterForCampaign(pedido.campaignId, pedido.characterId);
  if (!registro || registro.archived_at) return { ok: false, erro: "Ficha indisponível." };
  const p = progression(registro.payload);
  if (!p || !["ancora", "infiltrador", "cacador", "combatente", "vanguarda"].includes(p.classe_id)) return { ok: true, dados: {} };
  const trilha = await lerTrilhaDaCenaAtiva(pedido.campaignId).catch(() => null) as { rodada?: number } | null;
  const { current_scene, current_round } = acesso.acesso.campaign;
  const st = readClassPlay({ ...registro.payload, current_scene,
    current_round: trilha?.rodada ?? Math.max(current_round, registro.payload.current_round ?? 1),
  });
  const client = await getScopedTableClient();
  const ids = [...new Set(pedido.logIds)];
  const dados: Record<string, OpcaoHabilidadeClasse[]> = {};
  for (let inicio = 0; inicio < ids.length; inicio += 100) {
    const entradas = await client.from("table_logs").select().in("id", ids.slice(inicio, inicio + 100))
      .eq("campaign_id", pedido.campaignId).is("deleted_at", null);
    if (entradas.error) return { ok: false, erro: entradas.error.message };
    for (const log of (entradas.data ?? []) as TableLogEntry[]) {
      const opcoes = opcoesDoCard(log, pedido.characterId, p, st);
      if (opcoes.length) dados[log.id] = opcoes;
    }
  }
  return { ok: true, dados };
}

function opcoesDoCard(log: TableLogEntry, characterId: string, p: NonNullable<ReturnType<typeof progression>>, st: ReturnType<typeof readClassPlay>): OpcaoHabilidadeClasse[] {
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
  if (cartao.kind !== "ataque" || !cartao.contestado || cartao.estado !== "aguardando_aplicacao") {
    return [];
  }
  const opcoes: OpcaoHabilidadeClasse[] = [];
  const usados = new Set(cartao.efeitosClasse?.map((efeito) => efeito.id));
  if (cartao.atacanteCharacterId === characterId) {
    if (p.classe_id === "cacador" && p.subclasse_id === "assassino" && reached(rank, "E") && !st.uses["round:preciso"] && !usados.has("golpe_preciso")) {
      opcoes.push({ id: "golpe_preciso", nome: "Golpe Preciso", confirmacao: "O alvo não estava ciente da presença do atacante" });
    }
    if (p.classe_id === "combatente" && p.subclasse_id === "brutalista" && reached(rank, "E") && !st.uses["round:maoPesada"] && !usados.has("rerrolar_dano")) {
      const dados = [...cartao.dadosDano, ...(cartao.dadosDanoClasse ?? []).map((dado) => dado.valor)];
      if (dados.length) opcoes.push({ id: "rerrolar_dano", nome: "Rerrolar Dano", dados });
    }
    if (p.classe_id === "combatente" && p.subclasse_id === "dissecador" && reached(rank, "E") && cartao.alvoCharacterId &&
        ["cabeca", "tronco", "bracos", "pernas"].some((regiao) => regiao === log.payload.regiao)) {
      if (!st.uses["round:pontoFraco"] && !usados.has("marcar_ponto_fraco")) opcoes.push({ id: "marcar_ponto_fraco", nome: "Marcar Ponto Fraco" });
      if (reached(rank, "C") && st.resource > 0 && !st.uses["round:comprometer"] && !usados.has("comprometer_regiao") &&
          st.marcas?.[cartao.alvoCharacterId]?.regiao === log.payload.regiao && !log.payload.pontoFracoMarcadoNesteAtaque) {
        opcoes.push({ id: "comprometer_regiao", nome: "Comprometer Região" });
      }
    }
  }
  if (cartao.alvoCharacterId === characterId && p.classe_id === "vanguarda" && !log.payload.reducaoClasse && Number(log.payload.dano) > 0) {
    if (p.subclasse_id === "colosso" && reached(rank, "E") && st.vanguarda?.centro !== st.round &&
        st.resource > 0 && !st.uses["round:absorver"]) {
      opcoes.push({ id: "absorver_impacto", nome: "Absorver Impacto" });
    }
    if (p.subclasse_id === "berserker" && reached(rank, "C") && st.resource >= 2 && st.vanguarda?.furia && !st.uses["scene:negar"]) {
      opcoes.push({ id: "negar_a_dor", nome: "Negar a Dor", confirmacao: "O ataque veio de uma criatura hostil" });
    }
  }
  return opcoes;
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
