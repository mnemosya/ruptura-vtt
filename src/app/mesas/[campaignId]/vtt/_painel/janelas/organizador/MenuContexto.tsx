"use client";

/**
 * Menu do botão direito do Organizador: as mesmas ações do ⋯ (e do
 * Entregar, nos handouts) na posição do mouse. Fica dentro da janela,
 * fecha com clique fora, Esc, rolagem ou ao escolher.
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type ItemContexto =
  | { tipo?: "item"; rotulo: string; icone?: ReactNode; perigo?: boolean; desligado?: boolean; testid?: string; acao: () => void }
  | { tipo: "sep" }
  | { tipo: "titulo"; rotulo: string };

export interface MenuContextoEstado { x: number; y: number; titulo?: string; itens: ItemContexto[] }

export function MenuContexto({ estado, onFechar }: { estado: MenuContextoEstado; onFechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: estado.x, top: estado.y });

  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    // `position: fixed` dentro da janela mede a partir dela (o fundo tem
    // backdrop-filter): desconta a diferença entre o pedido e o real.
    el.style.left = "0px"; el.style.top = "0px";
    const r = el.getBoundingClientRect();
    const dx = r.left, dy = r.top;
    const lim = el.closest(".og")?.getBoundingClientRect() ?? { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const x = Math.max(lim.left + 6, Math.min(estado.x + 2, lim.right - r.width - 6));
    const y = Math.max(lim.top + 6, estado.y + 2 + r.height > lim.bottom - 6 ? estado.y - r.height - 2 : estado.y + 2);
    setPos({ left: x - dx, top: y - dy });
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [estado]);

  useEffect(() => {
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) onFechar(); };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onFechar(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const bs = [...(caixa.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
      const i = bs.indexOf(document.activeElement as HTMLButtonElement);
      bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]?.focus();
    };
    const rolar = (e: Event) => { if (!caixa.current?.contains(e.target as Node)) onFechar(); };
    window.addEventListener("pointerdown", fora, true);
    window.addEventListener("keydown", tecla, true);
    window.addEventListener("scroll", rolar, true);
    window.addEventListener("blur", onFechar);
    return () => {
      window.removeEventListener("pointerdown", fora, true);
      window.removeEventListener("keydown", tecla, true);
      window.removeEventListener("scroll", rolar, true);
      window.removeEventListener("blur", onFechar);
    };
  }, [onFechar]);

  return (
    <div ref={caixa} className="og-ovl og-ctx" role="menu" aria-label={estado.titulo ?? "Ações"} data-testid="organizador-ctx"
      style={{ position: "fixed", left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}>
      {estado.titulo && <div className="og-tag og-ctx-cab">{estado.titulo}</div>}
      {estado.itens.map((it, i) => {
        if (it.tipo === "sep") return <div key={i} className="og-mi-sep" />;
        if (it.tipo === "titulo") return <div key={i} className="og-tag og-ctx-sub">{it.rotulo}</div>;
        return (
          <button key={i} type="button" role="menuitem" className="og-mi" data-perigo={it.perigo || undefined} disabled={it.desligado}
            data-testid={it.testid} onClick={() => { onFechar(); it.acao(); }}>
            {it.icone}<span className="og-mi-t">{it.rotulo}</span>
          </button>
        );
      })}
    </div>
  );
}
