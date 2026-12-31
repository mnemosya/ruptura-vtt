"use client";

/**
 * Tudo o que um jogador vê da Trama: entrar por um Ponto de Acesso, a tela
 * de quem está em Sessão, a volta ao mapa, as ordens depois de Desligar e a
 * janela de quem assiste.
 */

import { BRASA, type ParDoTeste, paresDe } from "../../combate/dadoDeSobrecarga";
import { ALCANCE_DO_ACESSO_M, aoPedirConexao, metrosEntre, publicarAcessosDaTrama } from "./conectarPeloPonto";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Cctv, Eye, EyeOff, Network, Settings } from "lucide-react";
import { ACOES_TRAMA, CLASSES_TRAMA, PA_DA_ORDEM_DE_SISTEMA, RODADAS_DE_UM_MINUTO, type AcaoTramaId } from "@/lib/rulesetV12/trama";
import { useRolarNaMesa } from "../../dados3d/ContextoMesaDados";
import { lerOperadoresDaTramaAction, type AcaoDoOperador, type OperadorDaTrama, type TramaDoJogador } from "../../acoes/tramaActions";
import { controlesVivos, olhar, testeDe, type Olhar } from "../../dominio/tramaDoOperador";
import { restam, type OrdemTrama, type SessaoVista } from "../../dominio/tramaSessao";
import { ApontarNoMapa, ConeNoMapa, Monitor } from "./Camera";
import { CartaoDaTrama, LinhaDaTrama } from "./CartaoDaTrama";
import { CartaoConectar } from "./CartaoConectar";
import { JanelaAssistir } from "./JanelaAssistir";
import { JanelaControle } from "./JanelaControle";
import { FaixaDaTarefa, Pino, PontosDeAcesso, type PontoNoMapa } from "./NoMapa";
import { ordensDe, type EstadoNoMapa } from "./ordens";
import { Botao, iconeDaLigacao, Segmentos, TokenDaRede, useAreaLivre } from "./pecas";
import { Resultado, useResultado } from "./Resultado";
import { TelaDaTrama } from "./TelaDaTrama";
import { meioDoToken, type MesaDaTrama } from "./useTramaNaMesa";
import type { DadosDasTramas } from "./useTramasDaCena";
import type { LigacaoMapa, PontoDoMapa } from "../../dominio/trama";

const CIANO = "#00d4ff";
type Lugar = { v: TramaDoJogador; s: SessaoVista };

/** Onde fica o fim do nome da cena, para o aviso de controle encostar nele. */
function useAoLadoDaCena(vale: boolean) {
  const [em, setEm] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const el = vale ? document.querySelector<HTMLElement>(".rv-contexto") : null;
    if (!el) { setEm(null); return; }
    const medir = () => {
      const r = el.getBoundingClientRect(), alvo = (el.querySelector(".rv-contexto-cena") ?? el).getBoundingClientRect();
      const x = Math.max(...[...el.children].map((f) => f.getBoundingClientRect().right), r.left), y = alvo.top + alvo.height / 2;
      setEm((a) => (a && a.x === x && a.y === y ? a : { x, y }));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [vale]);
  return em;
}

const LARGURA_DA_MINI = 452;
/** A barra "Voltar à Trama" fica na linha das ferramentas; sem espaço ao lado delas, sobe. */
function useLugarDaMini(vale: boolean, area: { direita: number }) {
  const [em, setEm] = useState({ right: 32, bottom: 26 });
  useLayoutEffect(() => {
    if (!vale) return;
    const medir = () => {
      const palco = document.querySelector(".rv-palco")?.getBoundingClientRect(), barra = document.querySelector(".rv-ferramentas")?.getBoundingClientRect();
      const base = window.innerHeight - (palco?.bottom ?? window.innerHeight), cabe = !barra || area.direita - 32 - LARGURA_DA_MINI > barra.right + 12;
      setEm((a) => { const n = { right: window.innerWidth - area.direita + 32, bottom: base + (cabe ? 26 : 92) }; return a.right === n.right && a.bottom === n.bottom ? a : n; });
    };
    medir();
    const barra = document.querySelector(".rv-ferramentas"), obs = new ResizeObserver(medir);
    if (barra) obs.observe(barra);
    window.addEventListener("resize", medir);
    return () => { obs.disconnect(); window.removeEventListener("resize", medir); };
  }, [vale, area.direita]);
  return em;
}

export function CamadaDoJogador({ mesa, dados, estadoDe }: { mesa: MesaDaTrama; dados: DadosDasTramas; estadoDe: (l: LigacaoMapa) => EstadoNoMapa | null }) {
  const { vistas, pedidos, carregado } = dados, { rodada, onErro, tokens, selecionado, assentar, escolhaDoDado } = mesa, rolar = useRolarNaMesa(), area = useAreaLivre();
  const meus = useMemo(() => new Set(mesa.meus), [mesa.meus]);

  // ── quem entra em uma Trama ───────────────────────────────────────
  const [ops, setOps] = useState<Record<string, OperadorDaTrama>>({});
  const temTrama = vistas.length > 0, lista = mesa.meus.join(",");
  const relerOps = useCallback(async () => {
    const r = await lerOperadoresDaTramaAction({ campaignId: mesa.campaignId, tokens: lista.split(",") }).catch(() => null);
    if (r?.ok) setOps(r.dados);
  }, [mesa.campaignId, lista]);
  useEffect(() => { if (temTrama && lista) void relerOps(); else setOps({}); }, [temTrama, lista, relerOps]);

  // ── as Sessões ────────────────────────────────────────────────────
  const minhas = useMemo<Lugar[]>(() => vistas.flatMap((v) => v.sessoes.filter((s) => meus.has(s.token)).map((s) => ({ v, s }))), [vistas, meus]);
  const ativas = minhas.filter((x) => x.s.ativa), dentro = ativas.find((x) => x.s.token === selecionado) ?? ativas[0] ?? null;
  const chaveDe = (x: Lugar) => `${x.v.id}:${x.s.token}`, onde = dentro ? chaveDe(dentro) : null;
  const [fora, setFora] = useState<string | null>(null), [controle, setControle] = useState<string | null>(null);
  useEffect(() => { setControle(null); if (!onde) setFora(null); }, [onde]);
  const naTela = dentro && fora !== onde ? dentro : null;
  const o = useMemo(() => (dentro ? olhar(dentro.v, dentro.s, rodada) : null), [dentro, rodada]);

  // ── agir ──────────────────────────────────────────────────────────
  const [ocupado, setOcupado] = useState(false), emCurso = useRef(false);
  const { pedido, espera, res } = useResultado(carregado, vistas, pedidos, meus);
  const agir = useCallback(async (v: TramaDoJogador, token: string, a: AcaoDoOperador, ol: Olhar | null) => {
    if (emCurso.current) return;
    emCurso.current = true; setOcupado(true);
    try {
      const acao = a.acao in ACOES_TRAMA ? (a.acao as AcaoTramaId) : null, pedir: AcaoDoOperador = { ...a };
      let pares: ParDoTeste[] = [];
      if (acao && ACOES_TRAMA[acao].pericia) {
        if (!rolar) { onErro("A mesa de dados não está aberta nesta tela."); return; }
        const [magista] = await escolhaDoDado.saoMagistas([token]), caidos = await rolar([{ id: "trama-d10", sides: 10 }, ...(magista ? [{ id: "trama-sobrecarga", sides: 10 as const, sobrecarga: true, accent: BRASA, corpo: "brasa" as const }] : [])], CIANO, undefined, undefined, magista ? { escolha: true } : undefined);
        const t = ol ? testeDe(ol, acao, a.alvo) : { cd: CLASSES_TRAMA[v.classe].cd, vantagem: 0 };
        Object.assign(pedir, t);
        pares = paresDe([magista], caidos.map((d) => d.value));
      }
      if (a.via) await assentar();
      const r = await escolhaDoDado.escolher(pares, ([par]) => dados.pedir(v.id, token, { ...pedir, ...par }));
      onErro(r.ok ? null : r.erro);
    } finally { emCurso.current = false; setOcupado(false); }
  }, [dados, onErro, rolar, assentar, escolhaDoDado]);
  const cancelar = () => { if (pedido) void dados.recusar(pedido).then((r) => { if (!r.ok) onErro(r.erro); }); };

  // ── câmera ────────────────────────────────────────────────────────
  const [mirando, setMirando] = useState<string | null>(null);
  const noControle = dentro ?? minhas.find((x) => !x.s.ativa && controlesVivos(x.s, rodada).length > 0) ?? null;
  const chaveCamera = useMemo(() => {
    const vendo = noControle?.s.privado?.vendo, no = vendo && controlesVivos(noControle.s, rodada).find((c) => c.no === vendo.no);
    const l = no ? no.liga.find((x) => x.k === "camera" && x.id === vendo.camera) : undefined;
    return l?.k === "camera" && no ? JSON.stringify({ no: no.no, id: l.id, p: l.p, dir: l.dir }) : null;
  }, [noControle, rodada]);
  /** Só muda quando a câmera muda: ela entra na conta da visão da mesa inteira. */
  const camera = useMemo(() => (chaveCamera ? JSON.parse(chaveCamera) as { no: string; id: string; p: PontoDoMapa; dir: number } : null), [chaveCamera]);
  const cameraId = camera?.id;
  useEffect(() => { setMirando(null); }, [cameraId, onde, fora]);
  /** Virar pede a direção antes; o resto vai direto. */
  const ordenar = (titulo: string, ordem: OrdemTrama) => {
    if (ordem.k === "girar") { setPino(null); setMirando(mirando === ordem.camera ? null : ordem.camera); return; }
    if (noControle && !ocupado && !pedido) void agir(noControle.v, noControle.s.token, { acao: "ordem", titulo, ordem }, null);
  };
  const apontar = (dir: number) => {
    setMirando(null);
    if (camera && noControle && !ocupado && !pedido) void agir(noControle.v, noControle.s.token, { acao: "ordem", titulo: "Girar a câmera", ordem: { k: "girar", no: camera.no, camera: camera.id, dir } }, null);
  };
  const monitorDe = (no: string | null) => (camera && camera.no === no ? <Monitor p={camera.p} dir={camera.dir} segmentos={mesa.segmentos} tam={mesa.tam} mirando={mirando === camera.id} onApontar={apontar} /> : undefined);
  const { aoOlhar } = mesa, conectados = ativas.map((x) => x.s.token).join(",");
  useEffect(() => { aoOlhar(conectados || camera ? { conectados: conectados ? conectados.split(",") : [], cameras: camera ? [camera] : [] } : null); }, [aoOlhar, conectados, camera]);
  useEffect(() => () => aoOlhar(null), [aoOlhar]);

  // ── entrar ────────────────────────────────────────────────────────
  const prontos = Object.keys(ops).filter((t) => meus.has(t) && !ativas.some((x) => x.s.token === t));
  const [ponto, setPonto] = useState<{ trama: string; id: string } | null>(null);
  const pontos = useMemo<PontoNoMapa[]>(() => vistas.flatMap((v) => v.pontos.filter((p) => mesa.veLugar(p.ponto)).map((p) => ({ id: p.id, trama: v.id, nome: p.n, ponto: p.ponto }))), [vistas, mesa]);
  const vPonto = ponto ? vistas.find((v) => v.id === ponto.trama) : undefined, oPonto = ponto ? vPonto?.pontos.find((p) => p.id === ponto.id) : undefined;
  const quem = oPonto ? prontos.map((t) => ({ t, m: mesa.metrosAte(t, oPonto.ponto) })).sort((a, b) => Number(b.t === selecionado) - Number(a.t === selecionado) || a.m - b.m)[0] : undefined;
  useEffect(() => { if (ponto && (!oPonto || !quem)) setPonto(null); }, [ponto, oPonto, quem]);
  const pedidoId = pedido?.id;
  useEffect(() => { if (pedidoId) { setPonto(null); setPino(null); } }, [pedidoId]);
  // O cartão de um Ponto de Interesse ao lado de um acesso também abre o Conectar.
  const oferece = prontos.length > 0 && !naTela;
  useEffect(() => { publicarAcessosDaTrama(oferece ? pontos.map((p) => p.ponto) : []); }, [oferece, pontos]);
  useEffect(() => () => publicarAcessosDaTrama([]), []);
  useEffect(() => aoPedirConexao((lugar) => {
    const perto = pontos.map((p) => ({ p, m: metrosEntre(p.ponto, lugar) })).filter((x) => x.m <= ALCANCE_DO_ACESSO_M).sort((a, b) => a.m - b.m)[0];
    if (!perto) return;
    setPino(null); setPonto({ trama: perto.p.trama, id: perto.p.id }); void relerOps();
  }), [pontos, relerOps]);
  const raioDe = (m: number) => { const a = mesa.naTela({ q: 0, r: 0 }), b = mesa.naTela({ q: m, r: 0 }); return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };

  // ── depois de Desligar: os controles continuam ────────────────────
  const solto = !dentro ? minhas.find((x) => !x.s.ativa && controlesVivos(x.s, rodada).length > 0) ?? null : null;
  const vivos = solto ? controlesVivos(solto.s, rodada) : [];
  const [pino, setPino] = useState<string | null>(null);
  const ordensSoltas = vivos.flatMap((c) => ordensDe(c, estadoDe, solto?.s.privado?.vendo ?? null));
  const oPino = ordensSoltas.find((x) => x.chave === pino) ?? null, janela = vivos.find((c) => c.no === controle) ?? null;
  const chip = useAoLadoDaCena(!!solto);

  // ── assistir ──────────────────────────────────────────────────────
  const outras = useMemo<Lugar[]>(() => vistas.flatMap((v) => v.sessoes.filter((s) => s.ativa && !meus.has(s.token)).map((s) => ({ v, s }))), [vistas, meus]);
  const [assiste, setAssiste] = useState<string | null>(null), [carta, setCarta] = useState<string | null>(null);
  const vendo = outras.find((x) => x.s.token === assiste) ?? null, cartaDe = outras.find((x) => x.s.token === carta) ?? null;
  useEffect(() => { setCarta(selecionado); }, [selecionado]);
  useEffect(() => { if (assiste && !vendo && carregado) setAssiste(null); }, [assiste, vendo, carregado]);
  const oVendo = useMemo(() => (vendo ? olhar(vendo.v, vendo.s, rodada) : null), [vendo, rodada]);
  const doToken = (id: string) => { const t = tokens.find((x) => x.id === id), p = t && meioDoToken(t); return p ? mesa.naTela(p) : null; };
  const emCarta = cartaDe && !naTela ? doToken(cartaDe.s.token) : null;

  useEffect(() => {
    if (naTela || (!ponto && !pino && !cartaDe)) return;
    const esc = (e: KeyboardEvent) => { if (e.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return; setPonto(null); setPino(null); setCarta(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [naTela, ponto, pino, cartaDe]);

  const meio = (area.esquerda + area.direita) / 2, palco = typeof document === "undefined" ? null : document.querySelector(".rv-palco")?.getBoundingClientRect();
  const parado = ocupado || !!pedido, desfazer = res && minhas.find((x) => x.s.token === res.token && x.v.desfaz);
  const lugarDaMini = useLugarDaMini(!!dentro && !naTela, area);
  return (
    <>
      {naTela && o && (
        <TelaDaTrama key={onde} trama={naTela.v} olhar={o} rosto={mesa.rosto(naTela.s.token, naTela.s)} pedido={pedido} ocupado={ocupado} controle={controle}
          ordens={controle ? ordensDe(controlesVivos(naTela.s, rodada).find((c) => c.no === controle) ?? { no: controle, nome: "", tipo: "sis", prazo: { n: 0, r: null }, liga: [] }, estadoDe, naTela.s.privado?.vendo ?? null) : []}
          monitor={monitorDe(controle)} mirando={mirando} onOrdem={ordenar}
          onControle={setControle} agir={(a) => void agir(naTela.v, naTela.s.token, a, o)} onMapa={() => { setFora(onde); setControle(null); }} onMenu={mesa.abrirMenu} />
      )}

      {!naTela && prontos.length > 0 && (
        <PontosDeAcesso pontos={pontos} naTela={mesa.naTela} selecionado={ponto?.id} onClicar={(p) => { setPino(null); setPonto(ponto?.id === p.id && ponto.trama === p.trama ? null : { trama: p.trama, id: p.id }); void relerOps(); }} />
      )}
      {!naTela && vPonto && oPonto && quem && (() => {
        const em = mesa.naTela(oPonto.ponto);
        return em && (
          <CartaoConectar key={`${quem.t}:${oPonto.id}`} trama={vPonto} ponto={oPonto} em={em} centro={doToken(quem.t)} raioDe={raioDe} operador={ops[quem.t]} metros={quem.m} parado={parado}
            onEntrar={(a) => void agir(vPonto, quem.t, a, null)} onFechar={() => setPonto(null)} />
        );
      })()}

      {dentro && !naTela && o && (
        <div className="jan mini" role="region" aria-label="Trama" style={lugarDaMini} data-testid="trama-mini"><div className="jb"><div className="ji">
          <div className="jm">
            <span className="mtk" style={{ width: 56, height: 56 }}><TokenDaRede rosto={mesa.rosto(dentro.s.token, dentro.s)} /></span>
            <span className="cba"><b>{dentro.v.nome}</b><small>Nível {dentro.s.nivel}</small></span>
            <Botao className="botao botao--neutro botao--m" onClick={() => setFora(null)}><Network size={15} strokeWidth={1.9} aria-hidden />Voltar à Trama</Botao>
          </div>
        </div></div></div>
      )}

      {camera && !naTela && (mirando && !janela ? <>
        <ApontarNoMapa p={camera.p} dir={camera.dir} segmentos={mesa.segmentos} naTela={mesa.naTela} paraHex={mesa.paraHex} livre onApontar={apontar} onCancelar={() => setMirando(null)} />
        <FaixaDaTarefa icone={Cctv} nome="Câmera" dica="Clique para apontar" rotulo="Cancelar" onFim={() => setMirando(null)} />
      </> : <ConeNoMapa p={camera.p} dir={camera.dir} segmentos={mesa.segmentos} naTela={mesa.naTela} />)}
      {solto && <>
        {chip && (
          <Botao className="chc solta" style={{ left: chip.x + 17, top: chip.y - 17 }} aria-expanded={!!janela} data-testid="trama-chip" onClick={() => { setPino(null); setControle(janela ? null : vivos[0].no); }}>
            <Settings size={16} strokeWidth={1.9} aria-hidden />{vivos[0].tipo === "uni" ? "Controlar Unidade" : "Controlar Sistema"}<Segmentos className="ci p" total={RODADAS_DE_UM_MINUTO} cheios={Math.max(...vivos.map((c) => restam(c.prazo, rodada)))} />
          </Botao>
        )}
        {ordensSoltas.map((x) => {
          const em = mesa.naTela(x.ponto);
          return em && <Pino key={x.chave} em={em} icone={iconeDaLigacao(x.liga, x)} nome={x.nome} className={`vv${pino === x.chave ? " sl" : ""}`} data-coisa={x.chave} data-junto-do-cartao={x.chave} onPointerDown={(e) => e.stopPropagation()} onClick={() => { setPonto(null); setControle(null); setPino(pino === x.chave ? null : x.chave); }} />;
        })}
        {oPino && (() => {
          const em = mesa.naTela(oPino.ponto);
          return em && (
            <CartaoDaTrama ancora={em} folga={25} className="q" junto={oPino.chave} titulo={oPino.nome} sub={oPino.estado} corDoSub={oPino.cor === "tr" ? "am" : oPino.cor} onFechar={() => setPino(null)}>
              <div className="ls"><LinhaDaTrama icone={iconeDaLigacao(oPino.liga, oPino)} nome={oPino.rotulo} custo={{ pa: PA_DA_ORDEM_DE_SISTEMA, ram: 0 }} desligada={parado} onClick={() => ordenar(oPino.titulo, oPino.ordem)} /></div>
            </CartaoDaTrama>
          );
        })()}
        {janela && <JanelaControle controle={janela} ordens={ordensDe(janela, estadoDe, solto.s.privado?.vendo ?? null)} rodada={rodada} parado={parado}
          monitor={monitorDe(janela.no)} mirando={mirando} onOrdem={ordenar} onFechar={() => setControle(null)} />}
      </>}

      {cartaDe && emCarta && (
        <CartaoDaTrama ancora={emCarta} folga={25} className="q" titulo={cartaDe.s.nome} sub="Em Sessão" corDoSub="vv" onFora={() => {}} onFechar={() => setCarta(null)} testId="trama-carta">
          <div className="ls"><LinhaDaTrama icone={assiste === cartaDe.s.token ? EyeOff : Eye} nome={assiste === cartaDe.s.token ? "Parar de assistir" : "Assistir"} onClick={() => { setAssiste(assiste === cartaDe.s.token ? null : cartaDe.s.token); setCarta(null); }} /></div>
        </CartaoDaTrama>
      )}
      {vendo && oVendo && !naTela && <JanelaAssistir key={vendo.s.token} trama={vendo.v} olhar={oVendo} rosto={mesa.rosto(vendo.s.token, vendo.s)} onParar={() => setAssiste(null)} />}

      <Resultado espera={espera} res={res} x={meio - (palco?.left ?? 0)} onCancelar={cancelar}
        onDesfazer={desfazer && !naTela ? () => void agir(desfazer.v, desfazer.s.token, { acao: "desfazer", titulo: "Desfazer" }, null) : undefined} />
    </>
  );
}
