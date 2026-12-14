"use client";

/**
 * Estudo do destaque (o callout do Notion). Cada opção mostra os dois usos do
 * livro: com rótulo e texto, e sem rótulo embrulhando um verbete. Só estudo.
 */
import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import "./opcoes-callout.css";

type Destaque = (p: { rotulo?: string; children: ReactNode }) => ReactNode;

const PAINEL: Destaque = ({ rotulo, children }) => (
  <aside className="co-painel">
    {rotulo && <div className="co-rotulo">{rotulo}</div>}
    <div className="co-corpo">{children}</div>
  </aside>
);

const ABA: Destaque = ({ rotulo, children }) => (
  <aside className={`co-aba ${rotulo ? "" : "co-aba--sem"}`}>
    {rotulo && <div className="co-aba__lingueta">{rotulo}</div>}
    <div className="co-aba__borda"><div className="co-aba__miolo co-corpo">{children}</div></div>
  </aside>
);

const FAIXA: Destaque = ({ rotulo, children }) => (
  <aside className="co-faixa">
    <div className="co-faixa__cab"><span className="co-losango" aria-hidden="true" />{rotulo && <span className="co-rotulo">{rotulo}</span>}</div>
    <div className="co-corpo">{children}</div>
  </aside>
);

const MARGEM: Destaque = ({ rotulo, children }) => (
  <aside className="co-margem">
    <div className="co-margem__lado">{rotulo ? <span className="co-rotulo">{rotulo}</span> : <span className="co-losango" aria-hidden="true" />}</div>
    <div className="co-corpo">{children}</div>
  </aside>
);

const COLCHETE: Destaque = ({ rotulo, children }) => (
  <aside className="co-colchete">
    {rotulo && <div className="co-rotulo">{rotulo}</div>}
    <div className="co-corpo">{children}</div>
  </aside>
);

const OPCOES: { id: string; nome: string; nota: string; D: Destaque }[] = [
  { id: "painel", nome: "A · Painel", nota: "Fundo sólido e filete âmbar à esquerda. O destaque vira uma caixa, como no Notion.", D: PAINEL },
  { id: "aba", nome: "B · Aba chanfrada (escolhida)", nota: "Caixa de borda fina com canto cortado; o rótulo é uma lingueta presa à borda.", D: ABA },
  { id: "faixa", nome: "C · Faixa", nota: "Rótulo numa faixa com degradê âmbar no topo, corpo em fundo leve abaixo.", D: FAIXA },
  { id: "margem", nome: "D · Margem", nota: "Rótulo na margem esquerda, fio vertical, texto à direita. Diagramação de livro.", D: MARGEM },
  { id: "colchete", nome: "E · Colchete", nota: "Só os cantos marcam a caixa, sem fechar a borda.", D: COLCHETE },
];

function Verbete() {
  const [aberto, setAberto] = useState(false);
  return (
    <section className={`fj-livro-verbete ${aberto ? "fj-livro-verbete--aberto" : ""}`}>
      <button type="button" className="fj-livro-verbete__titulo" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        <ChevronRight className="fj-livro-ico fj-livro-verbete__seta" aria-hidden="true" />
        <span>Exemplo de personagem</span>
      </button>
      {aberto && <div className="fj-livro-verbete__corpo"><p className="fj-livro-par">Corpo do verbete dentro do destaque.</p></div>}
    </section>
  );
}

export function OpcoesCallout() {
  return (
    <div className="co-grade">
      {OPCOES.map(({ id, nome, nota, D }) => (
        <div key={id} className="co-opcao">
          <h3>{nome}</h3>
          <p>{nota}</p>
          <div className="gc-palco fj-livro fj-codex">
            <div className="fj-codex__leitura">
              <div className="fj-codex__coluna fj-livro-texto co-coluna">
                <p className="fj-livro-par">Parágrafo antes do destaque, para ver como ele se separa do texto corrido.</p>
                <D rotulo="Nota"><p className="fj-livro-par">Texto do destaque com rótulo. Uma ou duas linhas, para ver o respiro e a largura da caixa.</p></D>
                <D><Verbete /></D>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
