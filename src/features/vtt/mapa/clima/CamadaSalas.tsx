"use client";

/** Cobrir salas: cada sala fechada vira um botão do tamanho dela, com o estado escrito em cima. */

import { useMemo } from "react";
import { CloudRain, Umbrella } from "lucide-react";
import type { PontoAxial } from "../../dominio/escalaMapa";
import { dentroDaSala, meioDaSala, type Sala } from "../../dominio/salas";
import { paraAxial, type P } from "../../dominio/visao";

const LARGURA = 120, ALTURA = 34, RESPIRO = 14;

export function CamadaSalas({ salas, cobertas, zoom, tam, onAlternar }: {
  salas: readonly Sala[];
  cobertas: readonly Sala[];
  zoom: number;
  tam: number;
  onAlternar: (ponto: PontoAxial) => void;
}) {
  const s = 1 / zoom;
  const desenhos = useMemo(() => salas.map((sala) => ({
    sala, meio: meioDaSala(sala),
    d: [sala.contorno, ...sala.furos].map((c) => `M${c.map((p) => `${p.x * tam} ${p.y * tam}`).join("L")}Z`).join(""),
  })), [salas, tam]);
  return (
    <g data-testid="vtt-salas">
      <defs>
        <pattern id="rv-sala-hachura" width={11 * s} height={11 * s} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={2 * s} height={11 * s} fill="rgba(0,212,255,.10)" />
        </pattern>
      </defs>
      {desenhos.map(({ sala, meio, d }, i) => {
        const coberta = cobertas.includes(sala), escolher = () => onAlternar(paraAxial(meio)), nome = lugarDoNome(sala, meio, s / tam);
        return (
          <g key={i}>
            {coberta && <path d={d} fillRule="evenodd" fill="url(#rv-sala-hachura)" pointerEvents="none" />}
            <path className={coberta ? "rv-sala cb" : "rv-sala"} d={d} fillRule="evenodd" pointerEvents="all" role="button" tabIndex={0} aria-pressed={coberta}
              aria-label={`Sala ${i + 1}, ${coberta ? "coberta" : "aberta"}`}
              onPointerDown={(e) => { if (e.button === 0) e.stopPropagation(); }} onClick={escolher}
              onKeyDown={(e) => { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); escolher(); }} />
            <foreignObject transform={`translate(${nome.x * tam} ${nome.y * tam}) scale(${s})`} x={-LARGURA / 2} y={-ALTURA / 2} width={LARGURA} height={ALTURA} pointerEvents="none">
              <div className={coberta ? "rv-sala__nome cb" : "rv-sala__nome"}>{coberta ? <Umbrella size={16} aria-hidden="true" /> : <CloudRain size={16} aria-hidden="true" />}{coberta ? "Coberta" : "Aberta"}</div>
            </foreignObject>
          </g>
        );
      })}
    </g>
  );
}

/** No alto da sala, como uma placa; se ali não couber, no ponto mais folgado. `u` = 1 px de tela no mundo. */
function lugarDoNome(sala: Sala, meio: P, u: number): P {
  const xs = sala.contorno.map((p) => p.x), x = (Math.min(...xs) + Math.max(...xs)) / 2, y = Math.min(...sala.contorno.map((p) => p.y)) + (RESPIRO + ALTURA / 2) * u;
  const l = 52 * u, a = ALTURA / 2 * u;
  return [[-l, -a], [l, -a], [-l, a], [l, a]].every(([dx, dy]) => dentroDaSala({ x: x + dx, y: y + dy }, sala)) ? { x, y } : meio;
}
