"use client";

/**
 * Grupo nunca se perde: com a visão ligada, o token dos outros do grupo
 * aparece por cima do escuro (desenhado em `MapaHex.tsx`, o mesmo token de
 * sempre). Fora da tela, uma seta presa à borda aponta para cada um, e
 * clicar nela leva a câmera até lá — HTML fixo na tela, calculado a partir
 * do SVG do mapa a cada mudança de câmera.
 */

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import type { PontoAxial } from "../dominio/escalaMapa";

export type Aliado = { id: string; nome: string; sigla: string; pos: PontoAxial };

/** Folga da borda: o cabeçalho da cena em cima e a barra de ferramentas embaixo. */
const MARGEM = { cima: 84, baixo: 104, lado: 28 };

type Seta = { id: string; nome: string; sigla: string; x: number; y: number; angulo: number };

/** Setas na borda da tela para quem está fora dela. */
export function SetasAliados({ aliados, svgRef, zoom, pan, tam, onIr }: {
  aliados: readonly Aliado[];
  svgRef: RefObject<SVGSVGElement | null>;
  zoom: number;
  pan: { x: number; y: number };
  tam: number;
  onIr: (id: string) => void;
}) {
  const [setas, setSetas] = useState<Seta[]>([]);
  const [tique, setTique] = useState(0);
  useEffect(() => {
    const f = () => setTique((n) => n + 1);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm || !aliados.length) { setSetas((s) => (s.length ? [] : s)); return; }
    const caixa = svg.getBoundingClientRect();
    const x0 = caixa.left + MARGEM.lado, x1 = caixa.right - MARGEM.lado;
    const y0 = caixa.top + MARGEM.cima, y1 = caixa.bottom - MARGEM.baixo;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pt = svg.createSVGPoint();
    const novas: Seta[] = [];
    for (const a of aliados) {
      const m = hexParaPixel(a.pos as Hex, tam);
      pt.x = pan.x + m.x * zoom; pt.y = pan.y + m.y * zoom;
      const t = pt.matrixTransform(ctm);
      if (t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1) continue;
      // Do centro da tela até o aliado; corta na borda da área útil.
      const dx = t.x - cx, dy = t.y - cy;
      const k = Math.min(
        dx !== 0 ? Math.abs((dx > 0 ? x1 - cx : cx - x0) / dx) : Infinity,
        dy !== 0 ? Math.abs((dy > 0 ? y1 - cy : cy - y0) / dy) : Infinity,
      );
      novas.push({ id: a.id, nome: a.nome, sigla: a.sigla, x: cx + dx * k, y: cy + dy * k, angulo: Math.atan2(dy, dx) * 180 / Math.PI });
    }
    setSetas(novas);
  }, [aliados, svgRef, zoom, pan, tam, tique]);

  return (
    <>
      {setas.map((s) => (
        <button key={s.id} type="button" className="rv-seta-aliado" data-testid="vtt-seta-aliado"
          style={{ left: s.x, top: s.y }} aria-label={`Ir até ${s.nome}`} onClick={() => onIr(s.id)}>
          <span className="rv-seta-aliado__ponta" style={{ transform: `rotate(${s.angulo}deg)` }} aria-hidden />
          <span className="rv-seta-aliado__sigla">{s.sigla}</span>
          <span className="rv-seta-aliado__dica" role="tooltip">{s.nome}</span>
        </button>
      ))}
    </>
  );
}
