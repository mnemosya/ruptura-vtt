/**
 * Aplica Surtos de Sobrecarga e registra a Ruptura pendente ao atingir o
 * limite. O chamador desconta o dano psíquico de PE pelo fluxo de recursos,
 * que também processa Integridade e Colapso.
 */

import { rollDamageFormula } from "./attack";
import { SURTOS_SOBRECARGA } from "../rulesetV12/ruptura";
import type { Character, OverloadRulesPayload } from "./types";

export const OVERLOAD_SURGE_TYPES = [
  "Surto de Energia",
  "Surto de Desequilíbrio",
  "Surto de Impacto",
  "Surto de Urgência",
  "Surto de Discrição",
  "Surto de Expansão",
  "Surto de Proteção",
  "Surto de Difusão",
  "Outro",
] as const;
export type OverloadSurgeType = (typeof OVERLOAD_SURGE_TYPES)[number];

export const MAX_OVERLOAD_SURGES_PER_DAY = 3;
/** Surto de Energia: 5 de Mana temporária na hora, e no máximo 5 dela (some no descanso longo). */
export const SURTO_DE_ENERGIA = "Surto de Energia";
export const MANA_DO_SURTO_DE_ENERGIA = 5;
const PV_DO_SURTO_DE_PROTECAO = "2d4";
const DEFAULT_SURGE_DAMAGE_DIE = "1d4";

/** Limite base de Sobrecarga; Marcas de Ruptura podem ampliá-lo. */
export function getOverloadMaxPerDay(rules: OverloadRulesPayload | null | undefined): number {
  const declarado = rules?.cargas_maximas_por_dia;
  return typeof declarado === "number" && declarado > 0 ? declarado : MAX_OVERLOAD_SURGES_PER_DAY;
}

/** Dado do dano psíquico imediato do surto — da regra canônica; fallback "1d4". */
export function getOverloadSurgeDamageDie(rules: OverloadRulesPayload | null | undefined): string {
  const dado = rules?.surto?.dano_imediato?.dado;
  return typeof dado === "string" && dado.trim() ? dado : DEFAULT_SURGE_DAMAGE_DIE;
}

/** O que um ponto de Surto rola, na ordem em que `useOverloadSurge` consome: o dano psíquico e, na Proteção, os PV temporários. */
export function dadosDoSurto(tipo: string, rules: OverloadRulesPayload | null | undefined): string[] {
  return [getOverloadSurgeDamageDie(rules), ...(tipo === "Surto de Proteção" ? [PV_DO_SURTO_DE_PROTECAO] : [])];
}

export interface OverloadSurgeSummary {
  tipo: string;
  indice: number;
  danoPsiquico: number;
  /** A Válvula de Escape tirou 1 deste dano. */
  valvula?: true;
  pvTemporarios?: number;
  criadoEm: string;
}

export interface UseOverloadSurgeResult {
  character: Character;
  surge: OverloadSurgeSummary | null;
  warnings: string[];
  rupturePending: boolean;
}

const d4Valido = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 4 ? v : undefined);

/** Quantos d4 de Integridade `pontos` novos vão pedir, para rolá-los na tela antes. */
export function d4DeExcesso(usada: number, limite: number, pontos = 1): number {
  return Array.from({ length: pontos }, (_, i) => Math.max(0, usada + i + 1 - limite)).reduce((soma, n) => soma + n, 0);
}

/**
 * +1 Sobrecarga (cap. 18). Não há teto. O ponto que ALCANÇA o limite (a 1ª vez
 * desde o descanso longo) provoca a Ruptura e cobra na hora Integridade igual
 * ao número dela; cada ponto acima custa 1d4, 2d4… Integridade 0 abre a
 * Última Vontade.
 */
export function receberSobrecarga(
  character: Character,
  limite: number,
  rng: () => number = Math.random,
  /** d4 já rolados nos dados da mesa, na ordem. O que faltar sai do `rng`. */
  d4Rolados?: readonly number[],
) {
  const ponto = (character.sobrecarga_usada_dia ?? 0) + 1;
  const rompe = ponto === limite && character.ruptura_desde_descanso !== true;
  const numeroRuptura = rompe ? (character.historico_ruptura?.length ?? 0) + (character.ruptura_pendente ? 2 : 1) : 0;
  const dados = Array.from({ length: Math.max(0, ponto - limite) }, (_, i) => d4Valido(d4Rolados?.[i]) ?? 1 + Math.floor(rng() * 4));
  const custo = rompe ? numeroRuptura : dados.reduce((soma, x) => soma + x, 0);
  const antes = character.recursos_atuais?.integridade ?? 0;
  const depois = Math.max(0, antes - custo);
  const perda = antes - depois;
  const ultimaVontade = perda > 0 && depois === 0;
  const next: Character = {
    ...character,
    sobrecarga_usada_dia: ponto,
    ...(perda > 0 ? {
      recursos_atuais: { ...character.recursos_atuais, integridade: depois },
      perdas_sobrecarga: [...(character.perdas_sobrecarga ?? []), { ponto, perda, ultimaVontade }],
    } : {}),
    ...(rompe ? {
      ruptura_pendente: true,
      ruptura_nivel_pendente: character.ruptura_nivel_pendente || 1,
      ruptura_desde_descanso: true,
      ruptura_integridade: { antes, depois },
    } : {}),
    ...(ultimaVontade ? { ultima_vontade_pendente: true } : {}),
  };
  return { character: next, ponto, dados, numeroRuptura, integridadeAntes: antes, integridadeDepois: depois, ultimaVontade };
}

/**
 * Usa um Surto. Só recusa quando falta a Marca exigida — `surge: null`
 * sinaliza isso ao chamador.
 * `rng` é injetável para teste determinístico; por padrão usa
 * `Math.random` (mesmo padrão de `rollDie`, sem depender do módulo de
 * dice para manter este arquivo sem dependência cruzada desnecessária).
 */
export function useOverloadSurge(
  character: Character,
  tipo: string,
  nowIso: string,
  rng: () => number = Math.random,
  rules?: OverloadRulesPayload | null,
  /** Override do limite diário por talento (Mago › Ascensão → 5). Só vale quando > limite canônico. Ruptura acompanha o novo limite. */
  maxPerDayOverride?: number | null,
  /** Total já decidido fora daqui. Sem ele, rola com `rng`; os dados da mesa entram por `rngDeFaces`. */
  danoRolado?: number | null,
  /** d4 de Integridade deste ponto, já rolados na mesa. */
  d4Rolados?: readonly number[],
): UseOverloadSurgeResult {
  const usadosAntes = character.sobrecarga_usada_dia ?? 0;
  const maxCanonico = getOverloadMaxPerDay(rules);
  const maxPerDay = typeof maxPerDayOverride === "number" && maxPerDayOverride > maxCanonico ? maxPerDayOverride : maxCanonico;
  const surtoCanonico = SURTOS_SOBRECARGA.find((surto) => surto.nome === tipo);
  if (surtoCanonico?.exigeMarcaId && !(character.historico_ruptura ?? []).some((entrada) => entrada.marcaId === surtoCanonico.exigeMarcaId)) {
    return {
      character,
      surge: null,
      warnings: [`${tipo} exige uma Marca de Ruptura que o personagem ainda não possui.`],
      rupturePending: character.ruptura_pendente ?? false,
    };
  }

  const indice = usadosAntes + 1;
  const dado = getOverloadSurgeDamageDie(rules);
  const rolado = typeof danoRolado === "number" ? danoRolado : rollDamageFormula(dado, rng);
  const temMarca = (id: string) => (character.historico_ruptura ?? []).some((entrada) => entrada.marcaId === id);
  // Válvula de Escape: 1 a menos no primeiro Surto da cena. Como a redução é fixa, guardá-la não adianta nada.
  const valvula = rolado > 0 && temMarca("valvula_de_escape") && character.valvula_de_escape_usada !== true;
  const danoPsiquico = valvula ? rolado - 1 : rolado;
  const pvTemporarios = tipo === "Surto de Proteção" ? rollDamageFormula(PV_DO_SURTO_DE_PROTECAO, rng) : undefined;
  const tetoDeMana = temMarca("reserva_excedente") ? 7 : MANA_DO_SURTO_DE_ENERGIA;
  const surge: OverloadSurgeSummary = { tipo, indice, danoPsiquico, ...(valvula ? { valvula: true as const } : {}), ...(pvTemporarios === undefined ? {} : { pvTemporarios }), criadoEm: nowIso };
  const ponto = receberSobrecarga(character, maxPerDay, rng, d4Rolados);

  const recursos = ponto.character.recursos_atuais;
  const nextCharacter: Character = {
    ...ponto.character,
    ...(recursos && (tipo === SURTO_DE_ENERGIA || pvTemporarios !== undefined)
      ? { recursos_atuais: {
          ...recursos,
          ...(tipo === SURTO_DE_ENERGIA ? { mana_temporaria: Math.max(recursos.mana_temporaria ?? 0, tetoDeMana) } : {}),
          ...(pvTemporarios === undefined ? {} : { pv_temporario: Math.max(recursos.pv_temporario ?? 0, pvTemporarios) }),
        } }
      : {}),
    ultimo_surto: surge,
    ...(valvula ? { valvula_de_escape_usada: true } : {}),
  };

  // O dano psíquico vai em PE (cap. 16 da 1.2) — quem aplica é o chamador,
  // pelo caminho de edição de recurso (piso negativo, Integridade, Colapso).
  const warnings: string[] = [];
  const fim = ponto.ultimaVontade ? " · Última Vontade" : "";
  if (ponto.numeroRuptura) {
    warnings.push(`${ponto.numeroRuptura}ª Ruptura — Integridade ${ponto.integridadeAntes} → ${ponto.integridadeDepois}${fim}.`);
  }
  if (ponto.dados.length) {
    warnings.push(
      `${indice}º ponto, acima do limite: ${ponto.dados.length}d4 (${ponto.dados.join(" + ")}) — Integridade ${ponto.integridadeAntes} → ${ponto.integridadeDepois}${fim}.`,
    );
  }

  return {
    character: nextCharacter,
    surge,
    warnings,
    rupturePending: nextCharacter.ruptura_pendente ?? false,
  };
}

/**
 * Reseta o contador de surtos do dia (chamado pelo descanso longo,
 * v0.36) — NUNCA limpa `ruptura_pendente`/`ruptura_nivel_pendente`
 * (regra explícita: Ruptura só é resolvida no fim de cena, não no
 * descanso).
 */
export function resetOverloadForLongRest(character: Character): Character {
  // RUPTURA 1.2: o +1 de limite ganho numa Ruptura entra no fim do próximo descanso longo.
  const pendente = character.sobrecarga_limite_bonus_pendente ?? 0;
  return {
    ...character,
    sobrecarga_usada_dia: 0,
    perdas_sobrecarga: [],
    ruptura_desde_descanso: false,
    valvula_de_escape_usada: false,
    ...(pendente > 0
      ? { sobrecarga_limite_bonus: (character.sobrecarga_limite_bonus ?? 0) + pendente, sobrecarga_limite_bonus_pendente: 0 }
      : {}),
  };
}
