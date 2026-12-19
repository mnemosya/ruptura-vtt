"use client";

/**
 * Visão no mapa: o escuro fora do que os tokens enxergam.
 *
 * Uma máscara no grupo da câmera, depois dos tokens: branco cobre tudo,
 * os polígonos de cada fonte recortam em preto. A união sai de graça —
 * dois polígonos sobrepostos recortam o mesmo lugar.
 *
 * Jogador (ou narrador vendo como alguém): escuro opaco, e o que o
 * grupo já explorou fica esmaecido — a máscara pinta essas células de
 * cinza, então o escuro ali vira um véu. Narrador: uma sombra translúcida
 * no que nenhum jogador vê.
 *
 * Com um token andando, o recorte segue o token quadro a quadro: a sala
 * do destino só abre quando ele chega lá.
 */

import { useEffect, useId, useMemo, useState } from "react";
import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import type { PontoAxial } from "../dominio/escalaMapa";
import { type Caixa, paraMundo, poligonoVisivel, type Segmento } from "../dominio/visao";

const ESCURO = "#04080c";
/** Cinza da máscara no explorado: o escuro cai para ~62% e o mapa aparece apagado. */
const VEU_EXPLORADO = "#9e9e9e";

export function CamadaVisao({ fontes: paradas, andando, posicaoViva, segmentos, opaco, explorado, caixa, tam }: {
  /** Centros dos tokens que enxergam, em axial. */
  fontes: readonly (PontoAxial & { id: string })[];
  /** Alguma fonte está no meio de um movimento. */
  andando: boolean;
  /** Ponto exato de um token que está andando; `null` = parado. */
  posicaoViva: (id: string) => PontoAxial | null;
  segmentos: readonly Segmento[];
  opaco: boolean;
  /** Células já vistas pelo grupo ("q,r"); só contam na vista opaca. */
  explorado?: ReadonlySet<string>;
  caixa: Caixa;
  tam: number;
}) {
  const id = useId().replace(/:/g, "");
  const [vivas, setVivas] = useState<ReadonlyMap<string, PontoAxial> | null>(null);
  const ids = paradas.map((f) => f.id).join(",");
  useEffect(() => {
    if (!andando) return;
    let raf = 0;
    const quadro = () => {
      const m = new Map<string, PontoAxial>();
      for (const k of ids.split(",")) {
        const p = posicaoViva(k);
        if (p) m.set(k, p);
      }
      setVivas(m);
      raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => { cancelAnimationFrame(raf); setVivas(null); };
  }, [andando, ids, posicaoViva]);
  const fontes = paradas.map((f) => (andando ? vivas?.get(f.id) : null) ?? f);
  const chave = fontes.map((f) => `${f.q.toFixed(4)},${f.r.toFixed(4)}`).join(";");
  const poligonos = useMemo(
    () => fontes
      .map((f) => poligonoVisivel(paraMundo(f), segmentos, caixa))
      .filter((pts) => pts.length > 2)
      .map((pts) => pts.map((p) => `${(p.x * tam).toFixed(2)},${(p.y * tam).toFixed(2)}`).join(" ")),
    // `chave` resume `fontes`: o array muda a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chave, segmentos, caixa.minX, caixa.minY, caixa.maxX, caixa.maxY, tam],
  );
  // Um caminho só com todas as células exploradas. Raio um pouco maior
  // que a célula para não abrir fresta entre vizinhas.
  const caminhoExplorado = useMemo(() => {
    if (!opaco || !explorado?.size) return null;
    const raio = tam + 0.6;
    const cantos = Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 180) * (60 * i - 30);
      return [raio * Math.cos(a), raio * Math.sin(a)] as const;
    });
    let d = "";
    for (const k of explorado) {
      const [q, r] = k.split(",").map(Number);
      const c = hexParaPixel({ q, r } as Hex, tam);
      d += `M${(c.x + cantos[0][0]).toFixed(1)} ${(c.y + cantos[0][1]).toFixed(1)}`;
      for (let i = 1; i < 6; i++) d += `L${(c.x + cantos[i][0]).toFixed(1)} ${(c.y + cantos[i][1]).toFixed(1)}`;
      d += "Z";
    }
    return d;
  }, [opaco, explorado, tam]);
  return (
    <g className="rv-camada-visao" pointerEvents="none" data-testid="vtt-visao" data-opaco={opaco || undefined}>
      <defs>
        <mask id={`rv-visao-${id}`} maskUnits="userSpaceOnUse" x={-1e5} y={-1e5} width={2e5} height={2e5}>
          <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="#fff" />
          {caminhoExplorado && <path d={caminhoExplorado} fill={VEU_EXPLORADO} data-testid="vtt-explorado" />}
          {poligonos.map((pts, i) => <polygon key={i} points={pts} fill="#000" />)}
        </mask>
      </defs>
      <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill={ESCURO} opacity={opaco ? 1 : 0.5}
        mask={`url(#rv-visao-${id})`} />
    </g>
  );
}
