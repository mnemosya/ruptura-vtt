"use client";

/** Lugar da faixa da troca: arrasta por qualquer ponto livre, dois cliques devolvem ao centro. */

import { type MouseEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

interface Desvio { x: number; y: number }
const CHAVE = "ruptura:vtt:faixa-da-troca", CENTRO: Desvio = { x: 0, y: 0 }, MARGEM = 8;

function lembrado(): Desvio {
  try {
    const d = JSON.parse(window.localStorage.getItem(CHAVE) ?? "null") as Desvio | null;
    return d && Number.isFinite(d.x) && Number.isFinite(d.y) ? d : CENTRO;
  } catch { return CENTRO; }
}
function lembrar(d: Desvio) {
  try { window.localStorage.setItem(CHAVE, JSON.stringify(d)); } catch { /* sem armazenamento: vale só enquanto a mesa está aberta */ }
}
const entre = (v: number, a: number, b: number) => Math.max(a, Math.min(v, Math.max(a, b)));
const noBotao = (e: { target: EventTarget }) => !!(e.target as Element).closest("button, input, a");

/** Onde a pessoa precisa clicar no mapa agora, em pontos da janela. */
export interface Livre { x: number; y: number; raio: number }
/** Abaixo do cartão de recursos; sem espaço, abaixo da linha da rodada. */
const ALTOS = [146, 72];

export function useLugarDaFaixa(livre: Livre | null = null) {
  const ref = useRef<HTMLDivElement>(null);
  /** O lugar escolhido; na tela ele aparece ajustado ao espaço que há. */
  const escolhido = useRef<Desvio>(CENTRO);
  const pega = useRef<{ px: number; py: number; de: Desvio } | null>(null);
  const [desvio, setDesvio] = useState<Desvio>(CENTRO);
  const [arrastando, setArrastando] = useState(false);

  /** A faixa inteira fica dentro da mesa, qualquer que seja o tamanho dela agora. */
  const caber = useCallback((d: Desvio): Desvio => {
    const el = ref.current, pai = el?.offsetParent;
    if (!el || !pai) return d;
    const x0 = (pai.clientWidth - el.offsetWidth) / 2, y0 = el.offsetTop;
    return { x: entre(d.x, MARGEM - x0, pai.clientWidth - MARGEM - el.offsetWidth - x0), y: entre(d.y, MARGEM - y0, pai.clientHeight - MARGEM - el.offsetHeight - y0) };
  }, []);
  const { x: lx, y: ly, raio } = livre ?? { x: 0, y: 0, raio: 0 };
  /** Por cima de onde se vai clicar, a faixa sobe; depois volta ao lugar escolhido. */
  const desviar = useCallback((d: Desvio): Desvio => {
    const el = ref.current, pai = el?.offsetParent;
    if (!el || !pai || !raio) return d;
    const r = pai.getBoundingClientRect(), x = r.left + (pai.clientWidth - el.offsetWidth) / 2 + d.x, y = r.top + el.offsetTop + d.y;
    const cobre = (topo: number) => lx + raio > x && lx - raio < x + el.offsetWidth && ly + raio > topo && ly - raio < topo + el.offsetHeight;
    const alto = cobre(y) ? ALTOS.find((a) => !cobre(r.top + a)) : undefined;
    return alto === undefined ? d : { x: d.x, y: alto - el.offsetTop };
  }, [lx, ly, raio]);
  const por = useCallback((d: Desvio, naMao = false) => { const c = naMao ? caber(d) : desviar(caber(d)); setDesvio((a) => (a.x === c.x && a.y === c.y ? a : c)); return c; }, [caber, desviar]);

  useLayoutEffect(() => { escolhido.current = lembrado(); por(escolhido.current); }, [por]);
  useEffect(() => {
    const ajustar = () => { if (!pega.current) por(escolhido.current); }, obs = new ResizeObserver(ajustar), el = ref.current;
    if (el) obs.observe(el);
    if (el?.offsetParent) obs.observe(el.offsetParent);
    return () => obs.disconnect();
  }, [por]);

  const soltar = () => { if (!pega.current) return; pega.current = null; setArrastando(false); lembrar(escolhido.current); };
  return {
    ref,
    style: { translate: `${desvio.x}px ${desvio.y}px` },
    "data-arrastando": arrastando || undefined,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || noBotao(e)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pega.current = { px: e.clientX, py: e.clientY, de: desvio }; setArrastando(true);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const g = pega.current;
      if (g) escolhido.current = por({ x: g.de.x + e.clientX - g.px, y: g.de.y + e.clientY - g.py }, true);
    },
    onPointerUp: soltar, onPointerCancel: soltar, onLostPointerCapture: soltar,
    onDoubleClick: (e: MouseEvent<HTMLDivElement>) => { if (noBotao(e)) return; escolhido.current = CENTRO; por(CENTRO); lembrar(CENTRO); },
  };
}
