"use server";

/**
 * Resolução interativa de COMBATE a partir do card do feed.
 *
 * Hoje um passo: **aplicar dano**. É a operação que estava presa dentro
 * do componente `/dev/table` (`handleGmDamage`, estado local, sem
 * proteção contra repetição) e que o painel precisa chamar de um jeito
 * que aguente o mundo real.
 *
 * Cinco garantias, todas do lado do servidor:
 *
 *  1. AUTORIZADA  — `exigirNarradorPainel`, e a RLS de `characters` só
 *     autoriza o dono da campanha a escrever PV alheio de qualquer
 *     forma.
 *  2. CANÔNICA    — a regra de dano é `applyGmDamage`
 *     (`lib/character/gmActions.ts`), a mesma do resto do produto.
 *     Nada de aritmética nova aqui.
 *  3. PERSISTENTE — grava no personagem e registra o evento no log.
 *  4. IDEMPOTENTE — a trava é a PK `(workflow_id, step)` de
 *     `campaign_workflow_steps` (migration 0091). O segundo envio do
 *     MESMO passo é recusado pelo BANCO, não por um booleano de
 *     interface: duplo clique, retry de rede e duas sessões
 *     simultâneas convergem para uma aplicação só.
 *  5. ATÔMICA — a trava, a ficha e o log de dano são gravados juntos,
 *     sobre a versão do ataque e da ficha usadas para calcular a perda.
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { getCharacter } from "@/lib/character/storage";
import { mudancasDaFicha, reverterMudancas, type MudancaFicha } from "@/lib/character/desfazerDano";
import { applyGmDamage, normalizeCharacter } from "@/lib/character";
import { progression } from "@/lib/character/classManagement";
import { ehMassivo, ferimentosPossiveis, golpeEmQuemCaiu } from "../../combate/estado";
import type { TableLogEntry } from "@/lib/table";
import { addLog } from "@/lib/table/storage";
import { lerTrilhaDaCenaAtiva } from "@/lib/vtt/sceneStorage";
import { comCondicao, condicao, mudarFichaDoToken, nomeDaCondicao } from "../../acoes/corpoServidor";
import { concluirCritico, resumoDosTestes, testesDoCritico, voltarCondicoes } from "../../acoes/criticoServidor";
import { voltarDoTiro, voltarTestesDoCritico } from "../../acoes/conjuracaoActions";
import { depoisDaHabilidade } from "../../acoes/habilidadeServidor";
import { depoisDoTiro } from "../../acoes/tiroServidor";
import { gravar, gravarNaCena, trilhaOuLivre } from "../../acoes/combateServidor";
import { trilhaDaCena } from "../../acoes/trocaServidor";
import { condicoesDe, propriedadesDoCritico, type Critico } from "../../combate/criticos";
import { causarNaFicha } from "../../combate/criticoNaFicha";
import type { Conjuracao } from "../../combate/conjuracao";
import type { Efeito } from "../../combate/efeitos";
import { aplicarComando } from "../../combate/modelo";
import { blindar } from "../../combate/noAtaque";
import { calcularDano } from "./calculoDano";
import { decisaoPendente } from "./decisaoDano";
import { exigirNarradorPainel, mensagemDeErro, type ResultadoPainel } from "./comum";
import { seguirSem } from "@/lib/logger";

const TABELA_PASSOS = "campaign_workflow_steps";

export interface ResultadoAplicacaoDano {
  /** `true` quando ESTA chamada foi a que aplicou; `false` quando o passo já estava aplicado. */
  aplicadoAgora: boolean;
  pvAntes: number;
  pvDepois: number;
  alvoNome: string;
  /** Quanto a armadura da região absorveu (0 sem região ou sem armadura que case). */
  mitigado?: number;
}

/** Lê a entrada de log do ataque, pelo id, já filtrada por visibilidade no servidor. */
async function lerEntrada(campaignId: string, logId: string): Promise<TableLogEntry | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client
    .from("table_logs")
    .select()
    .eq("id", logId)
    .eq("campaign_id", campaignId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as TableLogEntry | null) ?? null;
}

/**
 * Aplica o dano de um ataque já resolvido ao personagem alvo.
 *
 * O cliente manda só o ID DA LINHA de log do ataque — nunca o valor do
 * dano nem o alvo. Os dois são relidos do payload gravado, então um
 * browser adulterado não consegue aplicar 999 de dano em quem quiser.
 */
export interface PreviaDano {
  dano: number;
  danoRolado: number | null;
  ajusteMargem: number | null;
  regiao: string | null;
  bloqueou: boolean;
  armadura: string | null;
  protecao: { tipo: "mit" | "pd"; antes: number; depois: number; max: number } | null;
  camadas: { nome: string; antes: number; depois: number }[];
  mitigado: number;
  danoFinal: number;
  pvAntes: number;
  pvDepois: number;
  alvoNome: string;
}

/** O que "Aplicar dano" VAI fazer — sem gravar nada. Só o narrador. */
export async function preverDanoAction(params: { campaignId: string; logId: string }): Promise<ResultadoPainel<PreviaDano>> {
  const v = await exigirNarradorPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const entrada = await lerEntrada(params.campaignId, params.logId);
    if (!entrada) return { ok: false, erro: "Este ataque não está mais disponível." };
    const p = entrada.payload as Record<string, unknown>;
    const dano = typeof p.dano === "number" ? p.dano : null;
    const alvoId = typeof p.alvoCharacterId === "string" ? p.alvoCharacterId : null;
    if (dano == null || !alvoId) return { ok: false, erro: "Sem dano ou alvo para prever." };
    const [alvo, trilha] = await Promise.all([getCharacter(alvoId), lerTrilhaDaCenaAtiva(params.campaignId).catch(seguirSem("combatePainel.lerTrilhaDaCenaAtiva", null))]);
    if (!alvo) return { ok: false, erro: "Personagem alvo não encontrado." };
    const personagem = normalizeCharacter(alvo.payload);
    const c = await calcularDano(personagem, p, dano, {
      cena: v.acesso.campaign.current_scene,
      rodada: (trilha as { rodada?: number } | null)?.rodada ?? Math.max(v.acesso.campaign.current_round, personagem.current_round ?? 1),
    });
    const simulado = applyGmDamage(c.personagem, "pv", c.danoFinal, new Date().toISOString());
    return {
      ok: true,
      dados: {
        dano,
        danoRolado: typeof p.danoBrutoRolado === "number" ? p.danoBrutoRolado : null,
        ajusteMargem: typeof p.ajusteMargem === "number" ? p.ajusteMargem : null,
        regiao: c.regiao, bloqueou: c.bloqueou, armadura: c.armaduraNome, protecao: c.protecao, camadas: c.camadas,
        mitigado: c.mitigado, danoFinal: c.danoFinal, pvAntes: simulado.before, pvDepois: simulado.after, alvoNome: alvo.name,
      },
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao prever o dano.") };
  }
}

export async function aplicarDanoDoAtaqueAction(params: {
  campaignId: string;
  /** `table_logs.id` do evento de ataque. */
  logId: string;
}): Promise<ResultadoPainel<ResultadoAplicacaoDano>> {
  const v = await exigirNarradorPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };

  try {
    const entrada = await lerEntrada(params.campaignId, params.logId);
    if (!entrada) return { ok: false, erro: "Este ataque não está mais disponível." };

    const p = entrada.payload as Record<string, unknown>;
    const dano = typeof p.dano === "number" ? p.dano : typeof p.danoTotal === "number" ? p.danoTotal : null;
    const alvoId =
      typeof p.alvoCharacterId === "string"
        ? p.alvoCharacterId
        : typeof p.defensorCharacterId === "string"
          ? p.defensorCharacterId
          : typeof p.targetCharacterId === "string"
            ? p.targetCharacterId
            : null;

    if (dano == null || dano <= 0) return { ok: false, erro: "Este ataque não registrou dano a aplicar." };
    if (!alvoId) return { ok: false, erro: "Este ataque não registrou um personagem alvo." };

    const client = await getScopedTableClient();
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const [alvo, trilha] = await Promise.all([getCharacter(alvoId), lerTrilhaDaCenaAtiva(params.campaignId).catch(seguirSem("combatePainel.lerTrilhaDaCenaAtiva", null))]);
      if (!alvo || alvo.campaign_id !== params.campaignId || alvo.archived_at) {
        return { ok: false, erro: "O personagem alvo está indisponível nesta campanha." };
      }
      const agoraIso = new Date().toISOString();
      // A Blindagem gasta os próprios PD antes da armadura.
      const cena = typeof p.sceneId === "string" ? p.sceneId : null, efeitosDaCena = cena && p.bloqueou !== true ? (await trilhaOuLivre(cena, []).catch(seguirSem("combatePainel.trilhaOuLivre", null)))?.efeitos ?? [] : [];
      const blindagem = blindar(efeitosDaCena, typeof p.alvoTokenId === "string" ? p.alvoTokenId : "", typeof p.tipoDano === "string" ? p.tipoDano : null, dano);
      const calc = await calcularDano(normalizeCharacter(alvo.payload), p, blindagem?.resto ?? dano, {
        cena: v.acesso.campaign.current_scene,
        rodada: (trilha as { rodada?: number } | null)?.rodada ?? Math.max(v.acesso.campaign.current_round, alvo.payload.current_round ?? 1),
      });
      const { danoFinal, armaduraNome, regiao, efeitoClasse } = calc, mitigado = calc.mitigado + (blindagem?.segurou ?? 0);
      const resumoDefesa = [blindagem && `Blindagem ${blindagem.efeito.pd} → ${blindagem.efeito.pd! - blindagem.segurou} PD`, calc.resumoDefesa].filter(Boolean).join(" · ") || null;
      const golpe = applyGmDamage(calc.personagem, "pv", danoFinal, agoraIso), pvTemporario = calc.personagem.recursos_atuais?.pv_temporario ?? 0;
      // A Rajada Elemental gélida prende no chão. O Desfazer do dano leva a condição junto.
      const presa = p.bloqueou !== true && (p.rajadaElemental as { escolha?: number } | undefined)?.escolha === 1;
      const aposGolpe = golpeEmQuemCaiu(calc.personagem, golpe.character, "pv", danoFinal), caiu = golpe.before > 0 && golpe.after <= 0;
      // O sucesso crítico: as condições entram na mesma gravação do dano.
      const propriedades = propriedadesDoCritico(p), causou = causarNaFicha(presa ? comCondicao(aposGolpe, "agarrado", null) : aposGolpe, condicoesDe(propriedades), nomeDaCondicao, agoraIso);
      const testes = await testesDoCritico(params.campaignId, p, propriedades, golpe.after <= 0), critico: Critico | null = propriedades.length ? { propriedades, condicoes: causou.condicoes, testes: resumoDosTestes(testes) } : null;
      const resultado = { ...golpe, character: causou.character };
      const massivo = p.bloqueou === true || !ehMassivo({ margem: typeof p.margem === "number" ? p.margem : null, final: danoFinal, pvAntes: golpe.before + pvTemporario }) ? null
        : ferimentosPossiveis(regiao, typeof p.subtipoDano === "string" ? p.subtipoDano : null);
      // Contundido 2 de novo: um dos membros atingidos fratura.
      const possiveis = massivo ?? fraturaEm(causou.fratura, regiao);
      const ehPn = alvo.payload.metadados?.tipo_personagem === "pn";
      const efeitos = Array.isArray(p.efeitosClasse) ? p.efeitosClasse.filter(
        (efeito) => efeito?.id !== p.reducaoClasse,
      ) : [];
      if (efeitoClasse) efeitos.push(efeitoClasse);
      else if (p.reducaoClasse) efeitos.push({
        id: p.reducaoClasse, nome: p.reducaoClasse === "absorver_impacto" ? "Absorver Impacto" : "Negar a Dor",
        autor: alvo.name, detalhe: "Nenhuma redução foi aplicada. Ímpeto preservado.",
      });
      const { data, error } = await client.rpc("vtt_commit_class_aware_damage", {
        p_campaign: params.campaignId, p_log: entrada.id, p_target: alvoId,
        p_expected: alvo.updated_at, p_character: resultado.character,
        p_result: {
          characterNome: alvo.name, alvoNome: alvo.name, alvoCharacterId: alvoId, dano: danoFinal, danoBruto: dano,
          regiao, armadura: armaduraNome, mitigado, resumoDefesa, efeitosClasse: efeitos, ...(possiveis ? { massivo: possiveis } : {}), ...(critico ? { critico } : {}),
          caiu,
          ...(ehPn ? {} : { pvAntes: resultado.before, pvDepois: resultado.after, protecao: calc.protecao }),
          source: "vtt_painel_combate",
        },
      });
      // Pela mensagem: o banco nunca devolve 40001, e 23514 também é de outras recusas.
      if (error?.message.includes("O alvo mudou") && tentativa === 0) continue;
      if (error) return { ok: false, erro: error.message };
      if (data !== true) {
        const pv = normalizeCharacter(alvo.payload).recursos_atuais?.pv ?? 0;
        return { ok: true, dados: { aplicadoAgora: false, pvAntes: pv, pvDepois: pv, alvoNome: alvo.name } };
      }
      if (blindagem && cena) await gastarBlindagem(cena, blindagem.efeito, blindagem.efeito.pd! - blindagem.segurou);
      // O que mudou na ficha fica guardado só para o narrador (log "gm"), para o Desfazer.
      await addLog({
        campaignId: params.campaignId, characterId: alvoId, type: "attack_damage_snapshot", visibility: "gm",
        payload: { workflowId: typeof p.workflowId === "string" ? p.workflowId : entrada.id, alvoCharacterId: alvoId,
          pvAntes: resultado.before, pvDepois: resultado.after, protecao: calc.protecao,
          mudancas: mudancasDaFicha(normalizeCharacter(alvo.payload), resultado.character),
          ...(blindagem ? { blindagem: { cena, efeito: blindagem.efeito, depois: blindagem.efeito.pd! - blindagem.segurou } } : {}) },
      }).catch(seguirSem("combatePainel.addLog", null));
      if (critico) await concluirCritico(params.campaignId, p, critico, testes, entrada.visibility);
      await depoisDoTiro(params.campaignId, p, danoFinal, entrada.visibility);
      await depoisDaHabilidade(params.campaignId, p, { dano: danoFinal, caiu });
      return { ok: true, dados: {
        aplicadoAgora: true, pvAntes: resultado.before, pvDepois: resultado.after, alvoNome: alvo.name, mitigado,
      } };
    }
    return { ok: false, erro: "O alvo mudou antes de aplicar dano." };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao aplicar o dano.") };
  }
}

/**
 * O dano rolado anda sozinho. A mesa do NARRADOR chama isto para cada ataque
 * recém-rolado (só a conta dele escreve o PV alheio):
 *   · alguém ainda pode usar uma habilidade → registra de quem é a vez;
 *   · ninguém pode → aplica o dano;
 *   · alvo sem ficha, ou dano zero → fecha o cartão no dano rolado.
 * Chamar de novo é seguro: cada desfecho tem a própria trava no banco.
 */
export async function avancarDanoAction(params: { campaignId: string; logId: string }): Promise<ResultadoPainel> {
  const v = await exigirNarradorPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const entrada = await lerEntrada(params.campaignId, params.logId);
    const p = (entrada?.payload ?? {}) as Record<string, unknown>;
    if (!entrada || entrada.type !== "attack_resolved" || p.danoDireto !== true) return { ok: false, erro: "Este ataque não está mais disponível." };
    const workflowId = typeof p.workflowId === "string" ? p.workflowId : entrada.id;
    const client = await getScopedTableClient();
    const travar = async (step: string) => {
      const { error } = await client.from(TABELA_PASSOS).insert({
        campaign_id: params.campaignId, workflow_id: workflowId, step, log_id: entrada.id, applied_by: v.acesso.campaign.owner_id,
      });
      if (error && error.code !== "23505") throw new Error(error.message);
      return !error;
    };
    const characterId = typeof p.atacanteCharacterId === "string" ? p.atacanteCharacterId : undefined;

    const vez = await decisaoPendente(params.campaignId, entrada, v.acesso.campaign);
    if (vez) {
      if (await travar(`vez:${vez.papel === "atacante" ? "a" : "d"}:${entrada.id.replace(/-/g, "")}`)) {
        await addLog({ campaignId: params.campaignId, characterId, type: "attack_damage_waiting", visibility: entrada.visibility,
          payload: { workflowId, ataqueLogId: entrada.id, vez } });
      }
      return { ok: true };
    }
    if (typeof p.alvoCharacterId === "string" && Number(p.dano) > 0) {
      const r = await aplicarDanoDoAtaqueAction(params);
      if (r.ok) await lembrarQuemFeriu(params.campaignId, p);
      return r.ok ? { ok: true } : { ok: false, erro: r.erro };
    }
    if (await travar("aplicar_dano")) {
      const golpe = await criticoSemDano(params.campaignId, p);
      await addLog({ campaignId: params.campaignId, characterId, type: "attack_damage_applied", visibility: entrada.visibility,
        payload: { ...p, workflowId, ataqueLogId: entrada.id, danoAplicado: true, ...(golpe ? { critico: golpe.critico, ...(golpe.massivo ? { massivo: golpe.massivo } : {}) } : {}) } });
      if (golpe) await concluirCritico(params.campaignId, p, golpe.critico, golpe.testes, entrada.visibility);
      await depoisDoTiro(params.campaignId, p, Number(p.dano) || 0, entrada.visibility);
      // Sem ficha, só a mesa sabe quantos PV a pessoa tinha.
      await depoisDaHabilidade(params.campaignId, p, { dano: Number(p.dano) || 0, caiu: false });
      if (Number(p.dano) > 0) await lembrarQuemFeriu(params.campaignId, p);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao aplicar o dano.") };
  }
}

const fraturaEm = (fratura: boolean, regiao: unknown): ReturnType<typeof ferimentosPossiveis> =>
  (fratura && (regiao === "bracos" || regiao === "pernas") ? { parte: regiao === "bracos" ? "braco" : "perna", tipos: ["ferido"] } : null);

/** Alvo sem ficha, ou golpe que a proteção segurou inteiro: o crítico vale do mesmo jeito. */
async function criticoSemDano(campaignId: string, p: Record<string, unknown>): Promise<{ critico: Critico; testes: Conjuracao[]; massivo: ReturnType<typeof ferimentosPossiveis> } | null> {
  const propriedades = propriedadesDoCritico(p), quem = (p.alvoOriginal as { tokenId?: string } | null | undefined)?.tokenId;
  if (!propriedades.length || !quem) return null;
  const slugs = condicoesDe(propriedades);
  let causou: Omit<ReturnType<typeof causarNaFicha>, "character"> = { condicoes: [], fratura: false };
  if (slugs.length) {
    const naFicha = await mudarFichaDoToken(campaignId, quem, (c) => { const x = causarNaFicha(c, slugs, nomeDaCondicao, new Date().toISOString()); causou = x; return x.character; });
    // Sem ficha, a condição fica no próprio token, sem nível.
    if (!naFicha) for (const slug of slugs) causou.condicoes.push({ slug, antes: await condicao(campaignId, quem, slug, true) ? 0 : 1, depois: 1 });
  }
  const testes = await testesDoCritico(campaignId, p, propriedades, false);
  return { critico: { propriedades, condicoes: causou.condicoes, testes: resumoDosTestes(testes) }, testes, massivo: fraturaEm(causou.fratura, p.regiao) };
}

/**
 * Caça Persistente: o Sangrando que vier deste golpe é de quem golpeou. Só
 * grava quando isso importa: quem atacou é Assassino, ou outro acabou de
 * passar na frente de um.
 */
async function lembrarQuemFeriu(campaignId: string, p: Record<string, unknown>): Promise<void> {
  const cena = typeof p.sceneId === "string" ? p.sceneId : null, por = typeof p.actorTokenId === "string" ? p.actorTokenId : null;
  const quem = ((p.bloqueadoPor ?? p.alvoOriginal) as { tokenId?: string } | null | undefined)?.tokenId;
  if (!cena || !por || !quem) return;
  try {
    const [atacante, trilha] = await Promise.all([typeof p.atacanteCharacterId === "string" ? getCharacter(p.atacanteCharacterId) : null, trilhaDaCena(cena)]);
    const alvo = trilha?.participantes.find((x) => x.id === quem);
    if (!alvo || (alvo.estado.ferido?.por === por && alvo.estado.ferido.rodada === trilha!.rodada)) return;
    const assassino = atacante?.campaign_id === campaignId && progression(normalizeCharacter(atacante.payload))?.subclasse_id === "assassino";
    if (assassino || alvo.estado.ferido) await gravar(cena, (e) => aplicarComando(e, { t: "ferir", id: quem, por }));
  } catch { /* O dano já valeu; sem isto só falta a marca. */ }
}

/** Sem PD, a Blindagem se desfaz. */
async function gastarBlindagem(cena: string, efeito: Efeito, pd: number): Promise<void> {
  await gravarNaCena(cena, [], (e) => aplicarComando(e, pd > 0 ? { t: "porEfeito", efeito: { ...efeito, pd } } : { t: "tirarEfeito", efeitoId: efeito.id })).catch(seguirSem("combatePainel.gravarNaCena", null));
}

/** Devolve o que o dano tirou (PV, proteção, Ímpeto) ou aplica de novo. Só o narrador. */
export async function desfazerDanoAction(params: { campaignId: string; workflowId: string; sentido: "desfazer" | "refazer" }): Promise<ResultadoPainel> {
  const v = await exigirNarradorPainel(params.campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  try {
    const client = await getScopedTableClient();
    const { data, error } = await client.from("table_logs").select()
      .eq("campaign_id", params.campaignId).eq("payload->>workflowId", params.workflowId)
      .in("type", ["attack_damage_applied", "attack_damage_snapshot", "attack_damage_undone"]).is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const logs = (data ?? []) as TableLogEntry[];
    const aplicado = logs.find((l) => l.type === "attack_damage_applied");
    const guardado = logs.find((l) => l.type === "attack_damage_snapshot" && l.visibility === "gm")?.payload as { alvoCharacterId?: string; mudancas?: MudancaFicha[]; blindagem?: { cena: string; efeito: Efeito; depois: number } } | undefined;
    if (!aplicado || !guardado?.alvoCharacterId || !guardado.mudancas) return { ok: false, erro: "Este dano não pode ser desfeito." };
    const desfeito = logs.find((l) => l.type === "attack_damage_undone")?.payload.desfeito === true;
    if (desfeito === (params.sentido === "desfazer")) return { ok: true };

    // O que veio depois do dano volta primeiro: os testes do sucesso crítico.
    const doGolpe = aplicado.payload as Record<string, unknown>;
    if (params.sentido === "desfazer") {
      if (typeof doGolpe.sceneId === "string") await voltarDoTiro(params.campaignId, doGolpe.sceneId, params.workflowId, null);
      await voltarTestesDoCritico(params.campaignId, doGolpe.critico);
    }
    const alvo = await getCharacter(guardado.alvoCharacterId);
    if (!alvo || alvo.campaign_id !== params.campaignId) return { ok: false, erro: "O personagem alvo está indisponível nesta campanha." };
    const { data: gravado, error: erroGravar } = await client.from("characters")
      .update({ payload: reverterMudancas(alvo.payload, guardado.mudancas, params.sentido) })
      .eq("id", alvo.id).eq("updated_at", alvo.updated_at).select("id");
    if (erroGravar) throw new Error(erroGravar.message);
    if (!gravado?.length) return { ok: false, erro: "A ficha do alvo mudou agora. Tente de novo." };
    await voltarCondicoes(params.campaignId, doGolpe, params.sentido);
    const b = guardado.blindagem;
    if (b) await gastarBlindagem(b.cena, b.efeito, params.sentido === "desfazer" ? b.efeito.pd! : b.depois);
    await addLog({
      campaignId: params.campaignId, characterId: aplicado.character_id ?? undefined, type: "attack_damage_undone", visibility: aplicado.visibility,
      payload: { workflowId: params.workflowId, desfeito: params.sentido === "desfazer" },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desfazer o dano.") };
  }
}

/**
 * Passos já aplicados desta campanha — o card usa para nascer no estado
 * certo depois de um reload, sem inferir nada da interface.
 */
export async function lerPassosAplicadosAction(campaignId: string): Promise<ResultadoPainel<Record<string, string[]>>> {
  const v = await exigirNarradorPainel(campaignId);
  if (!v.ok) return { ok: true, dados: {} }; // jogador não precisa da trava; o card já não oferece a ação
  try {
    const client = await getScopedTableClient();
    const { data, error } = await client
      .from(TABELA_PASSOS)
      .select("workflow_id, step")
      .eq("campaign_id", campaignId)
      .order("applied_at", { ascending: false })
      .limit(400);
    if (error) throw new Error(error.message);
    const mapa: Record<string, string[]> = {};
    for (const r of (data ?? []) as { workflow_id: string; step: string }[]) {
      (mapa[r.workflow_id] ??= []).push(r.step);
    }
    return { ok: true, dados: mapa };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao ler o estado dos workflows.") };
  }
}
