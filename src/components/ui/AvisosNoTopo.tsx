"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "@/styles/aviso.css";

const semAssinatura = () => () => {};

/**
 * A PILHA DE AVISOS: o topo da tela, por cima de tudo. Todo `Aviso` da
 * mesa é filho daqui. Sai da árvore por portal para não ficar preso
 * atrás de janela, modal ou painel.
 */
export function AvisosNoTopo({ children }: { children: ReactNode }) {
  const noNavegador = useSyncExternalStore(semAssinatura, () => true, () => false);
  if (!noNavegador) return null;
  return createPortal(<div className="avisos-topo">{children}</div>, document.body);
}
