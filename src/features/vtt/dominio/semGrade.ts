/** O espaço que um token ocupa, em metros — funções puras. */

import type { PontoAxial } from "./escalaMapa";
import { distanciaMetros } from "./paredes";
import { type Pegada, origemMecanica } from "./pegada";

/** O espaço de um token: um círculo, em metros. */
export interface Corpo { centro: PontoAxial; raio: number }

const somar = (a: PontoAxial, b: PontoAxial): PontoAxial => ({ q: a.q + b.q, r: a.r + b.r });

/** O menor círculo que cobre as células da pegada: 0,5 m num token de uma célula. */
export function raioDaPegada(pegada: Pegada): number {
  const o = origemMecanica(pegada);
  return Math.max(...pegada.map((c) => distanciaMetros(o, c))) + 0.5;
}
export function corpoDoToken(exato: PontoAxial, pegada: Pegada): Corpo {
  return { centro: somar(exato, origemMecanica(pegada)), raio: raioDaPegada(pegada) };
}
