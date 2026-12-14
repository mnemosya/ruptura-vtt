import { ChevronRight } from "lucide-react";
import type { LinhaCapitulo } from "./modelo";

// Descrições da página de abertura do livro 1.5, por capítulo inicial.
const partes: Record<number, { arte: string; descricao: string; espelharArte?: boolean }> = {
  1: {
    arte: "/forja/regioes/vastra.webp",
    descricao: "Conheça o mundo de Ruptura, o que significa viver como refratário e como as histórias são construídas durante o jogo.",
  },
  3: {
    arte: "/compendio/capas-v15/bando-refratario.jpg",
    espelharArte: true,
    descricao: "Crie seu refratário, desenvolva suas capacidades e descubra as possibilidades e consequências do uso da magia. Estabeleça sua trajetória e construa sua reputação no Submundo, individualmente ou como parte de um Bando.",
  },
  11: {
    arte: "/forja/classes/combatente.webp",
    descricao: "As regras fundamentais do sistema, desde a resolução de testes até o gerenciamento de recursos, danos, condições e exposição a ambientes hostis.",
  },
  17: {
    arte: "/forja/classes/infiltrador.webp",
    descricao: "Como agir durante uma operação: obter informações, negociar, superar sistemas de segurança, infiltrar-se em Tramas e enfrentar adversários em combate.",
  },
  22: {
    arte: "/compendio/capas-v15/ferramentas-do-submundo.webp",
    descricao: "Catálogos de equipamentos, armamentos, implantes tecnomágicos, veículos, máquinas autônomas e suprimentos, acompanhados das regras de inventário, aquisição e comércio.",
  },
  31: {
    arte: "/forja/regioes/mapa-sem-labels.webp",
    descricao: "Explore a natureza, a história e as sociedades de Braxus, as instituições que sustentam o Império Central e o cotidiano de seus habitantes. Conheça as cinco macrorregiões, Vosek e o Submundo.",
  },
  40: {
    arte: "/forja/subclasses/coordenador.webp",
    descricao: "Princípios, procedimentos e ferramentas para o narrador dar vida a Braxus, preparar operações e desenvolver campanhas a partir das escolhas dos refratários e de suas consequências.",
  },
};

export function dadosDaParte(primeiro: LinhaCapitulo) {
  const parte = partes[primeiro.numero ?? 0];
  return {
    descricao: parte?.descricao,
    arte: primeiro.arteSumario ?? parte?.arte,
    espelharArte: parte?.espelharArte,
  };
}

export function SumarioLivro({ grupos, abrir, atalhoLeitura }: {
  grupos: { secao: string; capitulos: LinhaCapitulo[] }[];
  abrir: (pageId: string) => void;
  atalhoLeitura?: React.ReactNode;
}) {
  return (
    <nav className="fj-sumario" aria-label="Sumário">
      {atalhoLeitura}
      <h2>Sumário</h2>
      {grupos.map(({ secao, capitulos }) => {
        const { arte, descricao, espelharArte } = dadosDaParte(capitulos[0]);
        const [rotulo, titulo] = secao.split(/:\s*/, 2);
        return (
          <section key={secao}>
            <header>
              {arte && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={arte} alt="" loading="lazy" className={espelharArte ? "fj-sumario__arte--espelhada" : undefined} />
              )}
              <h3>{titulo && <span>{rotulo}</span>}{titulo || secao}</h3>
              {descricao && <p>{descricao}</p>}
            </header>
            <ul>
              {capitulos.map(c => (
                <li key={c.pageId}>
                  <button type="button" onClick={() => abrir(c.pageId)}>
                    <span>{String(c.numero).padStart(2, "0")}</span>
                    {c.titulo}
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </nav>
  );
}
