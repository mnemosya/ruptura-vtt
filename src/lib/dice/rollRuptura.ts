import { rollDie } from "./rollExpression";
import { FACES_DO_TESTE, type MargemClassificacao, type RupturaRollParams, type RupturaRollResult } from "./types";

/**
 * O TESTE DO RUPTURA — cap. 13 ROLANDO OS DADOS (versão 1d10).
 *
 *   Resultado final = Dado escolhido + Atributo + Perícia + Modificadores
 *
 * O Dado Normal é um d10. Igualar ou superar a CD é sucesso; a diferença
 * é a Margem de Impacto, lida nas seis faixas. No contestado o maior
 * resultado vence e o empate favorece quem iniciou.
 *
 * O Dado de Sobrecarga (o segundo d10 dos magistas) ainda não entra
 * aqui — fica para a etapa da Sobrecarga (cap. 18).
 */

/** Margem → faixa (cap. 13, MARGEM DE IMPACTO). */
export function classificarMargem(margem: number): MargemClassificacao {
  if (margem >= 7) return "sucesso_critico";
  if (margem >= 3) return "sucesso_padrao";
  if (margem >= 0) return "sucesso_limitado";
  if (margem >= -2) return "falha_limitada";
  if (margem >= -6) return "falha_padrao";
  return "falha_critica";
}

/** Sorteia o Dado Normal e resolve. É o caminho do Console (RNG no servidor). */
export function rollPericia(params: RupturaRollParams): RupturaRollResult {
  return resolverPericia(params, [rollDie(FACES_DO_TESTE)]);
}

/**
 * A REGRA, separada de quem sorteia o dado. A mesa do VTT rola o d10
 * como corpo rígido e lê a face de cima; o Console sorteia. Os dois
 * resolvem aqui, com a mesma aritmética e as mesmas faixas.
 *
 * `dados[0]` é o Dado Normal.
 */
export function resolverPericia(params: RupturaRollParams, dados: number[]): RupturaRollResult {
  const dadoEscolhido = dados[0] ?? 0;
  const periciaValor = params.periciaValor ?? 0;
  const total = dadoEscolhido + params.atributoValor + periciaValor + params.modificador;

  const resultado: RupturaRollResult = {
    atributoId: params.atributoId,
    atributoNome: params.atributoNome,
    atributoValor: params.atributoValor,
    periciaId: params.periciaId,
    periciaNome: params.periciaNome,
    periciaValor,
    modificador: params.modificador,
    dados: [...dados],
    dadoEscolhido,
    total,
  };

  if (params.oponente) {
    const { resultado: oponente, iniciou } = params.oponente;
    const margemBase = total - oponente;
    const bonus = margemBase > 0 || (margemBase === 0 && iniciou === "eu") ? params.bonusMargem ?? 0 : 0;
    const margem = margemBase + bonus;
    if (margem !== 0) {
      return { ...resultado, oponente: params.oponente, margem, sucesso: margem > 0, classificacaoMargem: classificarMargem(margem) };
    }
    return iniciou === "eu"
      ? { ...resultado, oponente: params.oponente, margem: 0, sucesso: true, classificacaoMargem: "sucesso_limitado", empate: "eu" }
      : { ...resultado, oponente: params.oponente, margem: 0, sucesso: false, empate: "oponente" };
  }

  if (params.cd == null) return resultado;
  const margemBase = total - params.cd;
  const margem = margemBase + (margemBase >= 0 ? params.bonusMargem ?? 0 : 0);
  return { ...resultado, cd: params.cd, sucesso: margem >= 0, margem, classificacaoMargem: classificarMargem(margem) };
}
