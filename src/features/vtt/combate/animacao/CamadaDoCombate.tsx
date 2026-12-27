"use client";

/**
 * As telas dos ataques: uma por cima dos tokens e do escuro, outra por baixo
 * dos tokens. Quem manda tocar é a mesa de combate, pelo pintor que esta
 * camada deixa em `pintor`.
 */

import { type RefObject, useLayoutEffect, useRef } from "react";
import { useTelaNoMapa } from "../../mapa/clima/useTelaNoMapa";
import type { Iluminador } from "../../mapa/luz/pintorDaIluminacao";
import type { OlharDaVisao } from "../../mapa/pintorDaLuz";
import { criarPintorDoCombate, type NoMapaAgora, type PintorDoCombate } from "./pintorDoCombate";

export type PropsDoCombate = Pick<NoMapaAgora, "acima" | "recorte"> & {
  pintor: RefObject<PintorDoCombate | null>;
  olhar: RefObject<OlharDaVisao | null>;
  iluminador: RefObject<Iluminador | null>;
  /** A tela de baixo, do `ChaoDoCombate`. */
  chao: RefObject<HTMLCanvasElement | null>;
  tam: number;
  pan: { x: number; y: number };
  zoom: number;
};

export function ChaoDoCombate({ tela }: { tela: RefObject<HTMLCanvasElement | null> }) {
  return (
    <foreignObject className="rv-ataques" pointerEvents="none" style={{ display: "none" }}>
      <canvas ref={tela} width={0} height={0} style={{ display: "block", width: "100%", height: "100%" }} aria-hidden="true" />
    </foreignObject>
  );
}

export function CamadaDoCombate({ pintor, olhar, iluminador, chao, acima, recorte, tam, pan, zoom }: PropsDoCombate) {
  const aqui = useRef({ acima, recorte });
  useLayoutEffect(() => { aqui.current = { acima, recorte }; });
  const { quadroRef, pintorRef } = useTelaNoMapa((tela, svg) => criarPintorDoCombate(tela, () => chao.current, svg, tam, () => {
    const vista = olhar.current?.() ?? null;
    return { vista, luz: vista && (iluminador.current?.claridade() ?? null), ...aqui.current };
  }), pan, zoom, chao);
  useLayoutEffect(() => {
    pintor.current = pintorRef.current;
    return () => { pintor.current = null; };
  }, [pintor, pintorRef]);
  return <foreignObject ref={quadroRef} className="rv-ataques" pointerEvents="none" style={{ display: "none" }} data-testid="vtt-ataques" />;
}
