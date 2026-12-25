"use client";

/** O combate por cima do mapa: rodada, placas, cartão, barra e o menu do botão direito. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PontoAxial } from "../dominio/escalaMapa";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { elementoEhEditavel } from "../ferramentas/controlador";
import type { EstadoTrilha, Participante } from "./modelo";
import type { CaminhoPlanejado } from "./caminho";
import { BarraDoTurno } from "./BarraDoTurno";
import { CartaoDeRecursos, useRecursosDoToken } from "./CartaoDeRecursos";
import { type Arsenal, type Catalogos, type Opcao, atalhosDaBarra, montarArsenal } from "./arsenal";
import { type AcoesDoCartao, CartaoDoAliado, CartaoDoAlvo, CartaoDoChao, CartaoDoPersonagem } from "./CartaoDeAcao";
import { CaminhoNoPalco, EtiquetaDeMover, MiraDoMovimento } from "./Deslocamento";
import { type ComandoCombate, type FormaDeMover, custoDeMover, opcoesDeMover, saldoDePa } from "./modelo";
import { useReservar } from "./reserva";
import { Retrato, corDoLado, corDosTracos, estiloVar } from "./pecas";
import { ColunasDeTurno, LinhaDaRodada } from "./TurnosNoPalco";

/** Onde o menu foi aberto: num token ou num ponto do chão. */
export interface AlvoDoMenu { tokenId: string | null; ponto: PontoAxial; tela: { x: number; y: number }; /** Onde a mão clicou. */ toque: { x: number; y: number } }

interface Movimento { forma: FormaDeMover; caminho: CaminhoPlanejado | null }

/** Os metros que contam: Manobrar e Saltar passam por cima do terreno difícil. */
export const metrosDaForma = (c: { custo: number; metros: number }, f?: FormaDeMover) => (f === "manobrar" || f === "saltar" ? c.metros : c.custo);

export function MesaDeCombate(p: {
  campaignId: string; trilha: EstadoTrilha; narrador: boolean; tokenPorId: ReadonlyMap<string, TokenApresentacao>;
  /** Quem a barra e o menu comandam. */ emAcao: Participante | null;
  alvo: AlvoDoMenu | null; onAlvo: (a: AlvoDoMenu | null, direito?: boolean) => void;
  ferramentas: boolean; onFerramentas: () => void; onMenu: (botao: HTMLElement) => void;
  comandar: (c: ComandoCombate) => void; voltarPara: (e: EstadoTrilha) => void;
  /** Abre a arma, magia ou item já escolhido; com alvo, marca o alvo antes. */ onUsar: (tokenId: string, o: Opcao, alvoId?: string) => void;
  buscarCatalogos: (campaignId: string) => Promise<Catalogos | null>; onFocar: (id: string) => void; onMenuDoToken: (id: string, x: number, y: number) => void; onErro: (e: string) => void;
  naTela: (p: PontoAxial) => { x: number; y: number } | null; paraPonto: (x: number, y: number) => PontoAxial | null;
  lugarDe: (id: string) => { centro: PontoAxial; raio: number } | null; metrosAte: (id: string, p: PontoAxial) => number;
  planejar: (id: string, destino: PontoAxial) => CaminhoPlanejado | null;
  mover: (id: string, c: CaminhoPlanejado, forma: FormaDeMover) => void;
}) {
  const { trilha, emAcao, alvo, onAlvo, planejar } = p;
  const token = emAcao ? p.tokenPorId.get(emAcao.id) : undefined;
  const recursos = useRecursosDoToken(p.campaignId, token?.id ?? null, trilha.rodada, p.onErro);

  // ── Armas, magias e itens de quem age ─────────────────────────────
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const { campaignId, buscarCatalogos } = p;
  useEffect(() => { let vale = true; void buscarCatalogos(campaignId).then((c) => { if (vale) setCatalogos(c); }); return () => { vale = false; }; }, [campaignId, buscarCatalogos]);
  const personagem = recursos.dados?.canControl && token?.characterId ? recursos.dados.character : undefined;
  const arsenal: Arsenal | null = useMemo(() => (personagem && catalogos ? montarArsenal(personagem, catalogos) : null), [personagem, catalogos]);

  // ── Relógio do narrador ───────────────────────────────────────────
  const [anterior, setAnterior] = useState<EstadoTrilha | null>(null);
  const avancar = () => {
    if (trilha.janela === "lentos" || trilha.modo === "emboscada") { setAnterior(trilha); p.comandar({ t: "rodada" }); }
    else p.comandar({ t: "lentos" });
  };
  const daParaVoltar = anterior && anterior.rodada === trilha.rodada - 1 ? anterior : null;
  const voltar = trilha.janela === "lentos" ? () => p.comandar({ t: "rapidos" })
    : daParaVoltar ? () => { p.voltarPara(daParaVoltar); setAnterior(null); } : undefined;

  // ── Menu e movimento armado ───────────────────────────────────────
  const [previa, setPrevia] = useState<FormaDeMover>("andar");
  const [armado, setArmado] = useState<Movimento | null>(null);
  const [ponteiro, setPonteiro] = useState<{ x: number; y: number } | null>(null);
  const idEmAcao = emAcao?.id ?? null;
  useEffect(() => { setArmado(null); setPonteiro(null); }, [idEmAcao]);
  const noChao = !!alvo && !alvo.tokenId;
  // Só recalcula quando o menu abre em outro ponto ou quem age muda de lugar.
  const [caminho, setCaminho] = useState<CaminhoPlanejado | null>(null);
  const planejarRef = useRef(planejar);
  planejarRef.current = planejar;
  useEffect(() => {
    setPrevia("andar");
    setCaminho(noChao && idEmAcao ? planejarRef.current(idEmAcao, alvo!.ponto) : null);
  }, [alvo, noChao, idEmAcao]);

  const fechar = useCallback(() => onAlvo(null), [onAlvo]);
  const largar = useCallback(() => { setArmado(null); setPonteiro(null); }, []);
  const saldo = emAcao ? saldoDePa(trilha, emAcao) : 0;
  const livre = trilha.modo === "tregua", bolso = { saldo, livre };

  const abrirNoToken = useCallback((id: string) => {
    const l = p.lugarDe(id), tela = l && p.naTela(l.centro);
    if (l && tela) onAlvo({ tokenId: id, ponto: l.centro, tela, toque: tela });
  }, [p, onAlvo]);
  const abrirRef = useRef(abrirNoToken);
  abrirRef.current = abrirNoToken;
  const ocupado = !!alvo || !!armado;
  useEffect(() => {
    if (!idEmAcao || ocupado) return;
    const tecla = (e: KeyboardEvent) => {
      const foco = document.activeElement as HTMLElement | null;
      if (e.key !== "Enter" || e.defaultPrevented || e.repeat || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"]') || elementoEhEditavel(foco) || foco?.closest("button, a, [role=dialog], [role=menu]")) return;
      e.preventDefault();
      abrirRef.current(idEmAcao);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [idEmAcao, ocupado]);

  const acoes: AcoesDoCartao | null = emAcao && {
    arsenal,
    onUsar: (o, alvoId) => { fechar(); p.onUsar(emAcao.id, o, alvoId); },
    onRecarregar: () => {
      fechar();
      const vazia = arsenal?.armas.find((a) => a.municao && a.municao.atual < a.municao.max);
      if (vazia) p.onUsar(emAcao.id, vazia); else p.comandar({ t: "acao", id: emAcao.id, pa: 1 });
    },
    onGastar: (pa) => { fechar(); p.comandar({ t: "acao", id: emAcao.id, pa }); },
    onLevantar: token?.condicoes.includes("caido") ? () => {
      fechar();
      const naFicha = recursos.dados?.character?.condicoes_ativas?.find((c) => c.ativa !== false && (c.conditionId === "caido" || c.id === "caido"));
      recursos.mudar({ type: "condition_remove", conditionId: naFicha?.id ?? "caido", tokenConditionSlug: "caido" });
      p.comandar({ t: "acao", id: emAcao.id, pa: 1 });
    } : undefined,
    onFechar: (direito) => onAlvo(null, direito),
  };

  // 1 a 6: os atalhos da barra.
  const usarAtalho = useRef<(n: number) => boolean>(() => false);
  usarAtalho.current = (n) => {
    const o = arsenal && atalhosDaBarra(arsenal)[n - 1];
    if (!o || !emAcao) return false;
    fechar();
    p.onUsar(emAcao.id, o, alvo?.tokenId && alvo.tokenId !== emAcao.id ? alvo.tokenId : undefined);
    return true;
  };
  useEffect(() => {
    if (!idEmAcao) return;
    const tecla = (e: KeyboardEvent) => {
      if (!/^[1-6]$/.test(e.key) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (document.querySelector('[aria-modal="true"]') || elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (usarAtalho.current(Number(e.key))) { e.preventDefault(); e.stopPropagation(); }
    };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [idEmAcao]);

  // As ferramentas da mesa abrem coladas à direita do botão da barra.
  const mesaEl = useRef<HTMLDivElement>(null);
  const { ferramentas } = p;
  useLayoutEffect(() => {
    const raiz = mesaEl.current?.closest<HTMLElement>(".rv-mesa"), botao = mesaEl.current?.querySelector("[data-ferramentas-do-turno]");
    if (!raiz || !botao || !ferramentas) return;
    const medir = () => raiz.style.setProperty("--cbt-ferp-direita", `${raiz.getBoundingClientRect().right - botao.getBoundingClientRect().right}px`);
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(raiz); olho.observe(botao.closest(".bs")!);
    return () => olho.disconnect();
  }, [ferramentas, idEmAcao]);

  const lugarEmAcao = emAcao ? p.lugarDe(emAcao.id) : null, raio = lugarEmAcao?.raio ?? 0.5;
  const folgaDe = (id: string) => {
    const l = p.lugarDe(id), a = l && p.naTela(l.centro), b = l && p.naTela({ q: l.centro.q + l.raio, r: l.centro.r });
    return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 30;
  };
  const vulto = emAcao && <span className="av" style={estiloVar({ "--k": corDoLado(emAcao.lado) })}><Retrato token={token} lado={emAcao.lado} /></span>;
  /** Pixels da janela para pixels do palco: o desenho mora dentro dele. */
  const palco = useRef<HTMLDivElement>(null);
  const noPalco = (q: PontoAxial) => {
    const t = p.naTela(q), r = palco.current?.getBoundingClientRect();
    return t && r ? { x: t.x - r.left, y: t.y - r.top } : null;
  };

  const planoDe = (c: CaminhoPlanejado, f: FormaDeMover) => {
    const metros = metrosDaForma(c, f);
    if (f === "andar") { const m = custoDeMover(emAcao!, metros); return { ...m, pa: livre ? 0 : m.pa, falta: !livre && m.pa > saldo, longe: false }; }
    const o = opcoesDeMover(emAcao!, metros).find((x) => x.forma === f)!;
    return { nome: o.nome, pa: livre ? 0 : o.pa, usos: 1, sobra: 0, corre: f === "correr", ateSobra: 0, ateAndar: f === "correr" ? 0 : Infinity,
      falta: !livre && o.pa > saldo, longe: o.longe, aviso: o.longe ? "Longe demais" : o.sub };
  };
  const apontar = (x: number, y: number) => {
    const ponto = p.paraPonto(x, y);
    setPonteiro({ x, y });
    if (ponto && idEmAcao) setArmado((a) => a && { ...a, caminho: planejar(idEmAcao, ponto) });
  };
  const confirmar = (x: number, y: number) => {
    const ponto = p.paraPonto(x, y), c = ponto && idEmAcao && planejar(idEmAcao, ponto);
    if (!c || !armado || planoDe(c, armado.forma).longe) return;
    largar();
    p.mover(idEmAcao!, c, armado.forma);
  };

  const alvoToken = alvo?.tokenId ? p.tokenPorId.get(alvo.tokenId) : undefined;
  const planoArmado = armado?.caminho && emAcao ? planoDe(armado.caminho, armado.forma) : null;
  useReservar(planoArmado ? emAcao?.id : undefined, planoArmado?.pa ?? 0);
  const cantoDoPalco = palco.current?.getBoundingClientRect();
  return (
    <>
      <div className="cbt cbt-mesa" data-testid="combate-mesa" ref={mesaEl}>
        <div className="smb t" /><div className="smb l" /><div className="smb r" />
        <LinhaDaRodada trilha={trilha} narrador={p.narrador} onAvancar={avancar} onVoltar={voltar} />
        <ColunasDeTurno trilha={trilha} tokenPorId={p.tokenPorId} onFocar={p.onFocar} onMenu={p.onMenuDoToken} />
        {token && recursos.dados && <CartaoDeRecursos token={token} dados={recursos.dados} onMudar={recursos.mudar} />}
        {emAcao && (
          <BarraDoTurno trilha={trilha} p={emAcao} token={token} narrador={p.narrador} arsenal={arsenal}
            ferramentas={p.ferramentas} onComando={p.comandar} onUsar={(o) => p.onUsar(emAcao.id, o)} onMenu={p.onMenu} onFerramentas={p.onFerramentas} />
        )}
      </div>
      {armado && <MiraDoMovimento onApontar={apontar} onConfirmar={confirmar} onLargar={largar} />}
      <div className="cbt cbt-frente" ref={palco}>
        {noChao && caminho && emAcao && (
          <CaminhoNoPalco caminho={caminho} forma={previa} ateAndar={previa === "andar" ? custoDeMover(emAcao, caminho.custo).ateAndar : undefined} naTela={noPalco} raio={raio} retrato={vulto} />
        )}
        {armado?.caminho && planoArmado && (
          <CaminhoNoPalco caminho={armado.caminho} forma={armado.forma} ateAndar={planoArmado.ateAndar} naTela={noPalco} raio={raio} retrato={vulto} />
        )}
        {armado?.caminho && planoArmado && ponteiro && cantoDoPalco && (
          <div className="cbt-rot" style={{ position: "absolute", left: ponteiro.x - cantoDoPalco.left + folgaDe(emAcao!.id) * 2.1, top: ponteiro.y - cantoDoPalco.top, transform: "translateY(-50%)" }}>
            <EtiquetaDeMover metros={armado.caminho.metros} custo={metrosDaForma(armado.caminho, armado.forma)} plano={{ ...planoArmado, id: emAcao!.id }} />
          </div>
        )}
        {alvo?.tokenId && emAcao && lugarEmAcao && (
          <AlvoEscolhido de={alvo.tokenId === emAcao.id ? null : noPalco(lugarEmAcao.centro)} ate={noPalco(alvo.ponto)} raio={folgaDe(alvo.tokenId)} metros={p.metrosAte(emAcao.id, alvo.ponto)}
            papel={alvo.tokenId === emAcao.id ? "am" : (alvoToken?.lado === "pj") === (emAcao.lado === "pj") ? "ver" : "al"} cor={corDosTracos(emAcao.lado)} />
        )}
        {alvo && emAcao && acoes && noChao && (
          <CartaoDoChao key={`${alvo.tela.x},${alvo.tela.y}`} ancora={alvo.tela} p={emAcao} metros={caminho?.custo ?? p.metrosAte(emAcao.id, alvo.ponto)} bolso={bolso}
            semCaminho={!caminho} acoes={acoes} onPrever={setPrevia}
            onMover={(o) => { fechar(); if (caminho) p.mover(emAcao.id, caminho, o.forma); }} />
        )}
        {alvo && emAcao && acoes && alvo.tokenId === emAcao.id && (
          <CartaoDoPersonagem key={alvo.tokenId} ancora={alvo.tela} folga={folgaDe(alvo.tokenId)} p={emAcao} bolso={bolso} acoes={acoes}
            onArmar={(forma) => { fechar(); setArmado({ forma, caminho: null }); }} />
        )}
        {alvo && emAcao && acoes && alvoToken && alvo.tokenId !== emAcao.id && (() => {
          const comum = { ancora: alvo.tela, folga: folgaDe(alvoToken.id), alvoId: alvoToken.id, nome: alvoToken.nome, metros: p.metrosAte(emAcao.id, alvo.ponto), bolso, acoes };
          return (alvoToken.lado === "pj") === (emAcao.lado === "pj") ? <CartaoDoAliado key={alvoToken.id} {...comum} pv={alvoToken.pv !== null && alvoToken.pvMax ? { atual: alvoToken.pv, max: alvoToken.pvMax } : null} /> : <CartaoDoAlvo key={alvoToken.id} {...comum} />;
        })()}
      </div>
    </>
  );
}

/** O token escolhido acende, e uma linha o liga a quem age. Longe, ela diz a distância. */
function AlvoEscolhido({ de, ate, raio, metros, papel, cor }: { de: { x: number; y: number } | null; ate: { x: number; y: number } | null; raio: number; metros: number; papel: "am" | "al" | "ver"; cor: string }) {
  if (!ate) return null;
  const n = de ? Math.hypot(ate.x - de.x, ate.y - de.y) : 0, r = raio * 1.5, u = de && n > 2.2 * r ? { x: (ate.x - de.x) / n, y: (ate.y - de.y) / n } : null;
  return (
    <>
      <span className={`cbt-alvo ${papel}`} style={{ left: ate.x - raio, top: ate.y - raio, width: raio * 2, height: raio * 2 }} aria-hidden="true" />
      {de && u && (
        <>
          <svg className="cbt-caminho" aria-hidden="true"><path d={`M${de.x + u.x * r} ${de.y + u.y * r}L${ate.x - u.x * r} ${ate.y - u.y * r}`} fill="none" stroke={cor} strokeWidth={1.8} strokeLinecap="round" strokeOpacity={0.7} strokeDasharray="2 7" /></svg>
          {n >= 4.4 * r && <span className="met" style={{ left: (de.x + ate.x) / 2, top: (de.y + ate.y) / 2 }}>{metros} m</span>}
        </>
      )}
    </>
  );
}
