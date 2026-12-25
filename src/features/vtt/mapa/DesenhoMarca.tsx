/**
 * O DESENHO de uma marca, em volta do centro da célula: fundo escuro,
 * contorno quieto, sinal na cor da marca e rótulo numa plaqueta abaixo.
 * Mapa e prévia usam este mesmo componente: a prévia não promete outro
 * desenho.
 */

import { GLIFO_DO_SINAL, SINAIS_MARCA } from "../dominio/sinaisDeMarca";

/** Hex da célula marcada, um pouco por dentro da grade (raio 23 de 26) pra não encostar na linha. */
export const HEX_MARCA = [0, 1, 2, 3, 4, 5].map((k) => { const a = (Math.PI / 3) * k - Math.PI / 2; return `${(23 * Math.cos(a)).toFixed(2)},${(23 * Math.sin(a)).toFixed(2)}`; }).join(" ");

/** Raio da moldura redonda, na cena sem grade. */
export const RAIO_MARCA = 20;

/** Lado do glifo em unidades do mapa. */
export const TAM_GLIFO = 19;

/** Largura de uma letra da mono em 9px. */
const LETRA = 5.4;

export function DesenhoMarca({ sinal, cor, texto, privada, redonda }: {
  sinal: string; cor: string; texto: string | null; privada?: boolean;
  /** Cena sem grade: moldura redonda, no ponto marcado. */
  redonda?: boolean;
}) {
  // Sinal desconhecido cai no primeiro da tabela em vez de sumir: uma
  // marca que existe no banco precisa aparecer no mapa.
  const Glifo = GLIFO_DO_SINAL[sinal] ?? SINAIS_MARCA[0].Icone;
  const largura = (texto?.length ?? 0) * LETRA + 10;
  return (
    <g className="rv-marca-desenho" pointerEvents="none" style={{ ["--mk" as string]: cor }}>
      {redonda ? <circle className="rv-marca-hex" data-privada={privada || undefined} r={RAIO_MARCA} />
        : <polygon className="rv-marca-hex" data-privada={privada || undefined} points={HEX_MARCA} />}
      <g className="rv-marca-glifo" transform={`translate(${-TAM_GLIFO / 2} ${-TAM_GLIFO / 2})`}>
        <Glifo width={TAM_GLIFO} height={TAM_GLIFO} strokeWidth={2.1} />
      </g>
      {texto && (
        <g className="rv-marca-plaqueta" transform="translate(0 26)">
          <rect x={-largura / 2} width={largura} height={13} />
          <text className="rv-marca-rotulo" textAnchor="middle" y={9.4} fontSize="9">{texto}</text>
        </g>
      )}
    </g>
  );
}
