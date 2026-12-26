"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/**
 * A câmera da malha, igual à do mapa: a roda dá zoom no ponteiro e o botão
 * direito (ou o do meio) arrasta. O quadro fica solto depois que alguém
 * mexe nele; quem segue o avatar usa isso para saber se deve parar.
 */
export interface CameraDaMalha { x: number; y: number; z: number }
const MIN = 0.5, MAX = 2.4;

export function useCameraDaMalha(quadroRef: RefObject<HTMLElement | null>, inicial: CameraDaMalha | (() => CameraDaMalha)) {
  const [cam, setCam] = useState(inicial);
  const camRef = useRef(cam);
  const [solta, setSolta] = useState(false);
  const pan = useRef<{ px: number; py: number; x: number; y: number; moveu: boolean } | null>(null);

  const por = useCallback((v: CameraDaMalha, aMao = true) => { camRef.current = v; setCam(v); setSolta(aMao); }, []);
  const noQuadro = useCallback((e: { clientX: number; clientY: number }) => {
    const r = quadroRef.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  }, [quadroRef]);

  // Recolher a janela tira o quadro da tela; ao expandir ele é outro elemento.
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => { setEl(quadroRef.current); });
  // A roda precisa de um ouvinte que possa segurar a rolagem da página.
  useEffect(() => {
    if (!el) return;
    const rola = (e: WheelEvent) => {
      e.preventDefault(); e.stopPropagation();
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 800 : e.deltaY, a = camRef.current, { x, y } = noQuadro(e);
      const z = Math.max(MIN, Math.min(MAX, a.z * Math.exp(-Math.max(-140, Math.min(140, d)) * 0.0016)));
      if (z !== a.z) por({ z, x: x - ((x - a.x) * z) / a.z, y: y - ((y - a.y) * z) / a.z });
    };
    el.addEventListener("wheel", rola, { passive: false });
    return () => el.removeEventListener("wheel", rola);
  }, [el, noQuadro, por]);

  /** `true` = o gesto é da câmera. */
  const apertar = useCallback((e: { button: number; clientX: number; clientY: number; preventDefault: () => void }) => {
    if (e.button !== 2 && e.button !== 1) return false;
    e.preventDefault();
    pan.current = { px: e.clientX, py: e.clientY, x: camRef.current.x, y: camRef.current.y, moveu: false };
    return true;
  }, []);
  const mover = useCallback((e: { clientX: number; clientY: number }) => {
    const p = pan.current;
    if (!p) return false;
    if (!p.moveu && Math.hypot(e.clientX - p.px, e.clientY - p.py) < 6) return true;
    p.moveu = true;
    por({ z: camRef.current.z, x: p.x + e.clientX - p.px, y: p.y + e.clientY - p.py });
    return true;
  }, [por]);
  /** `null` = não havia arrasto; senão, diz se a câmera andou. */
  const soltar = useCallback(() => { const p = pan.current; pan.current = null; return p ? { moveu: p.moveu } : null; }, []);

  return { cam, camRef, solta, setSolta, por, noQuadro, apertar, mover, soltar };
}
