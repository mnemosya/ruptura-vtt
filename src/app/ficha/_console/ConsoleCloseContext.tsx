"use client";

/**
 * Sobrescreve o que "fechar o Console" significa, sem prop-drilling
 * através de FichaPageContent → CharacterSheetView → CharacterSheetClient
 * → CharacterConsole → ConsoleWindow (nenhum desses componentes
 * intermediários precisa saber que existe).
 *
 * Rota normal /ficha (navegação direta/link compartilhado): sem
 * provider — o Console só esconde a janela (`setConsoleAberto(false)`),
 * como sempre foi.
 *
 * Rota interceptada `app/mesas/@modal/(...)ficha` (clique num
 * personagem a partir de Personagens): o wrapper da rota fornece
 * `router.back()` aqui — fechar o Console literalmente volta para a
 * página de Personagens, sem recarregar nada.
 */

import { createContext, useContext, useMemo, type ReactNode } from "react";

export type PedidoAberturaConsole = { minimizado: boolean };

interface Hospedeiro {
  onClose: () => void;
  pedidoAbertura?: PedidoAberturaConsole;
  /** `null`: aguarda o rodapé do mapa. `undefined`: usa o dock flutuante. */
  destinoDock?: HTMLElement | null;
  /**
   * O Console está ANCORADO dentro de outra tela viva (hoje: o VTT).
   *
   * Na abertura flutuante não há véu, `aria-modal` nem armadilha de Tab.
   * Uma ficha aberta não pode
   * congelar o mapa — a pessoa consulta a ficha PARA agir na mesa, e
   * ter que fechar a janela antes de mover um token transforma
   * consulta em interrupção.
   */
  ancorado: boolean;
}

const ConsoleCloseContext = createContext<Hospedeiro | null>(null);

export function ConsoleCloseProvider({
  onClose, ancorado = false, pedidoAbertura, destinoDock, children,
}: { onClose: () => void; ancorado?: boolean; pedidoAbertura?: PedidoAberturaConsole; destinoDock?: HTMLElement | null; children: ReactNode }) {
  const valor = useMemo(() => ({ onClose, ancorado, pedidoAbertura, destinoDock }), [onClose, ancorado, pedidoAbertura, destinoDock]);
  return <ConsoleCloseContext.Provider value={valor}>{children}</ConsoleCloseContext.Provider>;
}

/** `null` quando não há override — quem chama cai no comportamento padrão. */
export function useConsoleCloseOverride(): (() => void) | null {
  return useContext(ConsoleCloseContext)?.onClose ?? null;
}

/** `false` na rota /ficha, onde o Console É a página e não há nada vivo embaixo. */
export function useConsoleAncorado(): boolean {
  return useContext(ConsoleCloseContext)?.ancorado ?? false;
}

export function usePedidoAberturaConsole(): PedidoAberturaConsole | undefined {
  return useContext(ConsoleCloseContext)?.pedidoAbertura;
}

export function useDestinoDockConsole(): HTMLElement | null | undefined {
  return useContext(ConsoleCloseContext)?.destinoDock;
}
