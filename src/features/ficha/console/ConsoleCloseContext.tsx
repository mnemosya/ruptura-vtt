"use client";

/**
 * Sobrescreve o que "fechar o Console" significa, sem prop-drilling
 * através de FichaPageContent → CharacterSheetView → CharacterSheetClient
 * → CharacterConsole → ConsoleWindow (nenhum desses componentes
 * intermediários precisa saber que existe).
 *
 * Rota normal /ficha (navegação direta, link compartilhado, "Abrir em
 * outra aba" da mesa): `pagina` — a ficha É a página, então ocupa a tela
 * e não tem o que fechar.
 *
 * Rota interceptada `app/mesas/@modal/(...)ficha` (clique num
 * personagem a partir de Personagens): o wrapper da rota fornece
 * `router.back()` aqui — fechar o Console literalmente volta para a
 * página de Personagens, sem recarregar nada.
 */

import { createContext, useContext, useMemo, type ReactNode } from "react";

export type PedidoAberturaConsole = { minimizado: boolean };

interface Hospedeiro {
  onClose?: () => void;
  /** Abre esta ficha em outra aba do navegador, na aba do Console pedida. Só a mesa oferece. */
  onAbrirEmAba?: (aba: string) => void;
  /** A ficha é a página inteira: sem moldura flutuante nem controles de janela. */
  pagina: boolean;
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
  onClose, onAbrirEmAba, pagina = false, ancorado = false, pedidoAbertura, destinoDock, children,
}: { onClose?: () => void; onAbrirEmAba?: (aba: string) => void; pagina?: boolean; ancorado?: boolean; pedidoAbertura?: PedidoAberturaConsole; destinoDock?: HTMLElement | null; children: ReactNode }) {
  const valor = useMemo(() => ({ onClose, onAbrirEmAba, pagina, ancorado, pedidoAbertura, destinoDock }), [onClose, onAbrirEmAba, pagina, ancorado, pedidoAbertura, destinoDock]);
  return <ConsoleCloseContext.Provider value={valor}>{children}</ConsoleCloseContext.Provider>;
}

/** `null` quando não há override — quem chama cai no comportamento padrão. */
export function useConsoleCloseOverride(): (() => void) | null {
  return useContext(ConsoleCloseContext)?.onClose ?? null;
}

export function useAbrirConsoleEmAba(): ((aba: string) => void) | undefined {
  return useContext(ConsoleCloseContext)?.onAbrirEmAba;
}

export function useConsoleEmPagina(): boolean {
  return useContext(ConsoleCloseContext)?.pagina ?? false;
}

/** `false` na rota /ficha, onde o Console É a página e não há nada vivo embaixo. */
export function useConsoleAncorado(): boolean {
  return useContext(ConsoleCloseContext)?.ancorado ?? false;
}

/** Ficha aberta numa rota própria (`/ficha`, Personagens): sem o chat da mesa ao lado para mostrar resultados. */
export function useConsoleForaDaMesa(): boolean {
  const hospedeiro = useContext(ConsoleCloseContext);
  return !!hospedeiro && !hospedeiro.ancorado;
}

export function usePedidoAberturaConsole(): PedidoAberturaConsole | undefined {
  return useContext(ConsoleCloseContext)?.pedidoAbertura;
}

export function useDestinoDockConsole(): HTMLElement | null | undefined {
  return useContext(ConsoleCloseContext)?.destinoDock;
}
