"use client";

/**
 * A célula por onde cada token está passando, para ele aparecer ou sumir
 * na hora certa quando cruza a vista de alguém. Muda só quando um token
 * troca de célula: quem a lê re-renderiza poucas vezes.
 */

import { type RefObject, useEffect, useRef, useState } from "react";
import { type Hex, hexIguais, hexParaPixel, pixelParaHex } from "@/lib/vtt/hex";
import { fimDoMovimento, type MovimentoVisualToken } from "../dominio/animacaoToken";
import { criarRastreadorDeMovimento } from "../dominio/posicaoEmMovimento";

const NENHUMA: ReadonlyMap<string, Hex> = new Map();

export function usePosicoesEmMovimento(
  movimentos: ReadonlyMap<string, MovimentoVisualToken>,
  ativo: boolean,
  /** Também conclui o movimento de quem não está desenhado (fora da vista não há animação que o encerre). */
  onConcluido: (tokenId: string, movementId: string, destino: Hex) => void,
  /** Tokens sem célula própria: os que enxergam ficam onde a luz deles está (`useLugarDaLuz`). */
  semCelula: { has(id: string): boolean },
  /** Recebe a posição exata de cada um a cada quadro, sem redesenhar nada. */
  exatas?: RefObject<ReadonlyMap<string, Hex>>,
) {
  const [rastreador] = useState(criarRastreadorDeMovimento);
  const [celulas, setCelulas] = useState<ReadonlyMap<string, Hex>>(NENHUMA);
  const celulasRef = useRef<ReadonlyMap<string, Hex>>(NENHUMA);
  const onConcluidoRef = useRef(onConcluido);
  const semCelulaRef = useRef(semCelula);
  useEffect(() => { onConcluidoRef.current = onConcluido; semCelulaRef.current = semCelula; });

  useEffect(() => {
    // Compara antes de chamar: um `setState` que devolve o mesmo valor ainda
    // redesenha a mesa uma vez.
    const trocar = (m: ReadonlyMap<string, Hex>) => { celulasRef.current = m; setCelulas(m); };
    const andando = ativo ? movimentos : new Map<string, MovimentoVisualToken>();
    rastreador.manterSo(andando);
    const ficam = [...celulasRef.current].filter(([id]) => andando.has(id));
    if (ficam.length !== celulasRef.current.size) trocar(new Map(ficam));
    if (andando.size === 0) return;

    const semMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    let raf = 0;
    const quadro = (agora: number) => {
      const novas = new Map<string, Hex>(), lugares = new Map<string, Hex>();
      const prontos: MovimentoVisualToken[] = [];
      for (const [id, mov] of andando) {
        // Uma mola ao vivo nunca conclui por aqui: quem arrasta ainda não soltou.
        const p = semMovimento ? { ...fimDoMovimento(mov), concluido: !mov.mola?.aoVivo } : rastreador.posicao(mov, agora);
        if (p.concluido) prontos.push(mov);
        if (semCelulaRef.current.has(id)) continue;
        lugares.set(id, { q: p.q, r: p.r } as Hex);
        const px = hexParaPixel(p as Hex, 1);
        novas.set(id, pixelParaHex(px.x, px.y, 1));
      }
      if (exatas) exatas.current = lugares;
      const atuais = celulasRef.current;
      const iguais = atuais.size === novas.size && [...novas].every(([id, c]) => {
        const a = atuais.get(id);
        return a !== undefined && hexIguais(a, c);
      });
      if (!iguais) trocar(novas);
      for (const m of prontos) onConcluidoRef.current(m.tokenId, m.movementId, m.destino);
      if (prontos.length < andando.size) raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(raf);
  }, [movimentos, ativo, rastreador, exatas]);

  return celulas;
}
