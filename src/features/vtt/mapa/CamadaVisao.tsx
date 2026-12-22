"use client";

/**
 * Visão no mapa: o escuro fora do que os tokens enxergam, desenhado depois
 * dos tokens, no grupo da câmera.
 *
 * Jogador (ou narrador vendo como alguém): escuro opaco, e o que o grupo já
 * explorou fica esmaecido. Narrador: uma sombra translúcida no que nenhum
 * jogador vê.
 *
 * O canvas cobre a cena inteira, então arrastar o mapa e dar zoom não
 * repintam nada. Fora da borda da cena é tudo escuro.
 */

import { useLayoutEffect, useRef } from "react";
import { type CenaDeLuz, criarPintorDaLuz, ESCURO } from "./pintorDaLuz";

type PropsVisao = CenaDeLuz & {
  /** Trocar de cena troca a camada inteira: a luz de uma nunca some aos poucos sobre a outra. */
  cenaId: string | undefined;
  tam: number;
};

export function CamadaVisao(props: PropsVisao) {
  return <Visao key={props.cenaId} {...props} />;
}

function Visao({ fontes, segmentos, opaco, explorado, caixa, tam }: PropsVisao) {
  const telaRef = useRef<HTMLCanvasElement>(null);
  const pintorRef = useRef<ReturnType<typeof criarPintorDaLuz> | null>(null);
  useLayoutEffect(() => {
    const pintor = criarPintorDaLuz(telaRef.current!);
    pintorRef.current = pintor;
    return () => { pintor.parar(); pintorRef.current = null; };
  }, []);
  // O pintor compara com o que já tinha: render sem novidade não repinta.
  useLayoutEffect(() => { pintorRef.current?.receber({ fontes, segmentos, opaco, explorado, caixa }); });
  const x = caixa.minX * tam, y = caixa.minY * tam, l = (caixa.maxX - caixa.minX) * tam, a = (caixa.maxY - caixa.minY) * tam;
  // No opaco, meio pixel por baixo do canvas fecha a emenda da borda.
  const e = opaco ? 0.5 : 0;
  return (
    <g className="rv-camada-visao" pointerEvents="none" data-testid="vtt-visao" data-opaco={opaco || undefined}>
      <path fillRule="evenodd" fill={ESCURO} opacity={opaco ? 1 : 0.5}
        d={`M-1e5-1e5H1e5V1e5H-1e5ZM${x + e} ${y + e}h${l - 2 * e}v${a - 2 * e}h${2 * e - l}Z`} />
      <foreignObject x={x} y={y} width={l} height={a}>
        <canvas ref={telaRef} style={{ display: "block", width: "100%", height: "100%" }} />
      </foreignObject>
    </g>
  );
}
