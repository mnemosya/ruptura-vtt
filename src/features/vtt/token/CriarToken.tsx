"use client";

/** A ferramenta Token: a lista dos que estão na cena, a dica ao lado do que vai ser posto e o nome escrito no mapa. */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { TAMANHOS } from "@/lib/vtt/hex";
import { estiloVar, fundo } from "../combate/pecas";
import { porNome } from "../dominio/serieDeTokens";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { COR_DO_TOKEN } from "./CartaoDoToken";
import "./token.css";

const LADO = { pj: "PJ", pn: "PN", neutro: "Neutro" } as const;

export function ListaDeTokens({ botao, tokens, onNovo, onEditar, onFechar }: {
  /** Seletor do botão que abre a lista: ela nasce em cima dele. */ botao: string;
  tokens: readonly TokenApresentacao[]; onNovo: () => void; onEditar: (id: string) => void; onFechar: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState<{ left: number; bottom: number; alto: number } | null>(null);
  useLayoutEffect(() => {
    const medir = () => {
      const palco = el.current?.offsetParent?.getBoundingClientRect(), b = document.querySelector(botao)?.getBoundingClientRect();
      if (!palco || !b) return;
      const largura = el.current!.offsetWidth, base = b.height ? b.top : palco.bottom - 90;
      setLugar({ left: Math.max(12, Math.min(b.left - palco.left, palco.width - largura - 12)), bottom: palco.bottom - base + 10, alto: base - palco.top - 30 });
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [botao]);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    el.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const fora = (e: PointerEvent) => { const alvo = e.target as Element; if (!el.current?.contains(alvo) && !alvo.closest?.(botao)) fechar.current(); };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar.current(); return; }
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !el.current) return;
      e.preventDefault(); e.stopPropagation();
      const itens = [...el.current.querySelectorAll<HTMLElement>("button")], i = itens.indexOf(document.activeElement as HTMLElement);
      itens[(i + (e.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length]?.focus();
    };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", tecla, true);
    return () => { document.removeEventListener("pointerdown", fora, true); document.removeEventListener("keydown", tecla, true); };
  }, [botao]);

  return (
    <div ref={el} className="men tk-men" role="dialog" aria-label="Tokens da cena" data-testid="lista-de-tokens"
      style={lugar ? { left: lugar.left, bottom: lugar.bottom, ...estiloVar({ "--tk-alto": `${lugar.alto}px` }) } : { visibility: "hidden" }}>
      <div>
        <button type="button" className="u lg um" onClick={onNovo}><Plus size={18} strokeWidth={1.7} aria-hidden="true" /><span><b>Novo</b><small>Sem ficha · o nome se escreve no mapa</small></span></button>
        {tokens.length > 0 && <span className="tkr">Nesta cena</span>}
        {porNome(tokens).map((t) => (
          <button key={t.id} type="button" className="u lg um" onClick={() => onEditar(t.id)}>
            <span className="tkd" style={{ ...estiloVar({ "--k": COR_DO_TOKEN[t.lado] }), ...(t.retrato ? fundo(t.retrato) : {}) }}>{!t.retrato && t.sigla.slice(0, 2)}</span>
            <span><b>{t.nome}</b><small>{[LADO[t.lado], TAMANHOS[t.tamanho].rotulo, t.pvMax && `PV ${t.pvMax}`].filter(Boolean).join(" · ")}</small></span>
            <span className="tkq"><Pencil size={15} strokeWidth={1.8} aria-hidden="true" /></span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Posições relativas à janela, viradas para dentro do palco. */
function useNoPalco() {
  const el = useRef<HTMLDivElement>(null);
  const [canto, setCanto] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => { const p = el.current?.offsetParent?.getBoundingClientRect(); if (p) setCanto({ x: p.left, y: p.top }); }, []);
  return { el, noPalco: (p: { x: number; y: number }) => (canto ? { left: p.x - canto.x, top: p.y - canto.y } : { visibility: "hidden" as const }) };
}

export function DicaDoLugar({ em, raio, nome, fim }: { em: { x: number; y: number }; raio: number; nome: string; fim: string }) {
  const { el, noPalco } = useNoPalco();
  return <div ref={el} className="dica tk-dica" role="status" style={noPalco({ x: em.x + raio + 16, y: em.y })}>{nome}<span>{fim}</span></div>;
}

export function NomeNoMapa({ em, raio, onConfirmar, onCancelar }: { em: { x: number; y: number }; raio: number; onConfirmar: (nome: string) => void; onCancelar: () => void }) {
  const { el, noPalco } = useNoPalco();
  const [nome, setNome] = useState("");
  const campo = useRef<HTMLInputElement>(null), agora = useRef({ nome, onConfirmar, onCancelar });
  agora.current = { nome, onConfirmar, onCancelar };
  const feito = useRef(false);
  const terminar = () => {
    if (feito.current) return;
    feito.current = true;
    const x = agora.current;
    if (x.nome.trim()) x.onConfirmar(x.nome.trim()); else x.onCancelar();
  };
  useEffect(() => {
    const id = requestAnimationFrame(() => campo.current?.focus({ preventScroll: true }));
    // Clicar fora vale como Enter; o clique não põe outro token por cima.
    const fora = (e: PointerEvent) => { if (!el.current?.contains(e.target as Node)) terminar(); };
    document.addEventListener("pointerdown", fora, true);
    return () => { cancelAnimationFrame(id); document.removeEventListener("pointerdown", fora, true); };
  }, []);
  return (
    <>
      <div ref={el} className="tkm" style={noPalco({ x: em.x, y: em.y + raio + 8 })}>
        <input ref={campo} type="text" aria-label="Nome do token" placeholder="Nome" maxLength={80} autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") terminar(); if (e.key === "Escape") { feito.current = true; onCancelar(); } }} />
      </div>
      {nome.trim() && <DicaDoLugar em={{ x: em.x + 34, y: em.y + raio + 20 }} raio={raio} nome="Enter" fim="põe no mapa" />}
    </>
  );
}
