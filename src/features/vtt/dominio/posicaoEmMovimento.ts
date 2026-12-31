/**
 * Onde cada token está AGORA, no meio da caminhada.
 *
 * `q/r` já são o destino assim que a pessoa solta o token. Quem precisa do
 * lugar de verdade a cada instante (saber se um token que passa está à
 * vista) pergunta aqui. Segue a conta de `useAnimacaoToken`. A luz de quem
 * enxerga não passa por aqui: ver `viagemDaLuz.ts`.
 *
 *  - mola (quem assiste a um arrasto ao vivo): a mesma mola do token; uma
 *    mola ao vivo nunca conclui — a posição só vale quando a mão soltar;
 *  - pela rota, ou em linha reta curta quando um movimento novo substitui
 *    outro em pleno voo.
 */

import { pixelParaHexExato } from "@/lib/vtt/hex";
import { fimDoMovimento, interpolarMovimento, type MovimentoVisualToken } from "./animacaoToken";

type Ponto = { q: number; r: number };

/** Igual ao teto da troca em pleno voo em `useAnimacaoToken`. */
const DURACAO_TROCA = 220;

export interface RastreadorDeMovimento {
  posicao(mov: MovimentoVisualToken, agora: number): Ponto & { concluido: boolean };
  /** Esquece os tokens que já não estão andando. */
  manterSo(ids: { has(id: string): boolean }): void;
}

export function criarRastreadorDeMovimento(): RastreadorDeMovimento {
  const estados = new Map<string, { movementId: string; de: Ponto | null; inicio: number; ultima: Ponto; vel: Ponto; antes: number }>();
  return {
    posicao(mov, agora) {
      let e = estados.get(mov.tokenId);
      if (!e || e.movementId !== mov.movementId) {
        e = {
          movementId: mov.movementId, de: e?.ultima ?? null, inicio: agora, ultima: e?.ultima ?? mov.rota[0],
          // A mola herda a velocidade de quem já vinha andando.
          vel: e?.vel ?? { q: 0, r: 0 }, antes: agora,
        };
        estados.set(mov.tokenId, e);
      }
      let concluido: boolean;
      const fim = fimDoMovimento(mov);
      if (mov.mola) {
        const w = (2 * Math.PI) / Math.max(0.05, mov.mola.resposta);
        const dt = Math.min(0.05, Math.max(0, (agora - e.antes) / 1000));
        e.antes = agora;
        const k = Math.exp(-w * dt);
        const eixo = (x: number, v: number, alvo: number): [number, number] => {
          const y = x - alvo, a = v + w * y;
          return [alvo + (y + a * dt) * k, (v - a * w * dt) * k];
        };
        const [q, vq] = eixo(e.ultima.q, e.vel.q, fim.q);
        const [r, vr] = eixo(e.ultima.r, e.vel.r, fim.r);
        e.ultima = { q, r };
        e.vel = { q: vq, r: vr };
        const parado = Math.hypot(q - fim.q, r - fim.r) < 0.005 && Math.hypot(vq, vr) < 0.15;
        if (parado) e.ultima = { q: fim.q, r: fim.r };
        concluido = parado && !mov.mola.aoVivo;
      } else if (e.de) {
        const duracao = Math.min(DURACAO_TROCA, mov.duracao);
        const f = duracao <= 0 ? 1 : Math.min(1, Math.max(0, (agora - e.inicio) / duracao));
        e.ultima = { q: e.de.q + (fim.q - e.de.q) * f, r: e.de.r + (fim.r - e.de.r) * f };
        concluido = f >= 1;
      } else {
        const p = interpolarMovimento(mov, agora, 1);
        e.ultima = p.concluido ? { q: fim.q, r: fim.r } : pixelParaHexExato(p.x, p.y, 1);
        concluido = p.concluido;
      }
      return { ...e.ultima, concluido };
    },
    manterSo(ids) {
      for (const id of [...estados.keys()]) if (!ids.has(id)) estados.delete(id);
    },
  };
}
