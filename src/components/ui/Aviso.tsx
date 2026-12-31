import type { ReactNode } from "react";
import { Ban, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import "@/styles/aviso.css";

export type TomDoAviso = "info" | "atencao" | "erro" | "ok";

const ICONE: Record<TomDoAviso, ReactNode> = {
  info: <Info aria-hidden="true" />,
  atencao: <TriangleAlert aria-hidden="true" />,
  erro: <Ban aria-hidden="true" />,
  ok: <CircleCheck aria-hidden="true" />,
};

export interface AvisoProps {
  /** Ciano informa, âmbar pede atenção, vermelho recusa ou falha, verde confirma. */
  tom?: TomDoAviso;
  /** O título curto em caixa alta, quando o aviso é um estado ("Mesa pausada"). */
  rotulo?: string;
  /** A frase. */
  children: ReactNode;
  /** Troca o ícone do tom. `null` tira. */
  icone?: ReactNode | null;
  /** O que dá para fazer a respeito: um botão ou um link. */
  acao?: { rotulo: ReactNode; onClick?: () => void; href?: string; testId?: string };
  /** Com isto, o aviso ganha o X. Sem isto, ele sai quando o estado acaba. */
  onFechar?: () => void;
  /** Dentro de um painel: ocupa a largura e não flutua. */
  encaixado?: boolean;
  className?: string;
  testId?: string;
  /** Sai em `data-estado`, para quem precisa distinguir o motivo. */
  estado?: string;
}

/**
 * O AVISO ÚNICO da mesa (`aviso.css`): cantos retos, fio de 1px e
 * espinha de cor. Ele só se desenha; quem usa decide onde ele fica.
 * Erro e recusa são anunciados na hora (`alert`); o resto, sem
 * interromper (`status`).
 */
export function Aviso({ tom = "info", rotulo, children, icone, acao, onFechar, encaixado, className, testId, estado }: AvisoProps) {
  const figura = icone === undefined ? ICONE[tom] : icone;
  return (
    <div className={className ? `aviso ${className}` : "aviso"} data-tom={tom} data-encaixado={encaixado || undefined}
      data-estado={estado} role={tom === "erro" ? "alert" : "status"} data-testid={testId}>
      {figura && <span className="aviso-icone">{figura}</span>}
      <span className="aviso-texto">
        {rotulo && <span className="aviso-rotulo">{rotulo}</span>}
        <span className="aviso-frase">{children}</span>
      </span>
      {(acao || onFechar) && (
        <span className="aviso-acoes">
          {acao && (acao.href
            ? <a className="botao botao--outline botao--p aviso-acao" href={acao.href} data-testid={acao.testId}>{acao.rotulo}</a>
            : <button type="button" className="botao botao--outline botao--p aviso-acao" onClick={acao.onClick} data-testid={acao.testId}>{acao.rotulo}</button>)}
          {onFechar && <button type="button" className="aviso-fechar" aria-label="Fechar aviso" onClick={onFechar}><X aria-hidden="true" /></button>}
        </span>
      )}
    </div>
  );
}
