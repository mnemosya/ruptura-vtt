/**
 * Fila das escritas de cada token, nesta janela.
 *
 * Toda escrita (mover, virar, editar) leva a revisão que a tela conhece, e o
 * banco recusa a que vier velha. Duas escritas seguidas do MESMO token, a
 * segunda antes de a primeira responder, levavam a mesma revisão: a pessoa
 * era recusada por causa dela mesma ("outra pessoa já moveu este token").
 *
 * Aqui a segunda espera a primeira e usa a revisão que ela devolveu. Tokens
 * diferentes não esperam uns pelos outros. Sem React, para ser testada.
 */

import type { Hex } from "@/lib/vtt/hex";

export interface FilaDoToken {
  /** Roda `fn` quando as escritas em curso destes tokens terminarem (bem ou mal). */
  enfileirar<T>(ids: readonly string[], fn: () => Promise<T>): Promise<T>;
  /** Há escrita deste token esperando ou em curso. */
  pendente(id: string): boolean;
  /** Espera terminar tudo o que está na fila agora (bem ou mal). */
  assentar(): Promise<void>;
  /** A maior revisão conhecida: a da tela ou a última que o banco devolveu aqui. */
  revisao(id: string, daTela: number): number;
  confirmarRevisao(id: string, revisao: number): void;
  /** Onde o banco deixou o token na última escrita da fila em curso; `null` = fila vazia até aqui. */
  lugar(id: string): Hex | null;
  confirmarLugar(id: string, lugar: Hex): void;
}

export function criarFilaDoToken(): FilaDoToken {
  const pendentes = new Map<string, Promise<unknown>>();
  const revisoes = new Map<string, number>();
  const lugares = new Map<string, Hex>();
  return {
    enfileirar(ids, fn) {
      const minha = Promise.allSettled(ids.map((id) => pendentes.get(id))).then(fn);
      for (const id of ids) pendentes.set(id, minha);
      const limpar = () => {
        for (const id of ids) {
          if (pendentes.get(id) !== minha) continue;
          pendentes.delete(id);
          lugares.delete(id);
        }
      };
      minha.then(limpar, limpar);
      return minha;
    },
    pendente: (id) => pendentes.has(id),
    assentar: () => Promise.allSettled([...pendentes.values()]).then(() => {}),
    revisao: (id, daTela) => Math.max(daTela, revisoes.get(id) ?? 0),
    confirmarRevisao(id, revisao) { revisoes.set(id, Math.max(revisao, revisoes.get(id) ?? 0)); },
    lugar: (id) => lugares.get(id) ?? null,
    confirmarLugar(id, lugar) { lugares.set(id, lugar); },
  };
}
