"use client";

/**
 * Imagem EXPANDIDA — prancheta "A · Imagem expandida": cabeçalho com
 * selo, nome e posição, a imagem inteira no meio com setas, e no pé a
 * fita de miniaturas e as mesmas ações do rodapé da aba.
 *
 * Esc fecha; ← → andam pela fita.
 */

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";
import "./imagens.css";

export interface ItemVisualizador {
  chave: string;
  nome: string;
  det: string;
  src: string | null;
  selo: string;
  cor: string;
}

interface Acao { rotulo: string; fazer: () => void }

export function VisualizadorImagem({
  itens, chave, onTrocar, onFechar, acoes, naFicha,
}: {
  /** Aberta da ficha: fica por cima da janela dela. */
  naFicha?: boolean;
  itens: ItemVisualizador[];
  chave: string;
  onTrocar: (chave: string) => void;
  onFechar: () => void;
  acoes: { primaria: Acao; secundaria: Acao | null; lixo: Acao } | null;
}) {
  const i = Math.max(0, itens.findIndex((x) => x.chave === chave));
  const atual = itens[i];
  const n = itens.length;
  const ref = useRef<HTMLDivElement | null>(null);
  const fitaRef = useRef<HTMLDivElement | null>(null);

  const ir = (d: number) => { if (n > 1) onTrocar(itens[(i + d + n) % n].chave); };

  useEffect(() => { ref.current?.focus(); }, []);
  useEffect(() => {
    fitaRef.current?.querySelector<HTMLElement>(".im-fi.is-on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [chave]);

  if (!atual || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={ref}
      className={naFicha ? "im-exp im-exp--ficha" : "im-exp"}
      role="dialog"
      aria-modal="true"
      aria-label={`${atual.nome} expandida`}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.stopPropagation(); onFechar(); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); ir(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); ir(1); }
      }}
    >
      <header className="im-exp-topo">
        <span className="im-exp-selo" style={{ color: atual.cor }}>{atual.selo}</span>
        <span className="im-exp-nome">{atual.nome}</span>
        <span className="im-exp-det">{atual.det}</span>
        <span className="im-exp-pos">{n > 1 ? `${i + 1} / ${n}` : null}</span>
        <span className="im-exp-kbd">ESC</span>
        <button type="button" className="im-exp-gh im-exp-fechar" aria-label="Fechar" onClick={onFechar}>
          <X size={16} strokeWidth={2.2} aria-hidden />
        </button>
      </header>

      <div className="im-exp-palco" onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
        {atual.src ? <img src={atual.src} alt={atual.nome} /> : null}
        {n > 1 && (
          <>
            <button type="button" className="im-exp-gh im-exp-seta is-esq" aria-label="Anterior" onClick={() => ir(-1)}>
              <ChevronLeft size={18} strokeWidth={2} aria-hidden />
            </button>
            <button type="button" className="im-exp-gh im-exp-seta is-dir" aria-label="Próxima" onClick={() => ir(1)}>
              <ChevronRight size={18} strokeWidth={2} aria-hidden />
            </button>
          </>
        )}
      </div>

      {(n > 1 || acoes) && <footer className="im-exp-pe">
        <div className="im-exp-fita" ref={fitaRef}>
          {itens.map((x) => {
            const on = x.chave === atual.chave;
            return (
              <button key={x.chave} type="button" className={`im-fi${on ? " is-on" : ""}`} aria-pressed={on} aria-label={x.nome} onClick={() => onTrocar(x.chave)}>
                {x.src ? <img src={x.src} alt="" /> : null}
              </button>
            );
          })}
        </div>
        {acoes && (
          <div className="im-exp-acoes">
            <button type="button" className="botao botao--solid" onClick={acoes.primaria.fazer}>{acoes.primaria.rotulo}</button>
            {acoes.secundaria && <button type="button" className="botao botao--neutro" onClick={acoes.secundaria.fazer}>{acoes.secundaria.rotulo}</button>}
            <button type="button" className="botao botao--vermelho botao--outline botao--icone" aria-label={acoes.lixo.rotulo} title={acoes.lixo.rotulo} onClick={acoes.lixo.fazer}>
              <Trash2 size={15} strokeWidth={2} aria-hidden />
            </button>
          </div>
        )}
      </footer>}
    </div>,
    document.body,
  );
}
