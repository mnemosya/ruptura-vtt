"use server";

/**
 * USAR O DADO DE SOBRECARGA (cap. 13 e cap. 18, proposta E).
 *
 * O magista rola o Normal e o de Sobrecarga juntos; o resultado sai do
 * Normal. Depois de ver o resultado, quem controla o personagem pode
 * trocar pelo de Sobrecarga — uma vez por rolagem. O preço:
 *
 *   · abaixo do limite  — +1 Sobrecarga;
 *   · alcança o limite  — +1, Ruptura pendente e a Integridade dela na hora;
 *   · passa do limite   — +1 e o Nº excedente custa Nd4 de Integridade;
 *                         Integridade 0 abre a Última Vontade.
 *
 * O log da rolagem não muda: cada troca (e cada desfazer) é um log
 * `sobrecarga_troca` que aponta para ela, e o feed junta os dois.
 * Desfazer devolve exatamente o que aquela troca cobrou.
 */

import { getCharacterForCampaign, listControlledCharacters, updateCharacterSheetPayload } from "../../../../../../lib/character/storage";
import { normalizeCharacter, type CharacterRulesPayload } from "../../../../../../lib/character";
import { d4DeExcesso, receberSobrecarga } from "../../../../../../lib/character/overload";
import { limiteSobrecarga } from "../../../../../../lib/character/rupturaV12";
import { getCharacterRules } from "../../../../../../lib/content";
import { FACES_DO_TESTE, ROTULO_MARGEM, resolverPericia } from "../../../../../../lib/dice";
import { getScopedTableClient } from "../../../../../../lib/auth/scopedClient";
import { addLog } from "../../../../../../lib/table/storage";
import type { TableLogEntry } from "../../../../../../lib/table";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "./comum";

type P = Record<string, unknown>;
const num = (p: P, k: string) => (typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : null);
const txt = (p: P, k: string) => (typeof p[k] === "string" && p[k] ? (p[k] as string) : null);

async function lerRolagem(campaignId: string, logId: string): Promise<TableLogEntry | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("id", logId).eq("campaign_id", campaignId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as TableLogEntry | null) ?? null;
}

/** A última troca (ou desfazer) desta rolagem. */
async function ultimaTroca(campaignId: string, logId: string): Promise<TableLogEntry | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select()
    .eq("campaign_id", campaignId).eq("type", "sobrecarga_troca").eq("payload->>rolagemId", logId)
    .order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return ((data as TableLogEntry[] | null) ?? [])[0] ?? null;
}

async function podeAgirPor(campaignId: string, characterId: string, narrador: boolean): Promise<boolean> {
  if (narrador) return true;
  const controlados = await listControlledCharacters(campaignId, { somenteEditar: true });
  return controlados.some((p) => p.id === characterId);
}

export async function usarSobrecargaRolagemAction(pedido: { campaignId: string; logId: string; d4Integridade?: number[] }): Promise<ResultadoPainel & { precisaD4?: number }> {
  const v = await exigirAcessoPainel(pedido.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    // Tudo que dá pra ler junto, lê junto: a troca tem que ser rápida.
    const [rolagem, anterior, regrasDoc] = await Promise.all([
      lerRolagem(pedido.campaignId, pedido.logId),
      ultimaTroca(pedido.campaignId, pedido.logId),
      getCharacterRules().catch(() => null),
    ]);
    if (!rolagem || rolagem.type !== "rolagem_pericia") return { ok: false, erro: "Rolagem não encontrada." };
    const p = rolagem.payload as P;
    const sobrecarga = num(p, "dadoSobrecarga");
    if (p.regra !== "1d10" || sobrecarga == null || sobrecarga < 1 || sobrecarga > FACES_DO_TESTE) return { ok: false, erro: "Esta rolagem não tem Dado de Sobrecarga." };
    const characterId = rolagem.character_id;
    if (!characterId) return { ok: false, erro: "Sem personagem, não há ficha para receber a Sobrecarga." };
    if (anterior && (anterior.payload as P).acao === "usar") return { ok: false, erro: "O Dado de Sobrecarga já foi usado nesta rolagem." };
    const [pode, record] = await Promise.all([
      podeAgirPor(pedido.campaignId, characterId, v.acesso.role === "narrator"),
      getCharacterForCampaign(pedido.campaignId, characterId),
    ]);
    if (!pode) return { ok: false, erro: "Você não pode agir por este personagem." };
    if (!record || record.archived_at) return { ok: false, erro: "Personagem indisponível." };
    const regras = (regrasDoc?.payload as CharacterRulesPayload | undefined) ?? null;
    const ficha = normalizeCharacter(record.payload);
    const limite = limiteSobrecarga(ficha, regras?.sobrecarga);
    const antes = {
      sobrecarga: ficha.sobrecarga_usada_dia ?? 0,
      integridade: ficha.recursos_atuais?.integridade ?? 0,
      rupturaPendente: ficha.ruptura_pendente === true,
      rupturaNivelPendente: ficha.ruptura_nivel_pendente ?? 0,
      ultimaVontadePendente: ficha.ultima_vontade_pendente === true,
      rupturaDesdeDescanso: ficha.ruptura_desde_descanso === true,
      rupturaIntegridade: ficha.ruptura_integridade ?? null,
    };
    const precisaD4 = d4DeExcesso(antes.sobrecarga, limite);
    if (precisaD4 && !pedido.d4Integridade) return { ok: false, erro: "Role os dados de Integridade.", precisaD4 };
    const ponto = receberSobrecarga(ficha, limite, Math.random, pedido.d4Integridade);
    const depoisPontos = ponto.ponto;
    const dadosD4 = ponto.dados;
    const integridade = ficha.recursos_atuais ? ponto.integridadeDepois : antes.integridade;
    let faixa: "abaixo" | "alcanca" | "ultrapassa" = "abaixo";
    let titulo = "+1 Sobrecarga";
    let detalhe = `${depoisPontos} de ${limite}`;
    let ruptura = 0;
    if (ponto.numeroRuptura) {
      faixa = "alcanca";
      ruptura = ponto.numeroRuptura;
      titulo = `${ruptura}ª Ruptura`;
      detalhe = `Integridade ${antes.integridade} → ${integridade}`;
    } else if (depoisPontos > limite) {
      faixa = "ultrapassa";
      titulo = `${dadosD4.length}d4 (${dadosD4.join(" + ")})`;
      detalhe = `Integridade ${antes.integridade} → ${integridade}`;
    }
    if (ponto.ultimaVontade) detalhe += " · Última Vontade";

    const salvarFicha = updateCharacterSheetPayload(characterId, ponto.character);

    // O teste refeito com o Dado de Sobrecarga, sobre os números gravados.
    const oponenteResultado = num(p, "oponenteResultado");
    const res = resolverPericia({
      atributoId: "", atributoNome: txt(p, "atributo") ?? "", atributoValor: num(p, "atributoValor") ?? 0,
      periciaValor: num(p, "periciaValor") ?? 0, modificador: num(p, "modificador") ?? 0,
      bonusMargem: num(p, "bonusMargemClasse") ?? 0,
      cd: oponenteResultado == null ? num(p, "cd") ?? undefined : undefined,
      oponente: oponenteResultado != null ? { resultado: oponenteResultado, iniciou: txt(p, "oponenteIniciou") === "oponente" ? "oponente" : "eu" } : undefined,
    }, [sobrecarga]);

    const gravarLog = addLog({
      campaignId: pedido.campaignId, characterId, type: "sobrecarga_troca", visibility: rolagem.visibility,
      payload: {
        rolagemId: pedido.logId, acao: "usar", characterId, characterNome: record.name,
        faixa, titulo, detalhe, limite, d4: dadosD4, ruptura,
        antes, depois: { sobrecarga: depoisPontos, integridade },
        dadoSobrecarga: sobrecarga, total: res.total, margem: res.margem ?? null, sucesso: res.sucesso ?? null,
        empate: res.empate ?? null, classificacaoMargem: res.classificacaoMargem ?? null,
        margemImpacto: res.classificacaoMargem ? ROTULO_MARGEM[res.classificacaoMargem] : null,
      },
    });
    await Promise.all([salvarFicha, gravarLog]);
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao usar o Dado de Sobrecarga.") };
  }
}

export async function desfazerSobrecargaRolagemAction(pedido: { campaignId: string; logId: string }): Promise<ResultadoPainel> {
  const v = await exigirAcessoPainel(pedido.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const troca = await ultimaTroca(pedido.campaignId, pedido.logId);
    const t = (troca?.payload ?? {}) as P;
    if (!troca || t.acao !== "usar") return { ok: false, erro: "Não há troca para desfazer." };
    const characterId = troca.character_id;
    if (!characterId) return { ok: false, erro: "Personagem indisponível." };
    const [pode, record] = await Promise.all([
      podeAgirPor(pedido.campaignId, characterId, v.acesso.role === "narrator"),
      getCharacterForCampaign(pedido.campaignId, characterId),
    ]);
    if (!pode) return { ok: false, erro: "Você não pode agir por este personagem." };
    if (!record || record.archived_at) return { ok: false, erro: "Personagem indisponível." };
    const ficha = normalizeCharacter(record.payload);
    if (t.faixa === "alcanca" && ficha.ruptura_pendente !== true) return { ok: false, erro: "A Ruptura já se consolidou." };
    const antes = (t.antes ?? {}) as P;
    const depois = (t.depois ?? {}) as P;
    // Devolve só o que ESTA troca cobrou, sobre a ficha de agora.
    const perdaIntegridade = Math.max(0, (num(antes, "integridade") ?? 0) - (num(depois, "integridade") ?? 0));
    const integridadeAgora = ficha.recursos_atuais?.integridade ?? 0;
    const salvarFicha = updateCharacterSheetPayload(characterId, {
      ...ficha,
      sobrecarga_usada_dia: Math.max(0, (ficha.sobrecarga_usada_dia ?? 0) - 1),
      perdas_sobrecarga: (ficha.perdas_sobrecarga ?? []).filter((p) => p.ponto !== num(depois, "sobrecarga")),
      recursos_atuais: ficha.recursos_atuais ? { ...ficha.recursos_atuais, integridade: integridadeAgora + perdaIntegridade } : ficha.recursos_atuais,
      ...(t.faixa === "alcanca" ? {
        ruptura_pendente: antes.rupturaPendente === true,
        ruptura_nivel_pendente: num(antes, "rupturaNivelPendente") ?? 0,
        ruptura_desde_descanso: antes.rupturaDesdeDescanso === true,
        ruptura_integridade: (antes.rupturaIntegridade as { antes: number; depois: number } | null | undefined) ?? null,
      } : {}),
      ...(perdaIntegridade > 0 ? { ultima_vontade_pendente: antes.ultimaVontadePendente === true } : {}),
    });
    const gravarLog = addLog({
      campaignId: pedido.campaignId, characterId, type: "sobrecarga_troca", visibility: troca.visibility,
      payload: { rolagemId: pedido.logId, acao: "desfazer", characterId, characterNome: record.name, trocaId: troca.id },
    });
    await Promise.all([salvarFicha, gravarLog]);
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desfazer a troca.") };
  }
}
