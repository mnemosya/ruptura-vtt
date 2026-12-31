"use client";

import { BuscaHud } from "./BuscaHud";

export function BarraCatalogoHud({ rotuloBusca, busca, onBuscar, onAbrirCatalogo, className }: {
  rotuloBusca: string;
  busca: string;
  onBuscar: (busca: string) => void;
  onAbrirCatalogo?: () => void;
  className?: string;
}) {
  return (
    <div className={["hx-barra-catalogo", className].filter(Boolean).join(" ")}>
      <BuscaHud rotulo={rotuloBusca} busca={busca} onBuscar={onBuscar} />
      {onAbrirCatalogo && (
        <button type="button" className="botao botao--neutro botao--m hx-catalogo" aria-label="Catálogo" onClick={onAbrirCatalogo}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Zm0 14a2 2 0 0 1 2-2h13" /></svg>
          <span className="hx-catalogo-rot">Catálogo</span>
        </button>
      )}
    </div>
  );
}
