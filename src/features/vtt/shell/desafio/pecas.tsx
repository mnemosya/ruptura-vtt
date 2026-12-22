"use client";

/**
 * Peças do Desafio de Acesso, iguais nas janelas do jogador e do
 * narrador. Marcação e classes copiadas das pranchetas; o CSS está em
 * `tema/desafio-acesso.css`.
 */

import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent,
} from "react";
import { ArrowDown, ArrowUp, Check, Minus, Plus, X, type LucideIcon } from "lucide-react";
import type { DirectionalFeedbackV12 } from "@/lib/rulesetV12/accessChallenge";
import { type DesafioAcesso, type LeituraFeita, nomeDaLeitura, nomeDoCodigo } from "../../dominio/desafioAcesso";
import { limitarPosicaoJanela } from "../../ferramentas/janelasPreferencias";
import { areaUtilDoMapa } from "../AcoesAreaFlutuantes";

/** Todo botão das janelas: `rv-mt-da` é o que o chassi da mesa deixa sem chanfro. */
export function Botao({ className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={`rv-mt-da u ${className}`} />;
}

export function Hexagono() {
  return <svg className="dhxs" viewBox="0 0 48 48" aria-hidden="true"><polygon points="24,2 43,13 43,35 24,46 5,35 5,13" /></svg>;
}

export function IconeHex({ icone: Icone, tamanho = 18, traco = 1.8, className = "" }: { icone: LucideIcon; tamanho?: number; traco?: number; className?: string }) {
  return <span className={`dhx ${className}`}><Hexagono /><Icone size={tamanho} strokeWidth={traco} aria-hidden /></span>;
}

export function Passo({ valor, menos, mais, rotulo, min, max }: { valor: number; menos: () => void; mais: () => void; rotulo: string; min?: boolean; max?: boolean }) {
  return (
    <span className="st">
      <Botao onClick={menos} disabled={min} aria-label={`Menos ${rotulo}`}><Minus size={15} strokeWidth={2.2} aria-hidden /></Botao>
      <span>{valor}</span>
      <Botao onClick={mais} disabled={max} aria-label={`Mais ${rotulo}`}><Plus size={15} strokeWidth={2.2} aria-hidden /></Botao>
    </span>
  );
}

/** Código · Leitura · barras de Tolerância. */
export function Meta({ desafio: d, travada }: { desafio: DesafioAcesso; travada: boolean }) {
  return (
    <div className="meta">
      <b>{nomeDoCodigo(d.dados)}</b><span className="sep" /><span>{nomeDaLeitura(d.leitura)}</span>
      <span className={`tolr ${travada && d.tolerancia === 0 ? "z" : ""}`} role="img" aria-label={`Tolerância ${d.tolerancia} de ${d.toleranciaMax}`}>
        <em>Tolerância</em>
        {Array.from({ length: d.toleranciaMax }, (_, i) => (
          <i key={i} className={i < d.tolerancia ? "c" : ""} style={d.toleranciaMax > 4 ? { width: 14 } : undefined} />
        ))}
      </span>
    </div>
  );
}

const SINAL: Record<DirectionalFeedbackV12, { classe: string; icone: LucideIcon; rotulo: string }> = {
  aumentar: { classe: "up", icone: ArrowUp, rotulo: "aumentar" },
  diminuir: { classe: "dn", icone: ArrowDown, rotulo: "diminuir" },
  correto: { classe: "ok", icone: Check, rotulo: "correto" },
};

/** As leituras, da mais nova para a mais antiga. `igual`: valor que está escolhido agora no Caminho. */
export function Leituras({ desafio: d, rotulo, altura, sobre, novas, igual, verPosicao }: {
  desafio: DesafioAcesso; rotulo: string; altura: number;
  sobre: (l: LeituraFeita | null) => void;
  /** Quantas leituras já havia ao abrir: só as que chegam depois entram animadas. */
  novas: number;
  igual?: (posicao: number, valor: number) => boolean;
  /** O narrador vê quais posições estão corretas também na Confirmação. */
  verPosicao?: boolean;
}) {
  const conf = d.leitura === "confirmacao";
  return (
    <div className="hist" tabIndex={0} role="group" aria-label={rotulo} style={{ maxHeight: altura }}>
      {d.leituras.map((l, k) => ({ l, k })).reverse().map(({ l, k }) => (
        <div key={k} className={`lh ${k === d.leituras.length - 1 && k >= novas ? "n1" : ""}`} onMouseEnter={() => sobre(l)} onMouseLeave={() => sobre(null)}>
          <span className="pt"><span className="tk p" title={l.op.nome}>{l.op.sigla}</span></span>
          {l.v.map((v, i) => {
            const s = l.d?.[i] ? SINAL[l.d[i]] : null;
            const mostra = s && (!conf || (verPosicao && l.d?.[i] === "correto"));
            const Icone = !conf && s ? s.icone : null;
            return (
              <span key={i} className={`dg ${mostra ? s.classe : igual?.(i, v) ? "ig" : ""}`}>
                {v}{Icone && <Icone size={15} strokeWidth={Icone === Check ? 2.8 : 2.6} aria-label={s?.rotulo} />}
              </span>
            );
          })}
          <span className={`rs ${l.n ? "" : "z"}`}>{conf && <>corretas:<b>{l.n}</b></>}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * A janela: solta no palco, à direita, e do lado oposto quando a porta
 * está embaixo dela. Arrasta pelo cabeçalho; fechou, volta ao lugar.
 */
export function JanelaDesafio({ titulo, largura, classe, estilo, porta, onFechar, children, testId }: {
  titulo: string; largura: number; classe: string; estilo?: CSSProperties;
  /** Meio da porta na tela. */
  porta: { x: number; y: number } | null;
  onFechar: () => void; children: ReactNode; testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const portaRef = useRef(porta);
  const manualRef = useRef(false);
  const arrasto = useRef<{ dx: number; dy: number } | null>(null);
  const assentar = useCallback(() => {
    const el = ref.current, pai = el?.offsetParent;
    if (!el || !pai || arrasto.current) return;
    const caixa = pai.getBoundingClientRect(), area = areaUtilDoMapa(), p = portaRef.current;
    const direita = area.direita - 18 - largura;
    // 46 px: a porta e o anel de Tolerância em volta dela.
    const esquerda = !!p && p.x + 46 > direita && p.x < area.direita && p.y > area.topo;
    setPos((atual) => {
      const alvo = manualRef.current && atual ? atual : { x: (esquerda ? area.esquerda + 18 : direita) - caixa.left, y: area.topo + 16 - caixa.top };
      const l = limitarPosicaoJanela({ ...alvo, manual: false }, el);
      return atual && atual.x === l.x && atual.y === l.y ? atual : { x: l.x, y: l.y };
    });
  }, [largura]);
  useLayoutEffect(() => { assentar(); }, [assentar]);
  useEffect(() => {
    window.addEventListener("resize", assentar);
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(assentar);
    if (obs && ref.current) obs.observe(ref.current);
    return () => { window.removeEventListener("resize", assentar); obs?.disconnect(); };
  }, [assentar]);

  const apertar = (e: ReactPointerEvent) => {
    if (e.button !== 0 || !pos || (e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
  };
  const mover = (e: ReactPointerEvent) => {
    if (!arrasto.current) return;
    manualRef.current = true;
    const l = limitarPosicaoJanela({ x: e.clientX - arrasto.current.dx, y: e.clientY - arrasto.current.dy, manual: true }, ref.current);
    setPos({ x: l.x, y: l.y });
  };
  const soltar = () => { arrasto.current = null; };

  return (
    <div className="da"><div className={`jan ${classe}`} style={estilo}>
      <div ref={ref} className="da-janela" role="dialog" aria-label={titulo} data-testid={testId}
        style={{ width: largura, left: pos?.x ?? 0, top: pos?.y ?? 0, visibility: pos ? undefined : "hidden" }}>
        <div className="jb"><div className="ji">
          <div className="jcab" onPointerDown={apertar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
            <span className="jtit">{titulo}</span><span style={{ flex: 1 }} />
            <Botao className="jf-mini" aria-label="Fechar" onClick={onFechar}><X size={16} strokeWidth={2} aria-hidden /></Botao>
          </div>
          <div className="jcorpo">{children}</div>
        </div></div>
      </div>
    </div></div>
  );
}

/** Cartão pequeno preso à porta, com a ponta virada para ela. */
export function CartaoDaPorta({ porta, largura, borda, rotulo, children, testId }: {
  porta: { x: number; y: number }; largura: number; borda?: string; rotulo: string; children: ReactNode; testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [altura, setAltura] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setAltura(el.offsetHeight);
    medir();
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    obs?.observe(el);
    return () => obs?.disconnect();
  }, []);
  const area = typeof window === "undefined" ? { esquerda: 0, topo: 0, direita: 1440, base: 900 } : areaUtilDoMapa();
  const cabeDireita = porta.x + 46 + largura <= area.direita - 8;
  const lado = cabeDireita || porta.x - 46 - largura < area.esquerda + 8 ? "direita" : "esquerda";
  const left = lado === "direita" ? Math.min(porta.x + 46, area.direita - 8 - largura) : porta.x - 46 - largura;
  const top = Math.max(area.topo + 8, Math.min(porta.y - 60, area.base - 8 - altura));
  const seta = Math.max(10, Math.min(altura - 26, porta.y - top - 8));
  return (
    <div ref={ref} className="da da-cartao" role="dialog" aria-label={rotulo} data-testid={testId} data-lado={lado}
      style={{ left, top, width: largura, visibility: altura ? undefined : "hidden", ...(borda ? { ["--da-borda" as string]: borda } : {}) }}>
      {children}
      <span className="seta" style={{ top: seta }} /><span className="seta dentro" style={{ top: seta }} />
    </div>
  );
}
