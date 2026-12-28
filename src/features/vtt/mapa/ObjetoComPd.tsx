import { useId, type ComponentProps } from "react";
import { hexParaPixel } from "@/lib/vtt/hex";
import { useAteOImpacto } from "../combate/animacao/ateOImpacto";
import { ArteObjeto } from "./ArteObjeto";

/** Onde a peça racha, de um lado ao outro, em raios de célula. */
const RACHA: readonly (readonly [number, number])[] = [[0.1, -4], [0.1, -0.7], [-0.16, -0.3], [0.13, 0.05], [-0.1, 0.4], [0.08, 0.75], [0.08, 4]];
/** Lascas entre as duas metades: lugar e lado, em raios de célula. */
const LASCAS: readonly (readonly [number, number, number])[] = [[0.02, -0.5, 0.13], [-0.1, -0.12, 0.1], [0.1, 0.2, 0.14], [-0.03, 0.55, 0.1]];

/** O desenho de um objeto conforme o PD dele: inteiro, rachado ou partido ao meio. Com um golpe a caminho, espera o impacto. */
export function ObjetoComPd({ id, pd, pdMax, ...arte }: ComponentProps<typeof ArteObjeto> & { id: string; pd: number | null; pdMax: number | null }) {
  const agora = useAteOImpacto(id, pd), chave = useId(), { celulas, raio = 30 } = arte;
  if (agora === null || pdMax === null || agora >= pdMax || !celulas.length) return <ArteObjeto {...arte} />;
  const pontos = celulas.map((c) => hexParaPixel(c, raio));
  if (agora > 0) return <><ArteObjeto {...arte} /><path transform={`translate(${pontos[0].x} ${pontos[0].y})`} d="M-6,-8 L1,-1 L-3,2 L5,9" fill="none" stroke="#ff5f74" strokeWidth="1.6" pointerEvents="none" /></>;
  // Parte no meio do comprimento; de uma célula só, no sentido em que foi girada.
  const meio = { x: pontos.reduce((s, p) => s + p.x, 0) / pontos.length, y: pontos.reduce((s, p) => s + p.y, 0) / pontos.length };
  const longe = pontos.reduce((m, p) => (Math.hypot(p.x - meio.x, p.y - meio.y) > Math.hypot(m.x - meio.x, m.y - meio.y) + 0.01 ? p : m), pontos[0]);
  const giro = pontos.length > 1 ? (Math.atan2(longe.y - meio.y, longe.x - meio.x) * 180) / Math.PI : (arte.rotacao ?? 0) * 60;
  const largo = raio * 40, corte = (lado: 1 | -1) => `M${[...RACHA.map(([x, y]) => `${x * raio} ${y * raio}`), `${lado * largo} ${4 * raio}`, `${lado * largo} ${-4 * raio}`].join("L")}Z`;
  const noEixo = `translate(${meio.x} ${meio.y}) rotate(${giro})`;
  return (
    <g data-objeto-destruido="" pointerEvents="none">
      {([-1, 1] as const).map((lado) => (
        <g key={lado} transform={`${noEixo} translate(${lado * raio * 0.16} ${lado * raio * 0.05}) rotate(${lado * 7}) rotate(${-giro}) translate(${-meio.x} ${-meio.y})`}>
          <clipPath id={`${chave}${lado}`}><path d={corte(lado)} transform={noEixo} /></clipPath>
          <g clipPath={`url(#${chave}${lado})`} filter="brightness(0.62) saturate(0.7)"><ArteObjeto {...arte} /></g>
        </g>
      ))}
      <g transform={noEixo} fill="#8d9aa0">{LASCAS.map(([x, y, l], i) => <rect key={i} x={x * raio} y={y * raio} width={l * raio} height={l * raio * 0.7} transform={`rotate(${i * 37} ${x * raio} ${y * raio})`} />)}</g>
    </g>
  );
}
