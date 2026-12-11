"use client";

import { useId, type Ref } from "react";
import { Search } from "lucide-react";
import "./hud-base.css";

export function BuscaHud({ rotulo, placeholder = `${rotulo}…`, busca, onBuscar, inputRef, atalho }: {
  rotulo: string;
  placeholder?: string;
  busca: string;
  onBuscar: (busca: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  atalho?: string;
}) {
  const id = useId();

  return (
    <div className="hx-busca">
      <label htmlFor={id}><Search size={15} strokeWidth={1.6} aria-hidden="true" /></label>
      <input id={id} ref={inputRef} value={busca} onChange={(e) => onBuscar(e.target.value)}
        placeholder={placeholder} aria-label={rotulo} aria-keyshortcuts={atalho}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !busca) return;
          e.preventDefault();
          e.stopPropagation();
          onBuscar("");
        }} />
      {busca ? <button type="button" className="hx-busca-tecla" onClick={() => onBuscar("")} aria-label="Limpar busca">esc</button>
        : atalho && <kbd className="hx-busca-atalho" aria-hidden="true">{atalho}</kbd>}
    </div>
  );
}
