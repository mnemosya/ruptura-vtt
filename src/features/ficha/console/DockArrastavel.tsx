"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

const origem = { x: 0, y: 0 };
const raioEncaixe = 32;
type Ponto = typeof origem;

export function DockArrastavel({ children }: { children: ReactNode }) {
  const [pos, mover] = useState(origem);
  const [arrastando, setArrastando] = useState(false);
  const gesto = useRef<{ id: number; inicio: Ponto; anterior: Ponto; base: DOMRect; moveu: boolean } | null>(null);

  function cancelar() {
    if (gesto.current) mover(gesto.current.anterior);
    gesto.current = null;
    setArrastando(false);
  }

  useEffect(() => {
    function ajustar() {
      gesto.current = null;
      setArrastando(false);
      mover(origem);
    }
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, []);

  function iniciar(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest("button,input,a,select,textarea")) return;
    gesto.current = { id: e.pointerId, inicio: { x: e.clientX, y: e.clientY }, anterior: pos, base: e.currentTarget.getBoundingClientRect(), moveu: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
  }

  function atualizar(e: PointerEvent<HTMLDivElement>, soltou = false) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.inicio.x;
    const dy = e.clientY - g.inicio.y;
    if (g.moveu || Math.hypot(dx, dy) >= 5) {
      g.moveu = true;
      const x = g.anterior.x + Math.max(-g.base.left, Math.min(innerWidth - g.base.right, dx));
      const y = g.anterior.y + Math.max(-g.base.top, Math.min(innerHeight - g.base.bottom, dy));
      mover(soltou && Math.hypot(x, y) <= raioEncaixe ? origem : { x, y });
      setArrastando(!soltou);
    }
    if (soltou) gesto.current = null;
  }

  return (
    <div className="rc-dock" data-testid="console-dock" role="group" tabIndex={0}
      aria-label="Cartão do personagem. Use as setas para mover e Home para voltar ao lugar inicial."
      data-arrastando={arrastando || undefined}
      data-encaixe={arrastando && Math.hypot(pos.x, pos.y) <= raioEncaixe || undefined}
      style={{ translate: `${pos.x}px ${pos.y}px` }}
      onPointerDown={iniciar} onPointerMove={(e) => atualizar(e)} onPointerUp={(e) => atualizar(e, true)}
      onLostPointerCapture={(e) => { if (gesto.current?.id === e.pointerId) cancelar(); }}
      onDragStart={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Escape") { cancelar(); return; }
        if (e.key === "Home") { e.preventDefault(); mover(origem); return; }
        const passos: Record<string, Ponto> = { ArrowLeft: { x: -16, y: 0 }, ArrowRight: { x: 16, y: 0 }, ArrowUp: { x: 0, y: -16 }, ArrowDown: { x: 0, y: 16 } };
        const passo = passos[e.key];
        if (!passo) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        mover({ x: pos.x + Math.max(-r.left, Math.min(innerWidth - r.right, passo.x)), y: pos.y + Math.max(-r.top, Math.min(innerHeight - r.bottom, passo.y)) });
      }}>
      {children}
    </div>
  );
}
