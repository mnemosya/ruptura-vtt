"use client";

import { Pause } from "lucide-react";

/**
 * "Pausar a mesa sem o narrador": o aviso que fica sobre o mapa do
 * jogador enquanto a pausa vale. Mesmo lugar e mesma peça do aviso de
 * sincronização, porque também é um estado que continua; sai sozinho
 * quando o narrador volta.
 */
export function AvisoDePausa() {
  return (
    <div className="rv-flutuante rv-aviso-sync" role="status" data-testid="vtt-aviso-pausa">
      <Pause size={14} aria-hidden="true" />
      <span className="rv-aviso-sync-txt">Mesa pausada. O narrador está fora.</span>
    </div>
  );
}
