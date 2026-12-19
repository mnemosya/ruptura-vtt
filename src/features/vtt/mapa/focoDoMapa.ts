import type { MouseEvent } from "react";

/**
 * Alças do mapa não ficam com foco depois de um clique: o contorno aparecia
 * em volta da peça na primeira tecla apertada. O teclado (Tab) segue focando.
 * O campo que estava com foco o perde, como em qualquer clique no mapa.
 */
export function semFocoNoClique(e: MouseEvent) {
  e.preventDefault();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}
