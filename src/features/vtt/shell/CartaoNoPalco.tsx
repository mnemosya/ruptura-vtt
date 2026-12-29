"use client";

/** O cartão da mesa (`Moldura`) aberto por quem não está na camada do combate: vai para o palco, por cima do mapa. */

import { type KeyboardEventHandler, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Moldura } from "../combate/CartaoDeAcao";

export function CartaoNoPalco({ testId, onKeyDown, ...moldura }: Parameters<typeof Moldura>[0] & { testId?: string; onKeyDown?: KeyboardEventHandler }) {
  const [palco, setPalco] = useState<Element | null>(null);
  useLayoutEffect(() => { setPalco(document.querySelector(".rv-palco")); }, []);
  return palco && createPortal(
    <div className="cbt cbt-frente" data-testid={testId} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()} onKeyDown={onKeyDown}>
      <Moldura {...moldura} />
    </div>, palco);
}
