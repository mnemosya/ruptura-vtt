"use client";

/**
 * Aba Compêndio do painel: o índice do livro de RUPTURA v1.2
 * (sincronizado do Notion). Clicar num capítulo ou verbete abre o livro
 * (`_compendio/LivroCodex.tsx`) naquele ponto.
 *
 * Substituiu o diretório de conteúdo da campanha (magias, itens, runas,
 * condições), decisão de 02/10/2026 (PLANO_COMPENDIO_NOTION.md).
 * Carrega só ao ficar visível pela primeira vez.
 */

import { useEffect, useId, useMemo, useState } from "react";
import Image from "next/image";
import { ArrowUpRight, BookOpen, CloudDownload, Loader2, Search } from "lucide-react";
import { tituloCapitulo } from "@/features/compendio/modelo";
import { ultimoLidoNoLivro } from "@/features/compendio/ultimoLido";
import { BotaoParteLivro } from "@/features/compendio/BotaoParteLivro";
import { dadosDaParte } from "@/features/compendio/SumarioLivro";
import cidadeVosek from "@content/v12/capas/sylvain-sarrailh-g2-esports.jpg";
import "./compendio-aba.css";
import { BotaoAba, BuscaDiretorio, CabecalhoGrupo, LinhaDiretorio, RodapeAcoes } from "./Diretorio";
import { EsqueletoLista, EstadoErro, EstadoVazio } from "./Estados";
import { esquecerLivro, lerLinhas } from "@/features/compendio/livroEmMemoria";
import { podeSincronizarAction, regrasARevisarAction, sincronizarAgoraAction } from "@/features/compendio/acoes";
import { agruparPorSecao, buscarNoLivro, rotuloCapitulo, type DestinoLivro, type LinhaCapitulo } from "@/features/compendio/modelo";

type Estado = { fase: "ocioso" } | { fase: "carregando" } | { fase: "erro"; mensagem: string } | { fase: "pronto"; linhas: LinhaCapitulo[] };

const SEM_LINHAS: LinhaCapitulo[] = [];

export function CompendioTab({
  campaignId,
  visivel,
  livroAberto = false,
  onAbrir,
  fixtureVisual,
}: {
  campaignId: string;
  visivel: boolean;
  /** Ao fechar o livro, o botão de leitura relê onde ela parou. */
  livroAberto?: boolean;
  onAbrir: (destino: DestinoLivro | null) => void;
  /** Linhas prontas para a galeria de estilos (sem servidor). */
  fixtureVisual?: LinhaCapitulo[];
}) {
  const [estado, setEstado] = useState<Estado>({ fase: "ocioso" });
  const [busca, setBusca] = useState("");
  const idPartes = useId();
  const [parte, setParte] = useState<string | null>(null);
  const [podeSincronizar, setPodeSincronizar] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [avisoSync, setAvisoSync] = useState<string | null>(null);
  /** Regras a revisar (Fase 5) — só para administradoras de conteúdo. */
  const [aRevisar, setARevisar] = useState<{ chave: string; texto: string; arquivo: string }[]>([]);
  function conferirRegras() {
    void regrasARevisarAction().then((r) => setARevisar(r.ok && r.dados ? r.dados : []));
  }

  async function sincronizar() {
    setSincronizando(true);
    setAvisoSync("Lendo o Notion… pode levar alguns minutos se muita coisa mudou.");
    const r = await sincronizarAgoraAction();
    setSincronizando(false);
    if (!r.ok || !r.dados) return setAvisoSync(r.erro ?? "A sincronização falhou.");
    const { criados, atualizados, arquivados, falhas } = r.dados;
    const mudou = criados + atualizados + arquivados;
    setAvisoSync(
      (mudou === 0 ? "Livro já estava em dia." : `${atualizados} capítulo(s) atualizado(s), ${criados} novo(s), ${arquivados} arquivado(s).`) +
        (falhas.length ? ` Falhas: ${falhas.join("; ")}` : ""),
    );
    if (mudou > 0) {
      esquecerLivro();
      carregar();
    }
    conferirRegras();
  }

  function carregar() {
    if (fixtureVisual) return setEstado({ fase: "pronto", linhas: fixtureVisual });
    setEstado({ fase: "carregando" });
    void lerLinhas(campaignId).then((r) =>
      setEstado(r.ok && r.dados ? { fase: "pronto", linhas: r.dados } : { fase: "erro", mensagem: r.erro ?? "Não foi possível carregar o Compêndio." }),
    );
  }

  useEffect(() => {
    if (visivel && estado.fase === "ocioso") {
      carregar();
      if (!fixtureVisual) void podeSincronizarAction().then((pode) => {
        setPodeSincronizar(pode);
        if (pode) conferirRegras();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visivel]);

  const linhas = estado.fase === "pronto" ? estado.linhas : SEM_LINHAS;
  const grupos = useMemo(() => agruparPorSecao(linhas), [linhas]);
  const resultados = useMemo(() => buscarNoLivro(linhas, busca), [linhas, busca]);
  const [ultimoLido, setUltimoLido] = useState<DestinoLivro | null>(null);
  useEffect(() => {
    if (!livroAberto) setUltimoLido(ultimoLidoNoLivro(linhas));
  }, [livroAberto, linhas]);
  const buscando = busca.trim().length >= 2;

  return (
    <div className="rv-pn-aba" data-testid="painel-compendio">
      <div className="rv-pn-linha-busca">
        <BuscaDiretorio valor={busca} onMudar={setBusca} rotulo="Buscar no livro" placeholder="Buscar no livro…" testId="painel-compendio-busca" />
      </div>
      {aRevisar.length > 0 && (
        <details className="rv-pn-compendio-revisar" data-testid="painel-compendio-revisar">
          <summary>{aRevisar.length} arquivo{aRevisar.length === 1 ? "" : "s"} de regras a revisar</summary>
          <ul>
            {aRevisar.map((r) => (
              <li key={r.chave} title={r.arquivo}>{r.texto}</li>
            ))}
          </ul>
          <p>Depois de revisar: <code>npm run compendio:revisado -- {"<chave>"}</code></p>
        </details>
      )}
      <div className="rv-pn-scroll rv-pn-scroll--comp">
        {(estado.fase === "ocioso" || estado.fase === "carregando") && <EsqueletoLista forma="linha" rotulo="Carregando o livro" />}
        {estado.fase === "erro" && <EstadoErro mensagem={estado.mensagem} />}
        {estado.fase === "pronto" && linhas.length === 0 && <EstadoVazio icone={<BookOpen />} titulo="Livro indisponível" descricao="O livro ainda não foi sincronizado." />}

        {estado.fase === "pronto" && buscando && (
          resultados.length === 0 ? (
            <EstadoVazio icone={<Search />} titulo="Nada encontrado" descricao="Esta busca olha títulos e verbetes. A do texto completo fica dentro do livro." />
          ) : (
            <ul className="rv-pn-lista">
              {resultados.map((r, i) => r.tipo !== "texto" && (
                <LinhaDiretorio
                  key={i}
                  face={<BookOpen size={14} />}
                  nome={r.tipo === "verbete" ? r.titulo : rotuloCapitulo(r.capitulo)}
                  subtitulo={r.tipo === "verbete" ? `Verbete · ${rotuloCapitulo(r.capitulo)}` : r.capitulo.secao}
                  onAbrir={() => onAbrir(r.tipo === "verbete" ? { pageId: r.capitulo.pageId, ancora: r.ancora } : { pageId: r.capitulo.pageId })}
                  testId="painel-compendio-resultado"
                />
              ))}
            </ul>
          )
        )}

        {estado.fase === "pronto" && !buscando && linhas.length > 0 && (() => {
          const retomado = ultimoLido && linhas.find((c) => c.pageId === ultimoLido.pageId);
          const leitura = retomado || grupos[0]?.capitulos[0];
          return (
            <div className="cp-inicio" data-testid="painel-compendio-inicio">
              {leitura && (
                <button type="button" className="cp-ler" onClick={() => onAbrir(retomado ? ultimoLido : { pageId: leitura.pageId })} data-testid="painel-compendio-comecar">
                  <span><b>{retomado ? "Retomar leitura" : "Começar a ler"}</b><small>{leitura.numero != null && `${numero(leitura.numero)} · `}{tituloCapitulo(leitura.titulo)}</small></span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </button>
              )}
              <div className="cp-capa">
                <Image src={cidadeVosek} alt="" fill sizes="360px" className="cp-capa-img" />
                <span className="cp-capa-lema">A ordem é uma fachada</span>
                <b className="cp-capa-titulo">Ruptura</b>
                <span className="cp-capa-pe"><span>Acima, o controle.</span><span>Abaixo, a fagulha.</span></span>
              </div>
              <ul className="cp-partes cp-partes--capas">
                {grupos.map((grupo, i) => {
                  const expandida = parte === grupo.secao;
                  const idCapitulos = `${idPartes}-${i}`;
                  const numerados = sequencia(grupos, i);
                  return (
                    <li key={grupo.secao}>
                      <BotaoParteLivro titulo={grupo.secao} capitulos={grupo.capitulos.length}
                        aberta={expandida} controla={idCapitulos} testId="painel-compendio-parte"
                        capa={grupo.capitulos[0].versaoLivro === "1.5" ? dadosDaParte(grupo.capitulos[0]) : undefined}
                        onClick={() => setParte(atual => atual === grupo.secao ? null : grupo.secao)} />
                      <div id={idCapitulos} className="cp-lista" inert={!expandida}>
                        <ul className="cp-caps" data-testid="painel-compendio-parte-aberta">
                          {grupo.capitulos.map(c => (
                            <li key={c.pageId}>
                              <button type="button" className="cp-cap" onClick={() => onAbrir({ pageId: c.pageId })} data-testid="painel-compendio-capitulo">
                                {numerados && <i>{numero(c.numero)}</i>}{tituloCapitulo(c.titulo)}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })()}
      </div>
      {(podeSincronizar || avisoSync) && <RodapeAcoes>
        {podeSincronizar && (
          <BotaoAba onClick={() => void sincronizar()} desabilitado={sincronizando} titulo="Buscar agora as mudanças do Notion" testId="painel-compendio-sincronizar">
            {sincronizando ? <Loader2 size={13} className="rv-spin" /> : <CloudDownload size={13} />}
          </BotaoAba>
        )}
        {avisoSync && <span className="rv-pn-aviso" role="status" data-testid="painel-compendio-aviso-sync">{avisoSync}</span>}
      </RodapeAcoes>}
    </div>
  );
}

const numero = (n: number | null | undefined) => (n == null ? "··" : String(n).padStart(2, "0"));
/** Faixa de capítulos de uma parte, quando ela continua a numeração do livro (Patch notes recomeça: sem faixa). */
function sequencia(grupos: { capitulos: LinhaCapitulo[] }[], i: number): [number, number] | null {
  const ns = grupos[i].capitulos.map((c) => c.numero).filter((n): n is number => n != null);
  if (!ns.length) return null;
  const ini = Math.min(...ns), fim = Math.max(...ns);
  for (let j = 0; j < i; j++) {
    const ant = grupos[j].capitulos.map((c) => c.numero ?? 0);
    if (ant.length && ini <= Math.max(...ant)) return null;
  }
  return [ini, fim];
}
