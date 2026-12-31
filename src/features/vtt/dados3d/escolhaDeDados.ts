/**
 * O Dado Normal e o de Sobrecarga esperam na mesa até sair o resultado da
 * defesa, e aí saem da frente: a escolha é na faixa. Cada tela é avisada
 * pela própria leitura do registro — nada disto passa pela rede.
 */

/** Quanto os dados esperam, no máximo. Depois disso só eles saem; a escolha continua aberta. */
export const ESPERA_DA_ESCOLHA_MS = 15000;
/** Com o dado escolhido, os dois ainda ficam isto. */
export const DEPOIS_DA_ESCOLHA_MS = 1500;

type Ouvinte = (indice: number | null) => void;
const ouvintes = new Set<Ouvinte>();

/** `null`: os dois dados saem, sem acender nenhum. */
export function decidirDado(indice: number | null): void {
  for (const o of [...ouvintes]) o(indice);
}
export function aoDecidirDado(o: Ouvinte): () => void {
  ouvintes.add(o);
  return () => { ouvintes.delete(o); };
}
