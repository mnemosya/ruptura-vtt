"use client";

/** As peças de todo cartão, menu e janela de leitura da mesa: a caixa, o cabeçalho e a linha. */

import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { ChevronLeft, X } from "lucide-react";
import { Custo } from "./pecas";

/** A caixa. `mnu` é a de menu: sem seta e sem respiro em volta das linhas. */
export function Caixa({ className = "", ...div }: ComponentProps<"div">) {
  return <div className={`ctz ${className}`} {...div} />;
}

export type CorDoSub = "" | "am" | "vv" | "ve" | "dg";

export function Cabecalho({ icone, titulo, sub, corDoSub, fim, onVoltar, rotuloDoFechar = "Fechar", onFechar }: {
  icone?: ReactNode; titulo: string; sub?: string; corDoSub?: CorDoSub; /** Antes do ✕. */ fim?: ReactNode; onVoltar?: () => void; rotuloDoFechar?: string; /** Sem isto, não há ✕. */ onFechar?: () => void;
}) {
  return (
    <div className="cb">
      {onVoltar && <button type="button" className="u jf-mini vlt" aria-label="Voltar" onClick={onVoltar}><ChevronLeft size={16} strokeWidth={2} /></button>}
      {icone && <i className="cbi">{icone}</i>}
      <span><b title={titulo}>{titulo}</b>{sub && <small className={corDoSub}>{sub}</small>}</span>
      {fim}
      {onFechar && <button type="button" className="u jf-mini" aria-label={rotuloDoFechar} onClick={onFechar}><X size={15} strokeWidth={2} /></button>}
    </div>
  );
}

/** O topo do menu de um item: a linha de arma do cartão de ataque, com o ícone na caixinha e o dano à direita. */
export function CabecalhoDoItem({ icone, nome, sub, dano }: { icone: ReactNode; nome: string; sub?: string; dano?: { valor: string; tipo?: string | null } | null }) {
  return (
    <div className="ats"><div className="atw"><span className="u atk idt">
      <span className="ibx" aria-hidden="true">{icone}</span>
      <span className="nm"><b title={nome}>{nome}</b>{sub && <small>{sub}</small>}</span>
      {dano && <span className="dnv"><b>{dano.valor}</b>{dano.tipo}</span>}
    </span></div></div>
  );
}

/** A linha do que se escolhe para agir — arma, magia, item, ação ou perícia: caixinha com o ícone, nome, uma frase, o valor à direita e o custo. `on`: escolhida, é o topo do cartão. */
export function LinhaDeAcao({ icone, nome, sub, valor, custo, on, tipo = "", children, ...botao }: {
  icone: ReactNode; nome: string; /** Já dentro de `<small>`. */ sub?: ReactNode; /** O dano, ou quanto se soma no teste. */ valor?: ReactNode; /** Sem isto, a coluna do custo não existe. */ custo?: ReactNode;
  on?: boolean; tipo?: string; /** O que fica embaixo ou por cima da linha. */ children?: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className" | "children">) {
  const classe = custo ? "u atk" : "u atk sp";
  const dentro = <><span className="ibx">{icone}</span><span className="nm"><b>{nome}</b>{sub}</span>{valor}{custo && <span className="pav">{custo}</span>}</>;
  return <div className={`atw${on ? " on" : ""}${tipo && ` ${tipo}`}`}>{botao.onClick ? <button type="button" className={classe} {...botao}>{dentro}</button> : <span className={classe}>{dentro}</span>}{children}</div>;
}

/** A linha de todo cartão e menu da mesa: ícone, nome, uma frase embaixo e, à direita, o custo ou o `fim`. */
export function Linha({ icone, nome, sub, pa = null, mana, falta, reacao, fim, tipo = "", quebra, desligada, onPassar, onLer, href, ...botao }: {
  /** Botão direito: abre a descrição. */ onLer?: () => void; /** No lugar do custo em PA. */ fim?: ReactNode; /** A frase pode ocupar mais de uma linha. */ quebra?: boolean;
  icone: ReactNode; nome: string; sub?: string | null; pa?: number | null; mana?: number | null; falta?: boolean; reacao?: boolean; tipo?: string; desligada?: boolean; onPassar?: () => void; /** Sai da mesa: vira link. */ href?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className" | "children" | "disabled">) {
  const classe = `u lg${quebra ? "" : " um"}${tipo && ` ${tipo}`}`;
  const dentro = <>{icone}<span><b>{nome}</b>{sub && <small>{sub}</small>}</span>{fim !== undefined ? fim : <Custo pa={pa} mana={mana} falta={falta} reacao={reacao} />}</>;
  if (href) return <a href={href} className={classe} role={botao.role}>{dentro}</a>;
  return <button type="button" className={classe} disabled={desligada} onPointerEnter={onPassar} onFocus={onPassar} onContextMenu={onLer} {...botao}>{dentro}</button>;
}
