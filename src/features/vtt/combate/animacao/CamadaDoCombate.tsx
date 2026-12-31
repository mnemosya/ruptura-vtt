"use client";

/**
 * As telas dos ataques: por cima dos tokens e do escuro e por baixo dos
 * tokens, com as das magias atrás das dos ataques. Quem manda tocar é a mesa de combate, pelo pintor que esta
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
  /** A das magias, por baixo da dos ataques. */ chaoDasMagias: RefObject<HTMLCanvasElement | null>;
  tam: number;
  pan: { x: number; y: number };
  zoom: number;
};

const TELA = { display: "block", width: "100%", height: "100%" } as const;
export function ChaoDoCombate({ tela, magias }: { tela: RefObject<HTMLCanvasElement | null>; magias: RefObject<HTMLCanvasElement | null> }) {
  return [magias, tela].map((ref, i) => (
    <foreignObject key={i} className="rv-ataques" pointerEvents="none" style={{ display: "none" }}>
      <canvas ref={ref} width={0} height={0} style={TELA} aria-hidden="true" />
    </foreignObject>
  ));
}

export function CamadaDoCombate({ pintor, olhar, iluminador, chao, chaoDasMagias, acima, recorte, tam, pan, zoom }: PropsDoCombate) {
  const aqui = useRef({ acima, recorte }), magias = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { aqui.current = { acima, recorte }; });
  const { quadroRef, pintorRef } = useTelaNoMapa((tela, svg) => criarPintorDoCombate(tela, () => chao.current, { cima: magias.current!, chao: () => chaoDasMagias.current }, svg, tam, () => {
    const vista = olhar.current?.() ?? null;
    return { vista, luz: vista && (iluminador.current?.claridade() ?? null), ...aqui.current };
  }), pan, zoom, chao, chaoDasMagias, magias);
  useLayoutEffect(() => {
    pintor.current = pintorRef.current;
    return () => { pintor.current = null; };
  }, [pintor, pintorRef]);
  // O mapa mudou: uma magia parada na tela pode ter ficado à vista ou no escuro.
  useLayoutEffect(() => { pintorRef.current?.revisar(); });
  return (
    <>
      <foreignObject className="rv-ataques" pointerEvents="none" style={{ display: "none" }} data-testid="vtt-magias"><canvas ref={magias} width={0} height={0} style={TELA} aria-hidden="true" /></foreignObject>
      <foreignObject ref={quadroRef} className="rv-ataques" pointerEvents="none" style={{ display: "none" }} data-testid="vtt-ataques" />
    </>
  );
}
