"use client";

/**
 * Aba Arquivo (PRD do Organizador, Parte 7; prancheta E8-B). O narrador
 * vê a mesma aba como espelho: o que os jogadores receberam e o que está
 * público, sem selos de Novo e Mudou.
 *
 * A aba é a lista: Handouts, PN/PJs, Lugares e Anotações, só com o que
 * esta conta pode ler. Página abre por cima do mapa (aqui); handout abre
 * no leitor de handouts da mesa (`lerNaMesa`), o mesmo do pino e do aviso.
 * Botão direito numa linha: o mesmo menu do Organizador (`MenuContexto`).
 * Novo: nunca aberto. Mudou: editado desde a última leitura.
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, FileText, FileUser, FolderOpen, FolderTree, MapPin, MonitorPlay, PanelRightOpen, Search, Send, X, type LucideIcon } from "lucide-react";
import { BuscaDiretorio } from "./Diretorio";
import { EsqueletoLista } from "./Estados";
import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";
import { lerPaginaArquivo, type LeituraPagina, type PaginaArquivo, type TipoArquivo } from "@/lib/campaign/arquivoActions";
import type { MeuHandout } from "@/lib/campaign/handoutMesaActions";
import { PELES } from "./janelas/organizador/handout/peles";
import { getBrowserSupabaseClient } from "@/lib/supabase/browserClient";
import { iconeDestaque } from "./janelas/organizador/editor/iconesDestaque";
import { urlDaImagem } from "./janelas/organizador/editor/ImagemBloco";
import { MenuContexto, type ItemContexto, type MenuContextoEstado } from "./janelas/organizador/MenuContexto";
import { EVENTO_ABRIR_ORGANIZADOR, EVENTO_LER_HANDOUT, fecharHandoutNaMesa, lerNaMesa, pedirOrganizador, porNoMapa } from "../handouts/mime";
import "../handouts/handouts-mesa.css";
import "./janelas/organizador/organizador.css";
import "./arquivo.css";

const COR = { handout: "#22d3aa", npc: "#ff8a1f", lugar: "#00d4ff", anotacao: "#7f95b3" } as const;
const GRUPOS: { id: "handout" | TipoArquivo; nome: string }[] = [
  { id: "handout", nome: "Handouts" }, { id: "npc", nome: "PN/PJs" }, { id: "lugar", nome: "Lugares" }, { id: "anotacao", nome: "Anotações" },
];
const NOME_TIPO: Record<TipoArquivo, string> = { npc: "PN", lugar: "Lugar", anotacao: "Anotação" };

const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const nomePele = (id: string) => PELES.find((p) => p.id === id)?.nome ?? "Handout";
function quando(iso: string) {
  const d = new Date(iso), hoje = new Date();
  if (d.toDateString() === hoje.toDateString()) return "hoje";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
const tipoDe = (p: PaginaArquivo) => (p.tipo === "npc" ? (p.pj ? "PJ" : "PN") : NOME_TIPO[p.tipo]);

/** A área do mapa: da esquerda até o painel lateral. */
function areaDoMapa() {
  const painel = document.querySelector(".rv-painel")?.getBoundingClientRect();
  return painel && painel.left > 200 ? painel.left : window.innerWidth;
}

const lista = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}` : n[0] ?? "");

const FALHA_REDE = { ok: false as const, error: "Falha de rede ao abrir o Arquivo." };

type Linha = { id: string; nome: string; meta: string; novo: boolean; mudou: boolean; nivel: number; handout?: MeuHandout };

export function ArquivoTab({ campaignId, ehNarrador, visivel, onNovos, onAbrirFicha }: {
  campaignId: string;
  ehNarrador: boolean;
  visivel: boolean;
  /** Quantos itens nunca abertos, para o selo da aba. */
  onNovos: (n: number) => void;
  onAbrirFicha?: (id: string) => void;
}) {
  const [paginas, setPaginas] = useState<PaginaArquivo[]>([]);
  const [handouts, setHandouts] = useState<MeuHandout[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<LeituraPagina | null>(null);
  const [sel, setSel] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const [p, h] = await Promise.all([
      lerDaMesa(campaignId, "arquivo"),
      lerDaMesa(campaignId, ehNarrador ? "handoutsDaMesa" : "meusHandouts"),
    ]).catch(() => [FALHA_REDE, FALHA_REDE] as const);
    if (p.ok) setPaginas(p.data);
    if (h.ok) setHandouts(h.data);
    setErro(!p.ok ? p.error : !h.ok ? h.error : null);
    setCarregou(true);
  }, [campaignId, ehNarrador]);

  useEffect(() => { void carregar(); }, [carregar]);
  useEffect(() => { if (visivel) void carregar(); }, [visivel, carregar]);

  // Narrador: a lista acompanha as entregas feitas com a aba aberta. O
  // jogador já tem este canal em HandoutsNaMesa, que o narrador não assina.
  useEffect(() => {
    if (!ehNarrador) return;
    const client = getBrowserSupabaseClient();
    const canal = client?.channel(`campaign:${campaignId}:vtt:handouts`, { config: { private: true } })
      .on("broadcast", { event: "handout" }, () => void carregar())
      .subscribe();
    return () => { if (canal && client) void client.removeChannel(canal); };
  }, [campaignId, ehNarrador, carregar]);

  // Handout aberto em qualquer lugar da mesa (pino, aviso) deixa de ser novo.
  useEffect(() => {
    const visto = (e: Event) => {
      const id = (e as CustomEvent<{ entryId: string }>).detail?.entryId;
      if (id) setHandouts((hs) => hs.map((h) => (h.entryId === id ? { ...h, visto: true } : h)));
      window.setTimeout(() => void carregar(), 1500);
    };
    window.addEventListener(EVENTO_LER_HANDOUT, visto);
    return () => window.removeEventListener(EVENTO_LER_HANDOUT, visto);
  }, [carregar]);

  const novos = ehNarrador ? 0 : paginas.filter((p) => p.novo).length + handouts.filter((h) => !h.visto).length;
  useEffect(() => { onNovos(novos); }, [novos, onNovos]);

  const porId = useMemo(() => new Map(paginas.map((p) => [p.id, p])), [paginas]);

  const abrirPagina = useCallback(async (id: string) => {
    setSel(id);
    const r = await lerPaginaArquivo(campaignId, id);
    if (!r.ok) { setErro(r.error); return; }
    // Uma leitura por vez: a página nova toma o lugar do handout aberto.
    fecharHandoutNaMesa();
    setAberta(r.data);
    setPaginas((ps) => ps.map((p) => (p.id === id ? { ...p, novo: false, mudou: false } : p)));
  }, [campaignId]);

  const fechar = useCallback(() => { setAberta(null); setSel(null); }, []);

  const abrirLinha = (it: Linha) => {
    if (!it.handout) { void abrirPagina(it.id); return; }
    fechar();
    setHandouts((hs) => hs.map((h) => (h.entryId === it.id ? { ...h, visto: true } : h)));
    lerNaMesa(it.handout.entryId, it.handout.modo);
  };

  // ── Botão direito ───────────────────────────────────────────────
  const [ctx, setCtx] = useState<(MenuContextoEstado & { id: string }) | null>(null);
  const linhaCtx = useRef<HTMLElement | null>(null);
  const fecharCtx = useCallback(() => { setCtx(null); linhaCtx.current?.focus({ preventScroll: true }); }, []);
  const itensDaLinha = (it: Linha): ItemContexto[] => {
    const ic = (I: LucideIcon) => <I size={16} aria-hidden="true" />;
    const itens: ItemContexto[] = [{ rotulo: "Abrir", icone: ic(PanelRightOpen), acao: () => abrirLinha(it), testid: "arquivo-ctx-abrir" }];
    if (!ehNarrador) return itens;
    const menu = it.handout ? "handout" : porId.get(it.id)?.tipo;
    const ficha = porId.get(it.id)?.fichaId;
    if (ficha && onAbrirFicha) itens.push({ rotulo: "Abrir ficha", icone: ic(FileUser), acao: () => onAbrirFicha(ficha), testid: "arquivo-ctx-ficha" });
    if (menu) itens.push({ rotulo: "Abrir no Organizador", icone: ic(FolderTree), acao: () => pedirOrganizador({ menu, id: it.id }), testid: "arquivo-ctx-organizador" });
    if (it.handout) {
      itens.push({ tipo: "sep" }, { tipo: "titulo", rotulo: "Entregar" },
        { rotulo: "Mostrar ao grupo…", icone: ic(MonitorPlay), acao: () => pedirOrganizador({ menu: "handout", id: it.id, acao: "confirma" }), testid: "arquivo-ctx-mostrar" },
        { rotulo: "Entregar a personagens…", icone: ic(Send), acao: () => pedirOrganizador({ menu: "handout", id: it.id, acao: "pessoas" }), testid: "arquivo-ctx-pessoas" },
        { rotulo: "Colocar no mapa", icone: ic(MapPin), acao: () => porNoMapa(it.id, it.nome), testid: "arquivo-ctx-mapa" });
    }
    return itens;
  };

  const grupos = useMemo(() => {
    const t = normalizar(busca);
    const casa = (titulo: string, corpo = "") => !t || normalizar(titulo).includes(t) || normalizar(corpo).includes(t);
    return GRUPOS.map((g) => {
      let itens: Linha[];
      if (g.id === "handout") {
        itens = handouts.filter((h) => casa(h.titulo)).map((h) => ({
          id: h.entryId, nome: h.titulo, meta: [nomePele(h.pele), h.sessao ? `Sessão ${h.sessao}` : quando(h.em), ehNarrador ? lista(h.com) : ""].filter(Boolean).join(" · "),
          novo: !h.visto, mudou: false, nivel: 0, handout: h,
        }));
      } else {
        const doGrupo = paginas.filter((p) => p.tipo === g.id);
        const linha = (p: PaginaArquivo, nivel: number): Linha => {
          const fora = p.parent_id ? porId.get(p.parent_id) : null;
          return { id: p.id, nome: p.titulo, meta: fora ? `${tipoDe(p)} · ${fora.titulo}` : tipoDe(p), novo: !ehNarrador && p.novo, mudou: !ehNarrador && p.mudou, nivel };
        };
        if (t) itens = doGrupo.filter((p) => casa(p.titulo, p.corpo)).map((p) => linha(p, 0));
        else {
          // Árvore: a de dentro logo abaixo da de fora, recuada.
          itens = [];
          const filhas = (pai: string | null, nivel: number) => {
            for (const p of doGrupo.filter((x) => x.parent_id === pai).sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"))) {
              itens.push(linha(p, nivel));
              if (nivel < 2) filhas(p.id, nivel + 1);
            }
          };
          filhas(null, 0);
        }
      }
      return { ...g, itens };
    }).filter((g) => g.itens.length > 0);
  }, [busca, ehNarrador, handouts, paginas, porId]);

  const vazio = carregou && !handouts.length && !paginas.length;

  return (
    <div className="arq" data-testid="arquivo">
      <div className="arq-busca rv-pn-linha-busca">
        <BuscaDiretorio valor={busca} onMudar={setBusca} rotulo="Buscar no arquivo" placeholder="Buscar no arquivo…" testId="arquivo-busca" />
      </div>
      {ehNarrador ? (
        <div className="arq-organizador">
          <button type="button" className="botao botao--laranja botao--tonal botao--largo" data-testid="arquivo-abrir-organizador" onClick={() => window.dispatchEvent(new Event(EVENTO_ABRIR_ORGANIZADOR))}>
            <FolderTree size={18} strokeWidth={1.6} aria-hidden="true" />
            <span>Organizador</span>
          </button>
        </div>
      ) : null}
      <div className="arq-lista">
        {!carregou ? <EsqueletoLista forma="linha" rotulo="Carregando o arquivo" testId="arquivo-carregando" /> : null}
        {erro ? <p className="arq-aviso" role="alert">{erro}</p> : null}
        {vazio && !erro ? (
          <VazioArquivo icone={FolderOpen} titulo={ehNarrador ? "Nada com os jogadores" : "Arquivo vazio"} testId="arquivo-vazio">
            {ehNarrador ? "O que você mostrar, entregar ou tornar público aparece aqui." : "O que o narrador mostrar, entregar ou tornar público aparece aqui."}
          </VazioArquivo>
        ) : null}
        {carregou && !vazio && busca && !grupos.length ? (
          <VazioArquivo icone={Search} titulo="Nenhum resultado" testId="arquivo-sem-resultado">Tente buscar por outro nome.</VazioArquivo>
        ) : null}
        {grupos.map((g) => (
          <Fragment key={g.id}>
            <div className="arq-grupo">
              <span className="arq-losango" style={{ background: COR[g.id] }} />
              <span>{g.nome}</span>
              <i />
            </div>
            {g.itens.map((it) => (
              <button key={it.id} type="button" className={`arq-row${sel === it.id || ctx?.id === it.id ? " on" : ""}`} aria-current={sel === it.id ? "true" : undefined}
                style={{ paddingLeft: 12 + it.nivel * 16 }} data-testid="arquivo-item" data-id={it.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  linhaCtx.current = e.currentTarget;
                  setCtx({ id: it.id, x: e.clientX, y: e.clientY, titulo: it.nome, itens: itensDaLinha(it) });
                }}
                onClick={() => abrirLinha(it)}>
                <span className="arq-barra" style={{ background: COR[g.id] }} />
                <span className="arq-row-txt">
                  <span className="arq-nome">{it.nome}</span>
                  <span className="arq-meta">
                    {it.novo ? <span className="arq-novo" data-testid="arquivo-novo">Novo</span> : null}
                    {it.mudou ? <span className="arq-mud" data-testid="arquivo-mudou">Mudou</span> : null}
                    <span className="arq-meta-t">{it.meta}</span>
                  </span>
                </span>
              </button>
            ))}
          </Fragment>
        ))}
      </div>
      {ctx ? createPortal(<div className="og arq-ctx"><MenuContexto estado={ctx} onFechar={fecharCtx} /></div>, document.body) : null}
      {aberta ? (
        <LeituraArquivo key={aberta.id} pagina={ehNarrador ? { ...aberta, mudou: false } : aberta} paginas={paginas} porId={porId} campaignId={campaignId} onAbrir={(id) => void abrirPagina(id)} onFechar={fechar} />
      ) : null}
    </div>
  );
}

/** O mesmo vazio da aba Personagens (`.rv-pn-personagens-vazio`, em painel.css). */
function VazioArquivo({ icone: Icone, titulo, testId, children }: { icone: LucideIcon; titulo: string; testId: string; children: ReactNode }) {
  return (
    <div className="rv-pn-personagens-vazio" data-testid={testId}>
      <div className="rv-pn-personagens-vazio-texto" role="status">
        <span className="rv-pn-personagens-vazio-icone" aria-hidden="true">
          <Icone size={22} strokeWidth={1.5} />
        </span>
        <strong>{titulo}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}

// ── Leitura por cima do mapa ─────────────────────────────────────────

export function LeituraArquivo({ pagina, paginas, porId, campaignId, onAbrir, onFechar }: {
  pagina: LeituraPagina;
  paginas: PaginaArquivo[];
  porId: Map<string, PaginaArquivo>;
  campaignId: string;
  onAbrir: (id: string) => void;
  onFechar: () => void;
}) {
  const [largura, setLargura] = useState(() => areaDoMapa());
  const rolagem = useRef<HTMLDivElement>(null);
  const fecharRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onFechar(); } };
    const mede = () => setLargura(areaDoMapa());
    window.addEventListener("keydown", esc, true);
    window.addEventListener("resize", mede);
    return () => { window.removeEventListener("keydown", esc, true); window.removeEventListener("resize", mede); };
  }, [onFechar]);
  useEffect(() => { rolagem.current?.scrollTo({ top: 0 }); fecharRef.current?.focus({ preventScroll: true }); }, [pagina.id]);

  const resumo = porId.get(pagina.id);
  const fora = resumo?.parent_id ? porId.get(resumo.parent_id) : null;
  const tag = resumo ? (fora ? `${tipoDe(resumo)} · dentro de ${fora.titulo}` : tipoDe(resumo)) : NOME_TIPO[pagina.tipo];
  const cor = COR[pagina.tipo];
  const filhas = paginas.filter((p) => p.parent_id === pagina.id);
  const alterados = new Set(pagina.alterados);
  const blocos = (pagina.blocos?.content ?? []) as No[];
  const ctx: Ctx = { campaignId, porId, onAbrir };

  return createPortal(
    <div className="hm arq-leitura-raiz">
      <div className="hm leitura-fundo" style={{ width: largura, height: "100vh" }} onClick={onFechar} />
      <div ref={rolagem} className="arq-leitura" role="dialog" aria-modal="true" aria-label={pagina.titulo} style={{ width: largura }} data-testid="arquivo-leitura" data-id={pagina.id}
        onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
        <div className="arq-leitura-fechar" style={{ left: largura - 28 }}>
          <span className="kbd">Esc</span>
          <button ref={fecharRef} type="button" className="u quad" aria-label="Fechar" data-testid="arquivo-leitura-fechar" onClick={onFechar}>
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        <article className="arq-doc">
          <div className="tag" style={{ color: cor }}>{tag}</div>
          <h1>{pagina.titulo}</h1>
          {pagina.mudou && alterados.size ? (
            <div className="arq-faixa" data-testid="arquivo-faixa-mudou"><span className="arq-mud">Mudou</span>O narrador mudou o trecho marcado desde a última vez que você leu.</div>
          ) : null}
          <div className="arq-corpo">
            {blocos.map((b, i) => (
              <div key={i} className={alterados.has(i) && pagina.mudou ? "arq-alterado" : undefined} data-alterado={alterados.has(i) && pagina.mudou ? "" : undefined}>
                {bloco(b, ctx, `${i}`)}
              </div>
            ))}
          </div>
          {filhas.length ? (
            <>
              <Secao nome={pagina.tipo === "lugar" ? "Lugares aqui dentro" : "Páginas aqui dentro"} />
              <div className="arq-chips">
                {filhas.map((f) => (
                  <button key={f.id} type="button" className="u arq-chip" onClick={() => onAbrir(f.id)}>
                    {f.tipo === "lugar" ? <MapPin size={14} strokeWidth={1.8} aria-hidden="true" /> : <FileText size={14} strokeWidth={1.8} aria-hidden="true" />}{f.titulo}
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {pagina.mencionadaEm.length ? (
            <>
              <Secao nome="Mencionada em" n={pagina.mencionadaEm.length} />
              {pagina.mencionadaEm.map((m) => (
                <button key={m.id} type="button" className="arq-row arq-row--men" onClick={() => onAbrir(m.id)} data-testid="arquivo-mencionada-em">
                  <span className="arq-row-txt">
                    <span className="arq-nome" style={{ fontSize: 12 }}>{porId.get(m.id)?.titulo ?? m.titulo}</span>
                    <span className="arq-meta"><span className="arq-meta-t">{porId.get(m.id) ? tipoDe(porId.get(m.id)!) : NOME_TIPO[m.tipo]}</span></span>
                  </span>
                  <ChevronRight size={14} strokeWidth={2} aria-hidden="true" style={{ color: "#7f95b3" }} />
                </button>
              ))}
            </>
          ) : null}
        </article>
      </div>
    </div>,
    document.body,
  );
}

function Secao({ nome, n }: { nome: string; n?: number }) {
  return (
    <div className="arq-secao">
      <span>{nome}</span>
      {n ? <span className="arq-secao-n">{n}</span> : null}
      <i />
    </div>
  );
}

// ── Documento só de leitura (JSON do editor de blocos) ──────────────

type No = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: No[] };
type Ctx = { campaignId: string; porId: Map<string, PaginaArquivo>; onAbrir: (id: string) => void };

function inline(nos: No[] | undefined, ctx: Ctx, k: string): ReactNode[] {
  return (nos ?? []).map((n, i) => {
    const key = `${k}.${i}`;
    if (n.type === "hardBreak") return <br key={key} />;
    if (n.type === "mencao") {
      const id = String(n.attrs?.id ?? "");
      const alvo = n.attrs?.alvo === "pagina" ? ctx.porId.get(id) : undefined;
      // Só vira link o que o jogador pode ler (regra 4.6); cena é texto (4.9).
      if (alvo) return <button key={key} type="button" className="arq-men" onClick={() => ctx.onAbrir(id)} data-testid="arquivo-mencao">{alvo.titulo}</button>;
      return <span key={key} data-testid="arquivo-mencao-texto">{String(n.attrs?.nome ?? "")}</span>;
    }
    if (n.type !== "text") return <Fragment key={key}>{inline(n.content, ctx, key)}</Fragment>;
    let el: ReactNode = n.text ?? "";
    for (const m of n.marks ?? []) {
      if (m.type === "bold") el = <strong>{el}</strong>;
      else if (m.type === "italic") el = <em>{el}</em>;
      else if (m.type === "strike") el = <s>{el}</s>;
      else if (m.type === "underline") el = <u>{el}</u>;
      else if (m.type === "code") el = <code>{el}</code>;
      else if (m.type === "link") el = <a href={String(m.attrs?.href ?? "")} target="_blank" rel="noreferrer noopener">{el}</a>;
    }
    return <Fragment key={key}>{el}</Fragment>;
  });
}

function bloco(n: No, ctx: Ctx, k: string): ReactNode {
  const filhos = () => (n.content ?? []).map((c, i) => <Fragment key={i}>{bloco(c, ctx, `${k}.${i}`)}</Fragment>);
  switch (n.type) {
    case "paragraph": return <p>{inline(n.content, ctx, k)}</p>;
    case "heading": {
      const nivel = Number(n.attrs?.level ?? 2);
      return nivel <= 1 ? <h2>{inline(n.content, ctx, k)}</h2> : <div className="arq-h"><span>{inline(n.content, ctx, k)}</span><i /></div>;
    }
    case "bulletList": return <ul>{filhos()}</ul>;
    case "orderedList": return <ol>{filhos()}</ol>;
    case "taskList": return <ul className="arq-tarefas">{filhos()}</ul>;
    case "listItem": return <li>{filhos()}</li>;
    case "taskItem": return <li data-feita={n.attrs?.checked ? "" : undefined}><span className="arq-caixa" aria-label={n.attrs?.checked ? "Feito" : "Por fazer"} />{filhos()}</li>;
    case "blockquote": return <blockquote>{filhos()}</blockquote>;
    case "destaque": {
      const { Icone, nome } = iconeDestaque(n.attrs?.icone);
      return <aside className="arq-destaque"><Icone size={18} role="img" aria-label={nome} /><div>{filhos()}</div></aside>;
    }
    case "codeBlock": return <pre><code>{(n.content ?? []).map((c) => c.text ?? "").join("")}</code></pre>;
    case "horizontalRule": return <hr />;
    case "imagem": return <ImagemLeitura campaignId={ctx.campaignId} assetId={(n.attrs?.assetId as string) ?? null} legenda={String(n.attrs?.legenda ?? "")} tamanho={String(n.attrs?.tamanho ?? "g")} />;
    case "table": return <div className="arq-tabela"><table><tbody>{filhos()}</tbody></table></div>;
    case "tableRow": return <tr>{filhos()}</tr>;
    case "tableHeader": return <th>{filhos()}</th>;
    case "tableCell": return <td>{filhos()}</td>;
    case "details": {
      const [resumo, conteudo] = n.content ?? [];
      return <details className="arq-details"><summary>{inline(resumo?.content, ctx, `${k}.s`)}</summary>{(conteudo?.content ?? []).map((c, i) => <Fragment key={i}>{bloco(c, ctx, `${k}.c${i}`)}</Fragment>)}</details>;
    }
    default: return n.content ? <>{filhos()}</> : null;
  }
}

function ImagemLeitura({ campaignId, assetId, legenda, tamanho }: { campaignId: string; assetId: string | null; legenda: string; tamanho: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    if (assetId) void urlDaImagem(campaignId, assetId).then((u) => { if (vivo) setUrl(u); });
    return () => { vivo = false; };
  }, [campaignId, assetId]);
  if (!assetId) return null;
  return (
    <figure className="arq-imagem" data-tamanho={tamanho}>
      <div className="arq-imagem-quadro">{url ? <img src={url} alt={legenda} /> : null}</div>
      {legenda ? <figcaption>{legenda}</figcaption> : null}
    </figure>
  );
}
