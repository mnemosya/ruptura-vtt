/**
 * Quem rolou o Dado Normal junto do de Sobrecarga escolhe um: os dados
 * esperam na mesa, o que valeu fica aceso e o outro apaga. Cada tela é
 * avisada pela própria leitura do registro — nada disto passa pela rede.
 */

/** Quanto os dados esperam pela escolha. Depois disso só eles saem; a escolha continua aberta. */
export const ESPERA_DA_ESCOLHA_MS = 15000;
/** Com o dado escolhido, os dois ainda ficam isto. */
export const DEPOIS_DA_ESCOLHA_MS = 1500;

type Ouvinte = (indice: number | null) => void;
const ouvintes = new Set<Ouvinte>();

/** `null` = não houve escolha (o ataque não aconteceu): os dados saem. */
export function decidirDado(indice: number | null): void {
  for (const o of [...ouvintes]) o(indice);
}
export function aoDecidirDado(o: Ouvinte): () => void {
  ouvintes.add(o);
  return () => { ouvintes.delete(o); };
}
