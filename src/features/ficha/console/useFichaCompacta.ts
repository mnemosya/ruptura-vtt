"use client";

/**
 * FICHA COMPACTA — abaixo de 900px de largura de tela (celular, janela
 * estreita) o Console deixa de ser janela flutuante: ocupa a tela toda,
 * as abas descem para uma barra fixa embaixo e cada aba vira uma coluna
 * só. A composição muda quase toda por CSS (`@media (max-width:
 * 899.98px)` em `console.css` e nas folhas das abas); este hook serve ao
 * que precisa de JS: não arrastar/redimensionar, não desenhar os
 * controles de janela, orientação do trilho para leitores de tela.
 *
 * Mede a TELA, não a janela: o Console é portado para o `body` e se
 * posiciona pelo viewport.
 */

import { useSyncExternalStore } from "react";

export const MQ_FICHA_COMPACTA = "(max-width: 899.98px)";

function assinar(avisar: () => void) {
  const mq = window.matchMedia(MQ_FICHA_COMPACTA);
  mq.addEventListener("change", avisar);
  return () => mq.removeEventListener("change", avisar);
}

export function useFichaCompacta(): boolean {
  return useSyncExternalStore(assinar, () => window.matchMedia(MQ_FICHA_COMPACTA).matches, () => false);
}
