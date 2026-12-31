"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Aviso } from "./Aviso";
import { avisosSoltos, avisosSoltosNoServidor, fecharAviso, ouvirAvisos } from "./avisos";
import "@/styles/aviso.css";

const semAssinatura = () => () => {};

/**
 * A PILHA DE AVISOS: o topo da tela, por cima de tudo. Todo `Aviso` da
 * mesa sai aqui: os filhos (estados que a tela conhece) e, depois deles,
 * o que chegou por `avisar()`. Sai da árvore por portal para não ficar
 * preso atrás de janela, modal ou painel.
 */
export function AvisosNoTopo({ children }: { children?: ReactNode }) {
  const noNavegador = useSyncExternalStore(semAssinatura, () => true, () => false);
  const soltos = useSyncExternalStore(ouvirAvisos, avisosSoltos, avisosSoltosNoServidor);
  if (!noNavegador) return null;
  return createPortal(
    <div className="avisos-topo">
      {children}
      {soltos.map((a) => <Aviso key={a.id} tom={a.tom} testId="aviso-solto" onFechar={() => fecharAviso(a.id)}>{a.mensagem}</Aviso>)}
    </div>,
    document.body,
  );
}
