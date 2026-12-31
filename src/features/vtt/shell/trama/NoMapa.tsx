"use client";

/** O que a Trama põe por cima do mapa: Pontos de Acesso, as coisas que um Nó opera e a faixa da tarefa em curso. */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { SquareTerminal, type LucideIcon } from "lucide-react";
import type { LigacaoMapa, PontoDoMapa } from "../../dominio/trama";
import { Botao, iconeDaLigacao, IconeHex } from "./pecas";

type NaTela = (p: PontoDoMapa) => { x: number; y: number } | null;
type ParaHex = (x: number, y: number) => PontoDoMapa | null;
const HEXA = "0,-17.5 15.2,-8.75 15.2,8.75 0,17.5 -15.2,8.75 -15.2,-8.75";

export function Pino({ em, icone: Icone, nome, className = "", hexa, ...p }: {
  em: { x: number; y: number }; icone: LucideIcon; nome: string; className?: string; hexa?: boolean;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className">) {
  return (
    <Botao className={`pin ${className}`} style={{ left: em.x, top: em.y }} aria-label={nome} onContextMenu={(e) => e.preventDefault()} {...p}>
      <svg className="b" viewBox="-22 -22 44 44" aria-hidden="true">{hexa ? <polygon points={HEXA} /> : <circle r="13" />}</svg>
      <Icone size={16} strokeWidth={1.9} aria-hidden /><span className="nm">{nome}</span>
    </Botao>
  );
}

export interface PontoNoMapa { id: string; trama: string; nome: string; ponto: PontoDoMapa }
/** O narrador arrasta para qualquer ponto; sem mover, é um clique. */
export function PontosDeAcesso({ pontos, naTela, paraHex, selecionado, onClicar, onMover }: {
  pontos: readonly PontoNoMapa[]; naTela: NaTela; paraHex?: ParaHex; selecionado?: string | null;
  onClicar: (p: PontoNoMapa) => void; onMover?: (p: PontoNoMapa, para: PontoDoMapa) => void;
}) {
  const [arrasto, setArrasto] = useState<{ chave: string; ponto: PontoDoMapa } | null>(null);
  const mao = useRef<{ x: number; y: number; moveu: boolean } | null>(null), engolir = useRef(false);
  const ch = (p: PontoNoMapa) => `${p.trama}:${p.id}`;
  return <>{pontos.map((p) => {
    const em = naTela(arrasto?.chave === ch(p) ? arrasto.ponto : p.ponto);
    if (!em) return null;
    return (
      <Pino key={ch(p)} hexa em={em} icone={SquareTerminal} nome={p.nome} data-junto-do-cartao={p.id} data-testid="trama-ponto" className={`${selecionado === p.id ? "sl" : ""}${arrasto?.chave === ch(p) ? " arr" : ""}`}
        onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => {
          e.stopPropagation(); engolir.current = false;
          if (!onMover || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId); mao.current = { x: e.clientX, y: e.clientY, moveu: false };
        }}
        onPointerMove={(e: ReactPointerEvent<HTMLButtonElement>) => {
          const m = mao.current;
          if (!m || (!m.moveu && Math.hypot(e.clientX - m.x, e.clientY - m.y) < 5)) return;
          m.moveu = true;
          const h = paraHex?.(e.clientX, e.clientY);
          if (h) setArrasto({ chave: ch(p), ponto: { q: h.q, r: h.r } });
        }}
        onPointerUp={() => {
          const m = mao.current; mao.current = null;
          if (!m?.moveu) return;
          engolir.current = true;
          if (arrasto) onMover?.(p, arrasto.ponto);
          setArrasto(null);
        }}
        onPointerCancel={() => { mao.current = null; setArrasto(null); }}
        onClick={() => { if (engolir.current) { engolir.current = false; return; } onClicar(p); }} />
    );
  })}</>;
}

/** Porta, luz, unidade ou câmera que um Nó pode operar. */
export interface CoisaDoMapa { chave: string; liga: LigacaoMapa; ponto: PontoDoMapa; nome: string; porta?: string; acesa?: boolean }
export function PinosDeLigacao({ coisas, ligada, ligando, naTela, onAlternar }: {
  coisas: readonly CoisaDoMapa[]; ligada: (c: CoisaDoMapa) => boolean; ligando: boolean; naTela: NaTela; onAlternar: (c: CoisaDoMapa) => void;
}) {
  return <>{coisas.map((c) => {
    const em = naTela(c.ponto), sim = ligada(c);
    if (!em || (!sim && !ligando)) return null;
    return <Pino key={c.chave} em={em} icone={iconeDaLigacao(c.liga, c)} nome={c.nome} className={sim ? "vv" : "lig"} aria-pressed={sim} data-coisa={c.chave}
      style={{ left: em.x, top: em.y, pointerEvents: ligando ? undefined : "none" }} onPointerDown={(e) => e.stopPropagation()} onClick={() => { if (ligando) onAlternar(c); }} />;
  })}</>;
}

export function FaixaDaTarefa({ icone, nome, dica, extra, rotulo, onFim }: { icone: LucideIcon; nome: string; dica: string; extra?: ReactNode; rotulo: string; onFim: () => void }) {
  return (
    <div className="tar" role="status" data-testid="trama-tarefa">
      <IconeHex icone={icone} /><span><b>{nome}</b><small>{dica}</small></span>
      {extra}<Botao className={rotulo === "Pronto" ? "botao botao--solid botao--m" : "botao botao--neutro botao--outline botao--m"} onClick={onFim}>{rotulo}</Botao>
    </div>
  );
}

/** O mesmo gesto de "Colocar no mapa": o pino segue o mouse, o clique escolhe, Esc ou o botão direito cancela. */
export function EscolherPonto({ icone: Icone, hexa, naTela, paraHex, onSobre, onEscolher, onCancelar }: {
  /** Sem ícone, só o gesto: quem chama desenha o que segue o ponteiro com `onSobre`. */
  icone?: LucideIcon; hexa?: boolean; naTela: NaTela; paraHex: ParaHex; onSobre?: (p: PontoDoMapa) => void; onEscolher: (p: PontoDoMapa) => void; onCancelar: () => void;
}) {
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const fim = useRef({ onEscolher, onCancelar, onSobre, paraHex });
  fim.current = { onEscolher, onCancelar, onSobre, paraHex };
  useEffect(() => {
    const dentro = (x: number, y: number) => !!document.elementFromPoint(x, y)?.closest(".rv-mapa-camada");
    const mover = (e: PointerEvent) => {
      const sim = dentro(e.clientX, e.clientY), h = sim && fim.current.onSobre ? fim.current.paraHex(e.clientX, e.clientY) : null;
      if (h) fim.current.onSobre?.({ q: h.q, r: h.r });
      setMouse(sim ? { x: e.clientX, y: e.clientY } : null);
    };
    const apertar = (e: PointerEvent) => {
      if (!dentro(e.clientX, e.clientY) || (e.button !== 0 && e.button !== 2)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.button === 2) { fim.current.onCancelar(); return; }
      const h = fim.current.paraHex(e.clientX, e.clientY);
      if (h) fim.current.onEscolher({ q: h.q, r: h.r });
    };
    const engole = (e: MouseEvent) => { if (dentro(e.clientX, e.clientY)) { e.preventDefault(); e.stopPropagation(); } };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); fim.current.onCancelar(); } };
    window.addEventListener("pointermove", mover, true); window.addEventListener("pointerdown", apertar, true);
    window.addEventListener("click", engole, true); window.addEventListener("contextmenu", engole, true); window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointermove", mover, true); window.removeEventListener("pointerdown", apertar, true);
      window.removeEventListener("contextmenu", engole, true); window.removeEventListener("keydown", esc, true);
      // O `click` deste mesmo clique ainda vem: sai depois dele.
      setTimeout(() => window.removeEventListener("click", engole, true), 0);
    };
  }, []);
  const h = mouse ? paraHex(mouse.x, mouse.y) : null, em = h ? naTela(h) : null;
  return em && Icone ? (
    <span className="pin sl" aria-hidden="true" style={{ left: em.x, top: em.y, pointerEvents: "none" }}>
      <svg className="b" viewBox="-22 -22 44 44">{hexa ? <polygon points={HEXA} /> : <circle r="13" />}</svg><Icone size={16} strokeWidth={1.9} />
    </span>
  ) : null;
}
