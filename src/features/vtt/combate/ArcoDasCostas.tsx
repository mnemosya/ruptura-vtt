"use client";

/** Os 120° às costas do alvo, enquanto o cartão de ataque está aberto. Aceso: o Ponto cego está contando. */

import { useState } from "react";

/** No palco: o centro e o raio do token, quantos pixels vale uma unidade do mapa e para onde ele olha, em graus. */
export interface LugarDasCostas { x: number; y: number; raio: number; escala: number; graus: number }
/** O mesmo afastamento do arco da frente, no mapa. */
const AFASTADO = 5;

export function ArcoDasCostas({ x, y, raio, escala, graus, aceso }: LugarDasCostas & { aceso: boolean }) {
  // Gira pelo lado mais curto: de 350° para 10° são 20°.
  const [giro, setGiro] = useState(graus), falta = ((((graus - giro + 180) % 360) + 360) % 360) - 180;
  if (Math.abs(falta) > 0.01) setGiro(giro + falta);
  const r = raio / escala + AFASTADO, meio = r + 12, dx = r * Math.cos(Math.PI / 3), dy = r * Math.sin(Math.PI / 3), arco = `M${-dx} ${-dy}A${r} ${r} 0 0 0 ${-dx} ${dy}`;
  return (
    <svg className={aceso ? "cbt-costas on" : "cbt-costas"} style={{ left: x - meio * escala, top: y - meio * escala, width: 2 * meio * escala, height: 2 * meio * escala }}
      viewBox={`${-meio} ${-meio} ${2 * meio} ${2 * meio}`} aria-hidden="true" data-testid="combate-arco-das-costas" data-aceso={aceso}>
      <g style={{ transform: `rotate(${giro}deg)` }}><path className="som" d={arco} /><path className="arc" d={arco} /></g>
    </svg>
  );
}
