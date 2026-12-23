"use client";

/** Fumaça e névoa das áreas: uma tela por cima do mapa e dos objetos e por baixo dos tokens. */

import { useLayoutEffect } from "react";
import { useTelaNoMapa } from "../clima/useTelaNoMapa";
import { criarPintorDaNevoa, type CenaDaNevoa } from "./pintorDaNevoa";

export type NevoaNoMapa = Omit<CenaDaNevoa, "caixa"> & {
  /** Trocar de cena troca tudo, sem transição. */
  cenaId: string;
  /** Só aparece dentro destes contornos; `null` aparece em toda parte. */
  limite: readonly (readonly { x: number; y: number }[])[] | null;
};
export const contorno = (cs: readonly (readonly { x: number; y: number }[])[]) => cs.map((c) => `M${c.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}Z`).join("");
type Props = NevoaNoMapa & CenaDaNevoa["caixa"] & { pan: { x: number; y: number }; zoom: number };

export function CamadaNevoa(props: Props) {
  return <Nevoa key={props.cenaId} {...props} />;
}

function Nevoa({ itens, vista, vaos, jogador, limite, minX, minY, maxX, maxY, pan, zoom }: Props) {
  const { quadroRef, pintorRef } = useTelaNoMapa(criarPintorDaNevoa, pan, zoom);
  useLayoutEffect(() => {
    pintorRef.current?.receber({ itens, vista, vaos, jogador, caixa: { minX, minY, maxX, maxY } });
  }, [itens, vista, vaos, jogador, minX, minY, maxX, maxY, pintorRef]);
  return (
    <>
      {limite && <clipPath id="rv-nevoa-limite">{limite.map((c, i) => <path key={i} d={contorno([c])} />)}</clipPath>}
      <g clipPath={limite ? "url(#rv-nevoa-limite)" : undefined} pointerEvents="none">
        <foreignObject ref={quadroRef} className="rv-nevoa" style={{ display: "none" }} data-testid="vtt-nevoa" />
      </g>
    </>
  );
}
