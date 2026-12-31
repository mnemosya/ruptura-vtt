"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Feito, Mono } from "./ui";
import { oxanium } from "@/styles/oxanium";
import { eventoDaForjaDisponivel } from "./atalhos";
import { useCamada } from "@/hooks/camadas";

/** Teclado de leitura: "I" abre o Códex quando o foco não está num campo de texto. */
export function useAtalhoCodex(abrir: () => void) {
  const ref = useRef(abrir);
  useEffect(() => { ref.current = abrir; });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "i" && eventoDaForjaDisponivel(e, document.querySelector(".fj-root.fj-forja"))) {
        e.preventDefault();
        ref.current();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
}

/** Moldura do modal de Códex: véu, varredura e Esc para fechar. Vai num portal no body. */
export function Shell({ children, onClose, rotulo, fechando = false, onSaidaConcluida, className = "" }: { children: ReactNode; onClose: () => void; rotulo: string; fechando?: boolean; onSaidaConcluida?: () => void; className?: string }) {
  const raizRef = useRef<HTMLDivElement>(null);
  // Esc pela pilha de camadas; Tab contido. Saindo, já não é camada.
  useCamada({ aberta: !fechando, fechar: onClose, raiz: raizRef, modal: true });
  return (
    <div ref={raizRef} className={`fj-root ${oxanium.variable} fj-shell ${className}${fechando ? " fj-shell--saindo" : ""}`} role="dialog" aria-modal="true" aria-label={rotulo}
      onAnimationEnd={(e) => {
        if (fechando && e.target === e.currentTarget && e.animationName === "fj-shell-saida") onSaidaConcluida?.();
      }}
      onTransitionEnd={(e) => {
        if (fechando && e.target === e.currentTarget && e.propertyName === "opacity") onSaidaConcluida?.();
      }}>
      <div className="fj-shell__veu" onClick={onClose} />
      <div className="fj-scan fj-cobre fj-shell__scan" />
      <div className="fj-boot fj-shell__caixa">{children}</div>
    </div>
  );
}

/** Título de seção numerada dentro do Códex. */
export function SecHead({ n, t }: { n: string; t: string }) {
  return (
    <div className="fj-sec-head">
      <span className="fj-sec-head__n">{n}</span>
      <h3 className="fj-sec-head__t">{t}</h3>
      <span className="fj-sec-head__fio" />
    </div>
  );
}

/** Destaques, código e links dos textos canônicos do Compêndio. */
function comDestaques(texto: string): ReactNode[] {
  // Negrito vazio ("****") que sobrou da extração: só some.
  return texto.replace(/\*{4}/g, "").split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/).map((t, k) => {
    const link = t.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) return <a key={k} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1].replace(/\*\*/g, "")}</a>;
    if (t.startsWith("**") && t.endsWith("**") && t.length > 4) return <strong key={k} className="fj-destaque">{t.slice(2, -2).replace(/`/g, "")}</strong>;
    if (t.startsWith("*") && t.endsWith("*") && t.length > 2) return <em key={k}>{t.slice(1, -1)}</em>;
    if (t.startsWith("`") && t.endsWith("`") && t.length > 2) return <code key={k}>{t.slice(1, -1)}</code>;
    return t;
  });
}

const ehLinhaTabela = (p: string) => p.trim().startsWith("|");
const ehSeparadorTabela = (celulas: string[]) => celulas.length > 0 && celulas.every((c) => /^:?-{3,}:?$/.test(c));
const celulasDe = (linha: string) => linha.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

/**
 * Tabela em Markdown (`| a | b |` / `| --- | --- |`), como veio do texto extraído do
 * protótipo. A primeira linha é o cabeçalho; as de separador são descartadas.
 */
function TabelaRegra({ linhas }: { linhas: string[] }) {
  const todas = linhas.flatMap((l) => l.split("\n")).filter((l) => l.trim()).map(celulasDe).filter((c) => !ehSeparadorTabela(c));
  const [cabecalho, ...corpo] = todas;
  if (!cabecalho) return null;
  return (
    <div className="fj-regra__tabela-rolagem">
      <table className="fj-regra__tabela">
        <thead>
          <tr>{cabecalho.map((c, i) => <th key={i}>{c.replace(/\*\*/g, "")}</th>)}</tr>
        </thead>
        <tbody>
          {corpo.map((linha, i) => (
            <tr key={i}>{linha.map((c, j) => <td key={j}>{comDestaques(c)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Texto de regra: parágrafos, linhas com "›" viram lista, **destaques** ficam âmbar e
 * linhas de tabela em Markdown consecutivas viram uma tabela.
 */
export function RuleText({ text, className = "" }: { text: string; className?: string }) {
  // Agrupa parágrafos: linhas de tabela vizinhas (separadas por linha em branco no texto extraído) formam uma tabela só.
  // Um parágrafo que começa com linhas de tabela e continua com texto vira tabela + texto.
  const blocos: ({ tipo: "texto"; p: string } | { tipo: "tabela"; linhas: string[] })[] = [];
  for (const paragrafo of text.split("\n\n")) {
    const linhas = paragrafo.split("\n");
    let k = 0;
    while (k < linhas.length && (ehLinhaTabela(linhas[k]) || (!linhas[k].trim() && k > 0))) k++;
    if (k > 0) {
      const ultimo = blocos[blocos.length - 1];
      const tabela = linhas.slice(0, k).join("\n");
      if (ultimo?.tipo === "tabela") ultimo.linhas.push(tabela);
      else blocos.push({ tipo: "tabela", linhas: [tabela] });
    }
    const resto = linhas.slice(k).join("\n");
    if (resto.trim()) blocos.push({ tipo: "texto", p: resto });
  }
  return (
    <div className={`fj-regra ${className}`}>
      {blocos.map((bloco, i) => {
        if (bloco.tipo === "tabela") return <TabelaRegra key={i} linhas={bloco.linhas} />;
        const p = bloco.p;
        const multi = p.includes("\n");
        return (
          <div key={i} className={multi ? "fj-regra__bloco" : ""}>
            {p.split("\n").map((raw, j) => {
              // Linha de citação do Markdown ("> *Entenda melhor…*"): nota em itálico, sem o ">".
              if (/^>\s*/.test(raw)) {
                const nota = raw.replace(/^>\s*/, "");
                return nota.trim() ? <p key={j} className="fj-regra__nota">{comDestaques(nota)}</p> : null;
              }
              if (!raw.trim()) return null;
              const item = /^\s*(?:›|[-*])\s+/.test(raw);
              const line = item ? raw.replace(/^\s*(?:›|[-*])\s+/, "") : raw;
              return (
                <p key={j} className={item ? "fj-regra__item" : ""}>
                  {item && <span className="fj-regra__marca" />}
                  {comDestaques(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export type ItemIndice = { k: string; label: string; kids?: { k: string; label: string }[] };

/** Acompanha qual seção do Códex está no topo da leitura. */
export function useIndiceAtivo(dep: unknown): { scroller: RefObject<HTMLDivElement | null>; active: string; go: (k: string) => void } {
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState("visao");
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver((es) => {
      const x = es.filter((e) => e.isIntersecting).sort((a, z) => a.boundingClientRect.top - z.boundingClientRect.top)[0];
      if (x) setActive(x.target.id);
    }, { root, rootMargin: "0px 0px -70% 0px" });
    root.querySelectorAll("[data-sec]").forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [dep]);
  const go = (k: string) => scroller.current?.querySelector(`[id="${k}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return { scroller, active, go };
}

/** Índice lateral do Códex. */
export function IndiceCodex({ toc, active, go }: { toc: ItemIndice[]; active: string; go: (k: string) => void }) {
  return (
    <nav className="fj-sem-barra fj-indice" aria-label="Índice">
      {toc.map((t, i) => (
        <div key={t.k} className="fj-indice__grupo">
          <button type="button" onClick={() => go(t.k)} className={`fj-indice__item ${active === t.k ? "fj-indice__item--ativo" : ""}`}>
            <span className="fj-indice__n">0{i + 1}</span>
            <span className="fj-indice__rotulo">{t.label}</span>
          </button>
          {t.kids?.map((k) => (
            <button type="button" key={k.k} onClick={() => go(k.k)} className={`fj-indice__sub ${active === k.k ? "fj-indice__sub--ativo" : ""}`}>{k.label}</button>
          ))}
        </div>
      ))}
    </nav>
  );
}

/** Acesso ao Códex no formato de linha de arquivo. */
export function BotaoCodex({ kicker, titulo, legenda, onOpen, disabled = false }: {
  kicker: string;
  titulo: string;
  legenda?: string;
  onOpen: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onOpen} disabled={disabled} aria-haspopup="dialog" className="fj-codex-botao">
      <span className="fj-codex-botao__corpo">
        <span className="fj-codex-botao__trilho" aria-hidden="true" />
        <span className="fj-codex-botao__texto">
          <Mono pequeno tom="am">{kicker}</Mono>
          <span className="fj-codex-botao__titulo">{titulo}</span>
        </span>
        <span className="fj-codex-botao__setas" aria-hidden="true">›</span>
      </span>
      {legenda && <span className="fj-codex-botao__rodape"><Mono pequeno>{legenda}</Mono></span>}
    </button>
  );
}

/** Faixa no topo dos painéis laterais: "visualizando" ou "confirmado". */
export function FaixaEstado({ on, confirmado, pendente, colada }: { on: boolean; confirmado: string; pendente: string; colada?: boolean }) {
  return (
    <div className={`fj-faixa ${on ? "fj-faixa--on" : ""} ${colada ? "fj-faixa--colada" : ""}`}>
      <span className="fj-faixa__texto">{on ? <><Feito />{confirmado}</> : pendente}</span>
      {!on && <span className="fj-faixa__pulso" />}
    </div>
  );
}

/** Cabeçalho de modal do Códex: ícone, kicker, título, ações e fechar. */
export function CabecalhoCodex({ icone, kicker, titulo, onClose, children }: { icone: ReactNode; kicker: ReactNode; titulo: string; onClose?: () => void; children?: ReactNode }) {
  return (
    <header className="fj-codex-cab">
      {icone}
      <div className="fj-codex-cab__titulos">
        {typeof kicker === "string" ? <Mono pequeno tom="cy">{kicker}</Mono> : kicker}
        <div className="fj-codex-cab__titulo">{titulo}</div>
      </div>
      <div className="fj-codex-cab__acoes">
        {children}
        {onClose && <button type="button" onClick={onClose} className="botao botao--outline botao--neutro botao--m fj-fechar">Fechar</button>}
      </div>
    </header>
  );
}

/** Botão de escolha dentro do Códex (Fixar origem, Assumir classe, Sintonizar). */
export function BotaoEscolha({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`botao botao--m ${on ? "botao--laranja" : "botao--solid"}`}>{on && <Feito />}{children}</button>
  );
}
