"use client";

/**
 * Peças da gaveta do Montar, portadas das folhas de componente do board
 * "Gaveta do Montar — UI A" (01 Botão Montar · 03 Categoria · 04 Prévia
 * · 05 Fita · 06 Controles). Cada peça é apresentacional: estado entra
 * por prop, intenção sai por callback.
 *
 * `forcar` existe para as folhas de `/dev/montar`: desenha hover ("h")
 * ou foco ("f") sem precisar do ponteiro, como as classes `.h`/`.f` das
 * pranchetas. Na mesa ninguém passa.
 */

import type { ComponentType, ReactNode } from "react";
import { Hammer } from "lucide-react";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
import { ArteObjeto, type TipoDesenho } from "../../mapa/ArteObjeto";
import { PREVIA_MONTAR } from "../previasMontar";

export type Forcar = "h" | "f";
type Icone = ComponentType<{ size?: number; strokeWidth?: number; color?: string; "aria-hidden"?: boolean }>;

const cls = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Tecla (`.mk` da prancheta). */
export function Tecla({ children }: { children: ReactNode }) {
  return <span className="rv-mt-mk">{children}</span>;
}

/** Texto de ajuda em caixa alta (`.dh`). */
export function Dica({ children, cor }: { children: ReactNode; cor?: string }) {
  return <span className="rv-mt-dh" style={cor ? { color: cor } : undefined}>{children}</span>;
}

/** Divisória vertical da fita (`i.s`). */
export const Divisoria = () => <i className="rv-mt-s" aria-hidden="true" />;

/** Texto corrido da fita (`.sub`). */
export const Sub = ({ children }: { children: ReactNode }) => <span className="rv-mt-sub">{children}</span>;

// ── 03 · Categoria ────────────────────────────────────────────────────
export function Categoria({ icone: I, nome, ativa = false, aviso = 0, forcar, onClick }: {
  icone: Icone; nome: string; ativa?: boolean; aviso?: number; forcar?: Forcar; onClick?: () => void;
}) {
  return (
    <button type="button" className="rv-mt-u rv-mt-cat" aria-pressed={ativa} data-forcar={forcar} onClick={onClick}>
      <I size={14} strokeWidth={2} aria-hidden />
      {nome}
      {aviso > 0 && <em>{aviso}</em>}
    </button>
  );
}

// ── 04 · Prévia de peça ───────────────────────────────────────────────
/** Obstáculos: a prévia é a própria arte do mapa, em duas células (a coluna, em uma). */
const ARTE_DA_PREVIA: Record<string, TipoDesenho> = {
  "Contêiner": "caixa", Entulho: "entulho", Mesa: "mesa", "Veículo": "veiculo",
  Barricada: "barricada", Coluna: "coluna", Livre: "personalizado",
};
const UMA_CELULA = [{ q: 0, r: 0 }];
const DUAS_CELULAS = [{ q: 0, r: 0 }, { q: 1, r: 0 }];
/** Meio das duas células no espaço da arte (raio 30). */
const MEIO_DAS_DUAS = (30 * Math.sqrt(3)) / 2;

export function Previa({ nome, tecla, armada = false, arrastando = false, forcar, onClick }: {
  nome: string; tecla: number; armada?: boolean; arrastando?: boolean; forcar?: Forcar; onClick?: () => void;
}) {
  const arte = ARTE_DA_PREVIA[nome];
  const compacta = arte === "coluna";
  return (
    <button type="button" className={cls("rv-mt-u rv-mt-pv", arrastando && "is-arrastando")} aria-pressed={armada}
      aria-label={`${nome} (${tecla})`} data-forcar={forcar} onClick={onClick}>
      {arte ? (
        <svg width="90" height="72" viewBox="0 0 90 72" aria-hidden="true">
          <g transform={`translate(45 38) scale(${compacta ? 1.15 : .8}) translate(${compacta ? 0 : -MEIO_DAS_DUAS} 0)`}>
            <ArteObjeto tipo={arte} celulas={compacta ? UMA_CELULA : DUAS_CELULAS} />
          </g>
        </svg>
      ) : (
        <svg width="90" height="72" viewBox="0 0 90 72" aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: PREVIA_MONTAR[nome] ?? "" }} />
      )}
      <span className="pl">{nome}<em>{tecla}</em></span>
    </button>
  );
}

// ── 05 · Fita de contexto ─────────────────────────────────────────────
export function Fita({ nome, tom, dupla = false, children }: {
  nome?: ReactNode; tom?: "fresta"; dupla?: boolean; children?: ReactNode;
}) {
  return (
    <div className={cls("rv-mt-fita", tom === "fresta" && "is-fresta", dupla && "is-dupla")}>
      {nome !== undefined && <b>{nome}</b>}
      {children}
    </div>
  );
}

/** Linha de uma fita dupla (Obstáculo selecionado). */
export const LinhaFita = ({ children }: { children: ReactNode }) => <div className="rv-mt-fita-linha">{children}</div>;

// ── 06 · Controles ────────────────────────────────────────────────────
export interface OpcaoSegmentado {
  rotulo: string; icone?: Icone; ativa?: boolean; desabilitada?: boolean; forcar?: Forcar; onClick?: () => void;
}

export function Segmentado({ opcoes, soIcones = false, rotulo }: { opcoes: OpcaoSegmentado[]; soIcones?: boolean; rotulo?: string }) {
  return (
    <div className={cls("rv-mt-seg", soIcones && "is-ic")} role="group" aria-label={rotulo}>
      {opcoes.map(({ rotulo: r, icone: I, ativa = false, desabilitada = false, forcar, onClick }) => (
        <button key={r} type="button" className="rv-mt-u" aria-pressed={ativa} aria-label={r} disabled={desabilitada}
          data-forcar={forcar} onClick={onClick}>
          {I && <I size={14} strokeWidth={1.9} aria-hidden />}
          {(ativa || !soIcones) && r}
        </button>
      ))}
    </div>
  );
}

/** O interruptor padrão do VTT, no espaço da fita. */
export function Chave({ rotulo, ligada, desabilitada = false, forcar, onClick }: {
  rotulo: string; ligada: boolean; desabilitada?: boolean; forcar?: Forcar; onClick?: () => void;
}) {
  return (
    // Com o foco preso na caixa, os atalhos da mesa achariam que é digitação: o clique do mouse o solta.
    <span className="rv-mt-sw" data-forcar={forcar} onPointerUp={() => setTimeout(() => {
      if (document.activeElement instanceof HTMLInputElement && document.activeElement.type === "checkbox") document.activeElement.blur();
    })}>
      <SwitchVtt rotulo={rotulo} checked={ligada} disabled={desabilitada} onChange={() => onClick?.()} />
    </span>
  );
}

export function BotaoIcone({ icone: I, rotulo, perigo = false, forcar, onClick }: {
  icone: Icone; rotulo: string; perigo?: boolean; forcar?: Forcar; onClick?: () => void;
}) {
  return (
    <button type="button" className={cls("rv-mt-u rv-mt-mini", perigo && "is-perigo")} aria-label={rotulo} data-forcar={forcar} onClick={onClick}>
      <I size={15} strokeWidth={2} aria-hidden />
    </button>
  );
}

export function Passo({ valor, noMinimo = false, forcarMais, onMenos, onMais }: {
  valor: string; noMinimo?: boolean; forcarMais?: Forcar; onMenos?: () => void; onMais?: () => void;
}) {
  return (
    <span className="rv-mt-stp">
      <button type="button" className="rv-mt-u" aria-label="Menos" disabled={noMinimo} onClick={onMenos}>−</button>
      <b>{valor}</b>
      <button type="button" className="rv-mt-u" aria-label="Mais" data-forcar={forcarMais} onClick={onMais}>+</button>
    </span>
  );
}

export function BotaoQuieto({ icone: I, children, altura, forcar, onClick }: {
  icone: Icone; children: ReactNode; altura?: number; forcar?: Forcar; onClick?: () => void;
}) {
  return (
    <button type="button" className="rv-mt-u rv-mt-quieto" style={altura ? { height: altura } : undefined} data-forcar={forcar} onClick={onClick}>
      <I size={14} strokeWidth={2} aria-hidden />{children}
    </button>
  );
}

// ── 01 · Lingueta (Montar em espera) ──────────────────────────────────
export function Lingueta({ peca, forcar, onClick }: { peca: string; forcar?: Forcar; onClick?: () => void }) {
  return (
    <button type="button" className="rv-mt-u rv-mt-ling" aria-label="Voltar a Construir" data-forcar={forcar} onClick={onClick}>
      <Hammer size={14} strokeWidth={2} color="#00d4ff" aria-hidden />
      {peca}
      <Tecla>O</Tecla>
    </button>
  );
}

/** Seta de 12 × 7 px que aponta o botão Montar. */
export const Seta = ({ eixo = "x" }: { eixo?: "x" | "y" }) => <span className={cls("rv-mt-seta", eixo === "y" && "is-y")} aria-hidden="true" />;

