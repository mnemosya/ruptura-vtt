"use client";

/**
 * Última posição conhecida: a silhueta cinza de quem saiu de vista, um ponto
 * por metro do caminho que foi visto e a seta para onde andava. O nome vem
 * com o mouse em cima.
 *
 * Para o narrador, só com o mouse no inimigo, e com uma linha até onde ele
 * está de verdade.
 *
 * Não recebe clique: o mapa embaixo continua funcionando.
 */

import { type RefObject, useEffect, useRef, useState } from "react";
import { METRO } from "../dominio/luz";
import type { Marca } from "../dominio/ultimaPosicao";
import type { P } from "../dominio/visao";

const COR = "#b4cbdc", FUNDO = "#04080c";
/** O disco do token é um pouco menor que o espaço que ele ocupa (`Token`). */
const DISCO = 0.82 * 2 / METRO;
const SAI_MS = 180;

export type MarcaNoMapa = Marca & { retrato: string | null };
export interface PropsUltimaPosicao {
  marcas: readonly MarcaNoMapa[];
  /** Narrador: só a do token sob o mouse. */
  soComMouse: boolean;
}

export function CamadaUltimaPosicao({ marcas, foco, de, tam, svgRef }: {
  marcas: readonly MarcaNoMapa[];
  /** Narrador: o token sob o mouse e onde ele está. `null` na tela do jogador. */
  foco: string | null;
  de: P | null;
  tam: number;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  // Quem deixa de existir ainda leva um instante para apagar.
  const [saindo, setSaindo] = useState<readonly MarcaNoMapa[]>([]);
  const antes = useRef(marcas);
  useEffect(() => {
    const foram = foco ? [] : antes.current.filter((m) => !marcas.some((x) => x.id === m.id && x.quando === m.quando));
    antes.current = marcas;
    if (!foram.length) return;
    setSaindo(foram);
    const t = window.setTimeout(() => setSaindo([]), SAI_MS);
    return () => window.clearTimeout(t);
  }, [marcas, foco]);

  const perto = useMarcaSobOMouse(marcas, tam, svgRef, !foco);
  return (
    <g className="rv-ultima" pointerEvents="none" data-testid="vtt-ultima-posicao">
      {foco && de && marcas.map((m) => <Ligacao key={m.id} m={m} de={de} tam={tam} />)}
      {saindo.map((m) => <Silhueta key={`${m.id}:${m.quando}`} m={m} tam={tam} sai />)}
      {marcas.map((m) => <Silhueta key={`${m.id}:${m.quando}`} m={m} tam={tam} nome={m.id === (foco ?? perto)} />)}
    </g>
  );
}

function Silhueta({ m, tam, nome, sai }: { m: MarcaNoMapa; tam: number; nome?: boolean; sai?: boolean }) {
  const r = m.raioM * METRO * tam * DISCO, id = `rv-ultima-${m.id}`, desce = m.seta !== null && Math.sin(m.seta) > 0.5;
  return (
    <g className={`rv-ultima__marca${sai ? " is-saindo" : ""}`} transform={`translate(${m.lugar.x * tam} ${m.lugar.y * tam})`}
      role="img" aria-label={`Última posição de ${m.nome}`} data-token={m.id}>
      {m.rastro.map((p, i) => {
        const x = (p.x - m.lugar.x) * tam, y = (p.y - m.lugar.y) * tam;
        return (
          <g key={i} data-rastro="">
            <circle cx={x} cy={y} r={4.8} fill={FUNDO} opacity={0.45} />
            <circle cx={x} cy={y} r={3.1} fill={COR} opacity={0.95 - (i + 1) * 0.17} />
          </g>
        );
      })}
      <circle r={r} fill="#0a151e" opacity={0.62} />
      {m.retrato ? (
        <>
          <clipPath id={id}><circle r={r - 1} /></clipPath>
          <g clipPath={`url(#${id})`}>
            <image className="rv-ultima__retrato" href={m.retrato} x={-r} y={-r} width={r * 2} height={r * 2} preserveAspectRatio="xMidYMid slice" />
          </g>
        </>
      ) : (
        <>
          <circle cy={-r * 0.18} r={r * 0.34} fill={COR} opacity={0.36} />
          <path d={`M${-r * 0.58} ${r * 0.735}A${r * 0.58} ${r * 0.46} 0 0 1 ${r * 0.58} ${r * 0.735}A${r * 0.95} ${r * 0.95} 0 0 1 ${-r * 0.58} ${r * 0.735}Z`} fill={COR} opacity={0.27} />
          <text className="rv-token-sigla" y={r * 0.194} textAnchor="middle" style={{ fontSize: r * 0.62, fill: "#eaf2f8", opacity: 0.92 }}>{m.sigla}</text>
        </>
      )}
      <circle r={r} fill="none" stroke={COR} strokeWidth={2} />
      {m.seta !== null && (
        <g transform={`rotate(${m.seta * 180 / Math.PI}) translate(${r + 5.8} 0)`} fill="none" strokeLinecap="round" strokeLinejoin="round" data-seta="">
          <path d="M0 -6.3L6.3 0L0 6.3" stroke={FUNDO} strokeWidth={6.3} opacity={0.5} />
          <path d="M0 -6.3L6.3 0L0 6.3" stroke={COR} strokeWidth={2.8} />
        </g>
      )}
      <text className={`rv-ultima__nome${nome ? " is-perto" : ""}`} {...(desce ? { x: r + 9, y: 3.2 } : { y: r + (m.seta === null ? 16 : 20), textAnchor: "middle" as const })}>{m.nome}</text>
    </g>
  );
}

/** Da marca até onde o inimigo está de verdade. */
function Ligacao({ m, de, tam }: { m: MarcaNoMapa; de: P; tam: number }) {
  const a = { x: m.lugar.x * tam, y: m.lugar.y * tam }, b = { x: de.x * tam, y: de.y * tam }, d = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = (m.raioM * METRO * tam * DISCO + 5.5) / d;
  if (k > 0.42) return null;
  const l = { x1: a.x + (b.x - a.x) * k, y1: a.y + (b.y - a.y) * k, x2: b.x - (b.x - a.x) * k, y2: b.y - (b.y - a.y) * k };
  return (
    <g data-ligacao="">
      <line {...l} stroke={FUNDO} strokeWidth={5.6} opacity={0.45} />
      <line {...l} stroke={COR} strokeWidth={2.1} strokeDasharray="4.2 7" />
    </g>
  );
}

/** Pela posição do mouse, não por evento no desenho: a marca não pode tirar o clique do mapa. */
function useMarcaSobOMouse(marcas: readonly MarcaNoMapa[], tam: number, svgRef: RefObject<SVGSVGElement | null>, ligado: boolean): string | null {
  const [id, setId] = useState<string | null>(null), marcasRef = useRef(marcas);
  useEffect(() => { marcasRef.current = marcas; }, [marcas]);
  const tem = ligado && marcas.length > 0;
  useEffect(() => {
    if (!tem) { setId(null); return; }
    const mover = (e: PointerEvent) => {
      const svg = svgRef.current, ctm = svg?.querySelector<SVGGElement>(".rv-ultima")?.getScreenCTM();
      if (!svg || !ctm || !(e.target instanceof Node) || !svg.contains(e.target)) { setId(null); return; }
      const x = (e.clientX - ctm.e) / ctm.a / tam, y = (e.clientY - ctm.f) / ctm.d / tam;
      setId(marcasRef.current.find((m) => Math.hypot(m.lugar.x - x, m.lugar.y - y) <= m.raioM * METRO * DISCO)?.id ?? null);
    };
    window.addEventListener("pointermove", mover, { passive: true });
    window.addEventListener("pointerdown", mover, { passive: true });
    return () => { window.removeEventListener("pointermove", mover); window.removeEventListener("pointerdown", mover); };
  }, [tem, tam, svgRef]);
  return id;
}
