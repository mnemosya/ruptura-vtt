"use client";

/**
 * Compêndio: o livro de RUPTURA (sincronizado do Notion) num modal
 * com o visual do Códex da Forja. Índice do livro à esquerda, leitura à
 * direita, busca e "voltar" no cabeçalho.
 * Ver docs/product/PLANO_COMPENDIO_NOTION.md, Fase 2.
 */

import { ChevronLeft, ChevronRight, PanelLeftClose, PanelLeftOpen, Search, TableOfContents, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { VERSAO_ATUAL_COMPENDIO, type BlocoCompendio, type CapituloCompendio } from "@/lib/compendio/tipos";
import { CabecalhoCodex, Shell, useIndiceAtivo } from "@/features/forja/Codex";
import { Key, Mono } from "@/features/forja/ui";
import { oxanium } from "@/styles/oxanium";
import { useCamada } from "@/hooks/camadas";
import "@/features/forja/forja.css";
import "./compendio.css";
import { enviarSelecaoAoChatAction, enviarTrechoAoChatAction } from "./acoes";
import { lerCapitulo, lerLinhas, lerTextos, livroGuardado } from "./livroEmMemoria";
import { BotaoExpandir, Blocos, type ContextoLeitura } from "./Blocos";
import { dadosDaParte, SumarioLivro } from "./SumarioLivro";
import { BotaoParteLivro } from "./BotaoParteLivro";
import { BotaoRetomarLivro, CapaLivro, HeroCapaLivro } from "./CapaLivro";
import { imagensDoCapitulo, PAGINA_BRAXUS_V12, posicaoDaCapa } from "./enquadramento";
import {
  agruparPorSecao,
  tituloCapitulo,
  capituloRaiz,
  buscarNoLivro,
  indiceDeReferencias,
  indiceDoCapitulo,
  rotuloCapitulo,
  separarAbertura,
  vizinhos,
  type DestinoLivro,
  type LinhaCapitulo,
  type TrechoBuscaLivro,
} from "./modelo";
import { localizarAncora, resolverCorrespondencia } from "@/lib/compendio/referencias";
import { ehEnter } from "@/components/ui/teclado";
import { gravarUltimoLido, ultimoLidoNoLivro } from "./ultimoLido";

const SEM_ABERTOS = new Set<string>();

export function LivroCodex({ campaignId, inicial, buscaInicial = "", versao, abrirMochilaNoMercado, abrirForja, onClose }: { campaignId: string | null; inicial?: DestinoLivro | null; buscaInicial?: string; versao?: "1.2"; abrirMochilaNoMercado?: () => void; abrirForja?: () => void; onClose: () => void }) {
  const [montado, setMontado] = useState(false);
  const [fechando, setFechando] = useState(false);
  const solicitarFechamento = useCallback(() => setFechando(true), []);
  useEffect(() => setMontado(true), []);
  if (!montado) return null;
  return createPortal(
    <Shell className="fj-shell--livro" rotulo="Compêndio de RUPTURA" onClose={solicitarFechamento} fechando={fechando} onSaidaConcluida={onClose}>
      <Livro campaignId={campaignId} inicial={inicial ?? null} buscaInicial={buscaInicial} versao={versao} abrirMochilaNoMercado={abrirMochilaNoMercado} abrirForja={abrirForja} onClose={solicitarFechamento} />
    </Shell>,
    document.body,
  );
}

type PaginaLivro = DestinoLivro | "introducao" | null;

function Livro({ campaignId, inicial, buscaInicial, versao, abrirMochilaNoMercado, abrirForja, onClose }: { campaignId: string | null; inicial: DestinoLivro | null; buscaInicial: string; versao?: "1.2"; abrirMochilaNoMercado?: () => void; abrirForja?: () => void; onClose?: () => void }) {
  // Reabrir começa do que já foi lido, sem tela de carregamento.
  const [guardado] = useState(() => livroGuardado(versao));
  const [linhas, setLinhas] = useState<LinhaCapitulo[] | null>(guardado.linhas);
  const [erro, setErro] = useState<string | null>(null);
  const [pedido, setAtual] = useState<PaginaLivro>(inicial);
  const correspondencias = useMemo(() => linhas?.flatMap((l) => l.correspondencias ?? []) ?? [], [linhas]);
  const atual = useMemo(() => pedido && pedido !== "introducao" ? resolverCorrespondencia(pedido, correspondencias) : null, [pedido, correspondencias]);
  const [navegou, setNavegou] = useState(false);
  const [historico, setHistorico] = useState<PaginaLivro[]>([]);
  const [ultimoLido, setUltimoLido] = useState<DestinoLivro | null>(null);
  const [capitulos, setCapitulos] = useState<Map<string, CapituloCompendio>>(guardado.capitulos);
  const [carregando, setCarregando] = useState(false);
  const [busca, setBusca] = useState(buscaInicial);
  const [textos, setTextos] = useState<Map<string, TrechoBuscaLivro[]> | undefined>(guardado.textos);
  const pedindoTextos = useRef(false);
  const [abertosPorPagina, setAbertosPorPagina] = useState<Map<string, Set<string>>>(new Map());
  const pageIdAtual = atual?.pageId;
  const abertos = (pageIdAtual && abertosPorPagina.get(pageIdAtual)) || SEM_ABERTOS;
  const setAbertos = useCallback((alterar: (antes: Set<string>) => Set<string>) => {
    if (!pageIdAtual) return;
    setAbertosPorPagina((mapa) => {
      const antes = mapa.get(pageIdAtual) ?? SEM_ABERTOS;
      const depois = alterar(antes);
      return depois === antes ? mapa : new Map(mapa).set(pageIdAtual, depois);
    });
  }, [pageIdAtual]);
  const [avisoEnvio, setAvisoEnvio] = useState<string | null>(null);

  /** No celular o índice vira gaveta e a busca abre por um botão (desktop: sempre visíveis). */
  const [indiceAberto, setIndiceAberto] = useState(false);
  const versaoLivro = linhas?.length ? linhas[0].versaoLivro ?? "1.2" : versao ?? VERSAO_ATUAL_COMPENDIO;
  const livroV15 = versaoLivro === "1.5";
  const vendoSumario = livroV15 && pedido === null;
  const nomeCapa = vendoSumario ? "Sumário" : "Introdução";
  const grupos = useMemo(() => agruparPorSecao(linhas ?? []), [linhas]);
  const [indiceRecolhido, setIndiceRecolhido] = useState(false);
  const [parteAberta, setParteAberta] = useState<string | null>(null);
  const idPartes = useId();
  const [secoesExpandidas, setSecoesExpandidas] = useState<Map<string, boolean>>(() => new Map());
  const [errosDoIndice, setErrosDoIndice] = useState<Map<string, string>>(() => new Map());
  const [buscaAberta, setBuscaAberta] = useState(!!buscaInicial);
  const campoBusca = useRef<HTMLInputElement>(null);
  const indiceRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!indiceAberto) return;
    indiceRef.current?.querySelector(".fj-indice__item--ativo")?.scrollIntoView({ block: "center" });
  }, [indiceAberto]);

  /** Imagem aberta em tela cheia ("Expandir"). */
  const [ampliada, setAmpliada] = useState<{ url: string; legenda: string; espelhada?: boolean } | null>(null);

  /** Menu de contexto sobre uma seleção (só na mesa: fora dela não há chat). */
  const [menuSelecao, setMenuSelecao] = useState<{ x: number; y: number; texto: string; ancora: string | null } | null>(null);

  function abrirMenuSelecao(e: React.MouseEvent) {
    if (!campaignId || !atual) return;
    const sel = window.getSelection();
    const texto = sel?.toString().trim() ?? "";
    const no = sel?.anchorNode ?? null;
    // Sem seleção dentro do livro: fica o menu normal do navegador.
    if (!texto || !no || !scroller.current?.contains(no)) return;
    e.preventDefault();
    const el = no.nodeType === Node.ELEMENT_NODE ? (no as Element) : no.parentElement;
    const ancora = el?.closest("[data-compendio-referencia]")?.getAttribute("data-compendio-referencia") ?? null;
    setMenuSelecao({ x: e.clientX, y: e.clientY, texto, ancora });
  }

  async function enviarSelecao() {
    const m = menuSelecao;
    setMenuSelecao(null);
    if (!m || !campaignId || !atual) return;
    setAvisoEnvio("Enviando trecho…");
    const r = await enviarSelecaoAoChatAction(campaignId, atual.pageId, m.ancora, m.texto);
    setAvisoEnvio(r.ok ? "Trecho enviado ao chat" : r.erro ?? "Falha ao enviar.");
    window.setTimeout(() => setAvisoEnvio(null), 3500);
  }

  // O menu fecha com clique fora, rolagem ou troca de página.
  useEffect(() => {
    if (!menuSelecao) return;
    const fechar = () => setMenuSelecao(null);
    const fora = (ev: MouseEvent) => { if (!(ev.target as Element | null)?.closest?.(".fj-livro-menu")) fechar(); };
    window.addEventListener("mousedown", fora);
    window.addEventListener("wheel", fechar, { passive: true });
    window.addEventListener("resize", fechar);
    return () => {
      window.removeEventListener("mousedown", fora);
      window.removeEventListener("wheel", fechar);
      window.removeEventListener("resize", fechar);
    };
  }, [menuSelecao]);
  useEffect(() => setMenuSelecao(null), [atual]);

  async function enviarAoChat(pageId: string, ancora: string | null) {
    if (!campaignId) return;
    setAvisoEnvio("Enviando…");
    const r = await enviarTrechoAoChatAction(campaignId, pageId, ancora);
    setAvisoEnvio(r.ok ? "Enviado ao chat" : r.erro ?? "Falha ao enviar.");
    window.setTimeout(() => setAvisoEnvio(null), 3000);
  }

  useEffect(() => {
    let vivo = true;
    void lerLinhas(campaignId, versao).then((r) => {
      if (!vivo) return;
      if ((!r.ok || !r.dados) && guardado.linhas) return;
      if (!r.ok || !r.dados) return setErro(r.erro ?? "Não foi possível carregar o Compêndio.");
      setLinhas(r.dados);
      // Sem destino pedido, a capa abre primeiro. O último capítulo aparece no botão de retomada.
      setUltimoLido(ultimoLidoNoLivro(r.dados));
    });
    return () => { vivo = false; };
  }, [campaignId, versao, guardado]);

  const capituloGuardado = atual ? capitulos.get(atual.pageId) ?? null : null;
  const capitulo = useMemo(() => capituloGuardado ? imagensDoCapitulo(capituloGuardado) : null, [capituloGuardado]);
  const capaEspelhada = capitulo?.notionPageId === "4310a136355281eab4b9c659688555f5"; // Máquinas Autônomas

  useEffect(() => {
    if (atual && capitulo) {
      gravarUltimoLido(atual, capitulo.versaoLivro);
      setUltimoLido(atual);
    }
  }, [atual, capitulo]);

  useEffect(() => {
    if (!linhas || !atual || capitulos.has(atual.pageId)) return;
    let vivo = true;
    setCarregando(true);
    void lerCapitulo(campaignId, atual.pageId, versao).then((r) => {
      if (!vivo) return;
      setCarregando(false);
      if (!r.ok || !r.dados) return setErro(r.erro ?? "Não foi possível abrir o capítulo.");
      setErro(null);
      setCapitulos((m) => new Map(m).set(atual.pageId, r.dados!));
    });
    return () => { vivo = false; };
  }, [atual, capitulos, campaignId, linhas, versao]);

  // Numa subpágina, o índice mostra a árvore do capítulo raiz: carrega o raiz também.
  const raizAtual = atual && linhas ? capituloRaiz(linhas, atual.pageId) : null;
  useEffect(() => {
    if (!raizAtual || raizAtual === atual?.pageId || capitulos.has(raizAtual)) return;
    let vivo = true;
    void lerCapitulo(campaignId, raizAtual, versao).then((r) => {
      if (vivo && r.ok && r.dados) setCapitulos((m) => new Map(m).set(raizAtual, r.dados!));
    });
    return () => { vivo = false; };
  }, [raizAtual, atual, capitulos, campaignId, versao]);

  // A busca no texto corrido só carrega o livro inteiro na primeira vez que alguém procura.
  useEffect(() => {
    if (busca.trim().length < 2 || textos || pedindoTextos.current) return;
    pedindoTextos.current = true;
    void lerTextos(campaignId, versao).then((lidos) => {
      if (lidos) setTextos(lidos);
    });
  }, [busca, textos, campaignId, versao]);

  const { scroller, active } = useIndiceAtivo(capitulo?.notionPageId ?? null);
  // Esc pela pilha de camadas. O livro inteiro é a camada do `Shell`
  // (fecha o Compêndio); a imagem ampliada, o menu de seleção e a gaveta
  // do índice entram por cima dele quando abrem, então cada Esc fecha
  // só o que está mais em cima, e uma dica aberta sobre o texto fecha
  // antes de tudo.
  const ampliadaRaizRef = useRef<HTMLDivElement>(null);
  useCamada({ aberta: !!ampliada, fechar: () => setAmpliada(null), raiz: ampliadaRaizRef, modal: true });
  useCamada({ aberta: !!menuSelecao, fechar: () => setMenuSelecao(null) });
  useCamada({ aberta: indiceAberto, fechar: () => setIndiceAberto(false) });

  // O foco entra no livro ao abrir: teclado (rolagem, Esc, Tab) passa a valer aqui, não no painel.
  useEffect(() => { scroller.current?.focus({ preventScroll: true }); }, [scroller]);

  const ancoraPendente = useRef<string | null>(null);
  const ancoraLocalizada = useMemo(
    () => capitulo && atual?.ancora ? localizarAncora([...capitulo.abertura ?? [], ...capitulo.blocos], atual.ancora) : null,
    [capitulo, atual?.ancora],
  );

  useEffect(() => {
    ancoraPendente.current = ancoraLocalizada?.ancora ?? null;
    if (ancoraLocalizada) {
      const { abertos: caminho } = ancoraLocalizada;
      setAbertos((s) => caminho.every((ancora) => s.has(ancora)) ? s : new Set([...s, ...caminho]));
    } else {
      scroller.current?.scrollTo({ top: 0 });
    }
  }, [atual, vendoSumario, ancoraLocalizada, scroller, setAbertos]);

  // Rola após os ancestrais recolhíveis entrarem no DOM.
  useEffect(() => {
    if (!ancoraLocalizada || ancoraPendente.current !== ancoraLocalizada.ancora) return;
    if (!ancoraLocalizada.abertos.every((item) => abertos.has(item))) return;
    const alvo = scroller.current?.querySelector(`[id="${CSS.escape(ancoraLocalizada.ancora)}"]`);
    if (!alvo) return;
    ancoraPendente.current = null;
    alvo.scrollIntoView({ block: "start" });
  }, [atual, abertos, ancoraLocalizada, scroller]);

  // Guarda o bloco que está no topo da leitura, para retomar do trecho e não do início do capítulo.
  const versaoDoCapitulo = capitulo?.versaoLivro;
  useEffect(() => {
    const raiz = scroller.current;
    if (!raiz || !pageIdAtual || !capitulo) return;
    const blocos = [...capitulo.abertura ?? [], ...capitulo.blocos];
    let quadro = 0;
    let ultima: string | undefined | null = null;
    const guardar = () => {
      quadro = 0;
      if (ancoraPendente.current) return;
      const topo = raiz.getBoundingClientRect().top + 4;
      // Do último para o primeiro: o bloco mais próximo do topo que o livro sabe reencontrar.
      const ancora = raiz.scrollTop < 4 ? undefined : [...raiz.querySelectorAll<HTMLElement>("[id]")].reverse().find((no) =>
        no.getBoundingClientRect().top <= topo + (parseFloat(getComputedStyle(no).scrollMarginTop) || 0)
        && localizarAncora(blocos, no.id))?.id;
      if (ancora === ultima) return;
      ultima = ancora;
      const destino = { pageId: pageIdAtual, ancora };
      gravarUltimoLido(destino, versaoDoCapitulo);
      setUltimoLido(destino);
    };
    const aoRolar = () => { quadro ||= requestAnimationFrame(guardar); };
    raiz.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      raiz.removeEventListener("scroll", aoRolar);
      cancelAnimationFrame(quadro);
    };
  }, [pageIdAtual, capitulo, versaoDoCapitulo, scroller]);

  const atualRef = useRef<PaginaLivro>(atual);
  atualRef.current = pedido === "introducao" ? pedido : atual;
  const ir = useCallback((destino: PaginaLivro) => {
    setNavegou(true);
    setBusca("");
    setBuscaAberta(false);
    const a = atualRef.current;
    const mesmoCapitulo = a && destino && a !== "introducao" && destino !== "introducao"
      && a.pageId === destino.pageId && a.ancora === destino.ancora;
    if (a !== destino && !mesmoCapitulo) setHistorico((h) => [...h, a]);
    setAtual(destino && destino !== "introducao" ? { ...destino } : destino);
  }, []);
  const voltar = () => {
    const anterior = historico[historico.length - 1];
    if (anterior === undefined) return;
    setNavegou(true);
    setHistorico(historico.slice(0, -1));
    setAtual(anterior && anterior !== "introducao" ? { ...anterior } : anterior);
  };

  const termos = useMemo(() => indiceDeReferencias(linhas ?? []), [linhas]);
  const titulos = useMemo(() => new Map((linhas ?? []).map((c) => [c.pageId, rotuloCapitulo(c)])), [linhas]);
  const paginas = useMemo(() => {
    const porId = new Map((linhas ?? []).map((c) => [c.pageId, c]));
    return new Map((linhas ?? []).map((c) => [c.pageId, { numero: c.numero, titulo: c.titulo, pai: c.paiPageId ? porId.get(c.paiPageId)?.titulo ?? c.secao : null }]));
  }, [linhas]);
  const ctx: ContextoLeitura = {
    termos,
    pageId: atual?.pageId,
    versaoLivro: capitulo?.versaoLivro,
    abrirMochilaNoMercado,
    abrirForja,
    urlForja: campaignId ? `/mesas/${encodeURIComponent(campaignId)}?abrir=forja` : undefined,
    paginas,
    ir,
    abertos,
    expandir: (url, legenda) => setAmpliada({ url, legenda }),
    enviar: campaignId ? (ancora) => atual && void enviarAoChat(atual.pageId, ancora) : undefined,
    alternar: (ancora) => setAbertos((s) => {
      const n = new Set(s);
      if (n.has(ancora)) n.delete(ancora);
      else n.add(ancora);
      return n;
    }),
  };

  const linhaAtual = linhas?.find((c) => c.pageId === atual?.pageId) ?? null;
  const destinoRetomar = (ultimoLido && linhas?.find((c) => c.pageId === ultimoLido.pageId))
    ?? linhas?.find((c) => !c.paiPageId) ?? null;
  const retomar = destinoRetomar ? {
    titulo: rotuloCapitulo(destinoRetomar),
    ultimoLido: destinoRetomar.pageId === ultimoLido?.pageId,
  } : null;
  const onRetomar = () => {
    if (destinoRetomar) ir(ultimoLido?.pageId === destinoRetomar.pageId ? ultimoLido : { pageId: destinoRetomar.pageId });
  };
  const { anterior, proximo } = linhas && atual ? vizinhos(linhas, atual.pageId) : { anterior: null, proximo: null };
  // Na capa, "Próximo" abre o primeiro capítulo.
  const proximoDaBarra = atual ? proximo : linhas?.find((c) => !c.paiPageId) ?? null;
  const resultados = linhas ? buscarNoLivro(linhas, busca, textos) : [];
  const buscando = busca.trim().length >= 2;
  // Com capa, a abertura vai para o herói (ver separarAbertura).
  const braxusV12 = capitulo?.versaoLivro !== "1.5" && capitulo?.notionPageId === PAGINA_BRAXUS_V12;
  const criacaoV15 = capitulo?.versaoLivro === "1.5" && capitulo.notionPageId === "4310a136355281f08064d19b08bde0e5";
  const mundoEmRupturaV15 = capitulo?.versaoLivro === "1.5" && capitulo.notionPageId === "4310a13635528180965de6310cd03dbb";
  const separacao = criacaoV15 && capitulo
    ? separarAbertura([...(capitulo.abertura ?? []), ...capitulo.blocos], 2)
    : capitulo?.abertura?.length
    ? { abertura: capitulo.abertura, corpo: capitulo.blocos }
    : capitulo?.capa ? separarAbertura(capitulo.blocos, braxusV12 ? 1 : undefined) : { abertura: [], corpo: capitulo?.blocos ?? [] };
  const indiceTrechoMundo = mundoEmRupturaV15
    ? separacao.corpo.findIndex(bloco => bloco.tipo === "paragrafo" && bloco.texto.map(trecho => trecho.texto).join("").trim().startsWith("Você ainda pode tentar outra coisa."))
    : -1;
  const abertura = indiceTrechoMundo >= 0
    ? [...separacao.abertura, separacao.corpo[indiceTrechoMundo]]
    : separacao.abertura;
  const corpo = indiceTrechoMundo >= 0
    ? separacao.corpo.filter((_, indice) => indice !== indiceTrechoMundo)
    : separacao.corpo;
  function secoesDoCapitulo(pageId: string) {
    const raiz = capitulos.get(pageId);
    if (!raiz) return [];
    const secoes = indiceDoCapitulo([...raiz.abertura ?? [], ...raiz.blocos], raiz.versaoLivro === "1.5")
      .map(entrada => ({ ...entrada, pageId }));
    if (pageId === raizAtual && capitulo?.versaoLivro === "1.5" && capitulo.notionPageId !== pageId) {
      secoes.push(...indiceDoCapitulo([...capitulo.abertura ?? [], ...capitulo.blocos], true).map(entrada => ({
        ...entrada, pageId: capitulo.notionPageId, profundidade: (entrada.profundidade ?? 0) + 1,
      })));
    }
    return secoes;
  }

  async function alternarSecoes(pageId: string, expandido: boolean) {
    setSecoesExpandidas(mapa => new Map(mapa).set(pageId, !expandido));
    if (expandido || capitulos.has(pageId)) return;
    setErrosDoIndice(mapa => {
      const proximos = new Map(mapa);
      proximos.delete(pageId);
      return proximos;
    });
    try {
      const resultado = await lerCapitulo(campaignId, pageId, versao);
      if (!resultado.ok || !resultado.dados) throw new Error(resultado.erro ?? "Não foi possível carregar o índice.");
      const dados = resultado.dados;
      setCapitulos(mapa => new Map(mapa).set(pageId, dados));
    } catch (erro) {
      setErrosDoIndice(mapa => new Map(mapa).set(pageId, erro instanceof Error ? erro.message : "Não foi possível carregar o índice."));
    }
  }

  const ancPendente = capitulo && atual?.ancora && !ancoraLocalizada;

  return (
    <div className="fj-borda fj-ch fj-codex fj-livro" data-entrada-inicial={!navegou || undefined} data-testid="compendio-livro">
      {ampliada && createPortal(
        <div ref={ampliadaRaizRef} className={`fj-root ${oxanium.variable} fj-mapa-grande fj-livro-ampliada`} role="dialog" aria-modal="true" aria-label="Imagem ampliada" onClick={() => setAmpliada(null)} data-testid="compendio-imagem-ampliada">
          <div className="fj-mapa-grande__topo" onClick={(e) => e.stopPropagation()}>
            {ampliada.legenda && <span className="fj-mapa-grande__nome">{ampliada.legenda}</span>}
            <button type="button" onClick={() => setAmpliada(null)} className="fj-fechar fj-mapa-grande__fechar">ESC · Fechar</button>
          </div>
          <div className="fj-mapa-grande__area">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ampliada.url} alt={ampliada.legenda} className={`fj-livro-ampliada__img${ampliada.espelhada ? " fj-livro-imagem--espelhada" : ""}`} onClick={(e) => e.stopPropagation()} />
          </div>
        </div>,
        document.body,
      )}
      {menuSelecao && createPortal(
        <div className={`fj-root ${oxanium.variable}`}>
        <div
          className="fj-livro-menu"
          role="menu"
          style={{ left: Math.min(menuSelecao.x, window.innerWidth - 240), top: Math.min(menuSelecao.y, window.innerHeight - 60) }}
          data-testid="compendio-menu-selecao"
        >
          <button type="button" role="menuitem" className="fj-livro-menu__item" onClick={() => void enviarSelecao()} autoFocus data-testid="compendio-enviar-selecao">
            Enviar trecho ao chat
          </button>
        </div>
        </div>,
        document.body,
      )}
      <div className="fj-ch fj-vidro fj-codex__corpo">
        <CabecalhoCodex
          icone={<span className="fj-ch-hex fj-codex-cab__sigla">{linhaAtual?.numero ?? "RP"}</span>}
          kicker={historico.length > 0 ? (
            <button type="button" className="fj-fechar fj-livro-voltar" onClick={voltar} data-testid="compendio-voltar">
              <ChevronLeft className="fj-livro-ico" aria-hidden="true" /> Voltar
            </button>
          ) : linhaAtual ? `Compêndio · ${linhaAtual.paiPageId ? titulos.get(linhaAtual.paiPageId) ?? linhaAtual.secao : linhaAtual.secao}`
            : `Compêndio · RUPTURA v${versaoLivro}`}
          titulo={linhaAtual?.titulo ?? nomeCapa}
        >
          {ancPendente && <span className="fj-livro-aviso" role="status">O destino desta referência ainda não foi identificado.</span>}
          {avisoEnvio && <span className="fj-mono fj-mono--pequeno fj-mono--am fj-livro-aviso-envio" role="status" data-testid="compendio-aviso-envio">{avisoEnvio}</span>}
          <input
            ref={campoBusca}
            type="search"
            enterKeyHint="search"
            className={`fj-livro-busca ${buscaAberta ? "fj-livro-busca--aberta" : ""}`}
            placeholder="Buscar no livro…"
            aria-label="Buscar no livro"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => { if (ehEnter(e)) e.currentTarget.blur(); }}
            data-testid="compendio-busca"
          />
          <button
            type="button"
            className={`fj-livro-icone fj-livro-so-celular ${buscaAberta ? "fj-livro-icone--on" : ""}`}
            aria-label={buscaAberta ? "Fechar busca" : "Buscar no livro"}
            aria-expanded={buscaAberta}
            onClick={() => {
              if (buscaAberta) { setBuscaAberta(false); setBusca(""); }
              else { setBuscaAberta(true); window.setTimeout(() => campoBusca.current?.focus(), 0); }
            }}
            data-testid="compendio-abrir-busca"
          >
            {buscaAberta ? <IconeFechar /> : <IconeBusca />}
          </button>
          <button
            type="button"
            className="fj-livro-icone fj-livro-so-desktop"
            aria-label={indiceRecolhido ? "Mostrar índice" : "Esconder índice"}
            title={indiceRecolhido ? "Mostrar índice" : "Esconder índice"}
            aria-expanded={!indiceRecolhido}
            aria-controls="compendio-indice"
            onClick={() => setIndiceRecolhido(recolhido => !recolhido)}
            data-testid="compendio-alternar-indice"
          >
            {indiceRecolhido ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
          </button>
          {onClose && (
            <button type="button" onClick={onClose} className="fj-fechar fj-livro-fechar" aria-label="Fechar o livro">
              <span className="fj-livro-so-desktop"><Key k="ESC" /> Fechar</span>
              <span className="fj-livro-so-celular" aria-hidden="true"><IconeFechar /></span>
            </button>
          )}
        </CabecalhoCodex>

        <div className={`fj-codex__grade ${indiceAberto ? "fj-livro-grade--indice" : ""} ${indiceRecolhido ? "fj-livro-grade--indice-recolhido" : ""}`}>
          <button type="button" className="fj-livro-indice-veu" aria-label="Fechar índice" tabIndex={-1} onClick={() => setIndiceAberto(false)} />
          <nav
            ref={indiceRef}
            id="compendio-indice"
            className="fj-sem-barra fj-indice fj-livro-indice"
            aria-label="Índice do livro"
            // Escolher qualquer destino fecha a gaveta (no desktop não há gaveta).
            onClick={(e) => { if ((e.target as Element).closest("button:not(.fj-livro-indice-topo__fechar, .fj-livro-indice-capitulo__alternar, .cp-parte)")) setIndiceAberto(false); }}
          >
            <div className="fj-livro-indice-topo fj-livro-so-celular">
              <Mono pequeno tom="cy">Índice do livro</Mono>
              <button type="button" className="fj-livro-icone fj-livro-indice-topo__fechar" aria-label="Fechar índice" onClick={() => setIndiceAberto(false)}><IconeFechar /></button>
            </div>
            <div className="fj-indice__grupo">
              {livroV15 && (
                <button type="button" onClick={() => ir(null)} className={`fj-indice__item ${vendoSumario ? "fj-indice__item--ativo" : ""}`} aria-current={vendoSumario ? "page" : undefined}>
                  <span className="fj-indice__rotulo fj-livro-indice-rotulo">Sumário</span>
                </button>
              )}
              <button type="button" onClick={() => ir(livroV15 ? "introducao" : null)} className={`fj-indice__item ${!atual && !vendoSumario ? "fj-indice__item--ativo" : ""}`} aria-current={!atual && !vendoSumario ? "page" : undefined} data-testid="compendio-indice-capa">
                <span className="fj-indice__rotulo fj-livro-indice-rotulo">Introdução</span>
              </button>
            </div>
            <ul className="cp-partes cp-partes--capas fj-livro-indice-partes">
              {grupos.map((g, i) => (
                <li key={g.secao}>
                  <BotaoParteLivro titulo={g.secao} capitulos={g.capitulos.length}
                    aberta={parteAberta === g.secao} controla={`${idPartes}-${i}`}
                    capa={livroV15 ? dadosDaParte(g.capitulos[0]) : undefined}
                    onClick={() => setParteAberta(parte => parte === g.secao ? null : g.secao)} />
                  <div id={`${idPartes}-${i}`} className="cp-lista" inert={parteAberta !== g.secao}>
                    <ul className="cp-caps">
                      {g.capitulos.map((c) => {
                        const ativo = !!atual && c.pageId === capituloRaiz(linhas ?? [], atual.pageId);
                        const expandido = secoesExpandidas.get(c.pageId) ?? false;
                        const secoes = expandido ? secoesDoCapitulo(c.pageId) : [];
                        const idSecoes = `compendio-secoes-${c.pageId}`;
                        return (
                          <li key={c.pageId}>
                            <div className="fj-livro-indice-capitulo">
                              <button
                                type="button"
                                onClick={() => ir({ pageId: c.pageId })}
                                className={`cp-cap ${ativo ? "fj-indice__item--ativo" : ""}`}
                                aria-current={ativo ? "page" : undefined}
                                data-testid="compendio-indice-capitulo"
                              >
                                {c.numero != null && <i>{String(c.numero).padStart(2, "0")}</i>}
                                {tituloCapitulo(c.titulo)}
                              </button>
                              <button
                                type="button"
                                className="fj-livro-indice-capitulo__alternar"
                                aria-expanded={expandido}
                                aria-controls={idSecoes}
                                aria-label={`${expandido ? "Recolher" : "Expandir"} seções de ${c.titulo}`}
                                onClick={() => void alternarSecoes(c.pageId, expandido)}
                              >
                                <ChevronRight className="fj-livro-ico" aria-hidden="true" />
                              </button>
                            </div>
                            <div id={idSecoes} hidden={!expandido}>
                              {expandido && !secoes.length && (
                                <p className="fj-indice__sub" role="status">
                                  {errosDoIndice.get(c.pageId) ?? (capitulos.has(c.pageId) ? "Sem seções" : "Carregando…")}
                                </p>
                              )}
                              {secoes.map((t, k) => (
                                <div key={`${t.pageId}:${t.ancora ?? k}`}>
                                  {t.ancora && (
                                    <button
                                      type="button"
                                      onClick={() => ir({ pageId: t.pageId, ancora: t.ancora! })}
                                      className={`fj-indice__sub ${atual?.pageId === t.pageId && active === t.ancora ? "fj-indice__sub--ativo" : ""}`}
                                      style={t.profundidade ? { paddingInlineStart: `calc(48px + ${t.profundidade}em)` } : undefined}
                                    >
                                      {t.texto}
                                    </button>
                                  )}
                                  {t.subpaginas.map((sp) => (
                                    <button
                                      type="button"
                                      key={sp.pageId}
                                      onClick={() => ir({ pageId: sp.pageId })}
                                      className={`fj-indice__sub fj-livro-indice-subpagina ${capituloRaiz(linhas ?? [], atual?.pageId ?? "") === c.pageId && (atual?.pageId === sp.pageId || (linhas ?? []).find((l) => l.pageId === atual?.pageId)?.paiPageId === sp.pageId) ? "fj-indice__sub--ativo" : ""}`}
                                      data-testid="compendio-indice-subpagina"
                                    >
                                      {sp.titulo || titulos.get(sp.pageId)}
                                    </button>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </li>
              ))}
            </ul>
          </nav>

          <div ref={scroller} className="fj-codex__leitura" tabIndex={-1} data-testid="compendio-leitura" onContextMenu={abrirMenuSelecao}>
            {erro && <p className="fj-livro-aviso">{erro}</p>}
            {!linhas && !erro && <p className="fj-livro-aviso fj-mono">Carregando o livro…</p>}
            {linhas && linhas.length === 0 && <p className="fj-livro-aviso">O livro ainda não foi sincronizado.</p>}

            {buscando ? (
              <div className="fj-codex__coluna fj-livro-resultados" data-testid="compendio-resultados">
                <Mono pequeno tom="cy">{resultados.length} resultado{resultados.length === 1 ? "" : "s"}{textos ? "" : " · buscando no texto…"}</Mono>
                <ul>
                  {resultados.map((r, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className="fj-livro-resultado"
                        onClick={() => ir({ pageId: r.capitulo.pageId, ancora: r.tipo === "capitulo" ? undefined : r.ancora })}
                        data-testid="compendio-resultado"
                      >
                        <span className="fj-mono fj-mono--pequeno">{r.tipo === "capitulo" ? "Capítulo" : r.tipo === "verbete" ? "Verbete" : "Texto"} · {rotuloCapitulo(r.capitulo)}{r.tipo === "verbete" && r.contexto ? ` · ${r.contexto}` : ""}</span>
                        <span className="fj-livro-resultado__titulo">
                          {r.tipo === "capitulo" ? r.capitulo.titulo : r.tipo === "verbete" ? r.titulo : r.trecho}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : vendoSumario && linhas?.length ? (
              <article className="fj-capa">
                <HeroCapaLivro />
                <SumarioLivro
                  grupos={grupos}
                  abrir={pageId => ir({ pageId })}
                  atalhoLeitura={retomar && <BotaoRetomarLivro retomar={retomar} onRetomar={onRetomar} />}
                />
              </article>
            ) : linhas && !atual ? (
              <CapaLivro
                mostrarHero={!livroV15}
                retomar={livroV15 ? null : retomar}
                onRetomar={onRetomar}
              />
            ) : capitulo && linhaAtual ? (
              <article key={capitulo.notionPageId}>
                <header className={`fj-codex__heroi fj-livro-heroi ${capitulo.capa ? "fj-livro-heroi--arte" : ""} ${capitulo.capa && capitulo.capa.largura > capitulo.capa.altura * 2 ? "fj-livro-heroi--panorama" : ""} ${braxusV12 ? "fj-livro-heroi--braxus" : ""}`}>
                  {capitulo.capa && (
                    <div className="fj-livro-heroi__arte">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={capitulo.capa.url} alt="" className={`fj-codex__heroi-img${capaEspelhada ? " fj-livro-imagem--espelhada" : ""}`} style={posicaoDaCapa(capitulo.notionPageId, capitulo.versaoLivro) ? { objectPosition: posicaoDaCapa(capitulo.notionPageId, capitulo.versaoLivro) } : undefined} />
                      <BotaoExpandir onClick={() => setAmpliada({ url: capitulo.capa!.url, legenda: capitulo.titulo, espelhada: capaEspelhada })} />
                    </div>
                  )}
                  <div className="fj-codex__heroi-texto">
                    {linhaAtual.paiPageId ? (
                      <button type="button" className="fj-livro-pai" onClick={() => ir({ pageId: linhaAtual.paiPageId! })}>
                        <ChevronLeft className="fj-livro-ico" aria-hidden="true" />{titulos.get(linhaAtual.paiPageId) ?? linhaAtual.secao}
                      </button>
                    ) : (
                      <Mono tom="am">{linhaAtual.secao}{linhaAtual.numero != null ? ` · Capítulo ${linhaAtual.numero}` : ""}</Mono>
                    )}
                    <h2 className="fj-codex__heroi-titulo fj-glow">{capitulo.titulo}</h2>
                    {abertura.length > 0 && (
                      <div className="fj-codex__paragrafos fj-livro-abertura">
                        <Blocos blocos={abertura} ctx={ctx} />
                      </div>
                    )}
                    {campaignId && <button type="button" className="fj-livro-enviar fj-livro-enviar--heroi" onClick={() => void enviarAoChat(capitulo.notionPageId, null)} data-testid="compendio-enviar-pagina">
                      Enviar ao chat
                    </button>}
                  </div>
                </header>
                <div className="fj-codex__coluna fj-livro-texto">
                  <Blocos blocos={semDivisorFinal(corpo)} ctx={ctx} />
                  <nav className="fj-livro-vizinhos" aria-label="Capítulos vizinhos">
                    {anterior ? (
                      <button type="button" className="fj-livro-vizinho" onClick={() => ir({ pageId: anterior.pageId })}>
                        <Mono pequeno><ChevronLeft className="fj-livro-ico" aria-hidden="true" />Anterior</Mono>
                        <span>{rotuloCapitulo(anterior)}</span>
                      </button>
                    ) : <span />}
                    {proximo && (
                      <button type="button" className="fj-livro-vizinho fj-livro-vizinho--proximo" onClick={() => ir({ pageId: proximo.pageId })}>
                        <Mono pequeno>Próximo<ChevronRight className="fj-livro-ico" aria-hidden="true" /></Mono>
                        <span>{rotuloCapitulo(proximo)}</span>
                      </button>
                    )}
                  </nav>
                </div>
              </article>
            ) : (
              carregando && <p className="fj-livro-aviso fj-mono">Abrindo capítulo…</p>
            )}
          </div>
        </div>

        {/* Celular: navegação ao alcance do polegar. */}
        <nav className="fj-livro-barra" aria-label="Navegação do livro" data-testid="compendio-barra">
          <button
            type="button"
            className="fj-livro-barra__seta"
            disabled={!anterior && pedido !== "introducao"}
            onClick={() => pedido === "introducao" ? ir(null) : anterior && ir({ pageId: anterior.pageId })}
            aria-label={pedido === "introducao" ? "Anterior: Sumário" : anterior ? `Anterior: ${rotuloCapitulo(anterior)}` : "Anterior"}
          ><ChevronLeft className="fj-livro-ico" aria-hidden="true" /></button>
          <button
            type="button"
            className={`fj-livro-barra__indice ${indiceAberto ? "fj-livro-barra__indice--on" : ""}`}
            aria-expanded={indiceAberto}
            aria-controls="compendio-indice"
            onClick={() => setIndiceAberto((v) => !v)}
            data-testid="compendio-abrir-indice"
          >
            <IconeIndice />
            <span className="fj-livro-barra__rotulo">
              <span className="fj-mono fj-mono--pequeno">Índice</span>
              <span className="fj-livro-barra__atual">{linhaAtual ? rotuloCapitulo(linhaAtual) : nomeCapa}</span>
            </span>
          </button>
          <button
            type="button"
            className="fj-livro-barra__seta"
            disabled={!proximoDaBarra && !vendoSumario}
            onClick={() => vendoSumario ? ir("introducao") : proximoDaBarra && ir({ pageId: proximoDaBarra.pageId })}
            aria-label={vendoSumario ? "Próximo: Introdução" : proximoDaBarra ? `Próximo: ${rotuloCapitulo(proximoDaBarra)}` : "Próximo"}
          ><ChevronRight className="fj-livro-ico" aria-hidden="true" /></button>
        </nav>
      </div>
    </div>
  );
}

function IconeBusca() {
  return <Search aria-hidden="true" />;
}

function IconeFechar() {
  return <X aria-hidden="true" />;
}

function IconeIndice() {
  return <TableOfContents aria-hidden="true" />;
}

/** O fim do capítulo já tem a divisória dos vizinhos: tira o divisor que fecha o texto,
 *  mesmo quando ele está no fim do corpo da última seção. */
function semDivisorFinal(blocos: BlocoCompendio[]): BlocoCompendio[] {
  const ultimo = blocos.at(-1);
  if (!ultimo) return blocos;
  if (ultimo.tipo === "divisor") return semDivisorFinal(blocos.slice(0, -1));
  if (ultimo.tipo === "titulo" && ultimo.corpo?.length) return [...blocos.slice(0, -1), { ...ultimo, corpo: semDivisorFinal(ultimo.corpo) }];
  return blocos;
}
