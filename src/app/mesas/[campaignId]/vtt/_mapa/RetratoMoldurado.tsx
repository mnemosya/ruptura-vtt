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

import { filtroBrilho, molduraPorId, useSvgMoldura } from "../../../../_design/MolduraToken";
import type { TokenApresentacao } from "../_dominio/tokenApresentacao";

const MEIA_CAIXA = 44 / (42 * 0.82);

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
