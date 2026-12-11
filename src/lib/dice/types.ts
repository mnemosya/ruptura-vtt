/**
 * Tipos da rolagem do Ruptura e da Dice Tray local. Sem persistência, sem chat — só os
 * resultados de rolagem em memória (ver RollsTab).
 */

/** Faces de dado aceitas na expressão genérica (item 6 do pedido). */
export const ALLOWED_DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
export type DiceSides = (typeof ALLOWED_DICE_SIDES)[number];

/** Erro de expressão de dados inválida/insegura — nunca usa eval. */
export class DiceExpressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiceExpressionError";
  }
}

/** Um termo de dado já rolado dentro de uma expressão (ex.: "+1d8" → {sides:8, value:5, sign:1}). */
export interface DiceTerm {
  sides: number;
  value: number;
  sign: 1 | -1;
}

/** Resultado de `rollExpression()` — expressão genérica tipo "1d8+1d4-1". */
export interface DiceRollResult {
  expression: string;
  dice: DiceTerm[];
  modifier: number;
  total: number;
}

/** Faces do dado do teste (cap. 13 ROLANDO OS DADOS: 1d10, o Dado Normal). */
export const FACES_DO_TESTE = 10;

/**
 * Parâmetros de `rollPericia()` — o teste do Ruptura (cap. 13):
 * Resultado final = Dado escolhido + Atributo + Perícia + Modificadores.
 * Perícia é opcional: omitir periciaId/periciaNome/periciaValor
 * representa "sem perícia" (o nível da perícia entra como 0).
 */
export interface RupturaRollParams {
  atributoId: string;
  atributoNome: string;
  /** Valor do Atributo empregado (0 a 5) — soma direto no resultado. */
  atributoValor: number;
  periciaId?: string;
  periciaNome?: string;
  periciaValor?: number;
  modificador: number;
  /** Bônus aplicado à margem de um sucesso, sem alterar o total do teste. */
  bonusMargem?: number;
  /** CD do teste simples. Sem CD nem oponente, não há sucesso/margem. */
  cd?: number;
  /**
   * Teste contestado: o resultado do oponente. O maior vence; no empate
   * vence quem iniciou a ação — um empate favorável a quem rola é
   * sucesso limitado com margem 0. Tem precedência sobre `cd`.
   */
  oponente?: { resultado: number; iniciou: "eu" | "oponente" };
}

/**
 * As seis faixas da Margem de Impacto (cap. 13):
 *   - falha_critica:    margem <= -7;
 *   - falha_padrao:     margem entre -6 e -3;
 *   - falha_limitada:   margem entre -2 e -1;
 *   - sucesso_limitado: margem entre 0 e +2;
 *   - sucesso_padrao:   margem entre +3 e +6;
 *   - sucesso_critico:  margem >= +7.
 * Os valores naturais do dado nunca decidem a faixa — só a margem.
 */
export const MARGEM_CLASSIFICACOES = [
  "falha_critica",
  "falha_padrao",
  "falha_limitada",
  "sucesso_limitado",
  "sucesso_padrao",
  "sucesso_critico",
] as const;
export type MargemClassificacao = (typeof MARGEM_CLASSIFICACOES)[number];

/** Rótulo de cada faixa, como o capítulo escreve. */
export const ROTULO_MARGEM: Record<MargemClassificacao, string> = {
  falha_critica: "Falha Crítica",
  falha_padrao: "Falha Padrão",
  falha_limitada: "Falha Limitada",
  sucesso_limitado: "Sucesso Limitado",
  sucesso_padrao: "Sucesso Padrão",
  sucesso_critico: "Sucesso Crítico",
};

/**
 * Lê a faixa gravada num log. Logs da regra antiga (d8) usavam `falha`
 * para a faixa do meio — ela vira `falha_padrao` na leitura.
 */
export function lerClassificacaoMargem(v: unknown): MargemClassificacao | null {
  if (v === "falha") return "falha_padrao";
  return typeof v === "string" && (MARGEM_CLASSIFICACOES as readonly string[]).includes(v) ? (v as MargemClassificacao) : null;
}

/** Resultado de `rollPericia()`/`resolverPericia()`. */
export interface RupturaRollResult {
  atributoId: string;
  atributoNome: string;
  atributoValor: number;
  periciaId?: string;
  periciaNome?: string;
  /** Sempre preenchido (0 sem perícia), nunca `undefined`. */
  periciaValor: number;
  modificador: number;
  /** Os d10 rolados — hoje só o Dado Normal. */
  dados: number[];
  /** O d10 que entra no resultado (o Dado Normal). */
  dadoEscolhido: number;
  total: number;
  cd?: number;
  /** Resultado do oponente, no teste contestado. */
  oponente?: { resultado: number; iniciou: "eu" | "oponente" };
  /** Sem CD nem oponente fica ausente. No empate perdido, `false`. */
  sucesso?: boolean;
  /** total − CD (ou − oponente). */
  margem?: number;
  /** Ausente sem alvo — e no empate em que o oponente iniciou (o capítulo não dá faixa a quem perde no empate). */
  classificacaoMargem?: MargemClassificacao;
  /** Só no contestado empatado: quem venceu por ter iniciado. */
  empate?: "eu" | "oponente";
}

/**
 * Rolagem "preparada" a partir de um clique em Atributos/Perícias —
 * ponte entre CharacterSheetClient e RollsTab (ver item 1/2 do
 * checkpoint v0.10). `periciaId: null` representa "sem perícia"
 * (clique veio de um atributo). `origem` é só texto para o histórico
 * (ex.: "Atributo: Corpo", "Perícia: Arcanismo").
 */
export interface PreparedRoll {
  atributoId: string;
  periciaId: string | null;
  origem: string;
  /** Tags sintéticas somadas automaticamente (não togláveis) — ex.: `item:<instanceId>` para escopar bônus de item específico (Toque de Midas) só a ESTA arma. */
  extraTags?: string[];
}
