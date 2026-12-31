"use client";

/**
 * Janela das ações da aba Personagem (rolar, defesa, teste decisivo,
 * surto, condição, descanso, ranking, retorno). Porte da casca `rm-*`
 * da prancheta R3 sobre o `ModalFichaHud` do Console — a mesma janela de
 * Ações e Equipamentos: chanfro, centro do Console, Esc e véu.
 *
 * Anatomia: [arte opcional] · título (h2 + linha de rótulos) · corpo ·
 * rodapé. `tom` pinta a moldura (fio, fechar, botão principal); `acento`
 * só o título (a cor do atributo na rolagem).
 */

import type { CSSProperties, ReactNode } from "react";
import { X } from "lucide-react";
import { ModalFichaHud } from "../hud/EquipamentoHud";
import "./personagem.css";

export function JanelaFicha({
  titulo,
  sub,
  tom,
  acento,
  largura = 420,
  arte,
  rodape,
  rodapePar = false,
  onFechar,
  saindo,
  naTela,
  cabecalho,
  classe,
  children,
}: {
  titulo: string;
  /** Rótulos sob o título, separados por fio. */
  sub?: ReactNode[];
  /** Cor da moldura; sem ela, ciano. */
  tom?: string;
  /** Cor do acento do título; sem ela, a do tom. */
  acento?: string;
  largura?: number;
  /** Faixa de arte do topo (`ArteJanela`). */
  arte?: ReactNode;
  rodape?: ReactNode;
  /** Rodapé com dois botões lado a lado. */
  rodapePar?: boolean;
  onFechar: () => void;
  saindo?: boolean;
  /** Centro da tela, e não do Console: para quem abre de dentro do Mercado. */
  naTela?: boolean;
  /** Substitui o miolo do título (h2 + rótulos). */
  cabecalho?: ReactNode;
  /** Classe extra no miolo da janela (variações de uma janela só). */
  classe?: string;
  children?: ReactNode;
}) {
  const estilo = { ...(tom ? { "--pf-tom": tom } : null), ...(acento ? { "--k": acento } : null) } as CSSProperties;
  return (
    <ModalFichaHud titulo={titulo} onFechar={onFechar} fixo controlarFoco saindo={saindo} naTela={naTela} largura={largura}
      borda={tom ? `color-mix(in srgb, ${tom} 20%, transparent)` : undefined}>
      <div className={`pf pf-j${classe ? ` ${classe}` : ""}`} data-tingida={tom ? "" : undefined} style={estilo}>
        <button type="button" className="hx-fechar hx-ch-hex pf-j-fechar" aria-label="Fechar" onClick={onFechar}><X size={14} strokeWidth={2} /></button>
        {arte}
        <header className="pf-j-titulo">
          {cabecalho ?? <>
            <h2>{titulo}</h2>
            {sub && sub.length > 0 && (
              <div className="pf-j-sub">
                {sub.map((s, i) => <span key={i} style={{ display: "contents" }}>{i > 0 && <i aria-hidden="true" />}{s}</span>)}
              </div>
            )}
          </>}
        </header>
        {children != null && <div className="pf-j-corpo">{children}</div>}
        {rodape && <div className={`pf-j-rodape${rodapePar ? " pf-j-rodape--par" : ""}`}>{rodape}</div>}
      </div>
    </ModalFichaHud>
  );
}

/** Faixa de arte do topo: grade hexagonal, varredura, dois anéis girando, a peça flutuando e a identificação no canto. */
export function ArteJanela({ cor, ident, children }: { cor?: string; ident?: ReactNode[]; children: ReactNode }) {
  return (
    <div className="pf-heroi" style={cor ? ({ "--hc": cor } as CSSProperties) : undefined}>
      <span className="hx-hexgrid" aria-hidden="true" /><span className="hx-scan" aria-hidden="true" />
      <span className="pf-anel hx-spin" aria-hidden="true" /><span className="pf-anel pf-anel--dentro hx-spinr" aria-hidden="true" />
      <span className="pf-heroi-arte hx-floaty">{children}</span>
      {ident && ident.length > 0 && <div className="pf-ident">{ident.map((x, i) => <span key={i}>{x}</span>)}</div>}
    </div>
  );
}
