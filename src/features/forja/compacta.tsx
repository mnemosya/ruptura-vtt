"use client";

/**
 * FORJA COMPACTA — a Forja abaixo de 900px de largura (celular, janela
 * estreita). A composição muda quase toda por CSS (`@container forja`
 * em `forja.css`); aqui fica só o que precisa de estado:
 *
 * - a largura medida da própria Forja (não da tela: ela também abre
 *   dentro da mesa), para os passos decidirem se o detalhe vai numa gaveta;
 * - a gaveta que sobe de baixo (passos da forja, detalhe de Antecedente e
 *   Traços), pela pilha de camadas: Esc, Tab contido e foco de volta.
 */

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useCamada } from "@/hooks/camadas";
import { Mono } from "./ui";

/** Abaixo disso a Forja é compacta (mesmo valor do `@container forja` do CSS). */
export const LARGURA_COMPACTA = 900;

interface ForjaCompacta {
  compacta: boolean;
  /** Raiz `.fj-forja`: as gavetas vão para dentro dela (herdam cores e o container). */
  raiz: HTMLElement | null;
}

const Contexto = createContext<ForjaCompacta>({ compacta: false, raiz: null });
export const ProvedorForjaCompacta = Contexto.Provider;
export const useForjaCompacta = () => useContext(Contexto);

/** Mede a raiz da Forja. `ref` vai na `.fj-forja`; `valor` no provedor. */
export function useMedidaForja() {
  const [raiz, setRaiz] = useState<HTMLElement | null>(null);
  const [compacta, setCompacta] = useState(false);
  useEffect(() => {
    if (!raiz) return;
    const medir = () => setCompacta(raiz.clientWidth < LARGURA_COMPACTA);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(raiz);
    return () => observador.disconnect();
  }, [raiz]);
  return { ref: setRaiz, valor: { compacta, raiz } };
}

/**
 * Gaveta que sobe de baixo, por cima da Forja. Fechada, não existe.
 * A ação principal do conteúdo fica presa no pé pelo CSS (`position: sticky`).
 */
export function GavetaForja({ aberta, onFechar, rotulo, titulo, children, className = "" }: {
  aberta: boolean;
  onFechar: () => void;
  rotulo: string;
  titulo: string;
  children: ReactNode;
  className?: string;
}) {
  const { raiz } = useForjaCompacta();
  const painel = useRef<HTMLDivElement | null>(null);
  const tituloId = useId();
  useCamada({ aberta: aberta && Boolean(raiz), fechar: onFechar, raiz: painel, modal: true });
  if (!aberta || !raiz) return null;
  return createPortal(
    <div className={`fj-gaveta ${className}`}>
      <div className="fj-gaveta__veu" onClick={onFechar} aria-hidden="true" />
      {/* Duas camadas: o painel é o fio (chanfro com borda sem corte), o miolo é o vidro. */}
      <div ref={painel} role="dialog" aria-modal="true" aria-labelledby={tituloId} tabIndex={-1} className="fj-gaveta__painel">
        <div className="fj-gaveta__miolo">
        <header className="fj-gaveta__cab">
          <div className="fj-gaveta__titulos">
            <Mono tom="cy">{rotulo}</Mono>
            <h2 id={tituloId} className="fj-gaveta__titulo">{titulo}</h2>
          </div>
          <button type="button" onClick={onFechar} className="botao botao--outline botao--neutro botao--icone fj-gaveta__fechar" aria-label="Fechar">
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="fj-sem-barra fj-gaveta__corpo">{children}</div>
        </div>
      </div>
    </div>,
    raiz,
  );
}
