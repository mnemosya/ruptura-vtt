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

import { getScopedTableClient } from "../../../../../../lib/auth/scopedClient";
import { getCharacter } from "../../../../../../lib/character/storage";
import { reduzirPerdaPvDaClasse } from "../../../../../../lib/character/classDamage";
import {
  applyGmDamage,
  armaduraDaRegiao,
  getEquippedDefenseProfile,
  normalizeCharacter,
  normalizeItemContent,
  resolveLayeredDefense,
  type BodyRegion,
} from "../../../../../../lib/character";
import { listItems } from "../../../../../../lib/content";
import type { TableLogEntry } from "../../../../../../lib/table";
import { lerTrilhaDaCenaAtiva } from "../../../../../../lib/vtt/sceneStorage";
import { exigirNarradorPainel, mensagemDeErro, type ResultadoPainel } from "./comum";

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

const REGIOES: readonly BodyRegion[] = ["cabeca", "tronco", "bracos", "pernas"];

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
/**
 * O dano que chega ao PV: região escolhida pelo ATACANTE (gravada no
 * ataque) → armadura dessa região, ou PD do escudo se a defesa foi
 * Bloquear → `resolveDamageWithMitPd` (só absorve se a proteção casar
 * com o tipo de dano). Devolve o personagem com o desgaste de MIT/PD já
 * aplicado — quem chama decide se grava (aplicar) ou só mostra (prévia).
 */
async function calcularDano(personagemInicial: ReturnType<typeof normalizeCharacter>, p: Record<string, unknown>, dano: number, escopo: { cena: number; rodada: number }) {
  let personagem = personagemInicial;
  const regiaoBruta = typeof p.regiao === "string" ? p.regiao : null;
  const regiao = regiaoBruta && (REGIOES as readonly string[]).includes(regiaoBruta) ? (regiaoBruta as BodyRegion) : null;
  const bloqueou = p.bloqueou === true;
  let danoFinal = dano, mitigado = 0;
  let resumoDefesa: string | null = null, armaduraNome: string | null = null;
  let protecao: { tipo: "mit" | "pd"; antes: number; depois: number; max: number } | null = null;
  const camadas: { nome: string; antes: number; depois: number }[] = [];
  if (regiao || bloqueou) {
    const itens = (await listItems()).map((d) => normalizeItemContent(d.payload as Record<string, unknown>));
    const perfil = getEquippedDefenseProfile(personagem, itens);
    const txt = (...k: string[]) => { for (const c of k) if (typeof p[c] === "string" && p[c]) return p[c] as string; return undefined; };
    const armadura = !bloqueou && regiao ? armaduraDaRegiao(perfil, regiao) : undefined;
    const escudo = bloqueou ? perfil.escudo : undefined;
    if (armadura || escudo || regiao) {
      const r = resolveLayeredDefense({
        character: personagem,
        damageAmount: dano,
        damageType: txt("tipoDano", "danoTipo", "damageType"),
        damageSubtype: txt("subtipoDano", "danoSubtipo", "damageSubtype"),
        wasBlocked: bloqueou,
        defense: perfil,
        region: regiao ?? undefined,
      });
      personagem = r.character;
      danoFinal = r.finalDamage;
      mitigado = r.externa.mitigatedByMit + r.externa.mitigatedByPd + r.mitigatedByArs;
      resumoDefesa = r.summary;
      armaduraNome = [(armadura ?? escudo)?.instance.itemNome, r.ars ? "ARS" : null].filter(Boolean).join(" → ") || null;
      if (armadura) protecao = { tipo: "mit", antes: armadura.mitAtual, depois: r.externa.mitAfter ?? armadura.mitAtual, max: armadura.mitMax };
      if (escudo) protecao = { tipo: "pd", antes: escudo.pdAtual, depois: r.externa.pdAfter ?? escudo.pdAtual, max: escudo.pdMax };
      if (!armadura && r.ars) protecao = { tipo: "mit", antes: r.ars.before, depois: r.ars.after, max: r.ars.max };
      if (armadura) camadas.push({ nome: armadura.instance.itemNome, antes: armadura.mitAtual, depois: r.externa.mitAfter ?? armadura.mitAtual });
      if (escudo) camadas.push({ nome: escudo.instance.itemNome, antes: escudo.pdAtual, depois: r.externa.pdAfter ?? escudo.pdAtual });
      if (r.ars) camadas.push({ nome: "ARS", antes: r.ars.before, depois: r.ars.after });
    }
  }
  const reducao = reduzirPerdaPvDaClasse(personagem, danoFinal, p.reducaoClasse, escopo);
  if (reducao.efeito) {
    mitigado += danoFinal - reducao.perda;
    resumoDefesa = [resumoDefesa, reducao.efeito.nome, reducao.efeito.detalhe].filter(Boolean).join(" · ");
  }
  return { personagem: reducao.personagem, danoFinal: reducao.perda, mitigado, resumoDefesa, armaduraNome, regiao,
    bloqueou, protecao, camadas, efeitoClasse: reducao.efeito };
}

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
    const [alvo, trilha] = await Promise.all([getCharacter(alvoId), lerTrilhaDaCenaAtiva(params.campaignId).catch(() => null)]);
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
      const [alvo, trilha] = await Promise.all([getCharacter(alvoId), lerTrilhaDaCenaAtiva(params.campaignId).catch(() => null)]);
      if (!alvo || alvo.campaign_id !== params.campaignId || alvo.archived_at) {
        return { ok: false, erro: "O personagem alvo está indisponível nesta campanha." };
      }
      const agoraIso = new Date().toISOString();
      const calc = await calcularDano(normalizeCharacter(alvo.payload), p, dano, {
        cena: v.acesso.campaign.current_scene,
        rodada: (trilha as { rodada?: number } | null)?.rodada ?? Math.max(v.acesso.campaign.current_round, alvo.payload.current_round ?? 1),
      });
      const { danoFinal, mitigado, resumoDefesa, armaduraNome, regiao, efeitoClasse } = calc;
      const resultado = applyGmDamage(calc.personagem, "pv", danoFinal, agoraIso);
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
          regiao, armadura: armaduraNome, mitigado, resumoDefesa, efeitosClasse: efeitos,
          ...(ehPn ? {} : { pvAntes: resultado.before, pvDepois: resultado.after }),
          source: "vtt_painel_combate",
        },
      });
      if (error?.code === "40001" && tentativa === 0) continue;
      if (error) return { ok: false, erro: error.message };
      if (data !== true) {
        const pv = normalizeCharacter(alvo.payload).recursos_atuais?.pv ?? 0;
        return { ok: true, dados: { aplicadoAgora: false, pvAntes: pv, pvDepois: pv, alvoNome: alvo.name } };
      }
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
