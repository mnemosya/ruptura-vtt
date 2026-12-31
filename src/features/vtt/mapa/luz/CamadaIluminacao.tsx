"use client";

/**
 * A luz da cena por cima do chão e por baixo dos tokens: a cor que o chão
 * ganha, o brilho e o escuro. Quem pinta é o `pintorDaIluminacao`.
 */

import { type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import { grausDaDirecao } from "../../dominio/direcao";
import { iluminar } from "../../dominio/luz";
import type { Caixa, P, Segmento } from "../../dominio/visao";
import { type LuzNaMesa, useLuzAoVivo } from "../../shell/luz/useLuzDaCena";
import { criarPintorDaIluminacao, ESCURO, type Iluminador } from "./pintorDaIluminacao";

export type PropsIluminacao = {
  luz: LuzNaMesa;
  segmentos: readonly Segmento[];
  /** Quanto o escuro cobre sem a visão ligada, de 0 a 1. */
  escuro: number;
  /** Quem escurece fora da cena é a visão. */
  comVisao: boolean;
  caixa: Caixa;
  tam: number;
  /** O pintor, para a visão marcar os quadros quando estiver ligada. */
  iluminador: RefObject<Iluminador | null>;
  /** Onde está o token que se tem na mão, no mundo; `null` fora do gesto. */
  naMao: (token: string) => P | null;
  /** O token que se está girando pela alça: a luz dele vira junto. */
  girando: { token: string; direcao: number } | null;
};

export function CamadaIluminacao(props: PropsIluminacao) {
  return props.luz.montada && <Iluminacao key={props.luz.montada.cena} {...props} acesaAntes={props.luz.montada.acesaAntes} />;
}

function Iluminacao({ luz, segmentos, escuro, comVisao, caixa, tam, iluminador, naMao, girando, acesaAntes }: PropsIluminacao & { acesaAntes: boolean }) {
  const tinta = useRef<HTMLCanvasElement>(null), brilho = useRef<HTMLCanvasElement>(null), noite = useRef<HTMLCanvasElement>(null);
  const { valor, planta, tokensNaLuz, lugares } = luz, l = useLuzAoVivo(luz.rascunho, valor);
  const parada = useMemo(() => l === valor ? luz.il : iluminar(l, planta, tokensNaLuz), [l, valor, luz.il, planta, tokensNaLuz]);
  const quemGira = girando?.token, graus = girando && grausDaDirecao(girando.direcao);
  const il = useMemo(() => graus === null || !parada.luzes.some((x) => x.token === quemGira) ? parada
    : { ...parada, luzes: parada.luzes.map((x) => x.token === quemGira ? { ...x, direcao: graus * Math.PI / 180 } : x) }, [parada, quemGira, graus]);
  const inicio = useRef({ acesaAntes, naMao });
  useLayoutEffect(() => {
    const pintor = criarPintorDaIluminacao({ tinta: tinta.current!, brilho: brilho.current!, escuro: noite.current! }, inicio.current.naMao, inicio.current.acesaAntes);
    iluminador.current = pintor;
    return () => { pintor.parar(); iluminador.current = null; };
  }, [iluminador]);
  // O pintor compara com o que já tinha: render sem novidade não repinta.
  useLayoutEffect(() => { iluminador.current?.receber({ caixa, il, segmentos, escuro, lugares }); });
  const x = caixa.minX * tam, y = caixa.minY * tam, larg = (caixa.maxX - caixa.minX) * tam, alt = (caixa.maxY - caixa.minY) * tam;
  return (
    <g className="rv-camada-luz" pointerEvents="none" data-testid="vtt-luz">
      {([["tinta", tinta], ["brilho", brilho], ["escuro", noite]] as const).map(([nome, ref]) => (
        <foreignObject key={nome} className={`rv-luz-${nome}`} x={x} y={y} width={larg} height={alt}>
          <canvas ref={ref} style={{ display: "block", width: "100%", height: "100%" }} />
        </foreignObject>
      ))}
      {!comVisao && (
        <path className="rv-luz-borda" fillRule="evenodd" fill={ESCURO} opacity={escuro * (1 - il.fora.forca)} d={`M-1e5-1e5H1e5V1e5H-1e5ZM${x} ${y}h${larg}v${alt}h${-larg}Z`} />
      )}
    </g>
  );
}
