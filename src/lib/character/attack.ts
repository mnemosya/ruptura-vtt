/**
 * Ataque contestado básico — checkpoint v0.47 (PRD 8.1/8.6), MIT/PD
 * integrados no v0.58 (fase 3).
 *
 * Escopo explícito e deliberadamente pequeno: resolve
 * "atacante rola vs. defensor rola, maior total vence" e aplica dano
 * ao PV do alvo quando o atacante vence — passando primeiro pelo
 * equipamento defensivo ATIVO do alvo (`resolveDamageWithMitPd`,
 * `getEquippedDefenseProfile`, checkpoint v0.58) quando o chamador
 * informa `defense`. Sem `defense` (ou sem armadura/escudo equipado),
 * o comportamento é IDÊNTICO ao anterior — dano bruto direto ao PV. A
 * arma usada pode ser identificada apenas para lembretes de
 * propriedades críticas; fórmula e tipo/subtipo de dano continuam
 * manuais e nunca são inferidos aqui.
 *
 * Fora de escopo, documentado no relatório (PRD 8.7/8.8, seções ainda
 * não implementadas por nenhum checkpoint anterior):
 * região do corpo, sobreposição de MIT por região, resolução
 * automática de propriedades críticas, cobertura, terreno,
 * modificadores ambientais, aplicação de condição por propriedade de
 * arma/magia (dano ígneo crítico sozinho NUNCA aplica Queimando aqui).
 *
 * Módulo puro: nunca acessa Supabase, nunca decide UI.
 */

import { detectCollapseOnResourceChange, resolveCollapseAdditionalDamage } from "./collapse";
import { resolveLayeredDefense } from "./arsDefense";
import { applyDamageThroughTemporaryPv } from "./temporaryPv";
import type { Character, CollapseRulesPayload } from "./types";
import {
  armaduraDaRegiao,
  deriveItemProperties,
  type InventoryItemInstance,
  type ItemContent,
  type EquippedDefenseProfile,
} from "./inventory";
import type { TechnicalContentItem } from "../content";

export interface ContestedRollResult {
  attackerTotal: number;
  defenderTotal: number;
  /** attackerTotal - defenderTotal. */
  margin: number;
  /**
   * Empate (margin === 0) favorece o DEFENSOR — decisão de produto
   * deste checkpoint (o PRD não especifica desempate de ataque
   * contestado); documentada aqui por ser a única regra nova
   * inventada neste módulo.
   */
  attackerWins: boolean;
}

export interface AttackCriticalRules {
  minMargin: number | null;
  valid: boolean;
  invalidReason?: string;
}

export interface CriticalItemPropertySuggestion {
  id: string;
  slug: string;
  name: string;
  text: string;
  origins: string[];
  automatic: false;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Formata sugestões persistidas em log sem despejar JSON bruto. */
export function formatCriticalItemPropertySuggestions(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const formatted = value
    .map(asRecord)
    .filter((suggestion): suggestion is Record<string, unknown> => suggestion !== null)
    .map((suggestion) => {
      const name = typeof suggestion.name === "string" ? suggestion.name : null;
      const text = typeof suggestion.text === "string" ? suggestion.text : null;
      if (!name) return null;
      return text && text !== name ? `${name}: ${text}` : name;
    })
    .filter((suggestion): suggestion is string => suggestion !== null);
  return formatted.length > 0 ? `Propriedades críticas: ${formatted.join(" · ")} (aplicação manual).` : null;
}

/** Lê o limiar crítico do `combat_field.regiao_corpo_ataque`, sem fallback numérico inventado. */
export function normalizeAttackCriticalRules(combatField: unknown): AttackCriticalRules {
  const root = asRecord(combatField);
  const bodyRegion = asRecord(root?.regiao_corpo_ataque);
  const margins = Array.isArray(bodyRegion?.margens) ? bodyRegion.margens : [];
  const critical = margins.map(asRecord).find((margin) => margin?.id === "sucesso_critico");
  const interval = critical?.intervalo_margem;
  if (
    !Array.isArray(interval) ||
    typeof interval[0] !== "number" ||
    !Number.isFinite(interval[0])
  ) {
    return {
      minMargin: null,
      valid: false,
      invalidReason: "Limiar de sucesso crítico ausente ou inválido no combat_field.",
    };
  }
  return { minMargin: interval[0], valid: true };
}

/**
 * Sugere apenas propriedades críticas da instância explicitamente usada.
 * Nunca aplica condição, dano extra, resistência, movimento ou MIT.
 */
export function deriveCriticalItemPropertySuggestions(params: {
  margin: number;
  rules: AttackCriticalRules;
  itemInstance?: InventoryItemInstance;
  itemContent?: ItemContent;
  properties: TechnicalContentItem[];
  runes?: TechnicalContentItem[];
}): CriticalItemPropertySuggestion[] {
  if (
    !params.rules.valid ||
    params.rules.minMargin == null ||
    params.margin < params.rules.minMargin ||
    !params.itemInstance
  ) {
    return [];
  }

  return deriveItemProperties({
    instance: params.itemInstance,
    item: params.itemContent,
    properties: params.properties,
    runes: params.runes,
  })
    .filter((property) => property.critical)
    .map((property) => ({
      id: property.id,
      slug: property.slug,
      name: property.label,
      text: property.description ?? property.label,
      origins: property.sources.map((source) => source.label),
      automatic: false as const,
    }));
}

/** Compara dois totais já rolados (ex.: via `rollPericia`, `lib/dice`) — nunca rola dado sozinho. */
export function resolveContestedRoll(attackerTotal: number, defenderTotal: number): ContestedRollResult {
  const margin = attackerTotal - defenderTotal;
  return { attackerTotal, defenderTotal, margin, attackerWins: margin > 0 };
}

// ---------------------------------------------------------------------
// Margem → região do corpo (checkpoint pós-v0.50, "Resolver Ataque" com
// alvo/região manuais em /dev/table). Tabela fixa do capítulo de
// Combate — nunca lida de conteúdo, é regra de sistema, não de item.
// ---------------------------------------------------------------------

export type MarginBand = "miss" | "limited" | "standard" | "critical";

export interface MarginBandRules {
  band: MarginBand;
  /** Regiões liberadas para escolha nesta faixa de margem (vazio quando `miss`). */
  allowedRegions: BodyRegion[];
  /** "flat" = modificador fixo somado ao dano bruto; "extraDie" = +1 dado do mesmo tipo (regra da margem, não propriedade de arma); "none" = sem ajuste. */
  modifierType: "flat" | "extraDie" | "none";
  /** Valor do ajuste "flat" (ex.: -1 na faixa limitada). 0 nas demais faixas. */
  flatModifier: number;
}

export type BodyRegion = "cabeca" | "tronco" | "bracos" | "pernas";

export const BODY_REGIONS: readonly BodyRegion[] = ["cabeca", "tronco", "bracos", "pernas"];

export const BODY_REGION_LABELS: Record<BodyRegion, string> = {
  cabeca: "Cabeça",
  tronco: "Tronco",
  bracos: "Braços",
  pernas: "Pernas",
};

/**
 * Margem negativa: ataque errou, nenhuma região liberada (bloqueado, a
 * menos que o narrador use override). Margem 0–2: só Tronco, -1 no
 * dano. Margem 3–6: Tronco/Braços/Pernas, sem ajuste. Margem 7+: todas
 * as regiões, +1 dado de dano (regra de margem crítica — não é
 * propriedade de arma, não confundir com `deriveCriticalItemPropertySuggestions`).
 */
export function resolveMarginBand(margin: number): MarginBandRules {
  if (margin < 0) {
    return { band: "miss", allowedRegions: [], modifierType: "none", flatModifier: 0 };
  }
  // Cap. 13, MARGENS DE IMPACTO EM COMBATE: 0 a +2 limitado (tronco,
  // –1 no dano), +3 a +6 padrão, +7 ou mais crítico (+1 dado de dano).
  if (margin <= 2) {
    return { band: "limited", allowedRegions: ["tronco"], modifierType: "flat", flatModifier: -1 };
  }
  if (margin <= 6) {
    return { band: "standard", allowedRegions: ["tronco", "bracos", "pernas"], modifierType: "none", flatModifier: 0 };
  }
  return { band: "critical", allowedRegions: [...BODY_REGIONS], modifierType: "extraDie", flatModifier: 0 };
}

/** Dado que o sucesso crítico acrescenta a um dano fixo, como o do ataque desarmado (Corpo). */
export const DADO_DO_CRITICO_FIXO = 4;

/**
 * Os dados que o dano pede: `NdM±K` rola N dados de M lados, e o crítico
 * soma mais um do mesmo tipo, sempre por último. Dano fixo só rola no
 * crítico: 1d4. `null` = nada a rolar.
 */
export function damageDice(formula: string | null | undefined, critico: boolean): { quantidade: number; lados: number; mod: number } | null {
  const f = (formula ?? "").replace(/\s+/g, "");
  if (/^\d+$/.test(f)) return critico ? { quantidade: 1, lados: DADO_DO_CRITICO_FIXO, mod: Number(f) } : null;
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(f);
  return m ? { quantidade: Number(m[1]) + (critico ? 1 : 0), lados: Number(m[2]), mod: m[3] ? Number(m[3]) : 0 } : null;
}

/** Rola +1 dado do mesmo tipo da fórmula-base ("1d6" → +1d6) — null quando a fórmula não é um dado simples (ex.: dano não estruturado ou fixo). */
export function rollExtraMarginDie(formula: string, rng: () => number = Math.random): number | null {
  const match = /^(\d+)d(\d+)/.exec(formula.trim().replace(/\s+/g, ""));
  if (!match) return null;
  const lados = Number(match[2]);
  return 1 + Math.floor(rng() * lados);
}

/** MIT lido do equipamento defensivo ATIVO do alvo (`getEquippedDefenseProfile`) — modelo atual não tem MIT por região (checkpoint v0.58 documentou isso como fora de escopo); o mesmo valor flat vale para qualquer região escolhida. `region` fica no parâmetro só para deixar a chamada explícita sobre qual região está sendo resolvida (uso futuro se o modelo evoluir para MIT por região). */
export function getRegionMit(
  defense: EquippedDefenseProfile | undefined,
  region: BodyRegion | "",
): { mit: number; source: "structured" | "manual" | "none" } {
  // Com região: a armadura DAQUELA região (uma por região). Sem região:
  // a armadura "única" das chamadas antigas.
  const armadura = region ? armaduraDaRegiao(defense, region) : defense?.armadura;
  if (armadura) return { mit: armadura.mitAtual, source: "structured" };
  return { mit: 0, source: "none" };
}

export interface MarginDamageResolution {
  character: Character;
  rawDamage: number;
  marginDamageModifier: number;
  damageAfterMargin: number;
  mitApplied: number;
  finalDamage: number;
  pvBefore: number;
  pvAfter: number;
  collapseStarted: boolean;
  collapseTipo: "pv" | "pe" | null;
  collapseWarnings: string[];
  collapseAdvanceLogs: string[];
  collapseAdvanceTableLogs: { type: string; payload: Record<string, unknown> }[];
}

/**
 * Aplica dano final (já com ajuste de margem e MIT já decididos pelo
 * chamador) ao PV do alvo — mesmo padrão de `applyAttackDamage`/
 * `applyGmDamage`: clamp em 0, aciona `detectCollapseOnResourceChange`
 * e, se aplicável, `resolveCollapseAdditionalDamage`. Não decide
 * fórmula/MIT sozinho — quem chama já resolveu `rawDamage` (rolado ou
 * manual) e `mit` (estruturado ou manual) antes de chegar aqui.
 */
export function applyMarginBasedAttackDamage(params: {
  character: Character;
  rawDamage: number;
  marginDamageModifier: number;
  mit: number;
  nowIso: string;
  collapseRules?: CollapseRulesPayload | null;
  round?: number;
  scene?: number;
  rng?: () => number;
}): MarginDamageResolution {
  const rawDamage = Math.max(0, Math.trunc(params.rawDamage));
  const mit = Math.max(0, Math.trunc(params.mit));
  const damageAfterMargin = Math.max(0, rawDamage + params.marginDamageModifier);
  const finalDamage = Math.max(0, damageAfterMargin - mit);

  const damage = applyDamageThroughTemporaryPv(params.character, finalDamage);
  const pvBefore = damage.pvBefore;
  const peAtual = params.character.recursos_atuais?.pe ?? 0;
  const pvAfter = damage.pvAfter;
  const withDamage = damage.character;

  const collapse = detectCollapseOnResourceChange(
    withDamage,
    { pv: pvBefore, pe: peAtual },
    { pv: pvAfter, pe: peAtual },
    params.nowIso,
  );

  let finalCharacter = collapse.character;
  let collapseAdvanceLogs: string[] = [];
  let collapseAdvanceTableLogs: { type: string; payload: Record<string, unknown> }[] = [];
  if (!collapse.started && !collapse.ended && damage.appliedToPv > 0) {
    const additional = resolveCollapseAdditionalDamage({
      character: finalCharacter,
      resource: "pv",
      damageAmount: damage.appliedToPv,
      rules: params.collapseRules,
      round: params.round,
      scene: params.scene,
      nowIso: params.nowIso,
      rng: params.rng,
    });
    finalCharacter = additional.character;
    collapseAdvanceLogs = additional.logs;
    collapseAdvanceTableLogs = additional.tableLogs;
  }

  return {
    character: finalCharacter,
    rawDamage,
    marginDamageModifier: params.marginDamageModifier,
    damageAfterMargin,
    mitApplied: mit,
    finalDamage,
    pvBefore,
    pvAfter,
    collapseStarted: collapse.started,
    collapseTipo: collapse.tipo,
    collapseWarnings: collapse.warnings,
    collapseAdvanceLogs,
    collapseAdvanceTableLogs,
  };
}

/** Rola "NdM" (ex.: "1d6+2") com RNG injetável — mesmo padrão de `endRoundConditions.ts`/`overload.ts` (sem acoplar ao parser genérico de `lib/dice`, que não aceita RNG injetável). */
export function rollDamageFormula(formula: string, rng: () => number = Math.random): number {
  const cleaned = formula.trim().replace(/\s+/g, "");
  const match = /^(\d+)d(\d+)([+-]\d+)?$/.exec(cleaned);
  if (!match) return 0;
  const quantidade = Number(match[1]);
  const lados = Number(match[2]);
  const modificador = match[3] ? Number(match[3]) : 0;
  let total = 0;
  for (let i = 0; i < quantidade; i++) {
    total += 1 + Math.floor(rng() * lados);
  }
  return Math.max(0, total + modificador);
}

export interface AttackDamageResult {
  character: Character;
  rollResult: number;
  formula: string;
  damageType: string;
  pvBefore: number;
  pvAfter: number;
  collapseStarted: boolean;
  collapseTipo: "pv" | "pe" | null;
  collapseWarnings: string[];
  /** Logs/tableLogs do avanço de Colapso por "dano adicional da mesma dimensão" (checkpoint v0.52) — vazio quando não aplicável. */
  collapseAdvanceLogs: string[];
  collapseAdvanceTableLogs: { type: string; payload: Record<string, unknown> }[];
  /** Dano bruto absorvido por MIT/PD (checkpoint v0.58) — 0 quando não havia equipamento defensivo ativo compatível. */
  mitigatedByMit: number;
  mitigatedByArs: number;
  mitigatedByPd: number;
  mitBefore: number | null;
  mitAfter: number | null;
  arsMitBefore: number | null;
  arsMitAfter: number | null;
  pdBefore: number | null;
  pdAfter: number | null;
  /** Dano que efetivamente atingiu o PV — igual a `rollResult` quando não havia MIT/PD aplicável (comportamento anterior preservado). */
  finalDamage: number;
  /** Resumo textual pronto para log — nunca JSON cru. */
  defenseSummary: string;
}

/**
 * Aplica dano de ataque ao PV do alvo — passando primeiro pelo
 * equipamento defensivo ATIVO (`defense`, opcional, checkpoint v0.58)
 * via `resolveDamageWithMitPd`. Sem `defense` (ou sem MIT/PD
 * aplicável), o comportamento é IDÊNTICO ao anterior: dano bruto
 * direto ao PV. Aciona a lógica de Colapso já existente
 * (`detectCollapseOnResourceChange`, v0.38) sobre o dano FINAL (já
 * mitigado). Se o alvo já estava em Colapso de PV ANTES deste ataque,
 * o dano final conta como "dano adicional da mesma dimensão"
 * (checkpoint v0.52, `resolveCollapseAdditionalDamage`) e pode avançar
 * o segmento — `collapseRules` (opcional) é a fonte canônica; sem ela,
 * o avanço simplesmente não é aplicado (fallback defensivo, nunca
 * inventa regra).
 */
export function applyAttackDamage(params: {
  character: Character;
  formula: string;
  damageType: string;
  /** `subtipo_dano` do golpe: o ácido gasta 2 de MIT. */
  damageSubtype?: string;
  /** A arma tem a propriedade Perfuração. */
  perfuracao?: boolean;
  /** true quando o defensor usou a reação Bloquear (PRD 8.6) — resolve contra PD em vez de MIT. */
  wasBlocked?: boolean;
  /** Perfil defensivo ATIVO do alvo (`getEquippedDefenseProfile`, `inventory.ts`) — ausente = sem MIT/PD, comportamento antigo. */
  defense?: EquippedDefenseProfile;
  /**
   * Região atingida. Presente = vale a armadura DESSA região (uma por
   * região); sem armadura nela, o golpe passa sem MIT. Ausente = a
   * armadura "única" de antes.
   */
  region?: BodyRegion;
  nowIso: string;
  rng?: () => number;
  collapseRules?: CollapseRulesPayload | null;
  round?: number;
  scene?: number;
}): AttackDamageResult {
  const rollResult = rollDamageFormula(params.formula, params.rng);

  const layers = resolveLayeredDefense({
    character: params.character,
    damageAmount: rollResult,
    damageType: params.damageType,
    damageSubtype: params.damageSubtype,
    perfuracao: params.perfuracao,
    wasBlocked: params.wasBlocked ?? false,
    defense: params.defense,
    region: params.region,
  });
  const resolved = layers.externa;

  const damage = applyDamageThroughTemporaryPv(layers.character, layers.finalDamage);
  const pvBefore = damage.pvBefore;
  const peAtual = params.character.recursos_atuais?.pe ?? 0;
  const pvAfter = damage.pvAfter;
  const withDamage = damage.character;

  const collapse = detectCollapseOnResourceChange(
    withDamage,
    { pv: pvBefore, pe: peAtual },
    { pv: pvAfter, pe: peAtual },
    params.nowIso,
  );

  let finalCharacter = collapse.character;
  let collapseAdvanceLogs: string[] = [];
  let collapseAdvanceTableLogs: { type: string; payload: Record<string, unknown> }[] = [];
  if (!collapse.started && !collapse.ended && damage.appliedToPv > 0) {
    const additional = resolveCollapseAdditionalDamage({
      character: finalCharacter,
      resource: "pv",
      damageAmount: damage.appliedToPv,
      rules: params.collapseRules,
      round: params.round,
      scene: params.scene,
      nowIso: params.nowIso,
      rng: params.rng,
    });
    finalCharacter = additional.character;
    collapseAdvanceLogs = additional.logs;
    collapseAdvanceTableLogs = additional.tableLogs;
  }

  return {
    character: finalCharacter,
    rollResult,
    formula: params.formula,
    damageType: params.damageType,
    pvBefore,
    pvAfter,
    collapseStarted: collapse.started,
    collapseTipo: collapse.tipo,
    collapseWarnings: collapse.warnings,
    collapseAdvanceLogs,
    collapseAdvanceTableLogs,
    mitigatedByMit: resolved.mitigatedByMit + layers.mitigatedByArs,
    mitigatedByArs: layers.mitigatedByArs,
    mitigatedByPd: resolved.mitigatedByPd,
    mitBefore: resolved.mitBefore,
    mitAfter: resolved.mitAfter,
    arsMitBefore: layers.ars?.before ?? null,
    arsMitAfter: layers.ars?.after ?? null,
    pdBefore: resolved.pdBefore,
    pdAfter: resolved.pdAfter,
    finalDamage: layers.finalDamage,
    defenseSummary: layers.summary,
  };
}
