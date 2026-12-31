"use client";

/**
 * Conferir no mapa: as frestas e o olho de teste.
 *
 * Marcas literais da prancheta "Marcas no mapa" (Comp-Mapa): a fresta é
 * um aro vermelho tracejado entre as pontas soltas; o olho de teste é um
 * círculo âmbar com o ícone de olho e, em volta, a área que se vê dali
 * em luz fria. As frestas aparecem com a gaveta aberta; com Conferir
 * aberto, o clique põe o olho e arrastar o leva junto.
 */

import { useMemo, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ScanEye } from "lucide-react";
import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import { mundoParaAxial, type PontoAxial } from "../dominio/escalaMapa";
import { type AberturaParede, formatarMetros, type ParedeCena } from "../dominio/paredes";
import { type Caixa, type Fresta, paraMundo, poligonoVisivel, segmentosQueTapam } from "../dominio/visao";

const AMBAR = "#ff8a1f";
const FRESTA = "#ff5f74";

export function CamadaConferir({
  paredes, aberturas, frestas, frestaAtual, ativo, olho, olhoArmado, caixa, zoom, tam, pontoMundo, onOlho, onFresta,
}: {
  paredes: readonly ParedeCena[];
  aberturas: readonly AberturaParede[];
  frestas: readonly Fresta[];
  frestaAtual: number;
  /** Conferir aberto: o clique é do olho e a fresta da vez ganha a dica. */
  ativo: boolean;
  olho: PontoAxial | null;
  /** Olho ligado na gaveta e ainda sem lugar: o fantasma segue o cursor. */
  olhoArmado: boolean;
  /** Borda da cena no mundo de raio 1. */
  caixa: Caixa;
  zoom: number;
  tam: number;
  pontoMundo: (clientX: number, clientY: number) => { x: number; y: number } | null;
  onOlho: (p: PontoAxial) => void;
  onFresta: (i: number) => void;
}) {
  const [cursor, setCursor] = useState<PontoAxial | null>(null);
  const s = 1 / zoom;
  const px = (p: PontoAxial) => hexParaPixel(p as Hex, tam);
  const axialDo = (clientX: number, clientY: number) => {
    const p = pontoMundo(clientX, clientY);
    return p ? mundoParaAxial(p.x, p.y, tam) : null;
  };

  const segmentos = useMemo(() => segmentosQueTapam(paredes, aberturas), [paredes, aberturas]);
  const mostrado = olho ?? (olhoArmado ? cursor : null);
  const area = useMemo(() => {
    if (!mostrado) return null;
    const pts = poligonoVisivel(paraMundo(mostrado), segmentos, caixa);
    return pts.length ? pts.map((p) => `${(p.x * tam).toFixed(2)},${(p.y * tam).toFixed(2)}`).join(" ") : null;
  }, [mostrado, segmentos, caixa, tam]);

  const naTela = (p: { x: number; y: number }, conteudo: ReactNode, chave: string, dx = 14, dy = 12) => (
    <g key={chave} transform={`translate(${p.x} ${p.y}) scale(${s})`} pointerEvents="none">
      <foreignObject x={dx} y={dy} width={400} height={40} overflow="visible">
        <div className="rv-mt rv-mt-naTela">{conteudo}</div>
      </foreignObject>
    </g>
  );

  const pressionar = (e: ReactPointerEvent<SVGRectElement>) => {
    if (e.button !== 0) return;
    const p = axialDo(e.clientX, e.clientY);
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    // Clicar numa fresta a torna a da vez.
    const raio = 24 / zoom;
    const i = frestas.findIndex((f) => {
      const c = meio(f);
      const q = px(p);
      return Math.hypot(c.x - q.x, c.y - q.y) <= raio;
    });
    if (i >= 0 && !olhoArmado) { onFresta(i); return; }
    if (!olho && !olhoArmado) return;
    onOlho(p);
    const alvo = e.currentTarget;
    alvo.setPointerCapture(e.pointerId);
    const mover = (ev: PointerEvent) => { const q = axialDo(ev.clientX, ev.clientY); if (q) onOlho(q); };
    const soltar = () => {
      alvo.removeEventListener("pointermove", mover);
      alvo.removeEventListener("pointerup", soltar);
      alvo.removeEventListener("pointercancel", soltar);
    };
    alvo.addEventListener("pointermove", mover);
    alvo.addEventListener("pointerup", soltar);
    alvo.addEventListener("pointercancel", soltar);
  };

  const meio = (f: Fresta) => {
    const a = px(f.de), b = px(f.para);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  return (
    <g className="rv-camada-conferir" data-testid="vtt-camada-conferir">
      {area && (
        <polygon points={area} fill="rgba(207,239,244,.12)" pointerEvents="none" data-testid="vtt-olho-area" />
      )}

      {frestas.map((f, i) => {
        const c = meio(f);
        return (
          <g key={f.id} pointerEvents="none" data-testid="vtt-fresta" data-atual={ativo && i === frestaAtual ? "true" : undefined}>
            <circle cx={c.x} cy={c.y} r={15 * s} fill="rgba(255,95,116,.12)" stroke={FRESTA} strokeWidth={2 * s} strokeDasharray={`${4 * s} ${3 * s}`} />
            <circle cx={c.x} cy={c.y} r={24 * s} fill="none" stroke={FRESTA} strokeOpacity={0.35} strokeWidth={1 * s} />
          </g>
        );
      })}

      {ativo && (
        <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="transparent" pointerEvents="all"
          style={{ cursor: olho || olhoArmado ? "crosshair" : "default" }} data-testid="vtt-conferir-captura"
          onPointerDown={pressionar}
          onPointerMove={(e) => { if (olhoArmado && !olho) setCursor(axialDo(e.clientX, e.clientY)); }}
          onPointerLeave={() => setCursor(null)} />
      )}

      {mostrado && (() => {
        const c = px(mostrado);
        return (
          <g pointerEvents="none" opacity={olho ? 1 : 0.6} data-testid="vtt-olho-teste">
            <g transform={`translate(${c.x} ${c.y}) scale(${s})`}>
              <circle r={17} fill="#06121c" stroke={AMBAR} strokeWidth={2} />
              <ScanEye x={-10} y={-10} width={20} height={20} color={AMBAR} strokeWidth={1.8} aria-hidden />
            </g>
            {olho && naTela(c, <span className="rv-mt-borda-olho">Olho de teste</span>, "rotulo", -38, 27)}
          </g>
        );
      })()}

      {ativo && frestas[frestaAtual] && (() => {
        const f = frestas[frestaAtual];
        return naTela(meio(f), (
          <span className="rv-mt-dica is-fresta">
            Fresta {frestaAtual + 1}/{frestas.length} <span className="ap">· {formatarMetros(f.distanciaM)}</span>
          </span>
        ), "dica-fresta", 30, 14);
      })()}
    </g>
  );
}
