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

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, CloudDownload, Loader2 } from "lucide-react";
import cidadeVosek from "../../../../../../content/v12/capas/sylvain-sarrailh-g2-esports.jpg";
import "./compendio-aba.css";
import { BotaoAba, BuscaDiretorio, CabecalhoGrupo, LinhaDiretorio, RodapeAcoes } from "./Diretorio";
import { EsqueletoLista, EstadoErro, EstadoVazio } from "./Estados";
import { listarCapitulosAction, podeSincronizarAction, regrasARevisarAction, sincronizarAgoraAction } from "../_compendio/acoes";
import { agruparPorSecao, buscarNoLivro, rotuloCapitulo, type DestinoLivro, type LinhaCapitulo } from "../_compendio/modelo";

type Estado = { fase: "ocioso" } | { fase: "carregando" } | { fase: "erro"; mensagem: string } | { fase: "pronto"; linhas: LinhaCapitulo[] };

export function CompendioTab({
  campaignId,
  visivel,
  onAbrir,
  fixtureVisual,
}: {
  campaignId: string;
  visivel: boolean;
  onAbrir: (destino: DestinoLivro | null) => void;
  /** Linhas prontas para a galeria de estilos (sem servidor). */
  fixtureVisual?: LinhaCapitulo[];
}) {
  const [estado, setEstado] = useState<Estado>({ fase: "ocioso" });
  const [busca, setBusca] = useState("");
  /** Parte do livro aberta na aba (null = início com capa e partes). */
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
    if (mudou > 0) carregar();
    conferirRegras();
  }

  function carregar() {
    if (fixtureVisual) return setEstado({ fase: "pronto", linhas: fixtureVisual });
    setEstado({ fase: "carregando" });
    void listarCapitulosAction(campaignId).then((r) =>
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

  const linhas = estado.fase === "pronto" ? estado.linhas : [];
  const grupos = useMemo(() => agruparPorSecao(linhas), [linhas]);
  const resultados = useMemo(() => buscarNoLivro(linhas, busca), [linhas, busca]);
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
        {estado.fase === "pronto" && linhas.length === 0 && <EstadoVazio>O livro ainda não foi sincronizado.</EstadoVazio>}

        {estado.fase === "pronto" && buscando && (
          resultados.length === 0 ? (
            <EstadoVazio>Nada encontrado em títulos e verbetes. A busca no texto completo fica dentro do livro.</EstadoVazio>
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
          const aberta = parte ? grupos.findIndex((g) => g.secao === parte) : -1;
          if (aberta < 0) {
            const primeiro = grupos[0]?.capitulos[0];
            return (
              <div className="cp-inicio" data-testid="painel-compendio-inicio">
                <div className="cp-capa">
                  <Image src={cidadeVosek} alt="" fill sizes="360px" className="cp-capa-img" />
                  <span className="cp-capa-lema">A ordem é uma fachada</span>
                  <b className="cp-capa-titulo">Ruptura</b>
                  <span className="cp-capa-pe"><span>Acima, o controle.</span><span>Abaixo, a fagulha.</span></span>
                </div>
                {primeiro && (
                  <button type="button" className="cp-ler" onClick={() => onAbrir({ pageId: primeiro.pageId })} data-testid="painel-compendio-comecar">
                    <span><b>Começar a ler</b><small>{numero(primeiro.numero)} · {titulo(primeiro.titulo)}</small></span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                )}
                <ul className="cp-partes">
                  {grupos.map((g, i) => {
                    return (
                      <li key={g.secao}>
                        <button type="button" className="cp-parte" onClick={() => setParte(g.secao)} data-testid="painel-compendio-parte">
                          <span className="cp-parte-t"><b>{g.secao}</b><small>{g.capitulos.length} {g.capitulos.length === 1 ? "capítulo" : "capítulos"}</small></span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          }
          const g = grupos[aberta];
          const seq = sequencia(grupos, aberta);
          const indice = grupos.slice(0, aberta + 1).filter((_, i) => sequencia(grupos, i)).length;
          return (
            <div className="cp-parte-aberta" data-testid="painel-compendio-parte-aberta">
              <div className="cp-topo">
                {seq && <span className="cp-topo-n" aria-hidden="true">{numero(indice)}</span>}
                <button type="button" className="cp-volta" onClick={() => setParte(null)}><ChevronLeft size={13} aria-hidden="true" />Livro</button>
                <small>{seq ? `Parte ${romano(indice)} · ` : ""}{g.capitulos.length} {g.capitulos.length === 1 ? "capítulo" : "capítulos"}</small>
                <b>{frase(g.secao)}</b>
              </div>
              <ul className="cp-caps">
                {g.capitulos.map((c) => (
                  <li key={c.pageId}>
                    <button type="button" className="cp-cap" onClick={() => onAbrir({ pageId: c.pageId })} data-testid="painel-compendio-capitulo">
                      {seq && <i>{numero(c.numero)}</i>}{titulo(c.titulo)}
                    </button>
                  </li>
                ))}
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
const romano = (n: number) => ["", "I", "II", "III", "IV", "V", "VI"][n] ?? String(n);
const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "os", "as", "em", "no", "na", "à", "ao", "seu", "sua", "ou"]);
/** "CRIANDO SEU REFRATÁRIO" → "Criando seu Refratário" (o livro guarda os títulos em caixa alta). */
function titulo(t: string) {
  return t.toLocaleLowerCase("pt-BR").split(/\s+/).map((p, i) => (i && MINUSCULAS.has(p) ? p : p.charAt(0).toLocaleUpperCase("pt-BR") + p.slice(1))).join(" ");
}
/** "O JOGO EM MOVIMENTO" → "O jogo em movimento". */
function frase(t: string) {
  const m = t.toLocaleLowerCase("pt-BR");
  return m.charAt(0).toLocaleUpperCase("pt-BR") + m.slice(1);
}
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
