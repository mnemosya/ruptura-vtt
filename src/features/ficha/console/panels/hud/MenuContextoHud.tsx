"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type MouseEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus } from "lucide-react";
import { useCamada } from "@/hooks/camadas";
import { CabecalhoDoItem, Caixa, Linha } from "@/features/vtt/combate/Cartao";
import { oxanium } from "@/styles/oxanium";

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

type AcaoMenuHud = { rotulo: string; icone: ReactNode; perigo?: boolean; agir: () => void };

/** Uma linha de menu da ficha: a `Linha` dos cartões da mesa, com custo à direita só quando há. */
export function LinhaMenuHud({ perigo, ...linha }: Omit<Parameters<typeof Linha>[0], "tipo" | "role"> & { perigo?: boolean }) {
  return <Linha role="menuitem" fim={linha.pa === undefined && linha.mana === undefined ? null : undefined} tipo={perigo ? "pg" : ""} {...linha} />;
}

/** Ação sem volta: o primeiro clique pede o segundo. */
export function LinhaConfirmarHud({ nome, confirmar, icone, onConfirmar }: { nome: string; confirmar: string; icone: ReactNode; onConfirmar: () => void }) {
  const [confirmando, setConfirmando] = useState(false);
  return <LinhaMenuHud perigo icone={icone} nome={confirmando ? confirmar : nome} onClick={() => { if (confirmando) onConfirmar(); else setConfirmando(true); }} />;
}

/** As opções à vista, com a escolhida marcada: as mesmas do cartão de conjurar da mesa. */
export function EscolhaMenuHud({ nome, itens }: { nome: string; itens: { id: string; nome: string; mana?: number; dica?: string; on: boolean; escolher: () => void }[] }) {
  return (
    <div className="mgc"><span className="mh sgh">{nome}</span>
      <div className={itens.length > 5 ? "seg ln" : "seg"} role="group" aria-label={nome}>
        {itens.map((i) => <button key={i.id} type="button" className={i.mana === undefined ? "u" : "u cmn"} title={i.dica} aria-pressed={i.on} onClick={i.escolher}>{i.nome}{i.mana !== undefined && <small>{i.mana} Mana</small>}</button>)}
      </div>
    </div>
  );
}

/** Quantidade do menu: – e +, ou digitar por cima. Abre já selecionada; Enter faz `onEnter`. */
export function QuantidadeMenuHud({ valor, max = 999, onMudar, onEnter }: { valor: number; max?: number; onMudar: (n: number) => void; onEnter: () => void }) {
  const [vazio, setVazio] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  // Depois do menu, que toma o foco ao abrir.
  useEffect(() => { campo.current?.select(); }, []);
  const mudar = (n: number) => { setVazio(false); onMudar(Math.max(1, Math.min(max, n))); };
  return (
    <div className="ajm hx-menu-qtd"><span>Quantidade</span>
      <span className="stp">
        <button type="button" className="u" aria-label="Diminuir quantidade" disabled={valor <= 1} onClick={() => mudar(valor - 1)}><Minus size={13} strokeWidth={2.2} /></button>
        <input ref={campo} inputMode="numeric" autoComplete="off" maxLength={3} aria-label="Quantidade" value={vazio ? "" : valor}
          onChange={(e) => { const t = e.target.value.replace(/\D/g, ""); if (Number(t)) mudar(Number(t)); else setVazio(true); }}
          onBlur={() => setVazio(false)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!vazio) onEnter(); } }} />
        <button type="button" className="u" aria-label="Aumentar quantidade" disabled={valor >= max} onClick={() => mudar(valor + 1)}><Plus size={13} strokeWidth={2.2} /></button>
      </span>
    </div>
  );
}

/** O menu do botão direito na ficha e no bando: a caixa, o cabeçalho e as linhas dos cartões da mesa. */
export function MenuHud({ ancora, titulo, sub, dano, icone, onFechar, onEsc, children }: {
  ancora: { x: number; y: number; /** Recebe o foco de volta com Esc. */ alvo?: HTMLElement | SVGElement };
  titulo: string; sub?: string; dano?: { valor: string; tipo?: string | null } | null; icone: ReactNode; onFechar: () => void;
  /** Esc faz isto em vez de fechar (ex.: larga o campo aberto). */ onEsc?: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { alvo, x, y } = ancora;
  const esc = onEsc ?? (() => {
    onFechar();
    if (alvo?.isConnected) alvo.focus({ preventScroll: true });
  });

  useCamada({ aberta: true, fechar: esc });
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const caber = () => {
      menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - menu.offsetWidth - 8))}px`;
      menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8))}px`;
    };
    caber();
    // Um campo aberto numa linha deixa o menu mais alto.
    const medida = new ResizeObserver(caber);
    medida.observe(menu);
    menu.focus({ preventScroll: true });
    return () => medida.disconnect();
  }, [x, y]);

  useEffect(() => {
    const fora = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onFechar();
    };
    window.addEventListener("pointerdown", fora);
    return () => window.removeEventListener("pointerdown", fora);
  }, [onFechar]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={ref} className={`cbt hx-menu ${oxanium.variable}`} role="menu" tabIndex={-1}
      aria-label={`Ações de ${titulo}`}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        // O menu é um portal: sem isto, o Esc também chega à tela que o abriu.
        if (event.key === "Escape") { event.stopPropagation(); esc(); return; }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const botoes = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        if (!botoes.length) return;
        const atual = botoes.findIndex((botao) => botao === document.activeElement);
        const proximo = event.key === "Home" ? 0
          : event.key === "End" ? botoes.length - 1
            : event.key === "ArrowDown" ? (atual + 1) % botoes.length
              : atual <= 0 ? botoes.length - 1 : atual - 1;
        botoes[proximo]?.focus({ preventScroll: true });
      }}>
      <Caixa className="mnu solto">
        <CabecalhoDoItem icone={icone} nome={titulo} sub={sub} dano={dano} />
        {children}
      </Caixa>
    </div>,
    document.body,
  );
}

/** O mesmo menu, a partir de uma lista de ações. A principal vem primeiro. */
export function MenuContextoHud({ ancora, titulo, icone, detalhes, dano, itens, onFechar }: {
  ancora: AncoraMenuHud;
  titulo: string;
  icone: ReactNode;
  detalhes: string;
  dano?: { valor: string; tipo?: string | null } | null;
  itens: AcaoMenuHud[];
  onFechar: () => void;
}) {
  return (
    <MenuHud ancora={ancora} titulo={titulo} sub={detalhes} dano={dano} icone={icone} onFechar={onFechar}>
      <div className="ls">
        {itens.map(({ rotulo, icone, perigo, agir }) => (
          <LinhaMenuHud key={rotulo} icone={icone} nome={rotulo} perigo={perigo} onClick={() => {
            onFechar();
            if (ancora.alvo.isConnected) ancora.alvo.focus({ preventScroll: true });
            agir();
          }} />
        ))}
      </div>
    </MenuHud>
  );
}
