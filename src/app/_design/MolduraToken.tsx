"use client";

/**
 * Desenho da moldura do token — o mesmo na janela "Retrato e token" da
 * ficha e no mapa do VTT.
 *
 * As molduras são SVG em `currentColor` numa caixa 200×200 (ver
 * `lib/vtt/moldurasToken.ts`). A arte entra por baixo, recortada pela
 * `clip` da moldura, e a moldura por cima.
 */

import { useId, useMemo } from "react";
import { MOLDURAS_TOKEN, type MolduraToken } from "../../lib/vtt/moldurasToken";

const POR_ID = new Map(MOLDURAS_TOKEN.map((m) => [m.id, m]));

export function molduraPorId(id: string): MolduraToken {
  return POR_ID.get(id) ?? POR_ID.get("nucleo")!;
}

/** O miolo SVG da moldura, com ids internos únicos por instância. */
export function useSvgMoldura(id: string): string {
  const sufixo = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return useMemo(() => molduraPorId(id).svg.replaceAll("up-tp", `mt-${sufixo}`), [id, sufixo]);
}

/** Brilho da moldura, em unidades da caixa 200×200. */
export function filtroBrilho(cor: string): string {
  return `drop-shadow(0 0 13px color-mix(in srgb, ${cor} 70%, transparent))`;
}

/**
 * Token moldurado em HTML (a janela da ficha). `arte` é o conteúdo da
 * janela da arte (img ou nada); a caixa toma o tamanho de quem a contém.
 */
export function TokenMoldurado({
  moldura, cor, brilho, arte, className, style,
}: {
  moldura: string;
  cor: string;
  brilho: boolean;
  arte?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const m = molduraPorId(moldura);
  const svg = useSvgMoldura(moldura);
  return (
    <span
      className={`rt-tok${className ? ` ${className}` : ""}`}
      data-halo={brilho}
      style={{ ...style, ["--mc" as string]: cor, ["--clip" as string]: m.clip }}
    >
      <span className="rt-arte">{arte}</span>
      <svg className="rt-moldura" viewBox="0 0 200 200" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
    </span>
  );
}
