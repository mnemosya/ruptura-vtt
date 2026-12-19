/**
 * Onde cada token está AGORA, no meio da caminhada.
 *
 * `q/r` já são o destino assim que a pessoa solta o token. Quem precisa do
 * lugar de verdade a cada instante (a visão) pergunta aqui. Segue a mesma
 * conta de `useAnimacaoToken`: pela rota, ou em linha reta curta quando um
 * movimento novo substitui outro em pleno voo.
 */

import { pixelParaHexExato } from "@/lib/vtt/hex";
import { interpolarMovimento, type MovimentoVisualToken } from "./animacaoToken";

type Ponto = { q: number; r: number };

/** Igual ao teto da troca em pleno voo em `useAnimacaoToken`. */
const DURACAO_TROCA = 220;

export interface RastreadorDeMovimento {
  posicao(mov: MovimentoVisualToken, agora: number): Ponto & { concluido: boolean };
  /** Esquece os tokens que já não estão andando. */
  manterSo(ids: { has(id: string): boolean }): void;
}

export function criarRastreadorDeMovimento(): RastreadorDeMovimento {
  const estados = new Map<string, { movementId: string; de: Ponto | null; inicio: number; ultima: Ponto }>();
  return {
    posicao(mov, agora) {
      let e = estados.get(mov.tokenId);
      if (!e || e.movementId !== mov.movementId) {
        e = { movementId: mov.movementId, de: e?.ultima ?? null, inicio: agora, ultima: e?.ultima ?? mov.rota[0] };
        estados.set(mov.tokenId, e);
      }
      let concluido: boolean;
      if (e.de) {
        const duracao = Math.min(DURACAO_TROCA, mov.duracao);
        const f = duracao <= 0 ? 1 : Math.min(1, Math.max(0, (agora - e.inicio) / duracao));
        e.ultima = { q: e.de.q + (mov.destino.q - e.de.q) * f, r: e.de.r + (mov.destino.r - e.de.r) * f };
        concluido = f >= 1;
      } else {
        const p = interpolarMovimento(mov, agora, 1);
        e.ultima = p.concluido ? { q: mov.destino.q, r: mov.destino.r } : pixelParaHexExato(p.x, p.y, 1);
        concluido = p.concluido;
      }
      return { ...e.ultima, concluido };
    },
    manterSo(ids) {
      for (const id of [...estados.keys()]) if (!ids.has(id)) estados.delete(id);
    },
  };
}
