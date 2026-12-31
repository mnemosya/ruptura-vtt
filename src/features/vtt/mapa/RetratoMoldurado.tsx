"use client";

/**
 * Retrato do token com a moldura escolhida na ficha ("Retrato e token").
 *
 * Substitui, só para tokens com `estilo`, o disco + anel padrão. A caixa
 * segue a prancheta A6: o token de 88 px num hex de raio 42, ou seja,
 * meia-caixa = raio do token × 44 / (42 × 0,82). A moldura ocupa o hex
 * inteiro e passa um pouco dele, de propósito.
 *
 * O disco transparente com `data-token-disco` continua: é a âncora do
 * cartão de hover e a área de clique, do mesmo tamanho de antes.
 */

import { filtroBrilho, molduraPorId, useSvgMoldura } from "@/components/ui/MolduraToken";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";

const MEIA_CAIXA = 44 / (42 * 0.82);

/** O corado do golpe e o aro que acende. Apagados: quem mexe aqui é o `pintorDoCombate`. */
export function MarcaDoGolpe({ raio, moldura }: { raio: number; moldura: string | null }) {
  return (
    <g className="rv-token-golpe" display="none" pointerEvents="none" aria-hidden="true">
      {moldura ? <GolpeNaMoldura raio={raio} moldura={moldura} /> : <><circle r={raio - 1} fill={CORADO} /><circle r={raio} fill="none" stroke="currentColor" /></>}
    </g>
  );
}
const CORADO = "rgb(255,107,125)";
/** Com moldura, quem acende é ela, no próprio desenho. */
function GolpeNaMoldura({ raio, moldura }: { raio: number; moldura: string }) {
  const h = raio * MEIA_CAIXA, svg = useSvgMoldura(moldura), caixa = { x: -h, y: -h, width: h * 2, height: h * 2, viewBox: "0 0 200 200", overflow: "visible" };
  return (
    <>
      <svg {...caixa}><rect width="200" height="200" fill={CORADO} style={{ clipPath: molduraPorId(moldura).clip }} /></svg>
      <svg {...caixa} dangerouslySetInnerHTML={{ __html: svg }} />
    </>
  );
}

export function RetratoMoldurado({ token, raio, cor }: { token: TokenApresentacao; raio: number; cor: string }) {
  const estilo = token.estilo!;
  const m = molduraPorId(estilo.moldura);
  const svg = useSvgMoldura(estilo.moldura);
  const h = raio * MEIA_CAIXA;
  return (
    <>
      <circle data-token-disco="" r={raio} fill="transparent" />
      <svg x={-h} y={-h} width={h * 2} height={h * 2} viewBox="0 0 200 200" overflow="visible" style={{ color: cor }} pointerEvents="none">
        <g style={{ clipPath: m.clip }}>
          <rect width="200" height="200" fill="#0d2633" />
          {token.retrato ? (
            <image href={token.retrato} width="200" height="200" preserveAspectRatio="xMidYMid slice" />
          ) : (
            <>
              <rect width="200" height="200" fill={`${cor}1f`} />
              <circle cx="100" cy="86" r="30" fill={cor} opacity="0.55" />
              <ellipse cx="100" cy="150" rx="52" ry="40" fill={cor} opacity="0.42" />
              <text className="rv-token-sigla" x="100" y="110" textAnchor="middle" style={{ fontSize: 54 }}>{token.sigla}</text>
            </>
          )}
        </g>
        <g style={estilo.brilho ? { filter: filtroBrilho(cor) } : undefined} dangerouslySetInnerHTML={{ __html: svg }} />
      </svg>
    </>
  );
}
