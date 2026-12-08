"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode, type MouseEvent, type KeyboardEvent } from "react";
import { ArrowRight } from "lucide-react";
import { createPortal } from "react-dom";
import { useCamada } from "../../../../_design/camadas";
import { oxanium } from "../../../../_design/oxanium";

export type AncoraMenuHud = { x: number; y: number; alvo: HTMLElement | SVGElement };

export function gatilhoMenuHud<T extends HTMLElement | SVGElement>(abrir: (ancora: AncoraMenuHud) => void) {
  return {
    onContextMenu(event: MouseEvent<T>) {
      event.preventDefault();
      event.stopPropagation();
      abrir({ x: event.clientX, y: event.clientY, alvo: event.currentTarget });
    },
    onKeyDown(event: KeyboardEvent<T>) {
      if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = event.currentTarget.getBoundingClientRect();
      abrir({ x: rect.left, y: rect.bottom + 4, alvo: event.currentTarget });
    },
  };
}

export function CabecalhoMenuItemHud({ titulo, icone, detalhes }: {
  titulo: string; icone: ReactNode; detalhes: ReactNode;
}) {
  return (
    <div className="hx-menu-cab">
      <span className="hx-menu-icone" aria-hidden="true">{icone}</span>
      <span className="hx-menu-id">
        <span className="hx-menu-nome" title={titulo}>{titulo}</span>
        <span className="hx-menu-meta">{detalhes}</span>
      </span>
    </div>
  );
}

export function AcaoPrincipalMenuItemHud({ rotulo, agir }: { rotulo: string; agir: () => void }) {
  return (
    <button type="button" role="menuitem" className="hx-menu-acao" onClick={agir}>
      {rotulo}<ArrowRight aria-hidden="true" />
    </button>
  );
}

type AcaoMenuHud = { rotulo: string; icone: ReactNode; perigo?: boolean; agir: () => void };

export function MenuContextoHud({ ancora, titulo, cor, icone, detalhes, principal, itens = [], onFechar }: {
  ancora: AncoraMenuHud;
  titulo: string;
  cor: string;
  icone: ReactNode;
  detalhes: ReactNode;
  principal: { rotulo: string; agir: () => void };
  itens?: AcaoMenuHud[];
  onFechar: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { alvo, x, y } = ancora;
  const fecharComFoco = () => {
    onFechar();
    if (alvo.isConnected) alvo.focus({ preventScroll: true });
  };

  useCamada({ aberta: true, fechar: fecharComFoco });
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8))}px`;
    menu.focus({ preventScroll: true });
  }, [x, y]);

  useEffect(() => {
    const fora = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onFechar();
    };
    window.addEventListener("pointerdown", fora);
    return () => window.removeEventListener("pointerdown", fora);
  }, [onFechar]);

  const executar = (agir: () => void) => () => { fecharComFoco(); agir(); };
  const renderItem = ({ rotulo, icone, perigo, agir }: AcaoMenuHud) => (
    <button key={rotulo} type="button" role="menuitem" className="hx-menu-item" data-perigo={perigo || undefined}
      onClick={executar(agir)}>{icone}{rotulo}</button>
  );
  const secundarias = itens.filter(item => !item.perigo);
  const perigosas = itens.filter(item => item.perigo);

  return createPortal(
    <div ref={ref} className={`hx-menu hx-menu-contexto ${oxanium.variable}`} role="menu" tabIndex={-1}
      aria-label={`Ações de ${titulo}`} style={{ "--k": cor } as React.CSSProperties}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const botoes = Array.from(event.currentTarget.querySelectorAll("button"));
        if (!botoes.length) return;
        const atual = botoes.findIndex((botao) => botao === document.activeElement);
        const proximo = event.key === "Home" ? 0
          : event.key === "End" ? botoes.length - 1
            : event.key === "ArrowDown" ? (atual + 1) % botoes.length
              : atual <= 0 ? botoes.length - 1 : atual - 1;
        botoes[proximo]?.focus({ preventScroll: true });
      }}>
      <CabecalhoMenuItemHud titulo={titulo} icone={icone} detalhes={detalhes} />
      <AcaoPrincipalMenuItemHud rotulo={principal.rotulo} agir={executar(principal.agir)} />
      {secundarias.length > 0 && <div className="hx-menu-secao">{secundarias.map(renderItem)}</div>}
      {perigosas.length > 0 && <div className="hx-menu-secao">{perigosas.map(renderItem)}</div>}
    </div>,
    document.body,
  );
}
