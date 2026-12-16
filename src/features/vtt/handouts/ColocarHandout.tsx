"use client";

/**
 * "Colocar no mapa" (Organizador): a janela fecha e o pino segue o mouse,
 * em qualquer ponto (fora da grade). Clique escolhe o lugar; Esc ou botão direito cancela.
 * Só a área visível do mapa recebe (o painel lateral fica de fora).
 */

import { useEffect, useState } from "react";
import { MousePointerClick } from "lucide-react";
import type { Hex } from "@/lib/vtt/hex";
import { hexParaPixel } from "@/lib/vtt/hex";
import { TAM } from "../mapa/MapaHex";
import "./handouts-mesa.css";

type Tela = (mundo: { x: number; y: number }) => { x: number; y: number } | null;

export function ColocarHandout({ titulo, paraHex, mundoParaTela, onColocar, onCancelar }: {
  titulo: string;
  paraHex: (x: number, y: number) => Hex | null;
  mundoParaTela: Tela;
  onColocar: (hex: Hex) => void;
  onCancelar: () => void;
}) {
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);

  /* Sem camada por cima do mapa: a roda continua dando zoom e o arrasto
     com o botão do meio continua movendo a câmera. Só o clique esquerdo
     na área visível do mapa é tomado para escolher o ponto. */
  useEffect(() => {
    const dentro = (x: number, y: number) => {
      const camada = document.querySelector(".rv-mapa-camada")?.getBoundingClientRect();
      if (!camada) return false;
      const painel = document.querySelector(".rv-painel")?.getBoundingClientRect();
      const direita = painel && painel.width > 0 && painel.left > camada.left ? Math.min(camada.right, painel.left) : camada.right;
      if (x < camada.left || x > direita || y < camada.top || y > camada.bottom) return false;
      const el = document.elementFromPoint(x, y);
      return !!el?.closest(".rv-mapa-camada");
    };
    const mover = (e: PointerEvent) => setMouse(dentro(e.clientX, e.clientY) ? { x: e.clientX, y: e.clientY } : null);
    const apertar = (e: PointerEvent) => {
      if (!dentro(e.clientX, e.clientY)) return;
      if (e.button === 2) { e.preventDefault(); e.stopPropagation(); onCancelar(); return; }
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      const h = paraHex(e.clientX, e.clientY);
      if (h) onColocar(h);
    };
    const engolir = (e: MouseEvent) => { if (dentro(e.clientX, e.clientY)) { e.preventDefault(); e.stopPropagation(); } };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onCancelar(); } };
    document.documentElement.dataset.colocandoHandout = "";
    window.addEventListener("pointermove", mover, true);
    window.addEventListener("pointerdown", apertar, true);
    window.addEventListener("click", engolir, true);
    window.addEventListener("contextmenu", engolir, true);
    window.addEventListener("keydown", esc, true);
    return () => {
      delete document.documentElement.dataset.colocandoHandout;
      window.removeEventListener("pointermove", mover, true);
      window.removeEventListener("pointerdown", apertar, true);
      window.removeEventListener("click", engolir, true);
      window.removeEventListener("contextmenu", engolir, true);
      window.removeEventListener("keydown", esc, true);
    };
  }, [paraHex, onColocar, onCancelar]);

  // Recalculado a cada render: com zoom ou câmera mudando, o pino continua sob o mouse.
  const hex = mouse ? paraHex(mouse.x, mouse.y) : null;
  const tela = hex ? mundoParaTela(hexParaPixel(hex, TAM)) : null;

  return (
    <>
      <span hidden data-testid="handout-colocar" />
      {tela ? (
        <span className="hm pino fantasma" aria-hidden="true" style={{ left: tela.x, top: tela.y }}>
          <span className="k esc" />
        </span>
      ) : null}
      <div className="hm colocar-dica" role="status"
        style={mouse ? { left: mouse.x + 18, top: mouse.y + 18 } : { left: "40%", top: 84, transform: "translateX(-50%)" }}>
        <MousePointerClick size={14} strokeWidth={2} aria-hidden="true" />
        <span><b>{titulo}</b> Clique onde ele fica · Esc cancela</span>
      </div>
    </>
  );
}
