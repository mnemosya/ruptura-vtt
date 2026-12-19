"use client";

/**
 * Desenha os blocos de um capítulo no idioma visual do Códex da Forja.
 * A semântica do conversor orienta a hierarquia e as referências.
 */

import { ChevronRight, ChevronsRight, Maximize, Link2 } from "lucide-react";
import { cloneElement, Fragment, type ReactNode } from "react";
import type { BlocoCompendio, TrechoCompendio } from "@/lib/compendio/tipos";
import { candidatosDeReferencia, referenciaDoGuiaDeCriacao, normalizar, textoDe, type DestinoLivro, type IndiceReferencias } from "./modelo";
import { CORES_VERTENTE } from "@/styles/coresVertente";
import { estiloDoCard } from "./enquadramento";


export interface ContextoLeitura {
  termos: IndiceReferencias;
  pageId?: string;
  caminho?: string[];
  emExemplo?: boolean;
  versaoLivro?: "1.2" | "1.5";
  /** Número, título e página-mãe de cada página, para o botão de link de página. */
  paginas: Map<string, { numero: number | null; titulo: string; pai: string | null }>;
  ir: (destino: DestinoLivro) => void;
  /** Verbetes abertos (por âncora). */
  abertos: Set<string>;
  alternar: (ancora: string) => void;
  abrirMochilaNoMercado?: () => void;
  abrirForja?: () => void;
  urlForja?: string;
  /** Abre a imagem em tela cheia. */
  expandir?: (url: string, legenda: string) => void;
  /** Envia um verbete ao chat da mesa. */
  enviar?: (ancora: string) => void;
}

const ordemAlfabetica = new Intl.Collator("pt-BR", { sensitivity: "base" });

function ordenarSubclasses(blocos: BlocoCompendio[]): BlocoCompendio[] {
  const verbetes = blocos.filter(b => b.tipo === "verbete")
    .sort((a, b) => ordemAlfabetica.compare(textoDe(a.titulo), textoDe(b.titulo)));
  let proximoVerbete = 0;
  return blocos.map(bloco => {
    if (bloco.tipo === "verbete") return verbetes[proximoVerbete++];
    if (bloco.tipo !== "tabela" || !bloco.cabecalhoLinha || normalizar(textoDe(bloco.linhas[0]?.[0] ?? [])) !== "subclasse") return bloco;
    const ordem = bloco.linhas.map((_, i) => i).slice(1)
      .sort((a, b) => ordemAlfabetica.compare(textoDe(bloco.linhas[a][0] ?? []), textoDe(bloco.linhas[b][0] ?? [])));
    ordem.unshift(0);
    return {
      ...bloco,
      linhas: ordem.map(i => bloco.linhas[i]),
      origensLinhas: bloco.origensLinhas && ordem.map(i => bloco.origensLinhas![i]),
    };
  });
}

export function Texto({ trechos, ctx, interativo = true, pericia }: { trechos: TrechoCompendio[]; ctx: ContextoLeitura; interativo?: boolean; pericia?: boolean }) {
  return (
    <>
      {trechos.map((t, i) => {
        let no: ReactNode = t.texto;
        if (t.negrito && (!t.termo || ctx.versaoLivro === "1.5")) no = <strong className={t.termo ? undefined : "fj-destaque"}>{no}</strong>;
        if (t.italico) no = <em>{no}</em>;

        const etiqueta = t.termo ? <span className={ctx.versaoLivro === "1.5" ? "fj-livro-termo fj-livro-marca" : "fj-livro-termo"}>{no}</span> : no;
        const destinoDoGuia = interativo && ctx.versaoLivro === "1.5" && (t.negrito || t.termo)
          ? referenciaDoGuiaDeCriacao(t.texto, ctx.termos, ctx.pageId)
          : undefined;
        if (interativo && ctx.versaoLivro === "1.5" && ctx.pageId === "4310a136355281f08064d19b08bde0e5" && normalizar(t.texto).trim() === "forja de refratario" && ctx.abrirForja && ctx.urlForja) {
          no = <a href={ctx.urlForja} className="fj-livro-link" onClick={(e) => {
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            ctx.abrirForja?.();
          }}>{etiqueta}</a>;
        } else if (interativo && t.paginaNotionId) {
          no = <button type="button" className="fj-livro-link" onClick={() => ctx.ir({ pageId: t.paginaNotionId!, ancora: t.fragmento })}>{etiqueta}</button>;
        } else if (interativo && t.url) {
          no = <a className="fj-livro-link" href={t.url} target="_blank" rel="noreferrer noopener">{etiqueta}</a>;
        } else if (destinoDoGuia) {
          no = <button type="button" className={t.termo ? "fj-livro-termo fj-livro-termo--link" : "fj-livro-link"} onClick={() => {
            if (t.texto.trim().toUpperCase() === "MOCHILA MK-I" && ctx.abrirMochilaNoMercado) ctx.abrirMochilaNoMercado();
            else ctx.ir(destinoDoGuia);
          }}>{no}</button>;
        } else if (interativo && t.termo) {
          const destinos = candidatosDeReferencia(t.texto, ctx.termos, { pageId: ctx.pageId, caminho: ctx.caminho, pericia });
          if (destinos.length === 1) no = <button type="button" className="fj-livro-termo fj-livro-termo--link" onClick={() => ctx.ir(destinos[0])} title="Abrir verbete">{no}</button>;
          else no = etiqueta;
        } else {
          no = etiqueta;
        }
        return <Fragment key={i}>{no}</Fragment>;
      })}
    </>
  );
}

/** Cor do card: a da Vertente (mesma paleta dos tokens do mapa); fora disso, o ciano do Códex. */
function corDoCard(titulo: string): string {
  const id = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  return (CORES_VERTENTE as Record<string, string>)[id] ?? "var(--fj-cy)";
}

/** "Dificuldade: Média" → 2 (Fácil 1, Média 2, Difícil 3). */
function nivelDeDificuldade(etiquetas: string[]): number | null {
  const e = etiquetas.find((x) => /^dificuldade/i.test(x));
  if (!e) return null;
  const v = e.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return v.includes("facil") ? 1 : v.includes("media") ? 2 : v.includes("dificil") ? 3 : null;
}

/** Link para outra página do livro, no visual do botão de Códex da Forja (opção B, 04/10/2026). */
function BotaoPagina({ pageId, tituloReserva, ctx, id }: { pageId: string; tituloReserva?: string; ctx: ContextoLeitura; id?: string }) {
  const pagina = ctx.paginas.get(pageId);
  const titulo = pagina?.titulo ?? tituloReserva ?? "Página";
  const selo = pagina?.numero != null ? String(pagina.numero).padStart(2, "0") : titulo.replace(/[^A-Za-zÀ-ÿ ]/g, "").split(/\s+/).filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join("");
  // Capítulo: "Capítulo 8". Subpágina: só o nome da página-mãe ("Mercado Noturno").
  const kicker = pagina?.numero != null ? `Capítulo ${pagina.numero}` : pagina?.pai ?? "Página";
  return (
    <button id={id} type="button" className="fj-livro-pagina-botao" onClick={() => ctx.ir({ pageId })} data-testid="compendio-link-pagina">
      <span className="fj-borda fj-ch fj-livro-pagina-botao__borda">
        <span className="fj-ch fj-livro-pagina-botao__corpo">
          <span className="fj-codex-botao__varredura" />
          <span className="fj-ch-hex fj-livro-pagina-botao__selo">{selo}</span>
          <span className="fj-livro-pagina-botao__texto">
            <span className="fj-mono fj-mono--pequeno fj-mono--am">{kicker}</span>
            <span className="fj-livro-pagina-botao__titulo">{titulo}</span>
          </span>
          <span className="fj-codex-botao__setas" aria-hidden="true"><ChevronsRight className="fj-livro-ico" /></span>
        </span>
      </span>
    </button>
  );
}

/** Botão "Expandir" sobre uma imagem: aparece só no hover (ou com foco do teclado). */
export function BotaoExpandir({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="fj-mapa__expandir fj-livro-expandir" aria-label="Expandir imagem" title="Expandir" data-testid="compendio-expandir-imagem">
      <Maximize className="fj-livro-ico" aria-hidden="true" />
    </button>
  );
}

/**
 * Rótulo de um destaque: o texto inteiro, quando ele é só um título em negrito
 * (o conteúdo vem nos filhos); ou o negrito curto que abre o texto ("Gás arcano:").
 */
function rotuloDoDestaque(trechos: TrechoCompendio[]): { rotulo: string | null; texto: TrechoCompendio[] } {
  const plano = trechos.map((t) => t.texto).join("").trim();
  const primeiro = trechos[0];
  const simples = primeiro?.negrito && !primeiro.termo && !primeiro.paginaNotionId && !primeiro.url;
  if (simples && (primeiro.texto.trimEnd().endsWith(":") ||
    (trechos.length === 1 && /^(?:CANALIZAÇÃO|MANIFESTAÇÃO)$/iu.test(plano)))) {
    return { rotulo: primeiro.texto, texto: trechos.slice(1) };
  }
  return { rotulo: null, texto: trechos };
}

export function Blocos({ blocos, ctx }: { blocos: BlocoCompendio[]; ctx: ContextoLeitura }) {
  return (
    <>
      {blocos.map((b, i) => (
        <Bloco key={b.origem ?? i} b={b} ctx={ctx} />
      ))}
    </>
  );
}

function Bloco({ b, ctx }: { b: BlocoCompendio; ctx: ContextoLeitura }) {
  // Os controles do leitor já oferecem a navegação entre capítulos.
  if (ctx.versaoLivro === "1.5" && b.tipo === "destaque" && b.filhos.length === 0) {
    const [rotulo, destino, ...resto] = b.texto.filter(trecho => trecho.texto.trim());
    if (rotulo && /^(anterior|próximo):$/iu.test(rotulo.texto.trim()) &&
      destino?.paginaNotionId && !destino.fragmento && resto.length === 0) return null;
  }

  const ancora = "ancora" in b ? b.ancora : b.origem;
  const contexto = b.editorial && ancora ? { ...ctx, caminho: [...ctx.caminho ?? [], ancora], emExemplo: ctx.emExemplo || b.editorial.papel === "exemplo" } : ctx;
  const elemento = desenharBloco(b, contexto);
  return b.origem && !("ancora" in b) ? cloneElement(elemento, { id: b.origem }) : elemento;
}

function desenharBloco(b: BlocoCompendio, ctx: ContextoLeitura): React.ReactElement<{ id?: string }> {
  switch (b.tipo) {
    case "titulo": {
      const Tag = (b.editorial ? (["h1", "h2", "h3", "h4"] as const) : (["h2", "h3", "h4", "h5"] as const))[b.nivel - 1];
      const titulo = (
        <Tag id={b.ancora} data-sec className={`fj-livro-titulo fj-livro-titulo--${b.nivel}`}>
          <Texto trechos={b.texto} ctx={ctx} />
        </Tag>
      );
      if (!b.editorial) return titulo;
      return (
        <section className="fj-livro-secao" data-compendio-referencia={!ctx.emExemplo && b.editorial.categoria ? b.ancora : undefined}>
          {titulo}
          {!ctx.emExemplo && b.editorial.categoria && ctx.enviar && <BotaoEnviar ancora={b.ancora} enviar={ctx.enviar} />}
          <Blocos blocos={b.corpo ?? []} ctx={ctx} />
        </section>
      );
    }
    case "paragrafo": {
      const rotuloLocal = b.editorial?.papel === "rotulo-local";
      const texto = <p className={rotuloLocal ? "fj-livro-par fj-livro-par--rotulo" : "fj-livro-par"}><Texto trechos={b.texto} ctx={ctx} /></p>;
      if (!b.editorial && !b.corpo?.length) return texto;
      return (
        <div className="fj-livro-par-bloco" data-compendio-referencia={!ctx.emExemplo && b.editorial?.categoria ? b.origem : undefined}>
          {texto}
          {!ctx.emExemplo && b.editorial?.categoria && b.origem && ctx.enviar && <BotaoEnviar ancora={b.origem} enviar={ctx.enviar} />}
          <Blocos blocos={b.corpo ?? []} ctx={ctx} />
        </div>
      );
    }
    case "lista": {
      const Tag = b.ordenada ? "ol" : "ul";
      return (
        <Tag className={`fj-livro-lista ${b.ordenada ? "fj-livro-lista--num" : ""}`}>
          {b.itens.map((item, i) => (
            <li id={item.origem} key={item.origem ?? i} className="fj-livro-lista__item">
              {!b.ordenada && <span className="fj-regra__marca" aria-hidden="true" />}
              <Texto trechos={item.texto} ctx={ctx} />
              {item.filhos.length > 0 && (
                <div className="fj-livro-lista__filhos">
                  <Blocos blocos={item.filhos} ctx={ctx} />
                </div>
              )}
            </li>
          ))}
        </Tag>
      );
    }
    case "citacao":
      return (
        <blockquote className={ctx.emExemplo || /^exemplos?\b/i.test(b.texto.map(t => t.texto).join("").trim()) ? "fj-livro-exemplo" : "fj-livro-citacao"}>
          <Texto trechos={b.texto} ctx={ctx} />
          {b.filhos.length > 0 && <Blocos blocos={b.filhos} ctx={ctx} />}
        </blockquote>
      );
    case "destaque": {
      // O rótulo é o título do destaque, ou o negrito que abre o texto.
      const doTexto = rotuloDoDestaque(b.texto);
      let filhos = ctx.versaoLivro !== "1.5" && b.filhos[0]?.tipo === "divisor" ? b.filhos.slice(1) : b.filhos;
      // Destaque sem texto que abre com um título: o título vira a lingueta.
      const primeiro = filhos[0];
      const tituloRotulo = !doTexto.rotulo && doTexto.texto.every((t) => !t.texto.trim()) && primeiro?.tipo === "titulo" ? primeiro : null;
      if (tituloRotulo) filhos = [...(tituloRotulo.corpo ?? []), ...filhos.slice(1)];
      // O divisor logo depois do rótulo duplicaria a borda de cima.
      if (filhos[0]?.tipo === "divisor" && (tituloRotulo || doTexto.rotulo)) filhos = filhos.slice(1);
      const rotulo = tituloRotulo ? textoDe(tituloRotulo.texto) : doTexto.rotulo;
      const texto = doTexto.texto;
      // Destaque que só embrulha links de página: o botão já é o destaque.
      if (!rotulo && texto.length === 0 && filhos.length > 0 && filhos.every((f) => f.tipo === "link_pagina")) {
        return <div className="fj-livro-paginas"><Blocos blocos={filhos} ctx={ctx} /></div>;
      }
      // Opção B (13/12/2026): aba chanfrada — caixa de borda fina com canto cortado;
      // o rótulo vira uma lingueta âmbar presa à borda de cima.
      return (
        <div className={`fj-livro-nota ${rotulo ? "" : "fj-livro-nota--sem-rotulo"}`}>
          {rotulo && <span id={tituloRotulo?.ancora} className="fj-livro-nota__nome">{rotulo}</span>}
          <div className="fj-livro-nota__borda">
            <div className="fj-livro-nota__corpo">
              {texto.length > 0 && <p><Texto trechos={texto} ctx={ctx} /></p>}
              {filhos.length > 0 && <Blocos blocos={filhos} ctx={ctx} />}
            </div>
          </div>
        </div>
      );
    }
    case "verbete": {
      const aberto = ctx.abertos.has(b.ancora);
      const nivel = b.editorial?.nivel;
      const Tag = nivel ? (["h1", "h2", "h3", "h4"] as const)[nivel - 1] : null;
      const botao = (
        <button type="button" className="fj-livro-verbete__titulo" aria-expanded={aberto} onClick={() => ctx.alternar(b.ancora)}>
          <ChevronRight className="fj-livro-ico fj-livro-verbete__seta" aria-hidden="true" />
          <span><Texto trechos={b.titulo} ctx={ctx} interativo={false} /></span>
        </button>
      );
      return (
        <section data-sec={b.editorial ? true : undefined} data-compendio-referencia={!ctx.emExemplo && (!b.editorial || b.editorial.categoria) ? b.ancora : undefined} id={b.ancora} className={`fj-livro-verbete ${aberto ? "fj-livro-verbete--aberto" : ""}`}>
          {Tag ? <Tag>{botao}</Tag> : botao}
          {aberto && b.titulo.filter(t => t.paginaNotionId || t.url).map((t, i) => (
            <span className="fj-livro-destino" key={i}>
              <Link2 size={15} aria-hidden="true" />
              <Texto trechos={[t]} ctx={ctx} />
            </span>
          ))}
          {aberto && !ctx.emExemplo && ctx.enviar && (!b.editorial || b.editorial.categoria) && <BotaoEnviar ancora={b.ancora} enviar={ctx.enviar} />}
          {aberto && (
            <div className="fj-livro-verbete__corpo">
              <Blocos blocos={ctx.versaoLivro === "1.5" && /^subclasses de /i.test(textoDe(b.titulo))
                ? ordenarSubclasses(b.filhos)
                : b.filhos} ctx={ctx} />
            </div>
          )}
        </section>
      );
    }
    case "tabela": {
      const colunasDePericia = b.cabecalhoLinha
        ? b.linhas[0]?.map(celula => /^pericias?$/.test(normalizar(celula.map(t => t.texto).join(""))))
        : undefined;
      return (
        <div className="fj-livro-tabela-rolagem" role="region" aria-label="Tabela" tabIndex={0}>
          <table className="fj-livro-tabela">
            <tbody>
              {b.linhas.map((linha, i) => (
                <tr id={b.origensLinhas?.[i]} key={b.origensLinhas?.[i] ?? i}>
                  {linha.map((celula, j) => {
                    const cabecalho = (b.cabecalhoLinha && i === 0) || (b.cabecalhoColuna && j === 0);
                    const Tag = cabecalho ? "th" : "td";
                    return (
                      <Tag key={j} scope={cabecalho ? (b.cabecalhoLinha && i === 0 ? "col" : "row") : undefined}>
                        <Texto trechos={celula} ctx={ctx} pericia={!(b.cabecalhoLinha && i === 0) && colunasDePericia?.[j]} />
                      </Tag>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "imagem":
      return (
        <figure className="fj-livro-figura">
          <div className="fj-livro-figura__moldura">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.url} alt={b.legenda.map((t) => t.texto).join("")} loading="lazy" width={b.largura} height={b.altura} />
            {ctx.expandir && <BotaoExpandir onClick={() => ctx.expandir!(b.url, b.legenda.map((t) => t.texto).join(""))} />}
          </div>
          {b.legenda.length > 0 && (
            <figcaption className="fj-mono fj-mono--pequeno">
              <Texto trechos={b.legenda} ctx={ctx} />
            </figcaption>
          )}
        </figure>
      );
    case "link_pagina":
      return <BotaoPagina pageId={b.paginaNotionId} tituloReserva={b.titulo} ctx={ctx} />;
    case "galeria": {
      // Opção C (04/10/2026): dossiê em duotone na cor da Vertente; a cor some no hover.
      const prefixo = /classe/i.test(b.titulo) ? "C" : /vertente/i.test(b.titulo) ? "V" : (b.titulo.trim()[0] ?? "A").toUpperCase();
      return (
        <div className="fj-livro-galeria" data-testid="compendio-galeria">
          {(ctx.versaoLivro === "1.5" && /^(classes|subclasses|vertentes)(?:$| de )/.test(normalizar(b.titulo))
            ? [...b.itens].sort((a, b) => ordemAlfabetica.compare(a.titulo, b.titulo))
            : b.itens).map((card, k) => {
            const cor = corDoCard(card.titulo);
            const nivel = nivelDeDificuldade(card.etiquetas);
            const outras = card.etiquetas.filter((e) => !/^dificuldade/i.test(e));
            return (
              <button type="button" key={card.pageId} className="fj-livro-card" style={{ "--card-cor": cor } as React.CSSProperties} onClick={() => ctx.ir({ pageId: card.pageId })} data-testid="compendio-card">
                <span className="fj-livro-card__arte">
                  {card.imagem && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={card.imagem} alt="" loading="lazy" style={estiloDoCard(card.pageId, ctx.versaoLivro)} />
                  )}
                  <span className="fj-livro-card__tinta" aria-hidden="true" />
                  <span className="fj-livro-card__varredura" aria-hidden="true" />
                  <span className="fj-livro-card__codigo fj-mono fj-mono--pequeno">{prefixo}-{String(k + 1).padStart(2, "0")} · Arquivo</span>
                  {card.rotulo && <span className="fj-livro-card__rotulo fj-mono fj-mono--pequeno">{card.rotulo}</span>}
                  <span className="fj-livro-card__nome">
                    {card.icone && (/^https?:/.test(card.icone) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={card.icone} alt="" className="fj-livro-card__icone" />
                    ) : (
                      <span className="fj-livro-card__icone" aria-hidden="true">{card.icone}</span>
                    ))}
                    {card.titulo}
                  </span>
                </span>
                <span className="fj-livro-card__fio" aria-hidden="true" />
                <span className="fj-livro-card__texto">
                  {card.descricao && <span className="fj-livro-card__descricao">{card.descricao}</span>}
                  {outras.length > 0 && (
                    <span className="fj-livro-card__etiquetas">{outras.map((e) => <span key={e} className="fj-livro-termo">{e}</span>)}</span>
                  )}
                  <span className="fj-livro-card__rodape">
                    {nivel ? (
                      <span className="fj-livro-card__dificuldade" title={`Dificuldade: ${["Fácil", "Média", "Difícil"][nivel - 1]}`}>
                        <span className="fj-mono fj-mono--pequeno">Dificuldade</span>
                        {[1, 2, 3].map((n) => <span key={n} className={`fj-livro-card__losango ${n <= nivel ? "fj-livro-card__losango--cheio" : ""}`} />)}
                      </span>
                    ) : <span />}
                    <span className="fj-livro-card__abrir">Abrir <ChevronRight className="fj-livro-ico" aria-hidden="true" /></span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      );
    }
    case "divisor":
      return <hr className="fj-livro-divisor" />;
    case "nao_suportado":
      return <p className="fj-livro-aviso fj-mono fj-mono--pequeno">Conteúdo do Notion ainda não suportado ({b.tipoNotion}).</p>;
  }
}

function BotaoEnviar({ ancora, enviar }: { ancora: string; enviar: (ancora: string) => void }) {
  return <button type="button" className="fj-livro-enviar" onClick={() => enviar(ancora)} data-testid="compendio-enviar-verbete">Enviar ao chat</button>;
}
