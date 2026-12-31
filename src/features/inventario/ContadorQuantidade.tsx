"use client";

import { ResourceValueCard } from "@/features/ficha/console/panels/ResourceValueCard";
import "./contador-quantidade.css";

/** Quantidade com − e +; clicar no número abre a digitação. */
export function ContadorQuantidade({ valor, min = 1, max = 9999, tamanho = "m", unidade, testIdPrefix, onMudar }: {
  valor: number;
  min?: number;
  max?: number;
  /** "m" na ficha do item, "g" no mercado. */
  tamanho?: "m" | "g";
  /** Legenda depois do contador, como "unid.". */
  unidade?: string;
  testIdPrefix?: string;
  onMudar: (valor: number) => void;
}) {
  return (
    <span className={`cq${tamanho === "g" ? " cq--g" : ""}`}
      // Esc na digitação só cancela o número, sem fechar a janela em volta.
      onKeyDown={(e) => { if (e.key === "Escape" && e.target instanceof HTMLInputElement) e.stopPropagation(); }}>
      <button type="button" disabled={valor <= min} onClick={() => onMudar(valor - 1)} aria-label="Diminuir quantidade">−</button>
      <ResourceValueCard atual={valor} max={max} min={min} rotulo="Quantidade" mostrarMax={false}
        className="cq-valor" inputClassName="cq-input" testIdPrefix={testIdPrefix}
        onGravar={onMudar} />
      <button type="button" disabled={valor >= max} onClick={() => onMudar(valor + 1)} aria-label="Aumentar quantidade">+</button>
      {unidade && <small>{unidade}</small>}
    </span>
  );
}
