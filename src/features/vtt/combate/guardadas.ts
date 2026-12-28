/**
 * O X da faixa: tira da frente sem decidir nada. O que ainda espera resposta
 * vira uma aba e volta sozinho quando chega a vez de quem fechou.
 */

/** Como a faixa estava quando foi fechada. */
export interface Guardada { fase: string; pede: boolean }
export interface Aba { chave: string; nome: string; estado: string; /** Espera por quem está olhando. */ pede: boolean; magia: string | null; /** Parte do dano do ataque já entrou: não dá mais para cancelar. */ danoSaiu: boolean }
/** Encerrada pelo narrador, enquanto dá para desfazer. `id`: o que reabre. */
export interface AbaEncerrada { chave: string; id: string; nome: string; magia: string | null }

/** Fechada na própria vez, fica fechada até a fase mudar; fechada na vez dos outros, abre quando passa a pedir. */
export const segueGuardada = (g: Guardada | undefined, agora: Guardada): boolean => !!g && (!agora.pede || (g.pede && g.fase === agora.fase));
