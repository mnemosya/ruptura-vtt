"use client";

/**
 * Dados na mão: o botão de rolar responde a quanto tempo ficou apertado, e
 * enquanto isso os dados giram em volta de quem rola, para a mesa toda.
 * A força muda o arremesso, nunca o resultado.
 */

import { type ButtonHTMLAttributes, type ReactNode, useCallback, useEffect, useRef } from "react";
import { CARGA_MAX_MS } from "../dados3d/lancamento";
import { type Mao, avisarDaMao as avisar } from "../dados3d/maoDeDados";
import { acender } from "../dados3d/toque";

/** Um clique comum não chega a tirar os dados da mão. */
const DEMORA_MS = 140;
/** Soltar longe do botão desiste; perto, ainda joga. */
const FOLGA_PX = 60;

export function BotaoDeRolar({ mao, onRolar, disabled, children, ...resto }: {
  mao?: Mao; onRolar: (forca: number) => void; children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type">) {
  const el = useRef<HTMLButtonElement>(null);
  const gesto = useRef<{ desde: number; relogio: ReturnType<typeof setTimeout>; mostrou: boolean; largar: () => void } | null>(null);
  const dados = useRef({ mao, onRolar });
  dados.current = { mao, onRolar };

  const terminar = useCallback((jogar: boolean) => {
    const g = gesto.current;
    if (!g) return;
    gesto.current = null;
    clearTimeout(g.relogio);
    g.largar();
    const forca = Math.min(1, (performance.now() - g.desde) / CARGA_MAX_MS), { mao: m, onRolar: rolar } = dados.current;
    if (g.mostrou && m) avisar(jogar ? { t: "solta", tokenId: m.tokenId, forca } : { t: "desiste", tokenId: m.tokenId });
    if (jogar) rolar(forca);
  }, []);
  const comecar = useCallback(() => {
    if (gesto.current) return;
    const solto = (e: PointerEvent) => {
      const r = el.current?.getBoundingClientRect();
      terminar(!!r && e.clientX > r.left - FOLGA_PX && e.clientX < r.right + FOLGA_PX && e.clientY > r.top - FOLGA_PX && e.clientY < r.bottom + FOLGA_PX);
    };
    const cancelado = () => terminar(false);
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); terminar(false); } };
    window.addEventListener("pointerup", solto, true);
    window.addEventListener("pointercancel", cancelado, true);
    window.addEventListener("blur", cancelado);
    window.addEventListener("keydown", tecla, true);
    const botao = el.current, apagar = botao && dados.current.mao ? acender(botao) : null;
    const g = {
      desde: performance.now(), mostrou: false,
      relogio: setTimeout(() => { const m = dados.current.mao; if (m) { g.mostrou = true; avisar({ t: "segura", mao: m, ha: performance.now() - g.desde }); } }, DEMORA_MS),
      largar: () => {
        apagar?.();
        window.removeEventListener("pointerup", solto, true); window.removeEventListener("pointercancel", cancelado, true);
        window.removeEventListener("blur", cancelado); window.removeEventListener("keydown", tecla, true);
      },
    };
    gesto.current = g;
  }, [terminar]);
  useEffect(() => () => terminar(false), [terminar]);

  return (
    <button {...resto} ref={el} type="button" data-mao={mao ? "" : undefined} disabled={disabled} style={{ touchAction: "none", ...resto.style }}
      onPointerDown={(e) => { if (e.button === 0 && !disabled) comecar(); }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); comecar(); } }}
      onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); terminar(true); } }}
      onContextMenu={(e) => e.preventDefault()}>
      {children}
    </button>
  );
}
