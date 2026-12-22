"use client";

/**
 * Anima o `transform` de UM `<g>` de token, imperativamente, sem
 * re-render de React por frame.
 *
 * Por que imperativo: `MapaHex` re-renderiza a 60fps se a posição do
 * token virar `useState`/prop reconciliada normalmente — exatamente o
 * que o pedido pede pra evitar. A alternativa aqui é a sugerida por
 * ele: um hook isolado por token que escreve `setAttribute('transform',
 * ...)` direto no nó, via `requestAnimationFrame`. `MovimentoVisualToken`
 * muda de referência só em eventos raros e discretos (início, fim,
 * substituição por um movimento mais novo, um aviso de arrasto ao vivo)
 * — nunca por frame — então o efeito abaixo só REINICIA nesses
 * momentos, não a cada tick.
 *
 * Handoff pra renderização declarativa: enquanto `movimento` existe, o
 * chamador (`Token`, em `MapaHex.tsx`) deve renderizar
 * `transform={undefined}` no `<g>` — React então nunca escreve nesse
 * atributo, deixando as mutações diretas daqui em paz mesmo que o
 * componente re-renderize por outro motivo (hover, seleção). No
 * instante em que a animação acaba, este hook chama `onConcluido`, que
 * o chamador usa pra limpar `movimento` — na renderização seguinte,
 * `transform` volta a ser a expressão declarativa normal
 * (`translate(hexParaPixel(token.pos))`), e como a última escrita
 * imperativa já deixou o `<g>` EXATAMENTE nessa posição (ver
 * `interpolarMovimento`, que força `progresso=1` na última escrita), a
 * troca é invisível.
 *
 * O efeito é de LAYOUT e escreve a primeira posição na hora: quando
 * `movimento` aparece, o React tira o `transform` declarativo no mesmo
 * commit, e esperar o próximo quadro deixaria o token um quadro na
 * origem do SVG (ou, no encaixe, um quadro longe de onde a mão largou).
 *
 * Três formas de andar:
 *  - pela ROTA (o movimento de sempre, e o que quem assiste recebe);
 *  - ENCAIXE (`movimento.de`): de onde a mão largou até o destino;
 *  - MOLA (`movimento.mola`): atrás de um alvo que pode mudar a cada
 *    aviso, guardando a velocidade entre um alvo e outro.
 */

import { useEffect, useLayoutEffect, useRef } from "react";
import { hexParaPixel } from "@/lib/vtt/hex";
import { DURACAO_ENCAIXE, fimDoMovimento, interpolarMovimento, type MovimentoVisualToken } from "../dominio/animacaoToken";

const useEfeitoDeLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

function reduzirMovimentoAtivo(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

/** Sai rápido e assenta — a mesma curva dos encaixes curtos do mapa. */
const assentar = (t: number) => 1 - Math.pow(1 - t, 5);

export function useAnimacaoToken(params: {
  /** Ref do `<g>` do token — a MESMA que a Token já usa pra outros fins, se houver. */
  gRef: React.RefObject<SVGGElement | null>;
  movimento: MovimentoVisualToken | undefined | null;
  tamanhoCelula: number;
  /** Chamado quando a animação termina — inclusive no atalho de `prefers-reduced-motion`, pra quem chama sempre poder limpar o estado da mesma forma. Nunca para uma mola ao vivo parada no alvo. */
  onConcluido?: (movementId: string) => void;
}) {
  const { gRef, movimento, tamanhoCelula, onConcluido } = params;
  // Persistem ENTRE re-execuções do efeito (não são resetados quando
  // `movimento` muda) — é o que permite uma troca em pleno voo
  // (concorrência: um movimento mais novo chega antes do anterior
  // terminar) continuar a partir de onde o token visualmente estava,
  // em vez de saltar pro início da rota nova.
  const posicaoAtualRef = useRef<{ x: number; y: number } | null>(null);
  const velocidadeRef = useRef({ x: 0, y: 0 });
  const movimentoAnteriorIdRef = useRef<string | null>(null);

  useEfeitoDeLayout(() => {
    const el = gRef.current;
    if (!el || !movimento) {
      if (!movimento) { movimentoAnteriorIdRef.current = null; velocidadeRef.current = { x: 0, y: 0 }; }
      return;
    }
    // Const separada, não-anulável: dentro de `frame` (função declarada
    // mais abaixo, só chamada depois via `requestAnimationFrame`) o TS
    // não propaga o estreitamento do `if` acima através desse limite de
    // closure — `movimento` continuaria typado como possivelmente
    // `null|undefined` ali dentro.
    const mov = movimento;
    const el2 = el;
    const escrever = (pos: { x: number; y: number }) => {
      el2.setAttribute("transform", `translate(${pos.x} ${pos.y})`);
      posicaoAtualRef.current = pos;
    };

    const posFinal = hexParaPixel(fimDoMovimento(mov), tamanhoCelula);
    const emVoo = movimentoAnteriorIdRef.current !== null && posicaoAtualRef.current !== null;
    const substituindoEmVoo = emVoo && movimentoAnteriorIdRef.current !== mov.movementId;
    movimentoAnteriorIdRef.current = mov.movementId;

    if (reduzirMovimentoAtivo()) {
      escrever(posFinal);
      velocidadeRef.current = { x: 0, y: 0 };
      if (!mov.mola?.aoVivo) onConcluido?.(mov.movementId);
      return;
    }

    let rafId: number | null = null;

    // ── Mola ──────────────────────────────────────────────────────────
    if (mov.mola) {
      const resposta = Math.max(0.05, mov.mola.resposta);
      const w = (2 * Math.PI) / resposta;
      let pos = emVoo ? posicaoAtualRef.current! : hexParaPixel(mov.origem, tamanhoCelula);
      let vel = emVoo ? velocidadeRef.current : { x: 0, y: 0 };
      let antes = performance.now();
      escrever(pos);
      const passo = (agora: number) => {
        const dt = Math.min(0.05, Math.max(0, (agora - antes) / 1000));
        antes = agora;
        // Criticamente amortecida, na forma fechada: não passa do ponto
        // e aceita trocar de alvo no meio sem tranco.
        const e = Math.exp(-w * dt);
        const eixo = (x: number, v: number, alvo: number): [number, number] => {
          const y = x - alvo, a = v + w * y;
          return [alvo + (y + a * dt) * e, (v - a * w * dt) * e];
        };
        const [x, vx] = eixo(pos.x, vel.x, posFinal.x);
        const [y, vy] = eixo(pos.y, vel.y, posFinal.y);
        pos = { x, y }; vel = { x: vx, y: vy };
        if (Math.hypot(x - posFinal.x, y - posFinal.y) < 0.2 && Math.hypot(vx, vy) < 6) {
          escrever(posFinal);
          velocidadeRef.current = { x: 0, y: 0 };
          if (!mov.mola!.aoVivo) onConcluido?.(mov.movementId);
          return;
        }
        escrever(pos);
        velocidadeRef.current = vel;
        rafId = requestAnimationFrame(passo);
      };
      rafId = requestAnimationFrame(passo);
      return () => { if (rafId !== null) cancelAnimationFrame(rafId); };
    }
    velocidadeRef.current = { x: 0, y: 0 };

    // ── Encaixe, ou troca em pleno voo: reta curta ────────────────────
    if (mov.de || substituindoEmVoo) {
      // Reta curta e pixel-a-pixel a partir de onde o token JÁ ESTAVA —
      // não a rota completa do novo movimento — porque não sabemos, sem
      // custo real de recomputar toda a rota, em que célula exata o
      // token estava visualmente parado.
      const origemPx = mov.de ?? posicaoAtualRef.current!;
      const inicio = performance.now();
      const duracao = Math.min(mov.de ? DURACAO_ENCAIXE : 220, mov.duracao);
      const curva = mov.de ? assentar : (t: number) => t;
      escrever(origemPx);
      const frame = (agora: number) => {
        const t = duracao <= 0 ? 1 : Math.min(1, Math.max(0, (agora - inicio) / duracao));
        if (t >= 1) {
          escrever(posFinal);
          onConcluido?.(mov.movementId);
          return;
        }
        const k = curva(t);
        escrever({ x: origemPx.x + (posFinal.x - origemPx.x) * k, y: origemPx.y + (posFinal.y - origemPx.y) * k });
        rafId = requestAnimationFrame(frame);
      };
      rafId = requestAnimationFrame(frame);
      return () => { if (rafId !== null) cancelAnimationFrame(rafId); };
    }

    // ── Pela rota ─────────────────────────────────────────────────────
    const primeira = interpolarMovimento(mov, performance.now(), tamanhoCelula);
    escrever({ x: primeira.x, y: primeira.y });
    const frame = (agora: number) => {
      const r = interpolarMovimento(mov, agora, tamanhoCelula);
      if (r.concluido) { escrever(posFinal); onConcluido?.(mov.movementId); return; }
      escrever({ x: r.x, y: r.y });
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => { if (rafId !== null) cancelAnimationFrame(rafId); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movimento, tamanhoCelula]);
}
