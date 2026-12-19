"use client";

/**
 * Posição ao vivo dos tokens que estão andando, para a visão acompanhar a
 * caminhada. `celulas` muda só quando um token troca de célula (quem a lê
 * re-renderiza poucas vezes); `posicaoViva` dá o ponto exato do quadro.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { type Hex, hexIguais, hexParaPixel, pixelParaHex } from "@/lib/vtt/hex";
import type { MovimentoVisualToken } from "../dominio/animacaoToken";
import { criarRastreadorDeMovimento } from "../dominio/posicaoEmMovimento";

type Ponto = { q: number; r: number };
const NENHUMA: ReadonlyMap<string, Hex> = new Map();

export function usePosicoesEmMovimento(
  movimentos: ReadonlyMap<string, MovimentoVisualToken>,
  ativo: boolean,
  /** Também conclui o movimento de quem não está desenhado (fora da vista não há animação que o encerre). */
  onConcluido: (tokenId: string, movementId: string, destino: Hex) => void,
) {
  const [rastreador] = useState(criarRastreadorDeMovimento);
  const [celulas, setCelulas] = useState<ReadonlyMap<string, Hex>>(NENHUMA);
  const vivasRef = useRef(new Map<string, Ponto>());
  const onConcluidoRef = useRef(onConcluido);
  useEffect(() => { onConcluidoRef.current = onConcluido; });

  useEffect(() => {
    const andando = ativo ? movimentos : new Map<string, MovimentoVisualToken>();
    rastreador.manterSo(andando);
    for (const id of [...vivasRef.current.keys()]) if (!andando.has(id)) vivasRef.current.delete(id);
    setCelulas((atuais) => {
      const ficam = [...atuais].filter(([id]) => andando.has(id));
      return ficam.length === atuais.size ? atuais : new Map(ficam);
    });
    if (andando.size === 0) return;

    const semMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    let raf = 0;
    const quadro = (agora: number) => {
      const novas = new Map<string, Hex>();
      const prontos: MovimentoVisualToken[] = [];
      for (const [id, mov] of andando) {
        const p = semMovimento ? { ...mov.destino, concluido: true } : rastreador.posicao(mov, agora);
        vivasRef.current.set(id, { q: p.q, r: p.r });
        const px = hexParaPixel(p as Hex, 1);
        novas.set(id, pixelParaHex(px.x, px.y, 1));
        if (p.concluido) prontos.push(mov);
      }
      setCelulas((atuais) => {
        const iguais = atuais.size === novas.size && [...novas].every(([id, c]) => {
          const a = atuais.get(id);
          return a !== undefined && hexIguais(a, c);
        });
        return iguais ? atuais : novas;
      });
      for (const m of prontos) onConcluidoRef.current(m.tokenId, m.movementId, m.destino);
      if (prontos.length < andando.size) raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(raf);
  }, [movimentos, ativo, rastreador]);

  const posicaoViva = useCallback((id: string): Ponto | null => vivasRef.current.get(id) ?? null, []);
  return { celulas, posicaoViva };
}
