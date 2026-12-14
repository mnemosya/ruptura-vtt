"use client";

/**
 * Estudo da lista numerada. Cada opção mostra a mesma lista: itens curtos,
 * um item com negrito de abertura e um com parágrafo aninhado. Só estudo.
 */
import type { ReactNode } from "react";
import "./opcoes-lista.css";

const ITENS: ReactNode[] = [
  <>Item curto, de uma linha.</>,
  <><strong>Negrito de abertura:</strong> o texto continua depois dele e quebra em mais de uma linha, para ver o alinhamento da segunda linha.</>,
  <>Item com um parágrafo aninhado.<p className="fj-livro-par co-l-filho">Texto recuado dentro do item, como vem do Notion.</p></>,
  <>Último item da lista.</>,
];

const OPCOES = [
  { id: "atual", nome: "Atual (F, no livro)", nota: "A lista real do livro, já com a opção F." },
  { id: "hex", nome: "A · Selo hexagonal", nota: "Número dentro do hexágono, o mesmo selo do link de capítulo." },
  { id: "trilho", nome: "B · Trilho", nota: "Passos ligados por um fio vertical; o número fica numa caixinha de borda." },
  { id: "grande", nome: "C · Número grande", nota: "Algarismo grande em âmbar apagado na margem, como em livro diagramado." },
  { id: "lingueta", nome: "D · Lingueta", nota: "Número numa lingueta âmbar chanfrada, igual ao rótulo do destaque." },
  { id: "tabela", nome: "E · Linhas", nota: "Cada item separado por um fio, número numa coluna própria. Lê como tabela de passos." },
  { id: "pendurado", nome: "F · Pendurado", rodada: 2, nota: "\"1.\" na fonte dos títulos, em âmbar, pendurado na margem. Livro impresso, sem enfeite." },
  { id: "barra", nome: "G · Barra", rodada: 2, nota: "\"01 /\" em mono: número apagado, barra âmbar. Técnico e leve." },
  { id: "discreto", nome: "H · Discreto", rodada: 2, nota: "Número cinza, menor que o texto, na linha de base. O texto manda." },
  { id: "ajustada", nome: "I · Atual ajustada", rodada: 2, nota: "A atual com número maior, na fonte dos títulos, alinhado à primeira linha." },
  { id: "fracao", nome: "J · Fração", rodada: 2, nota: "\"1/4\": mostra onde se está na sequência. Bom para passos de criação." },
  { id: "losango", nome: "K · Losango", rodada: 2, nota: "Número dentro de um losango de borda âmbar, o mesmo motivo dos marcadores." },
  { id: "traco", nome: "L · Traço", rodada: 2, nota: "Número seguido de um traço curto que leva ao texto." },
  { id: "passo", nome: "M · Bloco de passo", rodada: 2, nota: "\"Passo 01\" vira um rótulo acima do texto, com mais respiro entre os itens." },
];

function numero(id: string, i: number) {
  const dois = String(i + 1).padStart(2, "0");
  if (id === "pendurado") return `${i + 1}.`;
  if (id === "barra") return <>{dois}<b>/</b></>;
  if (id === "fracao") return <>{i + 1}<b>/{ITENS.length}</b></>;
  if (id === "passo") return `Passo ${dois}`;
  if (id === "losango") return <span>{i + 1}</span>;
  if (id === "traco") return <>{dois}<i aria-hidden="true" /></>;
  return dois;
}

export function OpcoesLista() {
  return (
    <div className="co-l-grade">
      {OPCOES.flatMap((o) => [
        o.id === "pendurado" ? <h3 key="rodada" className="co-l-rodada">Rodada 2</h3> : null,
        <div key={o.id} className="co-l-opcao">
          <h3>{o.nome}</h3>
          <p>{o.nota}</p>
          <div className="gc-palco fj-livro fj-codex">
            <div className="fj-codex__leitura">
              <div className="fj-codex__coluna fj-livro-texto co-l-coluna">
                <p className="fj-livro-par">Parágrafo antes da lista.</p>
                {o.id === "atual" ? (
                  <ol className="fj-livro-lista fj-livro-lista--num">
                    {ITENS.map((it, i) => <li key={i} className="fj-livro-lista__item">{it}</li>)}
                  </ol>
                ) : (
                  <ol className={`co-l co-l--${o.id}`}>
                    {ITENS.map((it, i) => (
                      <li key={i} className="co-l__item">
                        <span className="co-l__marca" aria-hidden="true"><span className="co-l__n">{numero(o.id, i)}</span></span>
                        <div className="co-l__texto">{it}</div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>
        </div>,
      ])}
    </div>
  );
}
