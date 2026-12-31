"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, Star } from "lucide-react";
import { arteSubclasse, focoSubclasse, posicaoDoFoco } from "../acervo/subclasses";
import type { TipoPasso } from "./fluxo";

/**
 * Arte da subclasse, recortada em volta do foco da imagem (o recorte é
 * recalculado quando a caixa muda de tamanho); sem arquivo, cai na arte da
 * classe.
 */
// Mede antes de pintar (no servidor não há o que medir).
const useMedida = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function ArteSubclasse({ slug, classeSlug, className = "pg-arte", alt = "" }: { slug: string; classeSlug: string; className?: string; alt?: string }) {
  const [falhou, setFalhou] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const foco = focoSubclasse(slug);
  // Antes de medir, o foco em % já o mantém dentro do recorte.
  const [posicao, setPosicao] = useState(`${foco[0] * 100}% ${foco[1] * 100}%`);
  // Uma falha antes da hidratação não chega ao onError: confere na montagem.
  useEffect(() => {
    setFalhou(false);
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFalhou(true);
  }, [slug]);
  // Antes da pintura: uma arte já carregada (ou trocada de lugar) nunca aparece
  // no recorte aproximado para depois pular.
  useMedida(() => {
    const img = ref.current;
    if (!img || falhou) return;
    const medir = () => {
      if (!img.naturalWidth || !img.clientWidth) return;
      setPosicao(posicaoDoFoco(foco, { w: img.clientWidth, h: img.clientHeight }, { w: img.naturalWidth, h: img.naturalHeight }));
    };
    medir();
    img.addEventListener("load", medir);
    const obs = new ResizeObserver(medir);
    obs.observe(img);
    return () => { img.removeEventListener("load", medir); obs.disconnect(); };
  }, [foco, falhou]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={falhou ? `/forja/classes/${classeSlug}.webp` : arteSubclasse(slug)} alt={alt} className={className} style={{ objectPosition: falhou ? "50% 22%" : posicao }} onError={() => setFalhou(true)} />;
}

export interface ItemStepper {
  tipo: TipoPasso;
  rotulo: string;
  estado: "feito" | "atual" | "pendente";
  onIr: () => void;
}

/** O stepper das sub-etapas do Ranking: ✓ feito, número (ou estrela no "Você ganha") no atual e nos pendentes. */
export function Stepper({ itens }: { itens: ItemStepper[] }) {
  return (
    <div className="pg-stps">
      {itens.map((it, i) => (
        <Fragment key={it.tipo}>
          {i > 0 && <span className={`pg-stp-fio ${itens[i - 1].estado === "feito" ? "pg-stp-fio--feito" : ""}`} />}
          <button type="button" onClick={it.onIr} aria-current={it.estado === "atual" ? "step" : undefined}
            className={`pg-stp ${it.estado === "feito" ? "pg-stp--feito" : it.estado === "atual" ? "pg-stp--atual" : ""}`}>
            <b>
              {it.estado === "feito"
                ? <Check size={9} strokeWidth={3.5} aria-hidden="true" />
                : it.tipo === "ganhos" && it.estado === "atual"
                  ? <Star size={9} fill="currentColor" aria-hidden="true" />
                  : <span className="pg-stp__n">{i + 1}</span>}
            </b>
            {it.rotulo}
          </button>
        </Fragment>
      ))}
    </div>
  );
}

/** Cabeçalho do console: rótulo mono ("Rank E · Vertente") + stepper à esquerda, `direita` à direita. */
export function Cabecalho({ ranking, titulo, stepper, direita }: { ranking: string; titulo: string; stepper?: ReactNode; direita?: ReactNode }) {
  return (
    <header className="pg-cab">
      <div className="pg-cab__esq">
        <span className="pg-mono">{ranking} · <span className="pg-mono--gelo">{titulo}</span></span>
        {stepper}
      </div>
      <div className="pg-cab__dir">{direita}</div>
    </header>
  );
}

export const HexRanking = ({ r }: { r: string }) => <span className="pg-hex-rank">{r}</span>;

export interface Acao { rotulo: string; onClick: () => void; desabilitado?: boolean }

/**
 * Rodapé do console, como a doca da Forja: Q volta e E avança (só no teclado);
 * avançar em ciano; o fecho de um Ranking (Concluir / Selar) em laranja.
 */
export function Rodape({ voltar, avancar, pronto = true, fecho, nota, erro }: { voltar?: Acao; avancar?: Acao; /** Falta decidir algo na tela: o avançar ainda não é solid. */ pronto?: boolean; fecho?: boolean; nota?: ReactNode; erro?: string | null }) {
  return (
    <footer className="pg-rod">
      {voltar ? <button type="button" onClick={voltar.onClick} className="botao botao--outline botao--neutro pg-voltar">{voltar.rotulo}</button> : <span />}
      <div className="pg-rod__dir">
        {erro ? <span className="pg-erro" role="alert">{erro}</span> : nota ? <span className="pg-nota">{nota}</span> : null}
        {avancar && (
          <button type="button" onClick={avancar.onClick} disabled={avancar.desabilitado} className={`botao ${!pronto ? "botao--neutro" : fecho ? "botao--solid botao--laranja" : "botao--solid"} pg-avancar`}>
            <span className="pg-avancar__rotulo">{avancar.rotulo}{fecho ? "" : "\u00a0›"}</span>
          </button>
        )}
      </div>
    </footer>
  );
}
