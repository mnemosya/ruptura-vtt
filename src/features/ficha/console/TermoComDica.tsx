"use client";

/**
 * Um termo de regra com a dica dele — a peça que TextoComRegras (termos
 * no meio de uma frase) e a lista de propriedades de um item (termos
 * soltos, em linha própria) compartilham.
 *
 * Existe separado porque as duas precisam do MESMO comportamento —
 * abrir no hover e no foco, respirar antes de fechar, posicionar em
 * `fixed` — e só diferem no que está escrito dentro. Duplicar isso
 * daria dois tooltips que divergem no primeiro ajuste.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { lerLinhas } from "@/features/compendio/livroEmMemoria";
import { indiceDeReferencias, resolverReferencia, type DestinoLivro, type IndiceReferencias } from "@/features/compendio/modelo";
import type { TermoDeRegra } from "./types";
import { useCamada } from "@/hooks/camadas";
import { aquecer, dicaQuente, esfriar, ESPERA_DICA_MS } from "@/components/ui/dicaQuente";

const LivroCodex = dynamic(() => import("@/features/compendio/LivroCodex").then((m) => m.LivroCodex), { ssr: false });

let indiceDoCodex: Promise<IndiceReferencias> | null = null;

function carregarIndiceDoCodex() {
  if (!indiceDoCodex) {
    indiceDoCodex = lerLinhas(null).then((r) => {
      if (!r.ok || !r.dados) throw new Error(r.erro ?? "Não foi possível carregar o Códex.");
      return indiceDeReferencias(r.dados);
    }).catch((erro) => {
      indiceDoCodex = null;
      throw erro;
    });
  }
  return indiceDoCodex;
}

export function TermoComDica({
  termo,
  className = "rc-termo",
  children,
}: {
  termo: TermoDeRegra;
  className?: string;
  children: ReactNode;
}) {
  const [em, setEm] = useState<{
    x: number;
    y: number;
    base: number;
    vertenteCor: string;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  // A mesma espera das outras dicas (`dica.css`): só abre com o mouse parado em cima.
  const esperaRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(esperaRef.current), []);
  const aberta = em !== null;
  useEffect(() => {
    if (!aberta) return;
    aquecer();
    return esfriar;
  }, [aberta]);
  const [destino, setDestino] = useState<DestinoLivro | null>(null);
  const [buscaCodex, setBuscaCodex] = useState("");
  const [codexAberto, setCodexAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const descricaoId = useId();
  const dica = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = dica.current;
    if (!el || !em) return;
    const ajustar = () => {
      const centro = el.offsetWidth / 2 + 8;
      el.style.left = Math.max(centro, Math.min(em.x, window.innerWidth - centro)) + "px";
      const abaixo = em.y < el.offsetHeight + 16;
      el.style.top = (abaixo ? em.base : em.y) + "px";
      el.dataset.abaixo = String(abaixo);
    };
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [em]);

  const fecharDica = () => {
    window.clearTimeout(esperaRef.current);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setEm(null);
  };
  /* Um respiro antes de sumir: sem isso, atravessar o termo com o mouse
     pisca a dica a cada passagem. É também o tempo de levar o mouse do
     termo até a dica, que fica aberta enquanto o mouse estiver em cima
     dela (WCAG 1.4.13). */
  const agendarFechamento = () => {
    window.clearTimeout(esperaRef.current);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setEm(null), 120);
  };
  // Esc dispensa a dica sem tirar o mouse nem o foco do termo.
  useCamada({ aberta: em !== null, fechar: fecharDica });

  useEffect(() => {
    if (!codexAberto) return;
    document.body.classList.add("rc-livro-por-cima");
    return () => document.body.classList.remove("rc-livro-por-cima");
  }, [codexAberto]);

  const abrirNoCodex = async () => {
    fecharDica();
    setErro(null);
    try {
      const indice = await carregarIndiceDoCodex();
      const encontrado = resolverReferencia(termo.nome, indice, { categoria: termo.tipo });
      setDestino(encontrado);
      // Nem todo termo publicado é um verbete individual. Nesses casos,
      // abre a busca do livro já preenchida, incluindo o texto dos capítulos.
      setBuscaCodex(encontrado ? "" : termo.nome);
      setCodexAberto(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível abrir o Códex.");
    }
  };

  const abrir = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const estilo = window.getComputedStyle(el);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setEm({
      x: r.left + r.width / 2,
      y: r.top,
      base: r.bottom,
      /* Esta variável nasce no item selecionado. Ao portar a dica para
         o body, ela precisa viajar junto para preservar a vertente. */
      vertenteCor: estilo.getPropertyValue("--rv-vertente-cor").trim(),
    });
  };

  return (
    <>
      <span
        className={className}
        data-tipo={termo.tipo}
        tabIndex={0}
        role="button"
        aria-label={`Abrir ${termo.nome} no Códex`}
        aria-describedby={descricaoId}
        onClick={(e) => { e.stopPropagation(); void abrirNoCodex(); }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          e.stopPropagation();
          void abrirNoCodex();
        }}
        onMouseEnter={(e) => {
          const el = e.currentTarget;
          window.clearTimeout(esperaRef.current);
          if (aberta || dicaQuente()) abrir(el);
          else esperaRef.current = window.setTimeout(() => abrir(el), ESPERA_DICA_MS);
        }}
        onMouseLeave={agendarFechamento}
        onFocus={(e) => abrir(e.currentTarget)}
        onBlur={fecharDica}
      >
        {children}
      </span>
      {/* A descrição do termo fica sempre na árvore, escondida, para o
          leitor de tela lê-la ao focar o termo: a dica visual só nasce
          depois do foco e chegaria tarde. */}
      <span id={descricaoId} hidden>
        {termo.rotulo ?? ROTULO_DO_TIPO[termo.tipo]}. {termo.descricao ?? "Sem descrição publicada para este termo."}
      </span>
      {erro && <span role="alert" className="rc-termo-erro">{erro}</span>}
      {em && typeof document !== "undefined" && createPortal(
        <span
          ref={dica}
          role="tooltip"
          aria-hidden="true"
          className="rc-termo-dica rc-cursor-scope"
          onMouseEnter={() => { if (timerRef.current) window.clearTimeout(timerRef.current); }}
          onMouseLeave={agendarFechamento}
          data-tipo={termo.tipo}
          /* O portal tira a dica de dentro do overflow/clip-path da
             janela. As coordenadas continuam sendo as da viewport. */
          style={{
            left: `${em.x}px`,
            top: `${em.y}px`,
            "--rv-vertente-cor": em.vertenteCor,
          } as CSSProperties}
        >
          <span className="rc-termo-dica-cab">
            {termo.nome}
            <em>{termo.rotulo ?? ROTULO_DO_TIPO[termo.tipo]}</em>
          </span>
          {termo.descricao ? (
            <span className="rc-termo-dica-txt">{termo.descricao}</span>
          ) : (
            /* O termo existe publicado mas sem descrição. Dizer isso é
               melhor que um tooltip vazio ou que inventar texto. */
            <span className="rc-termo-dica-txt rc-termo-dica-txt--vazio">
              Sem descrição publicada para este termo.
            </span>
          )}
        </span>,
        document.body,
      )}
      {codexAberto && <LivroCodex campaignId={null} inicial={destino} buscaInicial={buscaCodex} onClose={() => setCodexAberto(false)} />}
    </>
  );
}

const ROTULO_DO_TIPO: Record<TermoDeRegra["tipo"], string> = {
  acao: "ação",
  condicao: "condição",
  propriedade: "propriedade",
};
