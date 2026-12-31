"use client";

/**
 * Pontos de Interesse na mesa (capítulo 18, Investigação).
 *
 * O narrador, com a ferramenta ligada, clica no mapa e escreve o nome: o
 * ponto nasce escondido. Clicando num ponto ele muda o nome, mostra,
 * esconde, arrasta ou tira. O jogador clica num ponto visível e vê as
 * ações com o custo em PA. `VttClient` só passa o que é dele e monta
 * `camada`.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Archive, Cable, Check, Eye, EyeOff, FileText, Hammer, HandHelping, LockKeyhole, MapPin, MapPinXInside, Search, type LucideIcon } from "lucide-react";
import { getBrowserSupabaseClient } from "@/lib/supabase/browserClient";
import type { Hex } from "@/lib/vtt/hex";
import { mutateSelectedTokenHudAction } from "../../acoes/hudActions";
import { criarPontoAction, lerDocumentosDosPontosAction, lerMeusDocumentosDosPontosAction, lerPontosAction, listarHandoutsAction, mudarPontoAction, prenderDocumentoAction, removerPontoAction, restaurarPontoAction } from "../../acoes/pontoActions";
import { Linha } from "../../combate/Cartao";
import { Moldura } from "../../combate/CartaoDeAcao";
import { PA_DE_ARROMBAR, type PontoDaProva } from "../../combate/prova";
import type { DesafioAcesso } from "../../dominio/desafioAcesso";
import { ACCESS_ACTION_PA } from "@/lib/rulesetV12/accessChallenge";
import { ACOES_NO_PONTO, NOME_DO_PONTO_MAX, type AcaoNoPonto, type PontoDeInteresse } from "../../dominio/pontos";
import { ALCANCE_DO_ACESSO_M, metrosEntre, pedirConexaoEm, useAcessosDaTrama } from "../trama/conectarPeloPonto";
import { publicarDocumentosDosPontos, publicarNomesDosPontos, type Documento } from "./documentos";
import { ICONE_PADRAO, buscarIcones, iconeDoPonto } from "./icones";
import { EVENTO_HANDOUT_NA_TELA, lerNaMesa } from "../../handouts/mime";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";
import { useDicaPortal } from "../../painel/ui/DicaPortal";
import "./pontos.css";

const ICONE: Record<AcaoNoPonto, LucideIcon> = { investigar: Search, preservar: Archive, auxiliar: HandHelping };
const FALHA = { ok: false as const, erro: "Falha de rede." };

/** Pontos da cena: leitura, aviso de mudança e escrita. Na tela do narrador, também o documento que cada um guarda. */
export function usePontosDaCena(campaignId: string, sceneId: string | null, narrador: boolean, onErro: (e: string | null) => void) {
  const [pontos, setPontos] = useState<PontoDeInteresse[]>([]);
  const leitura = useRef(0);
  const cena = useRef(sceneId);
  cena.current = sceneId;
  /** Só a primeira leitura sai da fila de actions; as outras podem vir atrás de uma escrita. */
  const reler = useCallback(async (primeira = false) => {
    if (!sceneId) return;
    const n = ++leitura.current;
    const r = await (primeira ? lerDaMesa(campaignId, "pontos", sceneId) : lerPontosAction({ campaignId, sceneId })).catch(() => FALHA);
    if (n === leitura.current && cena.current === sceneId && r.ok) setPontos(r.dados);
  }, [campaignId, sceneId]);
  useEffect(() => {
    ++leitura.current;
    setPontos([]);
    if (!sceneId) return;
    const client = getBrowserSupabaseClient();
    let primeira = true;
    const canal = client?.channel(`campaign:${campaignId}:scene:${sceneId}:vtt:pontos-changed`, { config: { private: true } })
      .on("broadcast", { event: "pontos_changed" }, () => { void reler(); })
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (primeira) primeira = false; else void reler(true); // reconexão: recupera o que se perdeu, pela rota
      });
    void reler(true);
    return () => { ++leitura.current; if (canal && client) void client.removeChannel(canal); };
  }, [campaignId, sceneId, reler]);

  /** Mostra na hora; a resposta do servidor confirma, a recusa relê. */
  const mudar = useCallback(async (id: string, patch: { nome?: string; q?: number; r?: number; visivel?: boolean; icone?: string | null; arrombavel?: boolean; nomeEscondido?: boolean }) => {
    if (!sceneId) return;
    ++leitura.current;
    setPontos((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    const r = await mudarPontoAction({ campaignId, sceneId, id, ...patch }).catch(() => FALHA);
    if (cena.current !== sceneId) return;
    if (r.ok) setPontos((l) => l.map((p) => (p.id === id ? r.dados : p)));
    else { onErro(r.erro); void reler(); }
  }, [campaignId, sceneId, onErro, reler]);

  const criar = useCallback(async (dados: { nome: string; q: number; r: number; visivel: boolean }) => {
    if (!sceneId) return null;
    const r = await criarPontoAction({ campaignId, sceneId, ...dados }).catch(() => FALHA);
    if (cena.current !== sceneId) return null;
    if (!r.ok) { onErro(r.erro); return null; }
    ++leitura.current;
    setPontos((l) => [...l.filter((p) => p.id !== r.dados.id), r.dados]);
    return r.dados;
  }, [campaignId, sceneId, onErro]);

  const remover = useCallback(async (id: string) => {
    if (!sceneId) return;
    ++leitura.current;
    setPontos((l) => l.filter((p) => p.id !== id));
    const r = await removerPontoAction({ campaignId, sceneId, id }).catch(() => FALHA);
    if (cena.current === sceneId && !r.ok) { onErro(r.erro); void reler(); }
  }, [campaignId, sceneId, onErro, reler]);

  const restaurar = useCallback(async (p: PontoDeInteresse) => {
    if (!sceneId) return;
    const r = await restaurarPontoAction({ campaignId, sceneId, id: p.id }).catch(() => FALHA);
    if (cena.current !== sceneId) return;
    // Banco sem a coluna que guarda o ponto tirado: ele foi apagado, então nasce de novo.
    if (!r.ok) { void criar({ nome: p.nome, q: p.q, r: p.r, visivel: p.visivel }); return; }
    ++leitura.current;
    setPontos((l) => [...l.filter((x) => x.id !== r.dados.id), r.dados]);
  }, [campaignId, sceneId, criar]);

  // ── documento de cada ponto ──
  const [documentos, setDocumentos] = useState<ReadonlyMap<string, Documento>>(() => new Map());
  const [handouts, setHandouts] = useState<readonly { id: string; titulo: string }[] | null>(null);
  useEffect(() => {
    setDocumentos(new Map()); setHandouts(null);
    if (!sceneId) return;
    let vale = true;
    // O jogador só recebe os documentos que já tem; relê quando um abre na tela dele.
    const ler = () => void (narrador ? lerDocumentosDosPontosAction : lerMeusDocumentosDosPontosAction)({ campaignId }).then((r) => {
      if (vale && r.ok) setDocumentos(new Map(r.dados.map((d) => [d.pontoId, { entryId: d.entryId, titulo: d.titulo }])));
    }).catch(() => {});
    ler();
    if (narrador) return () => { vale = false; };
    const depois = () => setTimeout(ler, 600);
    window.addEventListener(EVENTO_HANDOUT_NA_TELA, depois);
    return () => { vale = false; window.removeEventListener(EVENTO_HANDOUT_NA_TELA, depois); };
  }, [campaignId, sceneId, narrador]);
  useEffect(() => { publicarDocumentosDosPontos(narrador ? documentos : new Map()); }, [documentos, narrador]);
  useEffect(() => () => publicarDocumentosDosPontos(new Map()), []);
  useEffect(() => { publicarNomesDosPontos(narrador ? new Map(pontos.map((p) => [p.id, p.nome])) : new Map()); return () => publicarNomesDosPontos(new Map()); }, [pontos, narrador]);
  const lerHandouts = useCallback(() => {
    void listarHandoutsAction({ campaignId }).then((r) => { if (r.ok) setHandouts(r.dados); else onErro(r.erro); }).catch(() => onErro(FALHA.erro));
  }, [campaignId, onErro]);
  const prender = useCallback(async (pontoId: string, doc: Documento | null) => {
    const antes = documentos;
    setDocumentos((m) => { const n = new Map(m); if (doc) n.set(pontoId, doc); else n.delete(pontoId); return n; });
    const r = await prenderDocumentoAction({ campaignId, pontoId, entryId: doc?.entryId ?? null }).catch(() => FALHA);
    if (!r.ok) { setDocumentos(antes); onErro(r.erro); }
  }, [campaignId, documentos, onErro]);

  return { pontos, mudar, criar, remover, restaurar, documentos, handouts, lerHandouts, prender };
}
export type PontosDaCena = ReturnType<typeof usePontosDaCena>;

/** O clique cai no mapa, e não num botão, cartão ou painel por cima dele. */
function noMapa(x: number, y: number) {
  const camada = document.querySelector(".rv-mapa-camada")?.getBoundingClientRect();
  if (!camada || x < camada.left || x > camada.right || y < camada.top || y > camada.bottom) return false;
  const el = document.elementFromPoint(x, y);
  return !!el?.closest(".rv-mapa-camada") && !el.closest("[data-ponto], .ctz, .pi-novo");
}

export function usePontosNaMesa({ campaignId, sceneId, banco, desafios, narrador, colocando, operadores, preferido, paraHex, naTela, onErro, onTestar, onDesafio, onAcessar, onColocado }: {
  /** Um ponto acabou de ser posto: a mesa volta para Interagir. */
  onColocado: () => void;
  campaignId: string; sceneId: string | null;
  banco: PontosDaCena;
  /** Desafio de Acesso de cada ponto protegido. */
  desafios: ReadonlyMap<string, DesafioAcesso>;
  /** O narrador prepara ou vê o desafio do ponto. */
  onDesafio: (pontoId: string) => void;
  /** O jogador abre o Acessar do ponto. Devolve o aviso quando não abre. */
  onAcessar: (pontoId: string) => string | null;
  /** Tela do narrador; falso também quando ele "vê como" um personagem. */
  narrador: boolean;
  /** A ferramenta Ponto de Interesse está ligada. */
  colocando: boolean;
  /** Tokens que esta pessoa controla. */
  operadores: readonly { id: string }[];
  /** Token selecionado: age ele, quando é um dos operadores. */
  preferido: string | null;
  /** Tela → ponto do mapa (axial fracionário). */
  paraHex: (x: number, y: number) => Hex | null;
  naTela: (centro: { q: number; r: number }) => { x: number; y: number } | null;
  onErro: (erro: string | null) => void;
  /** Abre o teste de Perícia de quem age, ao lado do ponto. */
  onTestar: (tokenId: string, ponto: PontoDaProva & { ancora: { x: number; y: number } }) => void;
}) {
  const { pontos } = banco, acessosDaTrama = useAcessosDaTrama();
  const [escolhendoDoc, setEscolhendoDoc] = useState(false);
  /** Seletor de ícone aberto, com o que foi digitado na busca. */
  const [buscaDeIcone, setBuscaDeIcone] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [novo, setNovo] = useState<{ q: number; r: number; nome: string } | null>(null);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const [arrasto, setArrasto] = useState<{ id: string; q: number; r: number } | null>(null);
  const [tirado, setTirado] = useState<PontoDeInteresse | null>(null);
  /** Ações já pagas nesta mesa: clicar de novo devolve os PA. */
  const [feitas, setFeitas] = useState<ReadonlySet<string>>(() => new Set());
  const engolirClique = useRef(false);

  useEffect(() => { setAberto(null); setNovo(null); setTirado(null); setFeitas(new Set()); }, [sceneId, narrador]);
  useEffect(() => { setEscolhendoDoc(false); setBuscaDeIcone(null); }, [aberto]);
  useEffect(() => { if (!colocando) { setNovo(null); setMouse(null); } }, [colocando]);
  useEffect(() => {
    if (!tirado) return;
    const t = setTimeout(() => setTirado(null), 8000);
    return () => clearTimeout(t);
  }, [tirado]);

  /* Ferramenta ligada: o clique esquerdo no mapa escolhe o lugar. Sem camada
     por cima, a roda continua dando zoom e o botão do meio move a câmera. */
  const escolhendo = narrador && colocando && !novo;
  useEffect(() => {
    if (!escolhendo) return;
    const mover = (e: PointerEvent) => setMouse(noMapa(e.clientX, e.clientY) ? { x: e.clientX, y: e.clientY } : null);
    const apertar = (e: PointerEvent) => {
      if (e.button !== 0 || !noMapa(e.clientX, e.clientY)) return;
      e.preventDefault(); e.stopPropagation();
      const h = paraHex(e.clientX, e.clientY);
      if (h) { setAberto(null); setNovo({ q: h.q, r: h.r, nome: "" }); }
    };
    const engolir = (e: MouseEvent) => { if (e.button === 0 && noMapa(e.clientX, e.clientY)) { e.preventDefault(); e.stopPropagation(); } };
    window.addEventListener("pointermove", mover, true);
    window.addEventListener("pointerdown", apertar, true);
    window.addEventListener("click", engolir, true);
    return () => {
      window.removeEventListener("pointermove", mover, true);
      window.removeEventListener("pointerdown", apertar, true);
      window.removeEventListener("click", engolir, true);
    };
  }, [escolhendo, paraHex]);

  const terminarNovo = () => {
    const n = novo;
    setNovo(null);
    if (!n?.nome.trim()) return;
    void banco.criar({ nome: n.nome.trim(), q: n.q, r: n.r, visivel: false });
    onColocado();
  };

  /* O narrador arrasta o ponto para qualquer lugar; sem mover, o clique abre o cartão. */
  function comecarArrasto(e: React.PointerEvent, p: PontoDeInteresse) {
    if (!narrador || e.button !== 0) return;
    const x0 = e.clientX, y0 = e.clientY;
    let movendo = false, ultimo: Hex | null = null;
    const mover = (ev: PointerEvent) => {
      if (!movendo && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!movendo) { movendo = true; setAberto(null); }
      const h = paraHex(ev.clientX, ev.clientY);
      if (h) { ultimo = h; setArrasto({ id: p.id, q: h.q, r: h.r }); }
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover, true);
      window.removeEventListener("pointerup", soltar, true);
      window.removeEventListener("pointercancel", soltar, true);
      if (!movendo) return;
      engolirClique.current = true;
      setTimeout(() => { engolirClique.current = false; }, 0);
      setArrasto(null);
      if (ultimo) void banco.mudar(p.id, { q: ultimo.q, r: ultimo.r });
    };
    window.addEventListener("pointermove", mover, true);
    window.addEventListener("pointerup", soltar, true);
    window.addEventListener("pointercancel", soltar, true);
  }

  const quem = operadores.find((t) => t.id === preferido) ?? operadores[0] ?? null;
  /** Paga a ação com os PA de quem age; de novo na mesma, devolve. */
  const agir = async (ponto: PontoDeInteresse, acao: (typeof ACOES_NO_PONTO)[number]) => {
    if (!quem) return;
    const chave = `${ponto.id}:${acao.id}:${quem.id}`, desfaz = feitas.has(chave);
    setFeitas((s) => { const n = new Set(s); if (desfaz) n.delete(chave); else n.add(chave); return n; });
    const r = await mutateSelectedTokenHudAction({ campaignId, tokenId: quem.id, mutation: { type: "pa", delta: desfaz ? -acao.pa : acao.pa } }).catch(() => ({ ok: false as const }));
    if (r.ok) return;
    setFeitas((s) => { const n = new Set(s); if (desfaz) n.add(chave); else n.delete(chave); return n; });
    onErro("Os PA não foram gastos na ficha.");
  };

  const lugar = (p: PontoDeInteresse) => naTela(arrasto?.id === p.id ? arrasto : p);
  const doCartao = aberto ? pontos.find((p) => p.id === aberto) ?? null : null;
  const ancora = doCartao ? lugar(doCartao) : null;
  const desafio = doCartao ? desafios.get(doCartao.id) ?? null : null, protegido = !!desafio && !desafio.superado;
  const documento = doCartao ? banco.documentos.get(doCartao.id) ?? null : null;
  // A linha do documento só se anima quando ele chega com o cartão já aberto; se já estava lá, abre junto com as outras.
  const aoAbrir = useRef<{ id: string | null; tinha: boolean }>({ id: null, tinha: false });
  if (aoAbrir.current.id !== aberto) aoAbrir.current = { id: aberto, tinha: !!documento };
  const temTrama = !!doCartao && !narrador && acessosDaTrama.some((a) => metrosEntre(a, doCartao) <= ALCANCE_DO_ACESSO_M);
  const telaNovo = novo ? naTela(novo) : null;
  const fantasma = escolhendo && mouse ? paraHex(mouse.x, mouse.y) : null;
  const telaFantasma = fantasma ? naTela(fantasma) : null;
  const SEM_NOME = "Ponto de Interesse";
  const marcaCom = (icone?: string | null) => {
    const Icone = iconeDoPonto(icone);
    return (
      <>
        <svg className="b" viewBox="-22 -22 44 44" aria-hidden="true"><circle r="13" /></svg>
        <Icone size={16} strokeWidth={1.9} aria-hidden="true" />
      </>
    );
  };
  const marca = marcaCom();
  const IconeDoCartao = iconeDoPonto(doCartao?.icone), achados = buscaDeIcone === null ? [] : buscarIcones(buscaDeIcone);

  const camada: ReactNode = (
    <>
      {pontos.map((p) => {
        const t = lugar(p);
        if (!t) return null;
        return (
          <button key={p.id} type="button" data-ponto={p.id} data-junto-do-cartao={p.id} data-testid="ponto-de-interesse" data-visivel={p.visivel ? "sim" : "nao"}
            className={`pi-pino${p.visivel ? "" : " esc"}${desafios.get(p.id) && !desafios.get(p.id)!.superado ? " tr" : ""}${p.nomeEscondido ? " sn" : ""}${aberto === p.id ? " sl" : ""}${arrasto?.id === p.id ? " arrastando" : ""}`}
            aria-label={narrador ? `${p.nome}, ${p.visivel ? "visível" : "escondido dos jogadores"}` : p.nome || SEM_NOME} aria-expanded={aberto === p.id}
            style={{ left: t.x, top: t.y }}
            onPointerDown={(e) => { e.stopPropagation(); comecarArrasto(e, p); }}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setAberto(p.id); }}
            onClick={() => { if (!engolirClique.current) setAberto((a) => (a === p.id ? null : p.id)); }}>
            {marcaCom(p.icone)}
            {p.nome && <span className="pi-rotulo">{p.nome}</span>}
          </button>
        );
      })}

      {telaFantasma && <span className="pi-pino esc fantasma" aria-hidden="true" style={{ left: telaFantasma.x, top: telaFantasma.y }}>{marca}</span>}

      {novo && telaNovo && (
        <>
          <span className="pi-pino esc fantasma" aria-hidden="true" style={{ left: telaNovo.x, top: telaNovo.y }}>{marca}</span>
          <div className="pi-novo" style={{ left: telaNovo.x + 30, top: telaNovo.y - 20 }} onPointerDown={(e) => e.stopPropagation()}>
            <MapPin size={16} strokeWidth={1.9} aria-hidden="true" />
            <input type="text" autoFocus aria-label="Nome do Ponto de Interesse" data-testid="ponto-nome-novo" value={novo.nome} maxLength={NOME_DO_PONTO_MAX} autoComplete="off"
              onChange={(e) => setNovo((n) => (n ? { ...n, nome: e.target.value } : n))} onBlur={terminarNovo}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setNovo(null); }} />
          </div>
        </>
      )}

      {doCartao && ancora && (
        <div className="cbt cbt-frente">
          <Moldura key={doCartao.id} junto={doCartao.id} ancora={ancora} folga={22} tipo="vc pi" titulo={doCartao.nome || SEM_NOME} sub={doCartao.nome ? SEM_NOME : undefined} refazer={`${narrador}${doCartao.nomeEscondido}${doCartao.arrombavel}${!!documento}${doCartao.visivel}${buscaDeIcone === null}${achados.length}${escolhendoDoc}${banco.handouts?.length}${protegido}${temTrama}`} onFechar={() => setAberto(null)}>
            {narrador ? (
              <div className="pi-corpo">
                <div className="pi-id">
                  <button type="button" className="pi-ic" aria-label="Trocar o ícone" aria-expanded={buscaDeIcone !== null} data-testid="ponto-icone" onClick={() => setBuscaDeIcone(buscaDeIcone === null ? "" : null)}>
                    <IconeDoCartao size={18} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <NomeDoPonto key={doCartao.revision} valor={doCartao.nome} onGuardar={(nome) => void banco.mudar(doCartao.id, { nome })} />
                </div>
                <SwitchVtt quadrado rotulo="Esconder o nome dos jogadores" checked={doCartao.nomeEscondido} testId="ponto-nome-escondido"
                  onChange={(nomeEscondido) => void banco.mudar(doCartao.id, { nomeEscondido })} />
                {buscaDeIcone !== null && (
                  <div className="pi-icones">
                    <input type="text" autoFocus className="pi-nome" aria-label="Buscar ícone" placeholder="Buscar" data-testid="ponto-icone-busca" value={buscaDeIcone} autoComplete="off"
                      onChange={(e) => setBuscaDeIcone(e.target.value)}
                      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") setBuscaDeIcone(null); if (e.key === "Enter" && achados[0]) { void banco.mudar(doCartao.id, { icone: achados[0].id === ICONE_PADRAO ? null : achados[0].id }); setBuscaDeIcone(null); } }} />
                    {achados.length > 0 ? (
                      <div className="pi-grade" role="listbox" aria-label="Ícone">
                        {achados.map(({ id, Icone }) => (
                          <button key={id} type="button" role="option" aria-label={id} title={id} aria-selected={(doCartao.icone ?? ICONE_PADRAO) === id} data-testid={`ponto-icone-${id}`}
                            onClick={() => { void banco.mudar(doCartao.id, { icone: id === ICONE_PADRAO ? null : id }); setBuscaDeIcone(null); }}>
                            <Icone size={18} strokeWidth={1.8} aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    ) : <span className="pi-nada">Nenhum ícone</span>}
                  </div>
                )}
                <div className="seg" role="group" aria-label="Quem vê">
                  <button type="button" className="u" aria-pressed={doCartao.visivel} data-testid="ponto-visivel" onClick={() => { if (!doCartao.visivel) void banco.mudar(doCartao.id, { visivel: true }); }}><Eye size={14} strokeWidth={2} aria-hidden="true" />Visível</button>
                  <button type="button" className="u" aria-pressed={!doCartao.visivel} data-testid="ponto-escondido" onClick={() => { if (doCartao.visivel) void banco.mudar(doCartao.id, { visivel: false }); }}><EyeOff size={14} strokeWidth={2} aria-hidden="true" />Escondido</button>
                </div>
                <div className="pi-ops">
                  <Opcao icone={LockKeyhole} nome="Desafio de Acesso" valor={desafio ? (desafio.superado ? "Superado" : "Trancado") : null} testid="ponto-desafio"
                    dica="Tranca o ponto com um código. Para abrir, o jogador usa Acessar ou Arrombar."
                    onClick={() => { setAberto(null); onDesafio(doCartao.id); }} />
                  <OpcaoChave icone={Hammer} nome="Arrombar" testid="ponto-arrombavel" ligada={doCartao.arrombavel}
                    dica="Mostra Arrombar (2 PA) aos jogadores neste ponto."
                    onMudar={(arrombavel) => void banco.mudar(doCartao.id, { arrombavel })} />
                  <Opcao icone={FileText} nome="Documento" valor={documento?.titulo ?? null} testid="ponto-documento" aberta={escolhendoDoc}
                    dica="Prende um handout ao ponto. Só você sabe que ele está aqui e decide a entrega ao liberar o teste."
                    onClick={() => { if (!escolhendoDoc) banco.lerHandouts(); setEscolhendoDoc(!escolhendoDoc); }} />
                  {escolhendoDoc && (
                    <div className="pi-docs" role="listbox" aria-label="Documento do ponto">
                      {documento && <button type="button" role="option" aria-selected={false} data-testid="ponto-documento-tirar" onClick={() => { setEscolhendoDoc(false); void banco.prender(doCartao.id, null); }}>Nenhum</button>}
                      {(banco.handouts ?? []).map((h) => (
                        <button key={h.id} type="button" role="option" aria-selected={h.id === documento?.entryId} data-testid="ponto-documento-opcao"
                          onClick={() => { setEscolhendoDoc(false); void banco.prender(doCartao.id, { entryId: h.id, titulo: h.titulo }); }}>{h.titulo}</button>
                      ))}
                      {banco.handouts?.length === 0 && <span>Nenhum handout no Organizador</span>}
                    </div>
                  )}
                </div>
                <button type="button" className="pi-tirar" data-testid="ponto-tirar" onClick={() => { setAberto(null); setTirado(doCartao); void banco.remover(doCartao.id); }}>
                  <MapPinXInside size={18} strokeWidth={1.7} aria-hidden="true" />Tirar do mapa
                </button>
              </div>
            ) : (
              <div className="ls" style={{ marginTop: 12 }}>
                {protegido && (
                    <Linha icone={<LockKeyhole size={18} strokeWidth={1.7} aria-hidden="true" />} nome="Acessar" pa={ACCESS_ACTION_PA} desligada={!quem}
                      onClick={() => { setAberto(null); const aviso = onAcessar(doCartao.id); if (aviso) onErro(aviso); }} />
                )}
                {doCartao.arrombavel && (
                    <Linha icone={<Hammer size={18} strokeWidth={1.7} aria-hidden="true" />} nome="Arrombar" pa={PA_DE_ARROMBAR} desligada={!quem}
                      onClick={() => { setAberto(null); if (quem) onTestar(quem.id, { id: doCartao.id, nome: doCartao.nome || SEM_NOME, faz: "arrombar", ancora }); }} />
                )}
                {temTrama && (
                  <Linha icone={<Cable size={18} strokeWidth={1.7} aria-hidden="true" />} nome="Conectar" sub="Trama" pa={null}
                    onClick={() => { setAberto(null); pedirConexaoEm(doCartao); }} />
                )}
                {ACOES_NO_PONTO.map((a) => {
                  const Icone = ICONE[a.id], feita = !!quem && feitas.has(`${doCartao.id}:${a.id}:${quem.id}`);
                  return (
                    <Linha key={a.id} icone={feita ? <Check size={18} strokeWidth={2} aria-hidden="true" /> : <Icone size={18} strokeWidth={1.7} aria-hidden="true" />}
                      nome={a.nome} pa={a.pa} tipo={feita ? "feita" : ""} desligada={!quem}
                      onClick={() => { if (a.id !== "investigar") { void agir(doCartao, a); return; } setAberto(null); if (quem) onTestar(quem.id, { id: doCartao.id, nome: doCartao.nome || SEM_NOME, faz: "investigar", ancora }); }} />
                  );
                })}
                {/* No fim da lista e abrindo aos poucos: chegando com o cartão aberto, não empurra as ações sob o cursor. */}
                {documento && (
                  <div className={aoAbrir.current.tinha ? "pi-doc" : "pi-doc pi-chega"}><div>
                    <Linha icone={<FileText size={18} strokeWidth={1.7} aria-hidden="true" />} nome={documento.titulo} sub="Documento" pa={null}
                      onClick={() => { setAberto(null); lerNaMesa(documento.entryId, "mapa"); }} />
                  </div></div>
                )}
              </div>
            )}
          </Moldura>
        </div>
      )}

      {narrador && tirado && (
        <div className="pi-volta" role="status">
          <span>{tirado.nome}</span>
          <button type="button" className="botao botao--neutro botao--p" data-testid="ponto-desfazer" onClick={() => { const p = tirado; setTirado(null); void banco.restaurar(p); }}>Desfazer</button>
        </div>
      )}
    </>
  );

  return { camada, temNovo: novo !== null };
}

/** Linha do cartão do narrador, com a dica do que ela faz. */
/** Linha da lista que liga e desliga, com o interruptor do VTT. */
function OpcaoChave({ icone: Icone, nome, dica, testid, ligada, onMudar }: { icone: LucideIcon; nome: string; dica: string; testid: string; ligada: boolean; onMudar: (v: boolean) => void }) {
  const d = useDicaPortal(dica, { lado: "direita", frase: true });
  return (
    <div className="pi-op pi-op--chave" {...d.alvo}>
      <Icone size={18} strokeWidth={1.7} aria-hidden="true" /><SwitchVtt quadrado rotulo={nome} checked={ligada} onChange={onMudar} testId={testid} />{d.dica}
    </div>
  );
}

function Opcao({ icone: Icone, nome, valor, dica, testid, aberta, onClick }: { icone: LucideIcon; nome: string; valor: string | null; dica: string; testid: string; aberta?: boolean; onClick: () => void }) {
  const d = useDicaPortal(dica, { lado: "direita", frase: true });
  return (
    <button type="button" className="pi-op" data-testid={testid} aria-expanded={aberta} onClick={onClick} {...d.alvo}>
      <Icone size={18} strokeWidth={1.7} aria-hidden="true" /><span>{nome}</span>{valor && <em>{valor}</em>}{d.dica}
    </button>
  );
}

/** Guarda ao sair do campo ou no Enter. */
function NomeDoPonto({ valor, onGuardar }: { valor: string; onGuardar: (nome: string) => void }) {
  const [texto, setTexto] = useState(valor);
  return (
    <input type="text" className="pi-nome" aria-label="Nome" data-testid="ponto-nome" value={texto} maxLength={NOME_DO_PONTO_MAX} autoComplete="off"
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => { const t = texto.trim(); if (t && t !== valor) onGuardar(t); else setTexto(valor); }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setTexto(valor); e.currentTarget.blur(); } }} />
  );
}
