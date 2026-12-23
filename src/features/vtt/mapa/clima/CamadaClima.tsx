"use client";

/**
 * O clima no mapa: chuva, tempestade arcana e nevoeiro iridescente. Uma tela
 * por baixo dos tokens e outra logo acima deles.
 */

import { useLayoutEffect, useRef, type RefObject } from "react";
import { criarPintorDoClima, type CenaDoClima } from "./pintorDoClima";
import { semente } from "./semente";
import { useTelaNoMapa } from "./useTelaNoMapa";

type Caixa = CenaDoClima["caixa"];
interface Props extends Omit<CenaDoClima, "caixa" | "semente"> {
  /** Trocar de cena troca o clima inteiro, sem transição. */
  cenaId: string;
  caixa: Caixa;
  pan: { x: number; y: number };
  zoom: number;
  /** Muda quando um objeto entra, sai ou anda: as poças contornam o que está em pé. */
  objetos: unknown;
  luz: RefObject<HTMLCanvasElement | null>;
}

export function CamadaClima(props: Omit<Props, "caixa"> & Caixa) {
  return <Clima key={props.cenaId} {...props} />;
}

function Clima({ cenaId, clima, cobertas, vista, minX, minY, maxX, maxY, pan, zoom, objetos, luz }: Omit<Props, "caixa"> & Caixa) {
  const { quadroRef, pintorRef, enquadrar } = useTelaNoMapa((tela, svg) => criarPintorDoClima(tela, () => luz.current, svg), pan, zoom, luz);
  const caixaRef = useRef<Caixa | null>(null);

  useLayoutEffect(() => {
    const c = caixaRef.current;
    if (!c || c.minX !== minX || c.minY !== minY || c.maxX !== maxX || c.maxY !== maxY) caixaRef.current = { minX, minY, maxX, maxY };
    pintorRef.current?.receber({ clima, cobertas, vista, caixa: caixaRef.current!, semente: semente(cenaId) });
  }, [clima, cobertas, vista, cenaId, minX, minY, maxX, maxY, pintorRef]);
  useLayoutEffect(() => { pintorRef.current?.objetosMudaram(); }, [objetos, pintorRef]);
  useLayoutEffect(() => { enquadrar.current(); }, [minX, minY, maxX, maxY, enquadrar]);

  return (
    <foreignObject ref={quadroRef} className="rv-clima" pointerEvents="none" style={{ display: "none" }} data-testid="vtt-clima" />
  );
}

/** O mesmo clima somado como luz nos discos dos tokens: não apaga nome, contorno nem barras. */
export function LuzDoClima({ tela }: { tela: RefObject<HTMLCanvasElement | null> }) {
  return (
    <foreignObject pointerEvents="none" style={{ display: "none", mixBlendMode: "screen" }}>
      <canvas ref={tela} style={{ display: "block", width: "100%", height: "100%" }} aria-hidden="true" />
    </foreignObject>
  );
}
